import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { TrendingUp, AlertTriangle, CheckCircle, ShieldAlert, DollarSign } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import type { EMIAnalysis } from '../../services/emitracker/EMIAnalysisEngine';

interface EMICostAnalysisCardProps {
  analysis: EMIAnalysis;
}

export const EMICostAnalysisCard: React.FC<EMICostAnalysisCardProps> = ({ analysis }) => {
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const getVerdictBadge = () => {
    switch (analysis.profitability_verdict) {
      case 'manageable':
        return {
          icon: <CheckCircle size={16} color={colors.success[600]} />,
          label: 'Manageable Terms',
          bg: isDark ? `${colors.success[500]}22` : colors.success[50],
          text: colors.success[700],
        };
      case 'high_cost':
        return {
          icon: <AlertTriangle size={16} color={colors.warning[600]} />,
          label: 'High Cost / High Fees',
          bg: isDark ? `${colors.warning[500]}22` : colors.warning[50],
          text: colors.warning[700],
        };
      case 'stress':
        return {
          icon: <ShieldAlert size={16} color={colors.danger[600]} />,
          label: 'Financial Stress Indicator',
          bg: isDark ? `${colors.danger[500]}22` : colors.danger[50],
          text: colors.danger[700],
        };
      default:
        return {
          icon: <TrendingUp size={16} color={colors.primary[600]} />,
          label: 'Standard Borrowing',
          bg: isDark ? `${colors.primary[500]}22` : colors.primary[50],
          text: colors.primary[700],
        };
    }
  };

  const verdict = getVerdictBadge();

  const getAffordabilityColor = () => {
    if (analysis.affordability_tier === 'safe') return colors.success[600];
    if (analysis.affordability_tier === 'caution') return colors.warning[600];
    if (analysis.affordability_tier === 'danger') return colors.danger[600];
    return colors.gray[500];
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <DollarSign size={20} color={colors.primary[600]} />
          <Text style={styles.cardTitle}>Cost & Affordability Analysis</Text>
        </View>
        <View style={[styles.verdictBadge, { backgroundColor: verdict.bg }]}>
          {verdict.icon}
          <Text style={[styles.verdictText, { color: verdict.text }]}>{verdict.label}</Text>
        </View>
      </View>

      <Text style={styles.verdictReason}>{analysis.verdict_reason}</Text>

      <View style={styles.metricsGrid}>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Effective APR</Text>
          <Text style={styles.metricValue}>{analysis.effective_apr}%</Text>
          {analysis.apr_premium > 0 ? (
            <Text style={styles.metricSub}>+{analysis.apr_premium}% fee impact</Text>
          ) : (
            <Text style={styles.metricSub}>matches stated rate</Text>
          )}
        </View>

        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Cost of Borrowing</Text>
          <Text style={styles.metricValue}>{formatCurrency(analysis.total_cost_of_borrowing)}</Text>
          <Text style={styles.metricSub}>interest + all fees</Text>
        </View>
      </View>

      <View style={styles.breakdownList}>
        <View style={styles.row}>
          <Text style={styles.label}>True Total Cost</Text>
          <Text style={styles.boldValue}>{formatCurrency(analysis.true_total_cost)}</Text>
        </View>

        {analysis.one_time_fees_total > 0 && (
          <View style={styles.row}>
            <Text style={styles.label}>One-Time Fees (Processing, Doc)</Text>
            <Text style={styles.value}>{formatCurrency(analysis.one_time_fees_total)}</Text>
          </View>
        )}

        {analysis.recurring_fees_total > 0 && (
          <View style={styles.row}>
            <Text style={styles.label}>Recurring Fees (Tenure Total)</Text>
            <Text style={styles.value}>{formatCurrency(analysis.recurring_fees_total)}</Text>
          </View>
        )}

        <View style={styles.row}>
          <Text style={styles.label}>Total Monthly Obligation</Text>
          <Text style={styles.value}>{formatCurrency(analysis.monthly_total_obligation)}</Text>
        </View>

        <View style={[styles.row, styles.affordabilityRow]}>
          <Text style={styles.label}>Income Consumption</Text>
          {analysis.affordability_pct !== null ? (
            <View style={styles.affordabilityBadge}>
              <View style={[styles.dot, { backgroundColor: getAffordabilityColor() }]} />
              <Text style={[styles.boldValue, { color: getAffordabilityColor() }]}>
                {analysis.affordability_pct}% of Income
              </Text>
            </View>
          ) : (
            <Text style={styles.mutedText}>Income not set</Text>
          )}
        </View>
      </View>
    </View>
  );
};

const createStyles = (colors: any, _isDark: boolean) => StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.lg,
    ...Layout.shadows.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.spacing.xs,
  },
  cardTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  verdictBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 4,
    borderRadius: Layout.radius.full,
    gap: 4,
  },
  verdictText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  verdictReason: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: colors.gray[600],
    marginBottom: Layout.spacing.md,
    lineHeight: 18,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
    marginBottom: Layout.spacing.md,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.gray[50],
    padding: Layout.spacing.md,
    borderRadius: Layout.radius.md,
  },
  metricLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
    marginBottom: 4,
  },
  metricValue: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  metricSub: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  breakdownList: {
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
    paddingTop: Layout.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Layout.spacing.xs,
  },
  affordabilityRow: {
    marginTop: Layout.spacing.xs,
    paddingTop: Layout.spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
  },
  label: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: colors.gray[600],
  },
  value: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[800],
  },
  boldValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  affordabilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mutedText: {
    fontSize: Typography.size.xs,
    color: colors.gray[400],
    fontFamily: Typography.family.regular,
  },
});
