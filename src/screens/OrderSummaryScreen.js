import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import Alert from '../utils/alert';
import { api } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { CLEAR_CART } from '../reducers/cartReducer';
import { AppButton, Card, EmptyState, Field, Screen } from '../components/ui';
import DishImage from '../components/DishImage';
import { radius, spacing } from '../theme/colors';
import { SALES_TAX_RATE, SERVICE_CHARGE_RATE, computeTotals, formatPrice } from '../utils/pricing';

// Mobile wallets, paid through OUR server (POST /api/payments/<id>).
// The server says per wallet (GET /api/payments/modes) whether it uses the
// real wallet SANDBOX API or TEST MODE (simulated, no money moves; needs a
// 4-digit test MPIN). Set enabled: false to hide a wallet.
const WALLETS = {
  easypaisa: { name: 'EasyPaisa', enabled: true, placeholder: '03XXXXXXXXX', icon: 'wallet-outline' },
  jazzcash: { name: 'JazzCash', enabled: true, placeholder: '03123456789', icon: 'phone-portrait-outline' },
};

const PAYMENT_OPTIONS = [
  { id: 'cash', title: 'Cash', subtitle: 'Pay at the restaurant', icon: 'cash-outline' },
  ...Object.entries(WALLETS)
    .filter(([, w]) => w.enabled)
    .map(([id, w]) => ({ id, title: w.name, subtitle: 'Mobile wallet', icon: w.icon })),
];

// Pakistani mobile number: 03 + 9 digits, e.g. 03001234567
const MOBILE_NUMBER_PATTERN = /^03\d{9}$/;
const PIN_PATTERN = /^\d{4}$/;

// Checkout steps shown at the top of the screen
const STEPS = ['Cart', 'Payment', 'Confirm'];

