const crypto = require('crypto');
const mongoose = require('mongoose');
const MenuItem = require('../models/MenuItem');
const Payment = require('../models/Payment');
const { computeTotals } = require('../utils/rules');
const { PROMO_CODES } = require('../config/constants');

// EasyPaisa sandbox (staging) - "Initiate MA (Mobile Account) Transaction" API.
// The customer gets a payment request on their EasyPaisa test account and
// approves it there. Sandbox = test money only, nothing real is charged.
const EASYPAISA_URL =
  process.env.EASYPAISA_API_URL ||
  'https://easypaystg.easypaisa.com.pk/easypay-service/rest/v4/initiate-ma-transaction';

// Node's fetch only says "fetch failed"; the real reason (DNS, certificate,
// connection refused, timeout ...) is in error.cause.
function networkReason(error) {
  const cause = error.cause || {};
  return [cause.code, cause.message || error.message].filter(Boolean).join(': ');
}

// Works out the bill on the SERVER from the database (same rules as placeOrder),
// so the app cannot send a smaller amount to pay.
async function billFor(items, promoCode) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('Your order has no items');
  const lines = [];
  for (const line of items) {
    const id = line.id || line.menuItem;
    const quantity = Number(line.quantity);
    if (!mongoose.isValidObjectId(id)) throw new Error('An item in your cart is not valid');
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Quantity must be at least 1');
    const menuItem = await MenuItem.findById(id);
    if (!menuItem || !menuItem.isAvailable) throw new Error('An item in your cart is not available');
    lines.push({ price: menuItem.price, quantity });
  }
  let discountPercent = 0;
  if (promoCode) {
    discountPercent = PROMO_CODES[String(promoCode).trim().toUpperCase()] || 0;
  }
  return computeTotals(lines, discountPercent).total;
}

// ---------------------------------------------------------------------------
// Payment mode per wallet:
//   "sandbox" -> the real EasyPaisa / JazzCash sandbox API is called
//   "test"    -> TEST MODE: simulated on this server, nothing is sent to the
//                wallet company and no money moves (any 4-digit MPIN works)
// Default: "sandbox" when that wallet's credentials are in .env, else "test".
// PAYMENT_MODE=test or PAYMENT_MODE=sandbox in .env forces one mode.
// ---------------------------------------------------------------------------
const WALLET_INFO = {
  easypaisa: { name: 'EasyPaisa', txnPrefix: 'EP', successCode: '0000' },
  jazzcash: { name: 'JazzCash', txnPrefix: 'JC', successCode: '000' },
};

function walletMode(wallet) {
  const forced = String(process.env.PAYMENT_MODE || '').toLowerCase();
  if (forced === 'test' || forced === 'sandbox') return forced;
  const env = process.env;
  const hasCredentials =
    wallet === 'jazzcash'
      ? env.JAZZCASH_MERCHANT_ID && env.JAZZCASH_PASSWORD && env.JAZZCASH_INTEGRITY_SALT
      : env.EASYPAISA_STORE_ID && env.EASYPAISA_USERNAME && env.EASYPAISA_PASSWORD;
  return hasCredentials ? 'sandbox' : 'test';
}

// Successful wallet payments that an order can use are saved in MongoDB
// (models/Payment.js), so they also work online where server memory is not shared.
async function recordPayment({ transactionId, userId, method, amount, billTotal, mode }) {
  const { name } = WALLET_INFO[method];
  await Payment.create({
    transactionId: String(transactionId),
    customer: userId,
    method,
    name,
    amount,
    billTotal,
    mode,
  });
  console.log(`[payment] ${name} (${mode}) successful · txn ${transactionId} · Rs ${amount}`);
}

// Used by placeOrder: the payment must exist, belong to this customer, be for
// this wallet and for exactly this order's total, and not be used before.
// The caller marks it used once the order is saved.
async function findPaymentForOrder({ transactionId, userId, method, total }) {
  if (!transactionId) return null;
  const p = await Payment.findOne({ transactionId: String(transactionId) });
  if (!p || p.used || String(p.customer) !== String(userId) || p.method !== method) return null;
  if (Math.abs(p.billTotal - total) > 0.01) return null;
  return p;
}

// GET /api/payments/modes -> { easypaisa: "test" | "sandbox", jazzcash: ... }
function getPaymentModes(req, res) {
  res.status(200).json({ easypaisa: walletMode('easypaisa'), jazzcash: walletMode('jazzcash') });
}

