import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AlertCircle, CheckCircle2, X } from 'lucide-react-native';
import { Account } from '../../services/database';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import {
  computeProjectedAccountBalance,
  formatEditableAmount,
  sanitizeCappedAmountInput,
  validateSettlementAmount,
} from '../../utils/debtUtils';
import { AmountSlider } from '../shared/AmountSlider';
import { AccountSelector } from '../AccountSelector';

export interface RepaymentSubmitPayload {
  amount: number;
  accountId: number | null;
  note: string;
  paymentType: 'principal' | 'interest' | 'both';
  paymentDate: string;
}

export interface RepaymentModalProps {
  visible: boolean;
  debtName: string;
  remainingAmount: number;
  isReceivable: boolean;
  accounts: Account[];
  accentColor?: string;
  showAdvancedFields?: boolean;
  onSubmit: (payload: RepaymentSubmitPayload) => Promise<void>;
  onClose: () => void;
}

/**
 * RepaymentModal
 * Enterprise repayment / received-back sheet featuring:
 *  - Strict upper-limit guard blocking inputs above remaining balance
 *  - Interactive drag bar (AmountSlider) synced two-way with numeric input
 *  - Remaining vs post-payment live preview & auto-completion indicator
 *  - Account selector with balance impact preview
 */
export const RepaymentModal: React.FC<RepaymentModalProps> = ({
  visible,
  debtName,
  remainingAmount,
  isReceivable,
  accounts,
  accentColor,
  showAdvancedFields = false,
  onSubmit,
  onClose,
}) => {
  const { colors, radius } = useTheme();
  const safeRemaining = Math.max(0, Math.round(remainingAmount * 100) / 100);
  const effectiveAccent =
    accentColor || (isReceivable ? colors.success[600] : colors.primary[600]);

  const realAccounts = accounts.filter(
    (a) => a.type !== 'meta_categories' && !(a as any).is_system
  );

  const [amountText, setAmountText] = useState('');
  const [overLimitMsg, setOverLimitMsg] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(
    realAccounts[0]?.id ?? null
  );
  const [note, setNote] = useState('');
  const [paymentType, setPaymentType] = useState<'principal' | 'interest' | 'both'>('principal');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setAmountText('');
      setOverLimitMsg(null);
      setSelectedAccountId(realAccounts[0]?.id ?? null);
      setNote('');
      setPaymentType('principal');
      setPaymentDate(new Date().toISOString().split('T')[0]);
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const numericAmount = parseFloat(amountText) || 0;
  const validation = validateSettlementAmount(numericAmount, safeRemaining);

  const handleTextChange = (raw: string) => {
    const res = sanitizeCappedAmountInput(raw, safeRemaining, amountText);
    setAmountText(res.text);
    if (res.exceeded) {
      setOverLimitMsg(`Maximum allowed is ${formatCurrency(safeRemaining)} (remaining balance)`);
    } else {
      setOverLimitMsg(null);
    }
  };

  const handleSliderChange = (nextVal: number) => {
    setOverLimitMsg(null);
    setAmountText(nextVal <= 0 ? '' : formatEditableAmount(nextVal));
  };

  const selectedAccount = realAccounts.find((a) => a.id === selectedAccountId) || null;
  const projectedBalance =
    selectedAccount && validation.valid
      ? computeProjectedAccountBalance(
          selectedAccount.balance,
          validation.cappedAmount,
          isReceivable,
          'reduce'
        )
      : null;

  const handleConfirm = async () => {
    if (submitting) return;
    if (!validation.valid) {
      if (validation.reason === 'EXCEEDS_REMAINING') {
        setOverLimitMsg(`Cannot exceed remaining balance of ${formatCurrency(safeRemaining)}`);
        return;
      }
      Alert.alert(
        'Enter Amount',
        `Please enter or drag an amount up to ${formatCurrency(safeRemaining)}.`
      );
      return;
    }

    try {
      setSubmitting(true);
      await onSubmit({
        amount: validation.cappedAmount,
        accountId: selectedAccountId,
        note: note.trim(),
        paymentType,
        paymentDate,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={submitting ? undefined : onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.white, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.gray[200] }]} />

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.overline, { color: effectiveAccent }]}>
                {isReceivable ? 'RECEIVE PAYMENT' : 'RECORD REPAYMENT'}
              </Text>
              <Text style={[styles.title, { color: colors.gray[900] }]} numberOfLines={1}>
                {debtName}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              disabled={submitting}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: colors.gray[100], borderRadius: radius.full },
                pressed && styles.pressed,
              ]}
            >
              <X size={18} color={colors.gray[700]} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 16 }}
          >
            {/* Remaining vs New Balance Strip */}
            <View
              style={[
                styles.strip,
                {
                  backgroundColor: colors.gray[50],
                  borderColor: colors.gray[200],
                  borderRadius: radius.lg,
                },
              ]}
            >
              <View>
                <Text style={[styles.stripCap, { color: colors.gray[500] }]}>REMAINING NOW</Text>
                <Text style={[styles.stripVal, { color: colors.gray[900] }]}>
                  {formatCurrency(safeRemaining)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.stripCap, { color: colors.gray[500] }]}>AFTER PAYMENT</Text>
                <Text
                  style={[
                    styles.stripVal,
                    {
                      color: validation.isFullSettlement
                        ? colors.success[600]
                        : effectiveAccent,
                    },
                  ]}
                >
                  {validation.valid
                    ? validation.isFullSettlement
                      ? '₹0 · Completed ✓'
                      : formatCurrency(validation.newRemaining)
                    : formatCurrency(safeRemaining)}
                </Text>
              </View>
            </View>

            {/* Capped Numeric Input */}
            <Text style={[styles.label, { color: colors.gray[700] }]}>
              {isReceivable ? 'Amount Received Back *' : 'Amount Paid Back *'}
            </Text>
            <View
              style={[
                styles.amountBox,
                {
                  backgroundColor: colors.gray[50],
                  borderColor: overLimitMsg ? colors.danger[500] : colors.gray[200],
                  borderRadius: radius.lg,
                },
              ]}
            >
              <Text style={[styles.currencySign, { color: colors.gray[500] }]}>₹</Text>
              <TextInput
                style={[styles.amountInput, { color: colors.gray[900] }]}
                placeholder="0"
                placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad"
                value={amountText}
                onChangeText={handleTextChange}
              />
              {safeRemaining > 0 && (
                <Pressable
                  onPress={() => handleSliderChange(safeRemaining)}
                  style={({ pressed }) => [
                    styles.maxBadge,
                    { backgroundColor: `${effectiveAccent}18`, borderRadius: radius.md },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.maxBadgeText, { color: effectiveAccent }]}>
                    MAX {formatCurrency(safeRemaining)}
                  </Text>
                </Pressable>
              )}
            </View>

            {overLimitMsg && (
              <View style={[styles.warnRow, { backgroundColor: `${colors.danger[500]}14`, borderRadius: radius.md }]}>
                <AlertCircle size={14} color={colors.danger[600]} />
                <Text style={[styles.warnText, { color: colors.danger[600] }]}>
                  {overLimitMsg}
                </Text>
              </View>
            )}

            {/* Drag Bar Slider */}
            <AmountSlider
              value={numericAmount}
              maxAmount={safeRemaining}
              onChange={handleSliderChange}
              accentColor={effectiveAccent}
              label={
                isReceivable
                  ? 'Drag bar to set amount received back'
                  : 'Drag bar to set repayment amount'
              }
            />

            {showAdvancedFields && (
              <>
                <Text style={[styles.label, { color: colors.gray[700] }]}>Applied Towards</Text>
                <View style={styles.typeRow}>
                  {(['principal', 'interest', 'both'] as const).map((t) => {
                    const active = paymentType === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => setPaymentType(t)}
                        style={({ pressed }) => [
                          styles.typePill,
                          {
                            backgroundColor: active ? `${effectiveAccent}18` : colors.gray[50],
                            borderColor: active ? effectiveAccent : colors.gray[200],
                            borderRadius: radius.md,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.typeText,
                            { color: active ? effectiveAccent : colors.gray[600] },
                          ]}
                        >
                          {t.charAt(0).toUpperCase() + t.slice(1)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.label, { color: colors.gray[700] }]}>Payment Date</Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.gray[50],
                      borderColor: colors.gray[200],
                      color: colors.gray[900],
                      borderRadius: radius.lg,
                    },
                  ]}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.gray[400]}
                  value={paymentDate}
                  onChangeText={setPaymentDate}
                />
              </>
            )}

            {/* Account Picker */}
            <Text style={[styles.label, { color: colors.gray[700] }]}>
              {isReceivable ? 'Credit To Account' : 'Pay From Account'}
            </Text>
            <AccountSelector
              accounts={realAccounts}
              selectedAccountId={selectedAccountId}
              onSelect={setSelectedAccountId}
              includeNoAccount
            />

            {selectedAccount && validation.valid && projectedBalance !== null ? (
              <Text style={[styles.previewText, { color: colors.gray[600] }]}>
                {selectedAccount.name}: {formatCurrency(selectedAccount.balance)} →{' '}
                {formatCurrency(projectedBalance)} ({isReceivable ? '+' : '-'}
                {formatCurrency(validation.cappedAmount)})
              </Text>
            ) : selectedAccountId === null ? (
              <Text style={[styles.previewText, { color: colors.gray[500] }]}>
                No bank account balance will be modified
              </Text>
            ) : null}

            <Text style={[styles.label, { color: colors.gray[700], marginTop: 12 }]}>
              Note (Optional)
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.gray[50],
                  borderColor: colors.gray[200],
                  color: colors.gray[900],
                  borderRadius: radius.lg,
                },
              ]}
              placeholder="e.g. Partial transfer via UPI"
              placeholderTextColor={colors.gray[400]}
              value={note}
              onChangeText={setNote}
            />
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              disabled={submitting}
              style={({ pressed }) => [
                styles.cancelBtn,
                { backgroundColor: colors.gray[100], borderRadius: radius.lg },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.cancelText, { color: colors.gray[700] }]}>Cancel</Text>
            </Pressable>

            <Pressable
              onPress={handleConfirm}
              disabled={submitting || !validation.valid}
              style={({ pressed }) => [
                styles.confirmBtn,
                {
                  backgroundColor: !validation.valid
                    ? colors.gray[300]
                    : validation.isFullSettlement
                      ? colors.success[600]
                      : effectiveAccent,
                  borderRadius: radius.lg,
                },
                pressed && validation.valid && styles.pressed,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  {validation.isFullSettlement && <CheckCircle2 size={17} color="#FFFFFF" />}
                  <Text style={styles.confirmText}>
                    {!validation.valid
                      ? isReceivable
                        ? 'Receive Payment'
                        : 'Record Payment'
                      : validation.isFullSettlement
                        ? `${isReceivable ? 'Receive' : 'Pay'} ${formatCurrency(
                            validation.cappedAmount
                          )} & Complete`
                        : `${isReceivable ? 'Receive' : 'Pay'} ${formatCurrency(
                            validation.cappedAmount
                          )}`}
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  sheet: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
    maxHeight: '92%',
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  overline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7, marginBottom: 2 },
  title: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 8 },
  strip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  stripCap: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5, marginBottom: 2 },
  stripVal: { fontSize: 16, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    paddingHorizontal: 14,
    height: 56,
    marginBottom: 8,
  },
  currencySign: { fontSize: 22, fontWeight: '700', marginRight: 6 },
  amountInput: { flex: 1, fontSize: 24, fontWeight: '800' },
  maxBadge: { paddingHorizontal: 10, paddingVertical: 6 },
  maxBadgeText: { fontSize: 11, fontWeight: '700' },
  warnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  warnText: { fontSize: 12, fontWeight: '600', flex: 1 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  typePill: { flex: 1, paddingVertical: 10, alignItems: 'center', borderWidth: 1 },
  typeText: { fontSize: 13, fontWeight: '700' },
  input: { borderWidth: 1, padding: 12, fontSize: 14, marginBottom: 14 },
  previewText: { fontSize: 12, fontWeight: '600', marginTop: 8 },
  footer: { flexDirection: 'row', gap: 10, paddingTop: 10 },
  cancelBtn: {
    paddingVertical: 15,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '700' },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 15,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
});
