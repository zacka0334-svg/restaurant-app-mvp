const mongoose = require('mongoose');
const toJSON = require('../utils/toJSON');

// A successful wallet payment (EasyPaisa / JazzCash, test or sandbox mode).
// Pay first, then order: placeOrder looks the payment up here by its
// transaction id. It is saved in MongoDB (not in server memory) because on
// Netlify every request can run on a different server copy, so the order
// request might not see a payment that is only in another copy's memory.
const paymentSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // who paid
    method: { type: String, enum: ['easypaisa', 'jazzcash'], required: true },
    name: { type: String, required: true }, // "EasyPaisa" / "JazzCash"
    amount: { type: Number, required: true }, // amount sent to the wallet
    billTotal: { type: Number, required: true }, // order total this payment is for
    mode: { type: String, enum: ['test', 'sandbox'], required: true },
    used: { type: Boolean, default: false }, // one payment = one order
  },
  { timestamps: true, toJSON }
);

module.exports = mongoose.model('Payment', paymentSchema);