// TEST MODE payment: checks the number and a 4-digit test MPIN, works out the
// bill like the real flow, waits a moment, then answers "successful" with a
// test transaction id. The MPIN is only checked for format, never stored.
async function testModePayment(wallet, req, res) {
  const { name, txnPrefix, successCode } = WALLET_INFO[wallet];
  const { items, promoCode, mobileAccountNo, pin } = req.body || {};
  if (!/^03\d{9}$/.test(String(mobileAccountNo || ''))) {
    return res.status(400).json({ message: `Enter an 11-digit ${name} mobile number, e.g. 03001234567` });
  }
  if (!/^\d{4}$/.test(String(pin || ''))) {
    return res.status(400).json({ message: 'Enter a 4-digit test MPIN' });
  }

  let amount;
  try {
    amount = await billFor(items, promoCode);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  await new Promise((resolve) => setTimeout(resolve, 1500)); // like a gateway's processing time
  const ref = Date.now().toString();
  const transactionId = `${txnPrefix}${ref.slice(-10)}`;
  await recordPayment({ transactionId, userId: req.user._id, method: wallet, amount, billTotal: amount, mode: 'test' });
  return res.status(200).json({
    approved: true,
    mode: 'test',
    message: `${name} payment successful (test mode)`,
    orderId: `T${ref}`,
    transactionId,
    amount,
    responseCode: successCode,
    responseDesc: 'Test mode: no real money moved',
  });
}

// POST /api/payments/easypaisa  (logged-in customer)
// Body: { items: [{ id, quantity }], promoCode, mobileAccountNo }
async function payWithEasypaisa(req, res) {
  if (walletMode('easypaisa') === 'test') return testModePayment('easypaisa', req, res);
  const {
    EASYPAISA_STORE_ID = '',
    EASYPAISA_USERNAME = '',
    EASYPAISA_PASSWORD = '',
    EASYPAISA_TEST_AMOUNT,
  } = process.env;
  // Without merchant credentials the request still goes to the EasyPaisa
  // sandbox, and EasyPaisa itself answers (e.g. "invalid credentials").
  const missingCredentials = !EASYPAISA_STORE_ID || !EASYPAISA_USERNAME || !EASYPAISA_PASSWORD;
  if (missingCredentials) {
    console.warn('EasyPaisa: EASYPAISA_STORE_ID / USERNAME / PASSWORD are empty in server/.env');
  }

  const { items, promoCode, mobileAccountNo } = req.body || {};
  if (!/^03\d{9}$/.test(String(mobileAccountNo || ''))) {
    return res.status(400).json({ message: 'Enter an 11-digit EasyPaisa mobile number, e.g. 03001234567' });
  }

  let amount;
  try {
    amount = await billFor(items, promoCode);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
  const billTotal = amount;
  // Some sandbox accounts only accept a fixed small test amount (e.g. 10).
  if (EASYPAISA_TEST_AMOUNT) amount = Number(EASYPAISA_TEST_AMOUNT);

  const orderId = `DK${Date.now()}`; // our own reference for this payment
  const body = {
    orderId,
    storeId: Number(EASYPAISA_STORE_ID),
    transactionAmount: Number(amount.toFixed(2)),
    transactionType: 'MA',
    mobileAccountNo: String(mobileAccountNo),
    emailAddress: req.user.email,
  };

  let response;
  try {
    response = await fetch(EASYPAISA_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // EasyPaisa wants "username:password" in Base64 in this header.
        Credentials: Buffer.from(`${EASYPAISA_USERNAME}:${EASYPAISA_PASSWORD}`).toString('base64'),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000), // the customer has time to approve on the phone
    });
  } catch (error) {
    return res.status(502).json({
      message: `Could not reach EasyPaisa sandbox (${networkReason(error)})` +
        (missingCredentials ? '. EasyPaisa sandbox Store ID / username / password are not set in server/.env' : ''),
    });
  }

  const data = await response.json().catch(() => null);
  if (!data) {
    return res.status(502).json({ message: `EasyPaisa sandbox replied with HTTP ${response.status}` });
  }

  const approved = data.responseCode === '0000'; // 0000 = success
  if (approved) {
    await recordPayment({
      transactionId: data.transactionId || data.orderId || orderId,
      userId: req.user._id, method: 'easypaisa', amount: body.transactionAmount, billTotal, mode: 'sandbox',
    });
  }
  return res.status(approved ? 200 : 402).json({
    approved,
    mode: 'sandbox',
    message: approved
      ? 'Payment successful'
      : `EasyPaisa: ${data.responseDesc || 'payment failed'} (code ${data.responseCode})` +
        (missingCredentials ? '. EasyPaisa sandbox Store ID / username / password are not set in server/.env' : ''),
    orderId: data.orderId || orderId,
    transactionId: data.transactionId || data.orderId || orderId,
    amount: body.transactionAmount,
    responseCode: data.responseCode,
    responseDesc: data.responseDesc,
    transactionDateTime: data.transactionDateTime || null,
  });
}

// ---------------------------------------------------------------------------
// JazzCash sandbox - Mobile Wallet REST API v1.1 (DoMWalletTransaction).
// v1.1 needs only the wallet number (no CNIC). Sandbox = test money only.
// Credentials come from the free JazzCash Sandbox portal (REST API v1.1):
// Merchant ID, Password and Integrity Salt.
// ---------------------------------------------------------------------------
const JAZZCASH_URL =
  process.env.JAZZCASH_API_URL ||
  'https://sandbox.jazzcash.com.pk/ApplicationAPI/API/Purchase/DoMWalletTransaction';

// yyyyMMddHHmmss in the laptop's local time (Pakistan time)
function jazzCashTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) +
    pad(date.getHours()) + pad(date.getMinutes()) + pad(date.getSeconds())
  );
}

