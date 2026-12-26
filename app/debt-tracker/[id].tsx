import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  DollarSign,
  Percent,
  Plus,
  RotateCcw,
} from 'lucide-react-native';
import { Colors, Layout, Typography, SemanticColors } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  addDebtRepayment,
  deleteDebtRepayment,
  getDebtRecordById,
  getDebtRepayments,
  reopenDebtRecord,
  settleDebtRecordCompletely,
} from '../../services/debttracker/debtService';
import { Account, getAccounts } from '../../services/database';
import {
  analyzePaymentHistory,
  calculateCurrentBalance,
  DebtCalculation,
  DebtRecord,
  DebtRepayment,
} from '../../services/debttracker/DebtEngine';
import { formatCurrency } from '../../utils/currency';
import { Snackbar } from '../../components/Snackbar';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import { format } from 'date-fns';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';
import { SettleDebtModal } from '../../components/debt/SettleDebtModal';
import { RepaymentModal, RepaymentSubmitPayload } from '../../components/debt/RepaymentModal';

export default function DebtDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const debtId = parseInt(id, 10);
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [debt, setDebt] = useState<DebtRecord | null>(null);
  const [repayments, setRepayments] = useState<DebtRepayment[]>([]);
  const [calculation, setCalculation] = useState<DebtCalculation | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<ReturnType<typeof analyzePaymentHistory> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [addPaymentModalVisible, setAddPaymentModalVisible] = useState(false);
  const [settleModalVisible, setSettleModalVisible] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    actionType: 'delete' | 'edit' | 'approve' | 'pay' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const debtData = await getDebtRecordById(debtId);
      if (!debtData) {
        Alert.alert('Error', 'Debt not found');
        router.back();
        return;
      }

      const [repaymentsData, accountsData] = await Promise.all([
        getDebtRepayments(debtId),
        getAccounts(),
      ]);
      const calculationData = calculateCurrentBalance(debtData, repaymentsData);
      const historyData = analyzePaymentHistory(debtData, repaymentsData);

      setDebt(debtData);
      setRepayments(repaymentsData);
      setCalculation(calculationData);
      setPaymentHistory(historyData);
      setAccounts(accountsData.filter((a) => a.type !== 'meta_categories' && !(a as any).is_system));
    } catch (error) {
      console.error('Failed to fetch debt details:', error);
      Alert.alert('Error', 'Failed to load debt details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [debtId, router]);

  useEffect(() => {
    if (debtId) {
      fetchData();
    }
  }, [debtId, fetchData]);

  const progressPercentage = useMemo(
    () =>
      debt && calculation && debt.principal > 0
        ? (calculation.totalRepaid / (calculation.totalAccrued || 1)) * 100
        : 0,
    [debt, calculation]
  );

  const balanceChartData = useMemo(
    () =>
      paymentHistory?.balanceHistory?.map((item, index) => ({
        value: item.balance,
        label: index % 3 === 0 ? format(new Date(item.date), 'MMM') : '',
        dataPointText:
          index === paymentHistory.balanceHistory.length - 1
            ? formatCurrency(item.balance)
            : '',
      })) || [],
    [paymentHistory]
  );

  const monthlyPaymentData = useMemo(
    () =>
      Object.entries(paymentHistory?.monthlyPayments || {}).map(([month, amount]) => ({
        value: amount as number,
        label: format(new Date(`${month}-01`), 'MMM'),
        dataPointText: formatCurrency(amount as number),
      })),
    [paymentHistory]
  );

  const handleAddPayment = async (payload: RepaymentSubmitPayload) => {
    if (!debt || !calculation) return;
    try {
      await addDebtRepayment({
        debt_id: debtId,
        amount: payload.amount,
        payment_date: payload.paymentDate,
        payment_type: payload.paymentType,
        note: payload.note || undefined,
        account_id: payload.accountId ?? undefined,
      });

      setAddPaymentModalVisible(false);
      await Promise.all([fetchData(), refreshData()]);

      const settledNow = calculation.currentBalance - payload.amount <= 0.01;
      setSnackbarMessage(
        settledNow
          ? 'Full amount recorded — debt marked as Completed!'
          : 'Payment recorded successfully'
      );
      setSnackbarVisible(true);
    } catch (e: any) {
      if (e?.message === 'EXCEEDS_REMAINING_AMOUNT') {
        Alert.alert(
          'Amount Too High',
          `Cannot enter more than remaining balance (${formatCurrency(calculation.currentBalance)}).`
        );
      } else if (e?.message === 'ALREADY_SETTLED') {
        Alert.alert('Already Settled', 'This debt already has ₹0 remaining.');
      } else {
        Alert.alert('Error', 'Failed to record payment');
      }
    }
  };

  const handleSettleCompletely = async (accountId: number | null, note: string) => {
    if (!debt) return;
    try {
      const settled = await settleDebtRecordCompletely(debtId, accountId, note);
      setSettleModalVisible(false);
      await Promise.all([fetchData(), refreshData()]);
      const acc = accounts.find((a) => a.id === accountId);
      setSnackbarMessage(
        acc && settled > 0
          ? `Settled! ${formatCurrency(settled)} ${
              debt.direction === 'lent' ? 'added to' : 'paid from'
            } ${acc.name}`
          : 'Debt marked as completed'
      );
      setSnackbarVisible(true);
    } catch (_error) {
      Alert.alert('Error', 'Failed to settle debt');
    }
  };

  const handleReopenDebt = () => {
    if (!debt) return;
    setConfirmSheet({
      title: 'Reopen Debt?',
      description: 'Marks this debt active again if you need to adjust entries.',
      confirmLabel: 'Reopen',
      actionType: 'edit',
      onConfirm: async () => {
        setConfirmSheet(null);
        await reopenDebtRecord(debt.id);
        await Promise.all([fetchData(), refreshData()]);
        setSnackbarMessage('Debt reopened as Active');
        setSnackbarVisible(true);
      },
    });
  };

  const handleDeletePayment = async (paymentId: number) => {
    setConfirmSheet({
      title: 'Delete Payment?',
      description: 'This payment will be deleted and the debt & account balances reverted.',
      confirmLabel: 'Delete',
      actionType: 'delete',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteDebtRepayment(paymentId);
          await Promise.all([fetchData(), refreshData()]);
          setSnackbarMessage('Payment deleted');
          setSnackbarVisible(true);
        } catch (_error) {
          Alert.alert('Error', 'Failed to delete payment');
        }
      },
    });
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <ActivityIndicator size="large" color={colors.primary[500]} style={{ marginTop: 100 }} />
      </View>
    );
  }

  if (!debt || !calculation) {
    return (
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <Text style={[styles.errorText, { color: colors.gray[500] }]}>Debt not found</Text>
      </View>
    );
  }

  const isReceivable = debt.direction === 'lent';
  const accent = isReceivable ? SemanticColors.income : SemanticColors.expense;

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]} numberOfLines={1}>
          {debt.name}
        </Text>
        {debt.status === 'active' && calculation.currentBalance > 0 ? (
          <Pressable
            onPress={() => setAddPaymentModalVisible(true)}
            style={[styles.addBtn, { backgroundColor: colors.primary[600] }]}
          >
            <Plus size={24} color="white" />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchData();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.white }]}>
          <View style={styles.heroHeader}>
            <View style={styles.personInfo}>
              <View
                style={[
                  styles.avatar,
                  {
                    backgroundColor:
                      debt.direction === 'borrowed'
                        ? 'rgba(239, 68, 68, 0.1)'
                        : 'rgba(16, 185, 129, 0.1)',
                  },
                ]}
              >
                <Text style={[styles.avatarText, { color: accent }]}>
                  {debt.name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.personDetails}>
                <Text style={[styles.personName, { color: colors.gray[900] }]}>{debt.name}</Text>
                <Text style={[styles.direction, { color: colors.gray[500] }]}>
                  {debt.direction === 'borrowed' ? 'I borrowed' : 'I lent (They owe me)'}
                </Text>
              </View>
            </View>

            {debt.status === 'completed' && (
              <View style={[styles.statusBadge, { backgroundColor: `${colors.success[500]}1A` }]}>
                <CheckCircle2 size={16} color={colors.success[600]} />
                <Text style={[styles.statusText, { color: colors.success[600] }]}>Completed</Text>
              </View>
            )}
          </View>

          <View style={styles.balanceSection}>
            <Text style={[styles.balanceLabel, { color: colors.gray[500] }]}>Current Balance</Text>
            <Text
              style={[
                styles.balanceAmount,
                { color: debt.status === 'completed' ? colors.success[600] : accent },
              ]}
            >
              {formatCurrency(calculation.currentBalance)}
            </Text>

            <View style={styles.progressContainer}>
              <View style={[styles.progressTrack, { backgroundColor: colors.gray[200] }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(debt.status === 'completed' ? 100 : progressPercentage, 100)}%`,
                      backgroundColor:
                        debt.status === 'completed'
                          ? colors.success[600]
                          : progressPercentage < 50
                            ? SemanticColors.expense
                            : progressPercentage < 80
                              ? '#F59E0B'
                              : SemanticColors.income,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.progressText, { color: colors.gray[600] }]}>
                {(debt.status === 'completed' ? 100 : progressPercentage).toFixed(1)}% settled
              </Text>
            </View>
          </View>

          <View style={styles.quickStats}>
            <View style={styles.statItem}>
              <DollarSign size={16} color={colors.gray[500]} />
              <Text style={[styles.statLabel, { color: colors.gray[500] }]}>Principal</Text>
              <Text style={[styles.statValue, { color: colors.gray[900] }]}>
                {formatCurrency(debt.principal)}
              </Text>
            </View>

            {debt.interest_rate > 0 && (
              <View style={styles.statItem}>
                <Percent size={16} color={colors.gray[500]} />
                <Text style={[styles.statLabel, { color: colors.gray[500] }]}>Interest</Text>
                <Text style={[styles.statValue, { color: colors.gray[900] }]}>
                  {debt.interest_rate}%
                </Text>
              </View>
            )}

            <View style={styles.statItem}>
              <Calendar size={16} color={colors.gray[500]} />
              <Text style={[styles.statLabel, { color: colors.gray[500] }]}>Started</Text>
              <Text style={[styles.statValue, { color: colors.gray[900] }]}>
                {format(new Date(debt.start_date), 'MMM dd, yyyy')}
              </Text>
            </View>
          </View>
        </View>

        {/* Primary Enterprise Settlement Actions */}
        {debt.status === 'active' ? (
          <View style={styles.actionCardRow}>
            <Pressable
              style={({ pressed }) => [
                styles.completeBtn,
                { backgroundColor: colors.success[600], borderRadius: radius.xl },
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
              onPress={() => setSettleModalVisible(true)}
            >
              <CheckCircle2 size={20} color="white" />
              <Text style={styles.completeBtnText}>
                {calculation.currentBalance > 0
                  ? `Settle Completely (${formatCurrency(calculation.currentBalance)})`
                  : 'Mark as Completed'}
              </Text>
            </Pressable>

            {calculation.currentBalance > 0 && (
              <Pressable
                style={({ pressed }) => [
                  styles.partialBtn,
                  {
                    backgroundColor: colors.white,
                    borderColor: accent,
                    borderRadius: radius.xl,
                  },
                  pressed && { opacity: 0.9 },
                ]}
                onPress={() => setAddPaymentModalVisible(true)}
              >
                <Plus size={18} color={accent} />
                <Text style={[styles.partialBtnText, { color: accent }]}>
                  {isReceivable ? 'Record Amount Received Back' : 'Record Partial Repayment'}
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable
            onPress={handleReopenDebt}
            style={({ pressed }) => [
              styles.reopenBtn,
              {
                backgroundColor: colors.white,
                borderColor: colors.gray[200],
                borderRadius: radius.lg,
              },
              pressed && { opacity: 0.88 },
            ]}
          >
            <RotateCcw size={16} color={colors.gray[600]} />
            <Text style={[styles.reopenText, { color: colors.gray[700] }]}>
              Reopen Debt as Active
            </Text>
          </Pressable>
        )}

        {/* Interest Breakdown */}
        {debt.interest_rate > 0 && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>
              Interest Breakdown
            </Text>
            <View style={styles.interestBreakdown}>
              <View style={styles.interestRow}>
                <Text style={[styles.interestLabel, { color: colors.gray[600] }]}>Principal</Text>
                <Text style={[styles.interestValue, { color: colors.gray[900] }]}>
                  {formatCurrency(debt.principal)}
                </Text>
              </View>
              <View style={styles.interestRow}>
                <Text style={[styles.interestLabel, { color: colors.gray[600] }]}>
                  Accrued Interest
                </Text>
                <Text style={[styles.interestValue, { color: colors.gray[900] }]}>
                  {formatCurrency(calculation.accruedInterest)}
                </Text>
              </View>
              <View style={[styles.interestRow, styles.interestRowTotal]}>
                <Text style={[styles.interestLabel, { color: colors.gray[600] }]}>
                  Total Amount
                </Text>
                <Text style={[styles.interestValue, { color: colors.gray[900] }]}>
                  {formatCurrency(calculation.totalAccrued)}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Balance Trend Chart */}
        {balanceChartData.length > 1 && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Balance Trend</Text>
            <LineChart
              data={balanceChartData}
              height={200}
              spacing={40}
              initialSpacing={20}
              color={accent}
              thickness={2}
              backgroundColor={colors.white}
              hideDataPoints={false}
              dataPointsRadius={4}
              dataPointsColor={accent}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 10 }}
            />
          </View>
        )}

        {/* Monthly Payments Chart */}
        {monthlyPaymentData.length > 0 && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>
              Monthly Payments
            </Text>
            <BarChart
              data={monthlyPaymentData}
              height={200}
              spacing={30}
              initialSpacing={20}
              barWidth={20}
              frontColor={colors.primary[500]}
              backgroundColor={colors.white}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 10 }}
            />
          </View>
        )}

        {/* Repayment History */}
        <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>
              Repayment History
            </Text>
            {debt.status === 'active' && calculation.currentBalance > 0 && (
              <Pressable
                onPress={() => setAddPaymentModalVisible(true)}
                style={[styles.addPaymentBtn, { backgroundColor: `${colors.primary[500]}18` }]}
              >
                <Plus size={16} color={colors.primary[600]} />
                <Text style={[styles.addPaymentText, { color: colors.primary[600] }]}>
                  Add Payment
                </Text>
              </Pressable>
            )}
          </View>

          {repayments.length > 0 ? (
            repayments.map((payment) => (
              <View
                key={payment.id}
                style={[styles.paymentItem, { borderBottomColor: colors.gray[100] }]}
              >
                <View style={styles.paymentLeft}>
                  <Text style={[styles.paymentAmount, { color: colors.gray[900] }]}>
                    {formatCurrency(payment.amount)}
                  </Text>
                  <Text style={[styles.paymentDate, { color: colors.gray[500] }]}>
                    {format(new Date(payment.payment_date), 'MMM dd, yyyy')}
                    {payment.note ? ` · ${payment.note}` : ''}
                  </Text>
                  <View style={[styles.paymentTypeBadge, { backgroundColor: colors.gray[100] }]}>
                    <Text style={[styles.paymentTypeText, { color: colors.gray[600] }]}>
                      {payment.payment_type.charAt(0).toUpperCase() +
                        payment.payment_type.slice(1)}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => handleDeletePayment(payment.id)}
                  style={[styles.deletePaymentBtn, { backgroundColor: `${colors.danger[500]}1A` }]}
                >
                  <Text style={[styles.deletePaymentText, { color: colors.danger[600] }]}>
                    Delete
                  </Text>
                </Pressable>
              </View>
            ))
          ) : (
            <View style={styles.emptyHistory}>
              <Text style={[styles.emptyHistoryText, { color: colors.gray[500] }]}>
                No payments recorded yet
              </Text>
            </View>
          )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Partial/Full Payment Modal with Drag Bar & Strict Cap */}
      <RepaymentModal
        visible={addPaymentModalVisible}
        debtName={debt.name}
        remainingAmount={calculation.currentBalance}
        isReceivable={isReceivable}
        accounts={accounts}
        accentColor={accent}
        showAdvancedFields
        onSubmit={handleAddPayment}
        onClose={() => setAddPaymentModalVisible(false)}
      />

      {/* Full Settlement Account Picker Sheet */}
      <SettleDebtModal
        visible={settleModalVisible}
        debtName={debt.name}
        remainingAmount={calculation.currentBalance}
        isReceivable={isReceivable}
        accounts={accounts}
        onConfirm={handleSettleCompletely}
        onClose={() => setSettleModalVisible(false)}
      />

      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
      />

      {confirmSheet && (
        <ConfirmActionSheet
          visible={!!confirmSheet}
          title={confirmSheet.title}
          description={confirmSheet.description}
          confirmLabel={confirmSheet.confirmLabel}
          actionType={confirmSheet.actionType}
          onConfirm={confirmSheet.onConfirm}
          onCancel={() => setConfirmSheet(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backBtn: { padding: 4, marginLeft: -4 },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    flex: 1,
    textAlign: 'center',
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: { flex: 1, paddingHorizontal: 16 },
  heroCard: {
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginTop: 16,
    marginBottom: 14,
    ...Layout.shadows.md,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  personInfo: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  personDetails: { flex: 1 },
  personName: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, marginBottom: 4 },
  direction: { fontSize: Typography.size.sm, fontFamily: Typography.family.medium },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  statusText: { fontSize: Typography.size.xs, fontFamily: Typography.family.bold, marginLeft: 4 },
  balanceSection: { marginBottom: 20 },
  balanceLabel: { fontSize: Typography.size.sm, marginBottom: 6 },
  balanceAmount: { fontSize: Typography.size.xxxl, fontFamily: Typography.family.bold, marginBottom: 14 },
  progressContainer: { alignItems: 'center' },
  progressTrack: {
    height: 8,
    borderRadius: Layout.radius.full,
    width: '100%',
    marginBottom: 8,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: Layout.radius.full },
  progressText: { fontSize: Typography.size.sm, fontFamily: Typography.family.medium },
  quickStats: { flexDirection: 'row', justifyContent: 'space-between' },
  statItem: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: Typography.size.xs, marginTop: 4, marginBottom: 2 },
  statValue: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold },
  actionCardRow: { gap: 10, marginBottom: 16 },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
    ...Layout.shadows.sm,
  },
  completeBtnText: { color: 'white', fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  partialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderWidth: 1.5,
    gap: 8,
  },
  partialBtnText: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  reopenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  reopenText: { fontSize: 13, fontWeight: '700' },
  sectionCard: {
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginBottom: 16,
    ...Layout.shadows.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  addPaymentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Layout.radius.sm,
  },
  addPaymentText: { fontSize: Typography.size.sm, fontFamily: Typography.family.medium, marginLeft: 4 },
  interestBreakdown: { marginTop: 12 },
  interestRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  interestRowTotal: { borderTopWidth: 1, borderTopColor: Colors.gray[200], paddingTop: 12 },
  interestLabel: { fontSize: Typography.size.md },
  interestValue: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  paymentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  paymentLeft: { flex: 1, paddingRight: 10 },
  paymentAmount: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, marginBottom: 4 },
  paymentDate: { fontSize: Typography.size.sm, marginBottom: 4 },
  paymentTypeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Layout.radius.sm,
    alignSelf: 'flex-start',
  },
  paymentTypeText: { fontSize: Typography.size.xs, fontFamily: Typography.family.medium },
  deletePaymentBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Layout.radius.sm },
  deletePaymentText: { fontSize: Typography.size.sm, fontFamily: Typography.family.medium },
  emptyHistory: { alignItems: 'center', paddingVertical: 20 },
  emptyHistoryText: { fontSize: Typography.size.md },
  errorText: { fontSize: Typography.size.lg, textAlign: 'center', marginTop: 100 },
});
