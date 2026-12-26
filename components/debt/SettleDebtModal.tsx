import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { ArrowRight, CheckCircle2, Sparkles, Wallet, X } from 'lucide-react-native';
import { Account } from '../../services/database';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { computeProjectedAccountBalance } from '../../utils/debtUtils';

export interface SettleDebtModalProps {
  visible: boolean;
  debtName: string;
  remainingAmount: number;
  isReceivable: boolean;
  accounts: Account[];
  onConfirm: (accountId: number | null, note: string) => Promise<void>;
  onClose: () => void;
}

/**
 * SettleDebtModal
 * Enterprise-style 1-step full settlement bottom sheet: chooses destination/source
 * account, previews updated balance, logs ledger transaction, and marks debt complete.
 */
export const SettleDebtModal: React.FC<SettleDebtModalProps> = ({
  visible,
  debtName,
  remainingAmount,
  isReceivable,
  accounts,
  onConfirm,
  onClose,
}) => {
  const { colors, radius } = useTheme();
  const realAccounts = accounts.filter(
    (a) => a.type !== 'meta_categories' && !(a as any).is_system
  );

  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(
    realAccounts[0]?.id ?? null
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setSelectedAccountId(realAccounts[0]?.id ?? null);
      setNote('');
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const safeRemaining = Math.max(0, Math.round(remainingAmount * 100) / 100);
  const selectedAccount = realAccounts.find((a) => a.id === selectedAccountId) || null;
  const projectedBalance =
    selectedAccount && safeRemaining > 0
      ? computeProjectedAccountBalance(
          selectedAccount.balance,
          safeRemaining,
          isReceivable,
          'reduce'
        )
      : null;

  const handleConfirm = async () => {
    if (submitting) return;
    try {
      setSubmitting(true);
      await onConfirm(selectedAccountId, note.trim() || 'Settled in full');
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
              <View style={styles.badgeRow}>
                <View style={[styles.pill, { backgroundColor: `${colors.success[500]}1A`, borderRadius: radius.full }]}>
                  <CheckCircle2 size={13} color={colors.success[600]} />
                  <Text style={[styles.pillText, { color: colors.success[600] }]}>
                    Full Settlement
                  </Text>
                </View>
              </View>
              <Text style={[styles.title, { color: colors.gray[900] }]}>
                Settle {debtName}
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

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
            {/* Summary Comparison Card */}
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: `${colors.success[500]}10`,
                  borderColor: `${colors.success[500]}30`,
                  borderRadius: radius.lg,
                },
              ]}
            >
              <View style={styles.summaryCol}>
                <Text style={[styles.summaryCap, { color: colors.gray[500] }]}>
                  {isReceivable ? 'AMOUNT RECEIVED' : 'AMOUNT PAID'}
                </Text>
                <Text style={[styles.summaryBigVal, { color: colors.success[600] }]}>
                  {formatCurrency(safeRemaining)}
                </Text>
              </View>

              <ArrowRight size={20} color={colors.gray[400]} />

              <View style={[styles.summaryCol, { alignItems: 'flex-end' }]}>
                <Text style={[styles.summaryCap, { color: colors.gray[500] }]}>DEBT STATUS</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Sparkles size={15} color={colors.success[600]} />
                  <Text style={[styles.summaryStatus, { color: colors.success[600] }]}>
                    Completed ({formatCurrency(0)})
                  </Text>
                </View>
              </View>
            </View>

            {/* Step 1: Account Picker */}
            <Text style={[styles.sectionLabel, { color: colors.gray[700] }]}>
              {isReceivable
                ? 'Choose account to add money into'
                : 'Choose account to pay debt from'}
            </Text>

            <View style={{ gap: 8, marginBottom: 16 }}>
              {realAccounts.map((acc) => {
                const selected = selectedAccountId === acc.id;
                const nextBal = computeProjectedAccountBalance(
                  acc.balance,
                  safeRemaining,
                  isReceivable,
                  'reduce'
                );
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setSelectedAccountId(acc.id)}
                    style={({ pressed }) => [
                      styles.accountRow,
                      {
                        backgroundColor: selected ? `${colors.primary[500]}10` : colors.gray[50],
                        borderColor: selected ? colors.primary[600] : colors.gray[200],
                        borderRadius: radius.lg,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.walletIcon,
                        {
                          backgroundColor: selected ? colors.primary[600] : colors.white,
                          borderRadius: radius.md,
                        },
                      ]}
                    >
                      <Wallet size={17} color={selected ? '#FFFFFF' : colors.primary[600]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.accName, { color: colors.gray[900] }]}>{acc.name}</Text>
                      <Text style={[styles.accBal, { color: colors.gray[500] }]}>
                        Current: {formatCurrency(acc.balance)}
                        {safeRemaining > 0
                          ? `  →  New: ${formatCurrency(nextBal)}`
                          : ''}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        { borderColor: selected ? colors.primary[600] : colors.gray[300] },
                      ]}
                    >
                      {selected && (
                        <View style={[styles.radioInner, { backgroundColor: colors.primary[600] }]} />
                      )}
                    </View>
                  </Pressable>
                );
              })}

              {/* Cash / External option */}
              <Pressable
                onPress={() => setSelectedAccountId(null)}
                style={({ pressed }) => [
                  styles.accountRow,
                  {
                    backgroundColor: selectedAccountId === null ? colors.gray[100] : colors.white,
                    borderColor: selectedAccountId === null ? colors.gray[500] : colors.gray[200],
                    borderRadius: radius.lg,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.accName, { color: colors.gray[700] }]}>
                    No Account Update (Ledger Only)
                  </Text>
                  <Text style={[styles.accBal, { color: colors.gray[500] }]}>
                    Marks debt completed without modifying bank balances
                  </Text>
                </View>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: selectedAccountId === null ? colors.gray[700] : colors.gray[300] },
                  ]}
                >
                  {selectedAccountId === null && (
                    <View style={[styles.radioInner, { backgroundColor: colors.gray[700] }]} />
                  )}
                </View>
              </Pressable>
            </View>

            {selectedAccount && projectedBalance !== null && (
              <View
                style={[
                  styles.impactBanner,
                  { backgroundColor: colors.gray[50], borderRadius: radius.md },
                ]}
              >
                <Text style={[styles.impactText, { color: colors.gray[600] }]}>
                  {isReceivable ? '+' : '-'}
                  {formatCurrency(safeRemaining)} will be{' '}
                  {isReceivable ? 'credited to' : 'deducted from'} {selectedAccount.name} (New
                  balance: {formatCurrency(projectedBalance)})
                </Text>
              </View>
            )}

            <Text style={[styles.sectionLabel, { color: colors.gray[700] }]}>
              Settlement Note (Optional)
            </Text>
            <TextInput
              style={[
                styles.noteInput,
                {
                  backgroundColor: colors.gray[50],
                  borderColor: colors.gray[200],
                  color: colors.gray[900],
                  borderRadius: radius.lg,
                },
              ]}
              placeholder="e.g. UPI transfer, Settled in full"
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
              disabled={submitting}
              style={({ pressed }) => [
                styles.confirmBtn,
                { backgroundColor: colors.success[600], borderRadius: radius.lg },
                pressed && styles.pressed,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <CheckCircle2 size={18} color="#FFFFFF" />
                  <Text style={styles.confirmText}>
                    {safeRemaining > 0
                      ? `Settle ${formatCurrency(safeRemaining)} & Complete`
                      : 'Mark Completed'}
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
    maxHeight: '88%',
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  badgeRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pillText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  closeBtn: { padding: 8 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderWidth: 1,
    marginBottom: 18,
  },
  summaryCol: { flex: 1 },
  summaryCap: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, marginBottom: 3 },
  summaryBigVal: { fontSize: 22, fontWeight: '800' },
  summaryStatus: { fontSize: 13, fontWeight: '700' },
  sectionLabel: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1.5,
    gap: 12,
  },
  walletIcon: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accName: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  accBal: { fontSize: 12 },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  impactBanner: { padding: 10, marginBottom: 16 },
  impactText: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  noteInput: {
    padding: 12,
    borderWidth: 1,
    fontSize: 14,
    marginBottom: 12,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
  },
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
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
});
