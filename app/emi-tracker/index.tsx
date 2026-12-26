import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Plus, CreditCard, Calendar, DollarSign, AlertCircle, CheckCircle, Clock, ChevronRight, Zap, Scale, HeartPulse, Sparkles, TrendingUp } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { getEMIRecords, getEMIPayments, deleteEMIRecord, getEMIFees, EMIRecord, EMIPayment } from '../../services/emitracker/EMIEngine';
import { computeEMIAnalysis, computeDebtHealthScore, generateSmartSuggestions, DebtHealthScore, SmartSuggestion } from '../../services/emitracker/EMIAnalysisEngine';
import { SwipeableRow } from '../../components/SwipeableRow';
import { initDatabase, getDatabase } from '../../services/database';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';

export default function EMITrackerScreen() {
  return <EMITrackerContent />;
}

function EMITrackerContent() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const [emiRecords, setEMIRecords] = useState<EMIRecord[]>([]);
  const [paymentStats, setPaymentStats] = useState<{ pending: number; overdue: number; paid: number }>({
    pending: 0,
    overdue: 0,
    paid: 0,
  });
  const [healthScore, setHealthScore] = useState<DebtHealthScore | null>(null);
  const [suggestions, setSuggestions] = useState<SmartSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    actionType: 'delete' | 'edit' | 'approve' | 'pay' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      await initDatabase();
      const records = await getEMIRecords();
      setEMIRecords(records);

      let pending = 0;
      let overdue = 0;
      let paid = 0;
      const allPayments: EMIPayment[] = [];
      const analyses: any[] = [];

      const db = getDatabase();
      let monthlyIncome: number | null = null;
      if (db) {
        try {
          const profile = await db.getFirstAsync<{ monthly_salary: number; last_known_salary: number }>(
            'SELECT monthly_salary, last_known_salary FROM salary_profile ORDER BY id DESC LIMIT 1'
          );
          if (profile) {
            monthlyIncome = profile.monthly_salary > 0 ? profile.monthly_salary : (profile.last_known_salary > 0 ? profile.last_known_salary : null);
          }
        } catch (_e) {
          // ignore
        }
      }

      for (const record of records) {
        const payments = await getEMIPayments(record.id);
        const fees = await getEMIFees(record.id);
        allPayments.push(...payments);

        if (record.status === 'active') {
          const analysis = computeEMIAnalysis(record, fees, monthlyIncome);
          analyses.push(analysis);

          const today = new Date();
          payments.forEach((payment) => {
            if (payment.payment_status === 'pending') {
              const dueDate = new Date(payment.due_date);
              if (dueDate < today) {
                overdue++;
              } else {
                pending++;
              }
            } else if (payment.payment_status === 'paid') {
              paid++;
            }
          });
        }
      }

      setPaymentStats({ pending, overdue, paid });

      const score = computeDebtHealthScore(records, analyses, allPayments, monthlyIncome);
      setHealthScore(score);

      const smartSuggs = generateSmartSuggestions(records, analyses, monthlyIncome);
      setSuggestions(smartSuggs);
    } catch (error) {
      console.error('Error loading EMI records:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleDelete = async (id: number, name: string) => {
    setConfirmSheet({
      title: 'Delete EMI?',
      description: `Are you sure you want to delete "${name}"? This will also delete all payment history and fees.`,
      confirmLabel: 'Delete',
      actionType: 'delete',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteEMIRecord(id);
          loadData();
        } catch (error) {
          console.error('Error deleting EMI:', error);
          Alert.alert('Error', 'Failed to delete EMI');
        }
      },
    });
  };

  const handleEdit = (id: number) => {
    router.push(`/emi-tracker/add?id=${id}` as any);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return colors.success[600];
      case 'completed': return colors.primary[600];
      case 'paused': return colors.warning[600];
      default: return colors.gray[500];
    }
  };

  const renderEMICard = (record: EMIRecord) => {
    const isAutopay = record.is_autopay === 1;
    const isFloating = record.is_floating_rate === 1;

    return (
      <SwipeableRow
        key={record.id}
        onDelete={() => handleDelete(record.id, record.name)}
        onEdit={() => handleEdit(record.id)}
      >
        <TouchableOpacity
          style={styles.card}
          onPress={() => router.push(`/emi-tracker/detail?id=${record.id}` as any)}
          activeOpacity={0.7}
        >
          <View style={styles.cardHeader}>
            <View style={styles.cardIconContainer}>
              <CreditCard size={24} color={colors.primary[600]} />
            </View>
            <View style={styles.cardHeaderContent}>
              <Text style={styles.cardTitle}>{record.name}</Text>
              {record.lender_name && (
                <Text style={styles.cardSubtitle}>{record.lender_name}</Text>
              )}
            </View>
            <View style={[styles.statusBadge, { backgroundColor: `${getStatusColor(record.status)}20` }]}>
              <Text style={[styles.statusText, { color: getStatusColor(record.status) }]}>
                {record.status.charAt(0).toUpperCase() + record.status.slice(1)}
              </Text>
            </View>
          </View>

          <View style={styles.cardBody}>
            <View style={styles.statRow}>
              <View style={styles.statItem}>
                <DollarSign size={16} color={colors.gray[500]} />
                <Text style={styles.statLabel}>Monthly EMI</Text>
                <Text style={styles.statValue}>{formatCurrency(record.emi_amount)}</Text>
              </View>
              <View style={styles.statItem}>
                <Calendar size={16} color={colors.gray[500]} />
                <Text style={styles.statLabel}>Tenure</Text>
                <Text style={styles.statValue}>{record.tenure_months} months</Text>
              </View>
            </View>

            <View style={styles.statRow}>
              <View style={styles.statItem}>
                <Text style={styles.statLabel}>Principal</Text>
                <Text style={styles.statValue}>{formatCurrency(record.principal)}</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statLabel}>Rate</Text>
                <Text style={styles.statValue}>
                  {record.effective_apr && record.effective_apr > record.interest_rate
                    ? `${record.effective_apr}% APR`
                    : `${record.interest_rate}% p.a.`}
                </Text>
              </View>
            </View>

            <View style={styles.tagRow}>
              {isAutopay && (
                <View style={styles.autopayBadge}>
                  <CheckCircle size={12} color={colors.success[600]} />
                  <Text style={styles.autopayText}>AutoPay</Text>
                </View>
              )}
              {isFloating && (
                <View style={styles.floatingBadge}>
                  <TrendingUp size={12} color={colors.primary[600]} />
                  <Text style={styles.floatingText}>Floating Rate</Text>
                </View>
              )}
              {record.tax_section && (
                <View style={styles.taxBadge}>
                  <Text style={styles.taxText}>{record.tax_section.replace('_', ' ').toUpperCase()}</Text>
                </View>
              )}
            </View>
          </View>

          <ChevronRight size={20} color={colors.gray[300]} style={styles.chevron} />
        </TouchableOpacity>
      </SwipeableRow>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>EMI Tracker</Text>
          <Text style={styles.headerSubtitle}>Track your loan EMIs & Financial Health</Text>
        </View>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>EMI Tracker</Text>
        <Text style={styles.headerSubtitle}>Track your loan EMIs & Financial Health</Text>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Debt Health Score Banner */}
        {healthScore && emiRecords.length > 0 && (
          <View style={styles.healthScoreCard}>
            <View style={styles.healthScoreHeader}>
              <View style={styles.rowCenter}>
                <HeartPulse size={20} color={healthScore.color} />
                <Text style={styles.healthScoreTitle}>Debt Health Score</Text>
              </View>
              <View style={[styles.healthScorePill, { backgroundColor: `${healthScore.color}20` }]}>
                <Text style={[styles.healthScorePillText, { color: healthScore.color }]}>
                  {healthScore.score}/100 · {healthScore.label}
                </Text>
              </View>
            </View>

            <View style={styles.scoreBarBackground}>
              <View style={[styles.scoreBarFill, { width: `${healthScore.score}%`, backgroundColor: healthScore.color }]} />
            </View>

            {healthScore.ratio_pct !== null && (
              <Text style={styles.healthScoreSub}>
                EMI-to-Income: <Text style={{ fontFamily: Typography.family.bold }}>{healthScore.ratio_pct}%</Text> (Target: &lt; 35%)
              </Text>
            )}
          </View>
        )}

        {/* Smart Suggestion Pill (if available) */}
        {suggestions.length > 0 && (
          <TouchableOpacity
            style={styles.suggestionCard}
            onPress={() => suggestions[0].action_route && router.push(suggestions[0].action_route as any)}
          >
            <View style={styles.rowCenter}>
              <Sparkles size={18} color="#8B5CF6" />
              <Text style={styles.suggestionTitle}>{suggestions[0].title}</Text>
            </View>
            <Text style={styles.suggestionBody}>{suggestions[0].body}</Text>
          </TouchableOpacity>
        )}

        {/* Quick Tools Bar */}
        <View style={styles.toolsRow}>
          <TouchableOpacity
            style={styles.toolBtn}
            onPress={() => router.push('/emi-tracker/timeline' as any)}
          >
            <Calendar size={18} color={colors.primary[600]} />
            <Text style={styles.toolBtnText}>Debt-Free Timeline</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.toolBtn}
            onPress={() => router.push('/emi-tracker/compare' as any)}
          >
            <Scale size={18} color={colors.primary[600]} />
            <Text style={styles.toolBtnText}>Compare Loans</Text>
          </TouchableOpacity>
        </View>

        {/* Metrics Grid */}
        <View style={styles.metricsGridContainer}>
          <View style={styles.metricsGridRow}>
            <View style={styles.metricCardHalf}>
              <View style={[styles.metricCardIcon, { backgroundColor: 'rgba(124, 58, 237, 0.1)' }]}>
                <CreditCard size={18} color={colors.primary[600]} />
              </View>
              <Text style={styles.metricGridLabel}>Active EMIs</Text>
              <Text style={[styles.metricGridValue, { color: colors.primary[700] }]}>
                {emiRecords.filter((r) => r.status === 'active').length}
              </Text>
            </View>

            <View style={styles.metricCardHalf}>
              <View style={[styles.metricCardIcon, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.accent.rose }]}>
                <AlertCircle size={18} color={colors.danger[600]} />
              </View>
              <Text style={styles.metricGridLabel}>Overdue</Text>
              <Text style={[styles.metricGridValue, { color: colors.danger[700] }]}>
                {paymentStats.overdue}
              </Text>
            </View>
          </View>

          <View style={styles.metricsGridRow}>
            <View style={styles.metricCardHalf}>
              <View style={[styles.metricCardIcon, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}>
                <Clock size={18} color="#F59E0B" />
              </View>
              <Text style={styles.metricGridLabel}>Pending Next</Text>
              <Text style={[styles.metricGridValue, { color: isDark ? colors.warning[500] : '#B45309' }]}>
                {paymentStats.pending}
              </Text>
            </View>

            <View style={styles.metricCardHalf}>
              <View style={[styles.metricCardIcon, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.accent.mint }]}>
                <CheckCircle size={18} color={colors.success[600]} />
              </View>
              <Text style={styles.metricGridLabel}>Total Paid</Text>
              <Text style={[styles.metricGridValue, { color: colors.success[700] }]}>
                {paymentStats.paid}
              </Text>
            </View>
          </View>
        </View>

        {/* EMI List */}
        <View style={styles.listSection}>
          <Text style={styles.sectionHeading}>Your Loans</Text>
          {emiRecords.length === 0 ? (
            <View style={styles.emptyState}>
              <CreditCard size={64} color={colors.gray[300]} />
              <Text style={styles.emptyTitle}>No EMI Records</Text>
              <Text style={styles.emptySubtitle}>Add your first loan EMI to start tracking & analyzing</Text>
              <TouchableOpacity
                style={styles.emptyButton}
                onPress={() => router.push('/emi-tracker/add' as any)}
              >
                <Plus size={20} color="#FFFFFF" />
                <Text style={styles.emptyButtonText}>Add EMI</Text>
              </TouchableOpacity>
            </View>
          ) : (
            emiRecords.map(renderEMICard)
          )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* FAB */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/emi-tracker/add' as any)}
      >
        <Plus size={24} color="#FFFFFF" />
      </TouchableOpacity>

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

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.gray[50],
    paddingTop: 60,
  },
  header: {
    paddingHorizontal: Layout.spacing.lg,
    paddingBottom: Layout.spacing.md,
  },
  headerTitle: {
    fontSize: Typography.size.xxxl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
  },
  content: {
    flex: 1,
    paddingHorizontal: Layout.spacing.lg,
  },
  healthScoreCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.sm,
  },
  healthScoreHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  healthScoreTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginLeft: 6,
  },
  healthScorePill: {
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 3,
    borderRadius: Layout.radius.sm,
  },
  healthScorePillText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  scoreBarBackground: {
    height: 6,
    backgroundColor: colors.gray[100],
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  scoreBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  healthScoreSub: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[600],
  },
  suggestionCard: {
    backgroundColor: isDark ? 'rgba(139, 92, 246, 0.15)' : '#F5F3FF',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(139, 92, 246, 0.3)' : '#DDD6FE',
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.md,
  },
  suggestionTitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: '#6D28D9',
    marginLeft: 6,
  },
  suggestionBody: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[700],
    marginTop: 4,
    lineHeight: 16,
  },
  toolsRow: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
    marginBottom: Layout.spacing.md,
  },
  toolBtn: {
    flex: 1,
    backgroundColor: colors.white,
    paddingVertical: Layout.spacing.md,
    paddingHorizontal: Layout.spacing.sm,
    borderRadius: Layout.radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Layout.shadows.sm,
  },
  toolBtnText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: colors.gray[800],
  },
  metricsGridContainer: {
    marginBottom: Layout.spacing.lg,
    gap: 12,
  },
  metricsGridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metricCardHalf: {
    flex: 1,
    backgroundColor: colors.white,
    padding: 16,
    borderRadius: 24,
    ...Layout.shadows.sm,
  },
  metricCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  metricGridLabel: {
    fontFamily: Typography.family.medium,
    fontSize: Typography.size.xs,
    color: colors.gray[600],
    marginBottom: 4,
  },
  metricGridValue: {
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.lg,
  },
  listSection: {
    marginBottom: Layout.spacing.xl,
  },
  sectionHeading: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: Layout.spacing.sm,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.sm,
    ...Layout.shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
  },
  cardIconContainer: {
    width: 48,
    height: 48,
    borderRadius: Layout.radius.md,
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  cardHeaderContent: { flex: 1 },
  cardTitle: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
  },
  statusBadge: {
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: Layout.spacing.xs,
    borderRadius: Layout.radius.sm,
  },
  statusText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
  },
  cardBody: { marginBottom: Layout.spacing.xs },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Layout.spacing.xs,
  },
  statItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
    marginLeft: Layout.spacing.xs,
  },
  statValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginLeft: Layout.spacing.xs,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  autopayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 2,
    borderRadius: Layout.radius.sm,
    gap: 4,
  },
  autopayText: {
    fontSize: 10,
    fontFamily: Typography.family.bold,
    color: colors.success[600],
  },
  floatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 2,
    borderRadius: Layout.radius.sm,
    gap: 4,
  },
  floatingText: {
    fontSize: 10,
    fontFamily: Typography.family.bold,
    color: colors.primary[600],
  },
  taxBadge: {
    backgroundColor: colors.gray[100],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 2,
    borderRadius: Layout.radius.sm,
  },
  taxText: {
    fontSize: 10,
    fontFamily: Typography.family.medium,
    color: colors.gray[700],
  },
  chevron: {
    position: 'absolute',
    right: Layout.spacing.md,
    top: Layout.spacing.md,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
  },
  emptyState: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: Layout.spacing.xxl,
  },
  emptyTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginTop: Layout.spacing.lg,
    marginBottom: Layout.spacing.xs,
  },
  emptySubtitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginBottom: Layout.spacing.lg,
    textAlign: 'center',
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary[600],
    paddingHorizontal: Layout.spacing.lg,
    paddingVertical: Layout.spacing.md,
    borderRadius: Layout.radius.md,
  },
  emptyButtonText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: '#FFFFFF',
    marginLeft: Layout.spacing.sm,
  },
  fab: {
    position: 'absolute',
    bottom: Layout.spacing.xl,
    right: Layout.spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary[600],
    justifyContent: 'center',
    alignItems: 'center',
    ...Layout.shadows.md,
  },
});
