import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Calendar, Sparkles, TrendingUp, CheckCircle, ShieldCheck } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { getEMIRecords, getEMIPayments, EMIRecord, EMIPayment } from '../../services/emitracker/EMIEngine';
import { computeDebtFreeTimeline, DebtFreeTimeline } from '../../services/emitracker/EMIAnalysisEngine';

export default function DebtFreeTimelineScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const [timeline, setTimeline] = useState<DebtFreeTimeline | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const records = await getEMIRecords();
      const activeRecords = records.filter((r) => r.status === 'active');
      const paymentsMap: Record<number, EMIPayment[]> = {};

      for (const rec of activeRecords) {
        paymentsMap[rec.id] = await getEMIPayments(rec.id);
      }

      const res = computeDebtFreeTimeline(activeRecords, paymentsMap);
      setTimeline(res);
    } catch (error) {
      console.error('Error loading timeline:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Debt-Free Timeline</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroHeader}>
            <View style={styles.heroIconWrap}>
              <Calendar size={28} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.heroSubtitle}>Projected Debt-Free Milestone</Text>
              <Text style={styles.heroTitle}>{timeline?.debt_free_date || 'Calculating...'}</Text>
            </View>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroStatsRow}>
            <View>
              <Text style={styles.heroStatLabel}>Current Monthly Burden</Text>
              <Text style={styles.heroStatValue}>
                {formatCurrency(timeline?.total_current_obligation || 0)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.heroStatLabel}>Total Active Loans</Text>
              <Text style={styles.heroStatValue}>
                {timeline?.liberation_events.length || 0} Loans
              </Text>
            </View>
          </View>
        </View>

        {/* Liberation Schedule */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Sparkles size={18} color={colors.primary[600]} />
            <Text style={styles.sectionTitle}>Monthly Cash-Flow Liberation Schedule</Text>
          </View>
          <Text style={styles.sectionDesc}>
            See when each EMI ends and how much monthly income is restored to your budget.
          </Text>

          {(!timeline?.liberation_events || timeline.liberation_events.length === 0) ? (
            <View style={styles.emptyCard}>
              <CheckCircle size={40} color={colors.success[600]} />
              <Text style={styles.emptyTitle}>You Are Completely Debt Free!</Text>
              <Text style={styles.emptyDesc}>No active loan obligations found.</Text>
            </View>
          ) : (
            timeline.liberation_events.map((event, index) => (
              <View key={event.emi_id} style={styles.eventCard}>
                <View style={styles.eventLeft}>
                  <View style={styles.timelineIndex}>
                    <Text style={styles.timelineIndexText}>{index + 1}</Text>
                  </View>
                  <View>
                    <Text style={styles.eventName}>{event.emi_name}</Text>
                    <Text style={styles.eventDate}>Payoff: {event.payoff_date}</Text>
                  </View>
                </View>
                <View style={styles.eventRight}>
                  <View style={styles.freedBadge}>
                    <Text style={styles.freedBadgeText}>
                      +{formatCurrency(event.monthly_amount_freed)}/mo
                    </Text>
                  </View>
                  <Text style={styles.cumulativeText}>
                    Cumulative Freed: {formatCurrency(event.cumulative_freed)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Wealth Acceleration Tip */}
        <View style={styles.tipCard}>
          <ShieldCheck size={20} color="#10B981" />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.tipTitle}>Financial Freedom Principle</Text>
            <Text style={styles.tipDesc}>
              As each loan ends, redirecting even 50% of the freed monthly EMI into mutual funds or emergency savings builds exponential wealth without changing your daily lifestyle.
            </Text>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.lg,
    paddingBottom: Layout.spacing.md,
    backgroundColor: colors.white,
    ...Layout.shadows.sm,
  },
  backButton: { padding: Layout.spacing.sm },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  content: { flex: 1, padding: Layout.spacing.lg },
  heroCard: {
    backgroundColor: colors.primary[600],
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.lg,
    ...Layout.shadows.md,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  heroSubtitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  heroTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: '#FFFFFF',
    marginTop: 2,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    marginVertical: Layout.spacing.md,
  },
  heroStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroStatLabel: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: 'rgba(255, 255, 255, 0.75)',
  },
  heroStatValue: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: '#FFFFFF',
    marginTop: 2,
  },
  section: {
    marginBottom: Layout.spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.spacing.xs,
  },
  sectionTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  sectionDesc: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 4,
    marginBottom: Layout.spacing.md,
  },
  eventCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    ...Layout.shadows.sm,
  },
  eventLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  timelineIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  timelineIndexText: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
    color: colors.primary[700],
  },
  eventName: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  eventDate: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  eventRight: {
    alignItems: 'flex-end',
  },
  freedBadge: {
    backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 3,
    borderRadius: Layout.radius.sm,
  },
  freedBadgeText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    color: colors.success[700],
  },
  cumulativeText: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
    color: colors.gray[400],
    marginTop: 4,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.xl,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginTop: Layout.spacing.md,
  },
  emptyDesc: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 4,
  },
  tipCard: {
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#A7F3D0',
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tipTitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: '#065F46',
  },
  tipDesc: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: '#047857',
    marginTop: 2,
    lineHeight: 16,
  },
});
