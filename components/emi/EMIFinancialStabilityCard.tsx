import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Flame, ShieldCheck, TrendingDown, ChevronDown, ChevronUp, Zap, Sparkles } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import type { EMIRecord, EMIPayment } from '../../services/emitracker/EMIEngine';
import {
  computeForeclosureCost,
  computeAnnualTaxBenefit,
  simulateRateChange,
  computePaymentStreak,
} from '../../services/emitracker/EMICalculators';

interface EMIFinancialStabilityCardProps {
  record: EMIRecord;
  payments: EMIPayment[];
}

export const EMIFinancialStabilityCard: React.FC<EMIFinancialStabilityCardProps> = ({
  record,
  payments,
}) => {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const [foreclosureExpanded, setForeclosureExpanded] = useState(false);
  const [floatingExpanded, setFloatingExpanded] = useState(false);

  const streak = computePaymentStreak(payments);
  const foreclosure = computeForeclosureCost(record, payments);
  const taxBenefit = computeAnnualTaxBenefit(record, payments, 'old');
  const rateSimulation = record.is_floating_rate ? simulateRateChange(record, payments, [-1, -0.5, 0.5, 1, 2]) : [];

  const paidCount = payments.filter((p) => p.payment_status === 'paid').length;
  const remainingMonths = Math.max(0, record.tenure_months - paidCount);

  return (
    <View style={styles.container}>
      {/* 1. Payment Streak */}
      <View style={styles.card}>
        <View style={styles.streakHeader}>
          <View style={styles.rowCenter}>
            <View style={styles.flameIcon}>
              <Flame size={20} color="#F59E0B" />
            </View>
            <View>
              <Text style={styles.streakTitle}>Payment Discipline</Text>
              <Text style={styles.streakSub}>
                {streak.current_streak > 0
                  ? `${streak.current_streak} consecutive on-time payments`
                  : 'Maintain regular on-time payments to build your streak'}
              </Text>
            </View>
          </View>
          <View style={styles.streakBadge}>
            <Text style={styles.streakBadgeText}>{streak.on_time_rate_pct}% On-Time</Text>
          </View>
        </View>

        {/* 2. Prepayment CTA */}
        <TouchableOpacity
          style={styles.prepayCta}
          onPress={() => router.push(`/emi-tracker/prepayment?id=${record.id}` as any)}
        >
          <View style={styles.prepayCtaContent}>
            <Zap size={18} color="#FFFFFF" />
            <View style={{ marginLeft: 8 }}>
              <Text style={styles.prepayCtaTitle}>Prepayment Calculator</Text>
              <Text style={styles.prepayCtaSub}>See how paying extra cuts months & saves interest</Text>
            </View>
          </View>
          <Text style={styles.prepayCtaAction}>Calculate →</Text>
        </TouchableOpacity>
      </View>

      {/* 3. Foreclosure Calculator */}
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.accordionHeader}
          onPress={() => setForeclosureExpanded(!foreclosureExpanded)}
        >
          <View style={styles.rowCenter}>
            <TrendingDown size={18} color={colors.primary[600]} />
            <Text style={[styles.cardTitle, { marginLeft: 8 }]}>Close Loan Today (Foreclosure)</Text>
          </View>
          {foreclosureExpanded ? (
            <ChevronUp size={20} color={colors.gray[500]} />
          ) : (
            <ChevronDown size={20} color={colors.gray[500]} />
          )}
        </TouchableOpacity>

        {foreclosureExpanded && (
          <View style={styles.accordionContent}>
            <View style={styles.row}>
              <Text style={styles.label}>Outstanding Principal</Text>
              <Text style={styles.value}>{formatCurrency(foreclosure.outstanding_principal)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Accrued Interest till Today</Text>
              <Text style={styles.value}>{formatCurrency(foreclosure.accrued_interest_today)}</Text>
            </View>
            {foreclosure.penalty_amount > 0 && (
              <View style={styles.row}>
                <Text style={styles.label}>Foreclosure Penalty ({foreclosure.penalty_percentage}%)</Text>
                <Text style={styles.value}>{formatCurrency(foreclosure.penalty_amount)}</Text>
              </View>
            )}
            <View style={[styles.row, styles.dividerRow]}>
              <Text style={styles.boldLabel}>Total Cost to Close NOW</Text>
              <Text style={styles.highlightValue}>{formatCurrency(foreclosure.total_foreclosure_cost)}</Text>
            </View>
            <View style={styles.savingsBanner}>
              <Text style={styles.savingsLabel}>Net Interest Saved by Closing Today:</Text>
              <Text style={styles.savingsValue}>{formatCurrency(foreclosure.net_savings)}</Text>
            </View>
          </View>
        )}
      </View>

      {/* 4. Tax Benefits Breakdown */}
      {(record.tax_section || record.category.toLowerCase().includes('home') || record.category.toLowerCase().includes('education')) && (
        <View style={styles.card}>
          <View style={styles.rowCenter}>
            <ShieldCheck size={18} color={colors.success[600]} />
            <Text style={[styles.cardTitle, { marginLeft: 8 }]}>Tax Benefits ({taxBenefit.financial_year})</Text>
          </View>
          <Text style={styles.cardSubText}>{taxBenefit.applicable_note}</Text>

          <View style={styles.taxStatsGrid}>
            {taxBenefit.eligible_80c > 0 && (
              <View style={styles.taxStatBox}>
                <Text style={styles.taxStatLabel}>Sec 80C (Principal)</Text>
                <Text style={styles.taxStatValue}>{formatCurrency(taxBenefit.eligible_80c)}</Text>
                <Text style={styles.taxStatCap}>Max ₹1.5L / year</Text>
              </View>
            )}
            {taxBenefit.eligible_24b > 0 && (
              <View style={styles.taxStatBox}>
                <Text style={styles.taxStatLabel}>Sec 24(b) (Interest)</Text>
                <Text style={styles.taxStatValue}>{formatCurrency(taxBenefit.eligible_24b)}</Text>
                <Text style={styles.taxStatCap}>Max ₹2L / year</Text>
              </View>
            )}
            {taxBenefit.eligible_80e > 0 && (
              <View style={styles.taxStatBox}>
                <Text style={styles.taxStatLabel}>Sec 80E (Education)</Text>
                <Text style={styles.taxStatValue}>{formatCurrency(taxBenefit.eligible_80e)}</Text>
                <Text style={styles.taxStatCap}>Unlimited</Text>
              </View>
            )}
          </View>

          <View style={styles.taxSavingsFooter}>
            <Text style={styles.taxFooterLabel}>Estimated Annual Tax Saved (30% slab):</Text>
            <Text style={styles.taxFooterValue}>{formatCurrency(taxBenefit.estimated_tax_saved_30)}</Text>
          </View>
        </View>
      )}

      {/* 5. Floating Rate Simulator */}
      {record.is_floating_rate === 1 && (
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => setFloatingExpanded(!floatingExpanded)}
          >
            <View style={styles.rowCenter}>
              <TrendingDown size={18} color={colors.primary[600]} />
              <Text style={[styles.cardTitle, { marginLeft: 8 }]}>RBI Rate Change Simulator</Text>
            </View>
            {floatingExpanded ? (
              <ChevronUp size={20} color={colors.gray[500]} />
            ) : (
              <ChevronDown size={20} color={colors.gray[500]} />
            )}
          </TouchableOpacity>

          {floatingExpanded && (
            <View style={styles.accordionContent}>
              <Text style={styles.rateSimNote}>
                Current Rate: {record.interest_rate}%. Projected monthly and tenure cost changes if repo rate changes:
              </Text>
              {rateSimulation.map((sim, i) => (
                <View key={i} style={styles.simRow}>
                  <Text style={styles.simRate}>
                    {sim.rate}% ({sim.rate_delta > 0 ? `+${sim.rate_delta}%` : `${sim.rate_delta}%`})
                  </Text>
                  <Text style={styles.simEmi}>{formatCurrency(sim.new_emi)}</Text>
                  <Text
                    style={[
                      styles.simDelta,
                      { color: sim.monthly_delta > 0 ? colors.danger[600] : colors.success[600] },
                    ]}
                  >
                    {sim.monthly_delta > 0 ? `+${formatCurrency(sim.monthly_delta)}/mo` : `${formatCurrency(sim.monthly_delta)}/mo`}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* 6. Wealth Redirect Planner (if near payoff) */}
      {remainingMonths > 0 && remainingMonths <= 12 && (
        <View style={[styles.card, styles.redirectCard]}>
          <View style={styles.rowCenter}>
            <Sparkles size={20} color="#8B5CF6" />
            <Text style={[styles.cardTitle, { marginLeft: 8, color: '#6D28D9' }]}>
              Wealth Redirect Planner
            </Text>
          </View>
          <Text style={styles.redirectBody}>
            This loan finishes in <Text style={{ fontFamily: Typography.family.bold }}>{remainingMonths} months</Text>!
            Redirecting your freed <Text style={{ fontFamily: Typography.family.bold }}>{formatCurrency(record.emi_amount)}/month</Text> into an equity SIP could grow to:
          </Text>
          <View style={styles.redirectPills}>
            <View style={styles.redirectPill}>
              <Text style={styles.redirectPillYears}>In 5 Years</Text>
              <Text style={styles.redirectPillAmount}>
                {formatCurrency(record.emi_amount * 60 * 1.34)}
              </Text>
            </View>
            <View style={styles.redirectPill}>
              <Text style={styles.redirectPillYears}>In 10 Years</Text>
              <Text style={styles.redirectPillAmount}>
                {formatCurrency(record.emi_amount * 120 * 1.93)}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: {
    marginBottom: Layout.spacing.lg,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.sm,
  },
  streakHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flameIcon: {
    width: 36,
    height: 36,
    borderRadius: 20,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.sm,
  },
  streakTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  streakSub: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  streakBadge: {
    backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  streakBadgeText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    color: colors.success[700],
  },
  prepayCta: {
    backgroundColor: colors.primary[600],
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  prepayCtaContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  prepayCtaTitle: {
    color: '#FFFFFF',
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
  },
  prepayCtaSub: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 11,
    fontFamily: Typography.family.regular,
    marginTop: 2,
  },
  prepayCtaAction: {
    color: '#FFFFFF',
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
  },
  accordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  accordionContent: {
    marginTop: Layout.spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
    paddingTop: Layout.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Layout.spacing.xs,
  },
  dividerRow: {
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
    marginTop: Layout.spacing.xs,
    paddingTop: Layout.spacing.xs,
  },
  label: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: colors.gray[600],
  },
  value: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[900],
  },
  boldLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  highlightValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.primary[600],
  },
  savingsBanner: {
    marginTop: Layout.spacing.md,
    backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50],
    padding: Layout.spacing.sm,
    borderRadius: Layout.radius.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  savingsLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.success[700],
  },
  savingsValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.success[700],
  },
  cardSubText: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 4,
    marginBottom: Layout.spacing.sm,
    lineHeight: 16,
  },
  taxStatsGrid: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
    marginVertical: Layout.spacing.sm,
  },
  taxStatBox: {
    flex: 1,
    backgroundColor: colors.gray[50],
    padding: Layout.spacing.sm,
    borderRadius: Layout.radius.sm,
  },
  taxStatLabel: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
  },
  taxStatValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginTop: 2,
  },
  taxStatCap: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[400],
    marginTop: 2,
  },
  taxSavingsFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Layout.spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
  },
  taxFooterLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[700],
  },
  taxFooterValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.success[600],
  },
  rateSimNote: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[600],
    marginBottom: Layout.spacing.sm,
  },
  simRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Layout.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[50],
  },
  simRate: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[800],
  },
  simEmi: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  simDelta: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  redirectCard: {
    backgroundColor: isDark ? 'rgba(139, 92, 246, 0.15)' : '#F5F3FF',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(139, 92, 246, 0.3)' : '#DDD6FE',
  },
  redirectBody: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: colors.gray[700],
    marginVertical: Layout.spacing.sm,
    lineHeight: 18,
  },
  redirectPills: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
  },
  redirectPill: {
    flex: 1,
    backgroundColor: colors.white,
    padding: Layout.spacing.sm,
    borderRadius: Layout.radius.md,
    alignItems: 'center',
  },
  redirectPillYears: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
  },
  redirectPillAmount: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: '#7C3AED',
    marginTop: 2,
  },
});
