import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Plus,
  TrendingDown,
} from 'lucide-react-native';
import { Colors, Layout, Typography, SemanticColors } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { Account, getAccounts } from '../../services/database';
import {
  deleteDebtRecord,
  getDebtRecords,
  getDebtRepayments,
  settleDebtRecordCompletely,
} from '../../services/debttracker/debtService';
import {
  calculateCurrentBalance,
  DebtCalculation,
  DebtRecord,
} from '../../services/debttracker/DebtEngine';
import { formatCurrency } from '../../utils/currency';
import { Snackbar } from '../../components/Snackbar';
import { Swipeable } from 'react-native-gesture-handler';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';
import { SettleDebtModal } from '../../components/debt/SettleDebtModal';

export default function DebtTrackerScreen() {
  return <DebtTrackerContent />;
}

type FilterType = 'all' | 'borrowed' | 'lent' | 'completed';

interface DebtWithCalc {
  debt: DebtRecord;
  calc: DebtCalculation;
}

function DebtTrackerContent() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [items, setItems] = useState<DebtWithCalc[]>([]);
  const [filteredItems, setFilteredItems] = useState<DebtWithCalc[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settleTarget, setSettleTarget] = useState<DebtWithCalc | null>(null);

  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    actionType: 'delete' | 'edit' | 'approve' | 'pay' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [summary, setSummary] = useState({
    totalOwed: 0,
    totalOwedToMe: 0,
    overdueCount: 0,
  });

  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [allDebts, accs] = await Promise.all([getDebtRecords(), getAccounts()]);
      setAccounts(accs.filter((a) => a.type !== 'meta_categories' && !(a as any).is_system));

      const enriched: DebtWithCalc[] = [];
      let totalOwed = 0;
      let totalOwedToMe = 0;
      let overdueCount = 0;

      for (const debt of allDebts) {
        const repayments = await getDebtRepayments(debt.id);
        const calc = calculateCurrentBalance(debt, repayments);
        enriched.push({ debt, calc });

        if (debt.status === 'active') {
          if (debt.direction === 'borrowed') {
            totalOwed += calc.currentBalance;
          } else {
            totalOwedToMe += calc.currentBalance;
          }
          if (calc.isOverdue) {
            overdueCount++;
          }
        }
      }

      setItems(enriched);
      setSummary({ totalOwed, totalOwedToMe, overdueCount });
    } catch (error) {
      console.error('Failed to fetch debts:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  useEffect(() => {
    let filtered = items;
    switch (activeFilter) {
      case 'borrowed':
        filtered = items.filter((i) => i.debt.direction === 'borrowed' && i.debt.status === 'active');
        break;
      case 'lent':
        filtered = items.filter((i) => i.debt.direction === 'lent' && i.debt.status === 'active');
        break;
      case 'completed':
        filtered = items.filter((i) => i.debt.status === 'completed');
        break;
      case 'all':
      default:
        filtered = items;
        break;
    }
    setFilteredItems(filtered);
  }, [activeFilter, items]);

  const handleDelete = (debt: DebtRecord) => {
    setConfirmSheet({
      title: 'Delete Debt?',
      description: `This will permanently delete '${debt.name}' and all its repayment history.`,
      confirmLabel: 'Delete',
      actionType: 'delete',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteDebtRecord(debt.id);
          await Promise.all([fetchData(), refreshData()]);
          setSnackbarMessage('Debt deleted');
          setSnackbarVisible(true);
        } catch (_error) {
          Alert.alert('Error', 'Failed to delete debt');
        }
      },
    });
  };

  const handleSettleConfirm = async (accountId: number | null, note: string) => {
    if (!settleTarget) return;
    const { debt } = settleTarget;
    try {
      const settled = await settleDebtRecordCompletely(debt.id, accountId, note);
      setSettleTarget(null);
      await Promise.all([fetchData(), refreshData()]);
      const acc = accounts.find((a) => a.id === accountId);
      setSnackbarMessage(
        acc && settled > 0
          ? `Settled ${debt.name} (${formatCurrency(settled)} ${
              debt.direction === 'lent' ? 'added to' : 'paid from'
            } ${acc.name})`
          : `${debt.name} marked completed`
      );
      setSnackbarVisible(true);
    } catch (_error) {
      Alert.alert('Error', 'Failed to settle debt');
    }
  };

  const renderDebtRow = ({ debt, calc }: DebtWithCalc) => {
    const progressPercentage =
      debt.principal > 0 ? (calc.totalRepaid / (calc.totalAccrued || 1)) * 100 : 0;
    const progressColor =
      debt.status === 'completed'
        ? colors.success[600]
        : progressPercentage < 50
          ? SemanticColors.expense
          : progressPercentage < 80
            ? '#F59E0B'
            : SemanticColors.income;

    const renderRightActions = () => (
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary[500] }]}
          onPress={() => router.push(`/debt-tracker/edit/${debt.id}` as any)}
        >
          <Text style={styles.actionText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.danger[500] }]}
          onPress={() => handleDelete(debt)}
        >
          <Text style={styles.actionText}>Delete</Text>
        </TouchableOpacity>
      </View>
    );

    return (
      <Swipeable key={debt.id} renderRightActions={renderRightActions}>
        <Pressable
          style={({ pressed }) => [
            styles.debtCard,
            { backgroundColor: colors.white, borderRadius: radius.lg },
            pressed && { opacity: 0.94 },
          ]}
          onPress={() => router.push(`/debt-tracker/${debt.id}` as any)}
        >
          <View style={styles.cardHeader}>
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
                <Text
                  style={[
                    styles.avatarText,
                    {
                      color:
                        debt.direction === 'borrowed'
                          ? SemanticColors.expense
                          : SemanticColors.income,
                    },
                  ]}
                >
                  {debt.name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.personDetails}>
                <Text style={[styles.personName, { color: colors.gray[900] }]}>{debt.name}</Text>
                <Text style={[styles.startedDate, { color: colors.gray[500] }]}>
                  {debt.direction === 'borrowed' ? 'I borrowed' : 'I lent'} ·{' '}
                  {new Date(debt.start_date).toLocaleDateString()}
                </Text>
              </View>
            </View>

            <View style={styles.statusSection}>
              {debt.status === 'completed' ? (
                <View style={[styles.statusBadge, { backgroundColor: `${colors.success[500]}1A` }]}>
                  <Text style={[styles.statusText, { color: colors.success[600] }]}>✓ Completed</Text>
                </View>
              ) : (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    setSettleTarget({ debt, calc });
                  }}
                  style={({ pressed }) => [
                    styles.quickSettlePill,
                    {
                      backgroundColor: `${colors.success[500]}18`,
                      borderColor: `${colors.success[500]}40`,
                      borderRadius: radius.full,
                    },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <CheckCircle2 size={12} color={colors.success[600]} />
                  <Text style={[styles.quickSettleText, { color: colors.success[600] }]}>
                    Settle
                  </Text>
                </Pressable>
              )}
              {calc.isOverdue && debt.status === 'active' && (
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: `${colors.danger[500]}1A`, marginTop: 4 },
                  ]}
                >
                  <Text style={[styles.statusText, { color: colors.danger[600] }]}>Overdue</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.balanceRow}>
            <View style={styles.balanceLeft}>
              <Text style={[styles.remainingLabel, { color: colors.gray[500] }]}>Remaining</Text>
              <Text
                style={[
                  styles.remainingAmount,
                  {
                    color:
                      debt.status === 'completed'
                        ? colors.success[600]
                        : debt.direction === 'borrowed'
                          ? SemanticColors.expense
                          : SemanticColors.income,
                  },
                ]}
              >
                {formatCurrency(calc.currentBalance)}
              </Text>
            </View>
            <View style={styles.balanceRight}>
              <Text style={[styles.paidLabel, { color: colors.gray[500] }]}>
                {debt.direction === 'borrowed' ? 'Paid' : 'Received'}
              </Text>
              <Text style={[styles.paidAmount, { color: SemanticColors.income }]}>
                {formatCurrency(calc.totalRepaid)}
              </Text>
            </View>
          </View>

          <View style={styles.progressContainer}>
            <View style={[styles.progressTrack, { backgroundColor: colors.gray[200] }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(debt.status === 'completed' ? 100 : progressPercentage, 100)}%`,
                    backgroundColor: progressColor,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.bottomRow}>
            <View style={styles.dueInfo}>
              {debt.status === 'completed' ? (
                <Text style={[styles.nextDueText, { color: colors.success[600] }]}>
                  Settled in full
                </Text>
              ) : calc.isOverdue ? (
                <Text style={styles.overdueText}>Overdue by {calc.daysOverdue} days</Text>
              ) : calc.nextDueDate === new Date().toISOString().split('T')[0] ? (
                <Text style={styles.dueTodayText}>Due Today</Text>
              ) : (
                <Text style={[styles.nextDueText, { color: colors.gray[400] }]}>
                  Next: {calc.nextDueDate ? new Date(calc.nextDueDate).toLocaleDateString() : 'N/A'}
                </Text>
              )}
            </View>

            {debt.interest_rate > 0 && (
              <View style={[styles.interestBadge, { backgroundColor: colors.gray[100] }]}>
                <Text style={[styles.interestText, { color: colors.gray[500] }]}>
                  {debt.interest_rate}%{' '}
                  {debt.interest_type === 'simple' ? 'Simple' : 'Compound'}
                </Text>
              </View>
            )}
          </View>
        </Pressable>
      </Swipeable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Debt Tracker</Text>
        <Pressable
          onPress={() => router.push('/debt-tracker/add' as any)}
          style={[styles.addBtn, { backgroundColor: colors.primary[600] }]}
        >
          <Plus size={24} color="white" />
        </Pressable>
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
        <View style={[styles.summaryCard, { backgroundColor: colors.white }]}>
          <View style={styles.summaryItem}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.gray[100] }]}>
              <TrendingDown size={20} color={SemanticColors.expense} />
            </View>
            <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>I Owe</Text>
            <Text style={[styles.summaryAmount, { color: SemanticColors.expense }]}>
              {formatCurrency(summary.totalOwed)}
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.gray[200] }]} />

          <View style={styles.summaryItem}>
            <View style={[styles.summaryIcon, { backgroundColor: colors.gray[100] }]}>
              <CreditCard size={20} color={SemanticColors.income} />
            </View>
            <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Owed to Me</Text>
            <Text style={[styles.summaryAmount, { color: SemanticColors.income }]}>
              {formatCurrency(summary.totalOwedToMe)}
            </Text>
          </View>
        </View>

        <View style={[styles.filterContainer, { backgroundColor: colors.white }]}>
          {(
            [
              { k: 'all', label: 'All' },
              { k: 'borrowed', label: 'Borrowed' },
              { k: 'lent', label: 'Lent' },
              { k: 'completed', label: 'Completed' },
            ] as { k: FilterType; label: string }[]
          ).map((f) => (
            <Pressable
              key={f.k}
              style={[
                styles.filterTab,
                activeFilter === f.k && { backgroundColor: `${colors.primary[500]}1A` },
              ]}
              onPress={() => setActiveFilter(f.k)}
            >
              <Text
                style={[
                  styles.filterText,
                  {
                    color: activeFilter === f.k ? colors.primary[600] : colors.gray[600],
                    fontFamily:
                      activeFilter === f.k ? Typography.family.bold : Typography.family.medium,
                  },
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary[500]} style={{ marginTop: 40 }} />
        ) : filteredItems.length > 0 ? (
          filteredItems.map(renderDebtRow)
        ) : (
          <View style={styles.emptyState}>
            <AlertCircle size={48} color={colors.gray[400]} />
            <Text style={[styles.emptyTitle, { color: colors.gray[600] }]}>No debts tracked</Text>
            <Text style={[styles.emptySubtitle, { color: colors.gray[500] }]}>
              Track loans you&apos;ve taken or given with quick settlement and full history
            </Text>
            <Pressable
              style={[styles.emptyActionBtn, { backgroundColor: colors.primary[600] }]}
              onPress={() => router.push('/debt-tracker/add' as any)}
            >
              <Text style={styles.emptyActionText}>Add Debt</Text>
            </Pressable>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {settleTarget && (
        <SettleDebtModal
          visible={!!settleTarget}
          debtName={settleTarget.debt.name}
          remainingAmount={settleTarget.calc.currentBalance}
          isReceivable={settleTarget.debt.direction === 'lent'}
          accounts={accounts}
          onConfirm={handleSettleConfirm}
          onClose={() => setSettleTarget(null)}
        />
      )}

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
  headerTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: { flex: 1, paddingHorizontal: 16 },
  summaryCard: {
    flexDirection: 'row',
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginTop: 16,
    marginBottom: 20,
    ...Layout.shadows.md,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    marginBottom: 4,
  },
  summaryAmount: { fontSize: Typography.size.xxl, fontFamily: Typography.family.bold },
  divider: { width: 1, marginHorizontal: 20 },
  filterContainer: {
    flexDirection: 'row',
    borderRadius: Layout.radius.lg,
    padding: 4,
    marginBottom: 20,
    ...Layout.shadows.sm,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: Layout.radius.md,
    alignItems: 'center',
  },
  filterText: { fontSize: Typography.size.xs },
  debtCard: {
    padding: 16,
    marginBottom: 12,
    ...Layout.shadows.sm,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingLeft: 10,
  },
  actionBtn: {
    width: 72,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: Layout.radius.lg,
    marginLeft: 8,
  },
  actionText: { color: 'white', fontSize: 11, fontFamily: Typography.family.bold },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  personInfo: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  personDetails: { flex: 1 },
  personName: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    marginBottom: 2,
  },
  startedDate: { fontSize: Typography.size.xs },
  statusSection: { alignItems: 'flex-end' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: Layout.radius.sm },
  statusText: { fontSize: Typography.size.xs, fontFamily: Typography.family.bold },
  quickSettlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  quickSettleText: { fontSize: 11, fontWeight: '700' },
  balanceRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  balanceLeft: { flex: 1 },
  remainingLabel: { fontSize: Typography.size.xs, marginBottom: 2 },
  remainingAmount: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  balanceRight: { alignItems: 'flex-end' },
  paidLabel: { fontSize: Typography.size.xs, marginBottom: 2 },
  paidAmount: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  progressContainer: { marginBottom: 12 },
  progressTrack: { height: 6, borderRadius: Layout.radius.full, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: Layout.radius.full },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dueInfo: { flex: 1 },
  nextDueText: { fontSize: Typography.size.xs },
  dueTodayText: { fontSize: Typography.size.xs, color: '#F59E0B', fontFamily: Typography.family.medium },
  overdueText: {
    fontSize: Typography.size.xs,
    color: Colors.danger[600],
    fontFamily: Typography.family.medium,
  },
  interestBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: Layout.radius.sm },
  interestText: { fontSize: Typography.size.xs, fontFamily: Typography.family.medium },
  emptyState: { alignItems: 'center', marginTop: 60, paddingHorizontal: 40 },
  emptyTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: Typography.size.md,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  emptyActionBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: Layout.radius.lg },
  emptyActionText: { color: 'white', fontSize: Typography.size.md, fontFamily: Typography.family.bold },
});