// pp_SecureHash: sort the fields by name, take the non-empty values, join them
// with "&", put the Integrity Salt in front, then HMAC-SHA256 with the salt.
function jazzCashSecureHash(fields, integritySalt) {
  const values = Object.keys(fields)
    .filter((key) => key !== 'pp_SecureHash' && fields[key] !== '' && fields[key] != null)
    .sort()
    .map((key) => fields[key]);
  const message = [integritySalt, ...values].join('&');
  return crypto.createHmac('sha256', integritySalt).update(message).digest('hex');
}

// POST /api/payments/jazzcash  (logged-in customer)
// Body: { items: [{ id, quantity }], promoCode, mobileAccountNo }
async function payWithJazzCash(req, res) {
  if (walletMode('jazzcash') === 'test') return testModePayment('jazzcash', req, res);
  const {
    JAZZCASH_MERCHANT_ID = '',
    JAZZCASH_PASSWORD = '',
    JAZZCASH_INTEGRITY_SALT = '',
    JAZZCASH_TEST_AMOUNT,
  } = process.env;
  // Without merchant credentials the request still goes to the JazzCash
  // sandbox, and JazzCash itself answers with the reason it was rejected.
  const missingCredentials = !JAZZCASH_MERCHANT_ID || !JAZZCASH_PASSWORD || !JAZZCASH_INTEGRITY_SALT;
  if (missingCredentials) {
    console.warn('JazzCash: JAZZCASH_MERCHANT_ID / PASSWORD / INTEGRITY_SALT are empty in server/.env');
  }
  const credentialsHint = missingCredentials
    ? '. JazzCash sandbox Merchant ID / Password / Integrity Salt are not set in server/.env'
    : '';

  const { items, promoCode, mobileAccountNo } = req.body || {};
  if (!/^03\d{9}$/.test(String(mobileAccountNo || ''))) {
    return res.status(400).json({ message: 'Enter an 11-digit JazzCash mobile number, e.g. 03123456789' });
  }

  let amount;
  try {
    amount = await billFor(items, promoCode);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
  const billTotal = amount;
  if (JAZZCASH_TEST_AMOUNT) amount = Number(JAZZCASH_TEST_AMOUNT);

  const now = new Date();
  const txnRefNo = `T${jazzCashTime(now)}${Math.floor(Math.random() * 90 + 10)}`;
  const fields = {
    pp_Version: '1.1',
    pp_TxnType: 'MWALLET',
    pp_Language: 'EN',
    pp_MerchantID: JAZZCASH_MERCHANT_ID,
    pp_SubMerchantID: '',
    pp_Password: JAZZCASH_PASSWORD,
    pp_BankID: '',
    pp_ProductID: '',
    pp_TxnRefNo: txnRefNo,
    pp_Amount: String(Math.round(amount * 100)), // in paisa: Rs 100 = "10000"
    pp_TxnCurrency: 'PKR',
    pp_TxnDateTime: jazzCashTime(now),
    pp_BillReference: 'dastarkhwan',
    pp_Description: 'Dastarkhwan food order',
    pp_TxnExpiryDateTime: jazzCashTime(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
    pp_ReturnURL: process.env.JAZZCASH_RETURN_URL || 'http://localhost:5000/api/payments/jazzcash/return',
    ppmpf_1: String(mobileAccountNo), // v1.1: the customer's JazzCash wallet number
    ppmpf_2: '',
    ppmpf_3: '',
    ppmpf_4: '',
    ppmpf_5: '',
  };
  fields.pp_SecureHash = jazzCashSecureHash(fields, JAZZCASH_INTEGRITY_SALT);

  let response;
  try {
    response = await fetch(JAZZCASH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
      signal: AbortSignal.timeout(90000),
    });
  } catch (error) {
    return res.status(502).json({ message: `Could not reach JazzCash sandbox (${networkReason(error)})${credentialsHint}` });
  }

  const data = await response.json().catch(() => null);
  if (!data) {
    return res.status(502).json({ message: `JazzCash sandbox replied with HTTP ${response.status}${credentialsHint}` });
  }

  const approved = data.pp_ResponseCode === '000'; // 000 = success
  if (approved) {
    await recordPayment({
      transactionId: data.pp_RetreivalReferenceNo || data.pp_TxnRefNo || txnRefNo,
      userId: req.user._id, method: 'jazzcash', amount, billTotal, mode: 'sandbox',
    });
  }
  return res.status(approved ? 200 : 402).json({
    approved,
    mode: 'sandbox',
    message: approved
      ? 'Payment successful'
      : `JazzCash: ${data.pp_ResponseMessage || 'payment failed'} (code ${data.pp_ResponseCode})${credentialsHint}`,
    orderId: data.pp_TxnRefNo || txnRefNo,
    transactionId: data.pp_RetreivalReferenceNo || data.pp_TxnRefNo || txnRefNo,
    amount,
    responseCode: data.pp_ResponseCode,
    responseDesc: data.pp_ResponseMessage,
  });
}

module.exports = { getPaymentModes, payWithEasypaisa, payWithJazzCash, findPaymentForOrder, jazzCashSecureHash };