export default function OrderSummaryScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { state: cart, dispatch } = useCart();
  const [isPlacing, setIsPlacing] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [walletNumber, setWalletNumber] = useState('');
  const [walletError, setWalletError] = useState('');
  const [walletPin, setWalletPin] = useState('');
  const [pinError, setPinError] = useState('');
  // { easypaisa: 'test' | 'sandbox', jazzcash: ... } from the server
  const [walletModes, setWalletModes] = useState({});
  const [isPaying, setIsPaying] = useState(false);
  // { key, method, mode, transactionId, orderId, amount } after the wallet says the payment succeeded
  const [paidPayment, setPaidPayment] = useState(null);

  const { orderType = 'Takeaway', tableId = null, tableNumber = null, pickupTime = null } = route.params || {};

  // Q8: totals recomputed only when the cart items or the discount change.
  // Typing in another screen, toggling the theme, etc. will not redo the maths.
  const totals = useMemo(
    () => computeTotals(cart.items, cart.discountPercent),
    [cart.items, cart.discountPercent]
  );

  // If the cart changes after paying, the payment no longer matches this
  // order, so the user has to pay again before placing it.
  const paymentKey = JSON.stringify({
    items: cart.items.map(({ id, quantity }) => ({ id, quantity })),
    promoCode: cart.promoCode,
    total: totals.grandTotal,
  });
  const wallet = WALLETS[paymentMethod] || null;
  // Test mode unless the server says this wallet uses the real sandbox.
  const isTestMode = walletModes[paymentMethod] !== 'sandbox';
  const isPaid = !!wallet && paidPayment?.key === paymentKey && paidPayment?.method === paymentMethod;
  const readyToOrder = paymentMethod === 'cash' || isPaid;

  useEffect(() => {
    api('/payments/modes')
      .then(setWalletModes)
      .catch(() => setWalletModes({}));
  }, []);

  const selectPaymentMethod = (method) => {
    setPaymentMethod(method);
    setWalletError('');
    setPinError('');
  };

  // Sends the payment to our server (sandbox API or test mode).
  // The server works out the amount itself from the cart items.
  const payWithWallet = async () => {
    const numberOk = MOBILE_NUMBER_PATTERN.test(walletNumber);
    const pinOk = !isTestMode || PIN_PATTERN.test(walletPin);
    setWalletError(numberOk ? '' : 'Enter an 11-digit mobile number, e.g. 03001234567');
    setPinError(pinOk ? '' : 'Enter a 4-digit test MPIN');
    if (!numberOk || !pinOk) return;
    setIsPaying(true);
    const key = paymentKey;
    const method = paymentMethod;
    try {
      const result = await api(`/payments/${method}`, {
        method: 'POST',
        body: {
          items: cart.items.map((i) => ({ id: i.id, quantity: i.quantity })),
          promoCode: cart.promoCode,
          mobileAccountNo: walletNumber,
          ...(isTestMode ? { pin: walletPin } : {}),
        },
      });
      setPaidPayment({
        key,
        method,
        mode: result.mode,
        transactionId: result.transactionId,
        orderId: result.orderId,
        amount: result.amount,
      });
      setWalletPin(''); // never keep the PIN around
    } catch (err) {
      setWalletError(err.message);
    } finally {
      setIsPaying(false);
    }
  };

  // A2: POST /api/orders. We only send WHAT was ordered (ids, quantities,
  // notes). The server looks up the real prices and works out the total
  // itself; the totals shown here are just a preview.
  const onPlaceOrder = async () => {
    setIsPlacing(true);
    try {
      const order = await api('/orders', {
        method: 'POST',
        body: {
          items: cart.items.map((i) => ({ id: i.id, quantity: i.quantity, note: i.note })),
          type: orderType,
          tableId,
          pickupTime,
          promoCode: cart.promoCode,
          // Pay first, then order: the server checks this payment before saving.
          payment: isPaid
            ? { method: paymentMethod, transactionId: paidPayment.transactionId }
            : { method: 'cash' },
        },
      });
      dispatch({ type: CLEAR_CART });
      // Replace the summary so "back" from tracking returns to the (empty) cart.
      navigation.replace('OrderTracking', { orderId: order.id, justPlaced: true });
    } catch (err) {
      Alert.alert('Could not place order', err.message);
    } finally {
      setIsPlacing(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <EmptyState emoji="🧾" title="Nothing to summarise" message="Your cart is empty." />
      </Screen>
    );
  }

  const currentStep = readyToOrder ? 2 : 1;
  const itemCount = cart.items.reduce((sum, i) => sum + i.quantity, 0);

  const Row = ({ label, value, bold, color }) => (
    <View style={styles.row}>
      <Text style={{ color: color || (bold ? colors.text : colors.textMuted), fontWeight: bold ? '800' : '500', fontSize: bold ? 16 : 14 }}>{label}</Text>
      <Text style={{ color: color || colors.text, fontWeight: bold ? '900' : '600', fontSize: bold ? 17 : 14 }}>{value}</Text>
    </View>
  );

  const Heading = ({ icon, children }) => (
    <View style={styles.heading}>
      <Ionicons name={icon} size={16} color={colors.primary} />
      <Text style={[styles.headingText, { color: colors.text }]}>{children}</Text>
    </View>
  );

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130 }}>
        {/* Checkout steps */}
        <View style={styles.steps}>
          {STEPS.map((label, index) => {
            const done = index < currentStep;
            const active = index === currentStep;
            return (
              <React.Fragment key={label}>
                {index > 0 ? (
                  <View style={[styles.stepLine, { backgroundColor: index <= currentStep ? colors.primary : colors.border }]} />
                ) : null}
                <View style={styles.step}>
                  <View
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor: done || active ? colors.primary : colors.surface,
                        borderColor: done || active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    {done ? (
                      <Ionicons name="checkmark" size={14} color={colors.primaryText} />
                    ) : (
                      <Text style={{ color: active ? colors.primaryText : colors.textMuted, fontWeight: '800', fontSize: 12 }}>{index + 1}</Text>
                    )}
                  </View>
                  <Text style={{ color: active ? colors.text : colors.textMuted, fontSize: 12, fontWeight: active ? '800' : '600' }}>{label}</Text>
                </View>
              </React.Fragment>
            );
          })}
        </View>

        {/* Order type */}
        <View style={[styles.typeBanner, { backgroundColor: colors.hero }]}>
          <View style={[styles.typeIcon, { backgroundColor: colors.primary }]}>
            <Ionicons name={orderType === 'Dine-in' ? 'restaurant' : 'bag-handle'} size={20} color={colors.primaryText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.heroText, fontWeight: '900', fontSize: 16 }}>{orderType}</Text>
            <Text style={{ color: colors.heroText, opacity: 0.75, fontSize: 12 }}>
              {orderType === 'Dine-in' ? `Table ${tableNumber ?? '-'}` : `Pickup at ${pickupTime}`} · {itemCount} item{itemCount === 1 ? '' : 's'}
            </Text>
          </View>
        </View>

        {/* Items */}
        <Heading icon="fast-food-outline">Your order</Heading>
        <Card>
          {cart.items.map((i, index) => (
            <View key={i.id} style={[styles.itemLine, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <DishImage item={i} width={48} height={48} rounded={radius.sm} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>{i.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {i.quantity} × {formatPrice(i.price)}{i.note ? ` · “${i.note}”` : ''}
                </Text>
              </View>
              <Text style={{ color: colors.text, fontWeight: '800' }}>{formatPrice(i.price * i.quantity)}</Text>
            </View>
          ))}
        </Card>

        {/* Payment */}
        <Heading icon="card-outline">Payment method</Heading>
        <View style={styles.methods}>
          {PAYMENT_OPTIONS.map((option) => {
            const selected = paymentMethod === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => selectPaymentMethod(option.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[
                  styles.method,
                  {
                    backgroundColor: selected ? `${colors.primary}14` : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                {selected ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} style={styles.methodCheck} />
                ) : null}
                <View style={[styles.methodIcon, { backgroundColor: selected ? colors.primary : colors.surfaceAlt }]}>
                  <Ionicons name={option.icon} size={20} color={selected ? colors.primaryText : colors.text} />
                </View>
                <Text style={{ color: colors.text, fontWeight: '800', marginTop: 6 }}>{option.title}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, textAlign: 'center' }}>{option.subtitle}</Text>
              </Pressable>
            );
          })}
        </View>

        {paymentMethod === 'cash' ? (
          <Card style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 12, flex: 1 }}>
              Pay {formatPrice(totals.grandTotal)} in cash when you collect or receive your order.
            </Text>
          </Card>
        ) : null}

        {wallet && !isPaid ? (
          <Card style={{ marginTop: spacing.sm }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{wallet.name} details</Text>
            {isTestMode ? (
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2, marginBottom: spacing.sm }}>
                Test mode · no real money · any 4-digit MPIN works (never use your real PIN)
              </Text>
            ) : (
              <View style={{ height: spacing.sm }} />
            )}
            <Field
              label={`${wallet.name} mobile number`}
              placeholder={wallet.placeholder}
              keyboardType="phone-pad"
              maxLength={11}
              value={walletNumber}
              onChangeText={(text) => {
                setWalletNumber(text.replace(/\D/g, ''));
                setWalletError('');
              }}
              error={walletError}
            />
            {isTestMode ? (
              <Field
                label="MPIN (test)"
                placeholder="••••"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                value={walletPin}
                onChangeText={(text) => {
                  setWalletPin(text.replace(/\D/g, ''));
                  setPinError('');
                }}
                error={pinError}
                style={{ marginBottom: 0 }}
              />
            ) : null}
            {isPaying ? (
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.sm }}>
                Waiting for {wallet.name} to confirm the payment…
              </Text>
            ) : null}
          </Card>
        ) : null}

        {isPaid ? (
          <Card style={[styles.paidCard, { borderColor: colors.success }]}>
            <View style={[styles.paidIcon, { backgroundColor: colors.success }]}>
              <Ionicons name="checkmark" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.success, fontWeight: '900', fontSize: 15 }}>{wallet.name} payment successful</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                Transaction ID: {paidPayment.transactionId || '-'}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                Amount: {formatPrice(paidPayment.amount)}
                {paidPayment.mode === 'test' ? ' · Test mode: no real money was charged' : ` · ${wallet.name} sandbox`}
              </Text>
            </View>
          </Card>
        ) : null}

        {/* Bill */}
        <Heading icon="receipt-outline">Bill details</Heading>
        <Card>
          <Row label="Subtotal" value={formatPrice(totals.subtotal)} />
          {totals.discount > 0 ? (
            <Row label={`Promo ${cart.promoCode} (−${cart.discountPercent}%)`} value={`− ${formatPrice(totals.discount)}`} color={colors.success} />
          ) : null}
          <Row label={`Service charge (${SERVICE_CHARGE_RATE * 100}%)`} value={formatPrice(totals.serviceCharge)} />
          <Row label={`Sales tax (${SALES_TAX_RATE * 100}%)`} value={formatPrice(totals.salesTax)} />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <Row label="To pay" value={formatPrice(totals.grandTotal)} bold />
        </Card>
      </ScrollView>

      {/* Sticky checkout bar: total + the next action */}
      <View style={[styles.bottomBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>Total</Text>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 20 }}>{formatPrice(totals.grandTotal)}</Text>
          <Text style={{ color: isPaid ? colors.success : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
            {paymentMethod === 'cash' ? 'Cash at restaurant' : isPaid ? `Paid · ${wallet.name}` : `Not paid yet · ${wallet.name}`}
          </Text>
        </View>
        {readyToOrder ? (
          <AppButton title="Place order" onPress={onPlaceOrder} loading={isPlacing} style={styles.bottomButton} />
        ) : (
          <AppButton title={`Pay with ${wallet.name}`} onPress={payWithWallet} loading={isPaying} style={styles.bottomButton} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg, paddingHorizontal: spacing.sm },
  step: { alignItems: 'center', gap: 4, width: 64 },
  stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, height: 2, marginBottom: 18 },
  typeBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg },
  typeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.lg, marginBottom: spacing.sm },
  headingText: { fontSize: 16, fontWeight: '900' },
  itemLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 8 },
  methods: { flexDirection: 'row', gap: spacing.sm },
  method: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: 6, borderWidth: 1.5, borderRadius: radius.lg },
  methodIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  methodCheck: { position: 'absolute', top: 6, right: 6 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm },
  paidCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm, borderWidth: 1.5 },
  paidIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  divider: { height: 1, marginVertical: 8 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
  },
  bottomButton: { minWidth: 170 },
});
