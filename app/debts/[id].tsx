import React, { useCallback, useEffect, useState } from 'react';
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
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Check, CheckCircle2, TrendingDown, TrendingUp } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import {
  Account,
  Debt,
  DebtHistory,
  getAccounts,
  getDebtById,
  getDebtHistory,
  settleDebtCompletely,
  updateDebtAmount,
} from '../../services/database';
import { useApp } from '../../context/AppContext';
import { formatCurrency } from '../../utils/currency';
import { computeProjectedAccountBalance } from '../../utils/debtUtils';
import { format } from 'date-fns';
import { SettleDebtModal } from '../../components/debt/SettleDebtModal';
import { RepaymentModal, RepaymentSubmitPayload } from '../../components/debt/RepaymentModal';
import { Snackbar } from '../../components/Snackbar';

export default function DebtDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [debt, setDebt] = useState<Debt | null>(null);
  const [history, setHistory] = useState<DebtHistory[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  // Settle Completely Sheet
  const [settleModalVisible, setSettleModalVisible] = useState(false);

  // Partial / Full Repayment (or Received Back) Sheet with Drag Bar + Cap
  const [repayModalVisible, setRepayModalVisible] = useState(false);

  // Borrow More / Lend More (increase) Modal
  const [increaseModalVisible, setIncreaseModalVisible] = useState(false);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | null | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = React.useRef(false);

  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [d, h, accs] = await Promise.all([
        getDebtById(Number(id)),
        getDebtHistory(Number(id)),
        getAccounts(),
      ]);
      setDebt(d);
      setHistory(h);
      setAccounts(accs.filter((a) => a.type !== 'meta_categories' && !(a as any).is_system));
      setSelectedAccountId(undefined);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData, id]);

  const handleSettleCompletely = async (accountId: number | null, note: string) => {
    if (!debt) return;
    try {
      const settled = await settleDebtCompletely(debt.id, accountId, note);
      setSettleModalVisible(false);
      await Promise.all([fetchData(), refreshData()]);
      const acc = accounts.find((a) => a.id === accountId);
      setSnackMsg(
        acc
          ? `Settled! ${formatCurrency(settled)} ${
              debt.type === 'receivable' ? 'added to' : 'paid from'
            } ${acc.name}`
          : 'Debt marked completed!'
      );
    } catch (e: any) {
      Alert.alert(
        'Cannot Settle',
        e?.message === 'ALREADY_SETTLED' ? 'This debt is already settled.' : 'Failed to settle debt.'
      );
    }
  };

  const handleRepaymentSubmit = async (payload: RepaymentSubmitPayload) => {
    if (!debt) return;
    try {
      const defaultNote =
        debt.type === 'debt' ? 'Repayment' : 'Received back';
      await updateDebtAmount(
        debt.id,
        payload.amount,
        'reduce',
        payload.note || defaultNote,
        payload.accountId
      );
      setRepayModalVisible(false);
      await Promise.all([fetchData(), refreshData()]);
      const remainingAfter = Math.max(0, debt.amount - payload.amount);
      setSnackMsg(
        remainingAfter <= 0.01
          ? 'Settled in full and marked completed!'
          : `${debt.type === 'receivable' ? 'Received' : 'Paid'} ${formatCurrency(
              payload.amount
            )}`
      );
    } catch (e: any) {
      if (e?.message === 'EXCEEDS_REMAINING_AMOUNT') {
        Alert.alert(
          'Amount Too High',
          `Cannot exceed remaining balance of ${formatCurrency(debt.amount)}.`
        );
      } else if (e?.message === 'ALREADY_SETTLED') {
        Alert.alert('Already Settled', 'This debt already has a ₹0 balance.');
      } else {
        Alert.alert('Error', 'Update failed. Please try again.');
      }
    }
  };

  const handleIncrease = async () => {
    if (isSubmittingRef.current || !debt) return;
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }
    if (selectedAccountId === undefined) {
      Alert.alert('Error', 'Please select an account or choose "No Account"');
      return;
    }

    try {
      setIsSubmitting(true);
      isSubmittingRef.current = true;
      await updateDebtAmount(
        debt.id,
        parseFloat(amount),
        'increase',
        notes,
        selectedAccountId
      );
      setIncreaseModalVisible(false);
      setAmount('');
      setNotes('');
      await Promise.all([fetchData(), refreshData()]);
      setSnackMsg('Balance updated');
    } catch (_e) {
      Alert.alert('Error', 'Update failed. Please try again.');
    } finally {
      setIsSubmitting(false);
      isSubmittingRef.current = false;
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.white }]}>
        <ActivityIndicator size="large" color={colors.primary[600]} />
      </View>
    );
  }
  if (!debt) {
    return (
      <View style={[styles.center, { backgroundColor: colors.white }]}>
        <Text style={{ color: colors.gray[600] }}>Not Found</Text>
      </View>
    );
  }

  const isDebt = debt.type === 'debt';
  const isReceivable = !isDebt;
  const isSettled = (debt.amount ?? 0) <= 0;
  const mainColor = isSettled
    ? colors.success[600]
    : isDebt
      ? colors.danger[500]
      : colors.success[500];
  const bgColor = isSettled
    ? `${colors.success[500]}14`
    : isDebt
      ? `${colors.danger[500]}12`
      : `${colors.success[500]}12`;

  const actionTitle = isDebt ? 'Borrow More' : 'Lend More';
  const increasePreviewText =
    selectedAccountId === null
      ? 'No account will be affected'
      : selectedAccountId !== undefined
        ? (() => {
            const acc = accounts.find((a) => a.id === selectedAccountId);
            if (!acc) return '';
            const amtNum = parseFloat(amount) || 0;
            const nextBal = computeProjectedAccountBalance(acc.balance, amtNum, isReceivable, 'increase');
            return `${acc.name}: ${formatCurrency(acc.balance)} → ${formatCurrency(nextBal)}`;
          })()
        : '';

  return (
    <View style={[styles.container, { backgroundColor: colors.white }]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={[styles.header, { backgroundColor: bgColor }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={24} color={colors.gray[900]} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>{debt.name}</Text>
          <View style={{ width: 24 }} />
        </View>

        {/* Hero Section */}
        <View style={[styles.hero, { backgroundColor: bgColor }]}>
          {isSettled ? (
            <View style={[styles.settledBadge, { backgroundColor: `${colors.success[500]}22`, borderRadius: radius.full }]}>
              <CheckCircle2 size={15} color={colors.success[600]} />
              <Text style={[styles.settledBadgeText, { color: colors.success[600] }]}>
                COMPLETED & SETTLED
              </Text>
            </View>
          ) : (
            <Text style={[styles.heroLabel, { color: mainColor }]}>
              {isDebt ? 'YOU OWE' : 'OWES YOU'}
            </Text>
          )}
          <Text style={[styles.heroAmount, { color: mainColor }]}>
            {formatCurrency(debt.amount)}
          </Text>
          {debt.notes ? (
            <Text style={[styles.heroNotes, { color: colors.gray[600] }]}>{debt.notes}</Text>
          ) : null}
          <Text style={[styles.lastUpdated, { color: colors.gray[500] }]}>
            Updated {format(new Date(debt.last_updated), 'MMM dd, yyyy')}
          </Text>
        </View>

        {/* Primary Enterprise Action Bar */}
        <View style={styles.actionsWrap}>
          {!isSettled && (
            <Pressable
              onPress={() => setSettleModalVisible(true)}
              style={({ pressed }) => [
                styles.settleBtn,
                { backgroundColor: colors.success[600], borderRadius: radius.xl },
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
            >
              <CheckCircle2 size={20} color="#FFFFFF" />
              <Text style={styles.settleBtnText}>
                Settle Completely ({formatCurrency(debt.amount)})
              </Text>
            </Pressable>
          )}

          <View style={styles.actions}>
            {!isSettled && (
              <Pressable
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.white, borderColor: mainColor, borderWidth: 1.5 },
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
                onPress={() => setRepayModalVisible(true)}
              >
                <TrendingDown size={20} color={mainColor} />
                <Text style={[styles.actionLabel, { color: mainColor }]}>
                  {isDebt ? 'Paid Back' : 'Received Back'}
                </Text>
              </Pressable>
            )}

            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                { backgroundColor: isSettled ? colors.primary[600] : mainColor },
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
              onPress={() => {
                setAmount('');
                setNotes('');
                setSelectedAccountId(undefined);
                setIncreaseModalVisible(true);
              }}
            >
              <TrendingUp size={20} color="white" />
              <Text style={[styles.actionLabel, { color: 'white' }]}>
                {isDebt ? 'Borrow More' : isSettled ? 'Lend Again' : 'Lend More'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* History Timeline */}
        <View style={styles.historySection}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>History</Text>
          {history.map((item) => (
            <View key={item.id} style={styles.historyItem}>
              <View style={[styles.timelineLine, { backgroundColor: colors.gray[100] }]} />
              <View
                style={[
                  styles.historyIcon,
                  {
                    backgroundColor:
                      item.action === 'increase' ? colors.gray[200] : `${colors.success[500]}20`,
                  },
                ]}
              >
                {item.action === 'increase' ? (
                  <TrendingUp size={16} color={colors.gray[600]} />
                ) : (
                  <Check size={16} color={colors.success[600]} />
                )}
              </View>
              <View style={styles.historyContent}>
                <View style={styles.historyRow}>
                  <Text style={[styles.historyAction, { color: colors.gray[800] }]}>
                    {item.action === 'increase'
                      ? isDebt
                        ? 'Borrowed'
                        : 'Lent'
                      : isDebt
                        ? 'Repayment'
                        : 'Received'}
                  </Text>
                  <Text
                    style={[
                      styles.historyAmount,
                      {
                        color:
                          item.action === 'increase' ? colors.gray[900] : colors.success[600],
                      },
                    ]}
                  >
                    {item.action === 'increase' ? '+' : '-'}
                    {formatCurrency(item.change_amount)}
                  </Text>
                </View>
                <Text style={[styles.historyDate, { color: colors.gray[500] }]}>
                  {format(new Date(item.date), 'MMM dd, hh:mm a')}
                  {item.notes ? ` • ${item.notes}` : ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Settle Completely Sheet (Choose Account -> Add Money -> Mark Completed) */}
      <SettleDebtModal
        visible={settleModalVisible}
        debtName={debt.name}
        remainingAmount={debt.amount}
        isReceivable={isReceivable}
        accounts={accounts}
        onConfirm={handleSettleCompletely}
        onClose={() => setSettleModalVisible(false)}
      />

      {/* Partial/Full Repayment & Received Back Modal with Drag Bar + Cap */}
      <RepaymentModal
        visible={repayModalVisible}
        debtName={debt.name}
        remainingAmount={debt.amount}
        isReceivable={isReceivable}
        accounts={accounts}
        accentColor={mainColor}
        onSubmit={handleRepaymentSubmit}
        onClose={() => setRepayModalVisible(false)}
      />

      {/* Borrow More / Lend More Modal (Uncapped increase) */}
      <Modal visible={increaseModalVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.white, maxHeight: '90%' }]}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>{actionTitle}</Text>

              <Text style={[styles.label, { color: colors.gray[500] }]}>Select Account</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.accountSelector}>
                <TouchableOpacity
                  style={[
                    styles.accountOption,
                    { borderColor: colors.gray[200], backgroundColor: colors.white },
                    selectedAccountId === null && {
                      backgroundColor: colors.gray[300],
                      borderColor: colors.gray[400],
                    },
                  ]}
                  onPress={() => setSelectedAccountId(null)}
                >
                  <Text
                    style={[
                      styles.accountOptionText,
                      { color: colors.gray[700] },
                      selectedAccountId === null && { color: colors.gray[900] },
                    ]}
                  >
                    No Account
                  </Text>
                </TouchableOpacity>
                {accounts.map((acc) => (
                  <TouchableOpacity
                    key={acc.id}
                    style={[
                      styles.accountOption,
                      { borderColor: colors.gray[200], backgroundColor: colors.white },
                      selectedAccountId === acc.id && {
                        backgroundColor: mainColor,
                        borderColor: mainColor,
                      },
                    ]}
                    onPress={() => setSelectedAccountId(acc.id)}
                  >
                    <Text
                      style={[
                        styles.accountOptionText,
                        { color: colors.gray[700] },
                        selectedAccountId === acc.id && { color: 'white' },
                      ]}
                    >
                      {acc.name} ({formatCurrency(acc.balance)})
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={[styles.label, { color: colors.gray[500] }]}>Amount</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.gray[50],
                    borderColor: colors.gray[200],
                    color: colors.gray[900],
                  },
                ]}
                placeholder="Amount"
                placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
                autoFocus
              />

              <Text style={[styles.label, { color: colors.gray[500] }]}>Note</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.gray[50],
                    borderColor: colors.gray[200],
                    color: colors.gray[900],
                  },
                ]}
                placeholder="Note (Optional)"
                placeholderTextColor={colors.gray[400]}
                value={notes}
                onChangeText={setNotes}
              />

              {amount && increasePreviewText ? (
                <Text style={[styles.previewText, { color: colors.gray[600] }]}>
                  {increasePreviewText}
                </Text>
              ) : null}

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setIncreaseModalVisible(false)}
                  disabled={isSubmitting}
                >
                  <Text style={{ color: colors.gray[700] }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, { backgroundColor: mainColor }]}
                  onPress={handleIncrease}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Confirm</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    padding: 20,
    paddingTop: 60,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  backBtn: { padding: 4 },
  hero: {
    padding: 28,
    alignItems: 'center',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    letterSpacing: 1,
    marginBottom: 8,
  },
  settledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 8,
  },
  settledBadgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  heroAmount: { fontSize: 40, fontFamily: Typography.family.bold, marginBottom: 12 },
  heroNotes: { fontSize: Typography.size.sm, fontFamily: Typography.family.medium, marginBottom: 8 },
  lastUpdated: { fontSize: Typography.size.xs, fontFamily: Typography.family.regular },
  actionsWrap: { padding: 20, gap: 12 },
  settleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 20,
    ...Layout.shadows.sm,
  },
  settleBtnText: { color: '#FFFFFF', fontSize: 15, fontFamily: Typography.family.bold },
  actions: { flexDirection: 'row', gap: 12 },
  actionBtn: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  actionLabel: { fontFamily: Typography.family.bold },
  historySection: { padding: 20, paddingTop: 4 },
  sectionTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, marginBottom: 20 },
  historyItem: { flexDirection: 'row', marginBottom: 24, position: 'relative' },
  timelineLine: { position: 'absolute', left: 16, top: 0, bottom: -24, width: 2, zIndex: -1 },
  historyIcon: {
    width: 34,
    height: 34,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  historyContent: { flex: 1 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  historyAction: { fontFamily: Typography.family.bold },
  historyAmount: { fontFamily: Typography.family.bold },
  historyDate: { fontSize: Typography.size.xs, fontFamily: Typography.family.regular },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  modalContent: { padding: 24, borderRadius: 24 },
  modalTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, marginBottom: 16 },
  input: {
    padding: 16,
    borderRadius: Layout.radius.lg,
    marginBottom: 12,
    fontSize: Typography.size.md,
    fontFamily: Typography.family.medium,
    borderWidth: 1,
  },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16, marginTop: 8 },
  cancelBtn: { padding: 12 },
  confirmBtn: { padding: 12, paddingHorizontal: 24, borderRadius: 12 },
  label: { fontSize: Typography.size.xs, fontFamily: Typography.family.bold, marginBottom: 8, marginTop: 4 },
  accountSelector: { flexDirection: 'row', marginBottom: 16, maxHeight: 50 },
  accountOption: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  accountOptionText: { fontSize: Typography.size.xs, fontFamily: Typography.family.bold },
  previewText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    fontStyle: 'italic',
    marginBottom: 16,
    textAlign: 'right',
  },
});
