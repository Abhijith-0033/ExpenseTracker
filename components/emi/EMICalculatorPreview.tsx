import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Calculator } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';

interface EMICalculatorPreviewProps {
  baseEmi: number;
  monthlyFees: number;
  totalAmount: number;
  totalFees: number;
  totalInterest: number;
  effectiveApr: number;
  statedRate: number;
}

export const EMICalculatorPreview: React.FC<EMICalculatorPreviewProps> = ({
  baseEmi,
  monthlyFees,
  totalAmount,
  totalFees,
  totalInterest,
  effectiveApr,
  statedRate,
}) => {
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const trueTotalCost = totalAmount + totalFees;
  const totalMonthlyCost = baseEmi + monthlyFees;
  const aprDelta = effectiveApr > statedRate ? effectiveApr - statedRate : 0;

  return (
    <View style={styles.calculatorCard}>
      <View style={styles.calculatorHeader}>
        <Calculator size={20} color={colors.primary[600]} />
        <Text style={styles.calculatorTitle}>EMI Cost & True Rate Analysis</Text>
      </View>
      <View style={styles.calculatorBody}>
        <View style={styles.calcRow}>
          <Text style={styles.calcLabel}>Monthly Base EMI</Text>
          <Text style={styles.calcValue}>{formatCurrency(baseEmi)}</Text>
        </View>

        {monthlyFees > 0 && (
          <View style={styles.calcRow}>
            <Text style={styles.calcLabel}>+ Monthly Fees & Charges</Text>
            <Text style={[styles.calcValue, { color: colors.warning[600] }]}>
              +{formatCurrency(monthlyFees)}
            </Text>
          </View>
        )}

        {monthlyFees > 0 && (
          <View style={styles.calcRow}>
            <Text style={[styles.calcLabel, styles.boldLabel]}>= Total Monthly Outflow</Text>
            <Text style={[styles.calcValue, styles.primaryValue]}>
              {formatCurrency(totalMonthlyCost)}
            </Text>
          </View>
        )}

        <View style={styles.calcRow}>
          <Text style={styles.calcLabel}>Total Loan Interest</Text>
          <Text style={[styles.calcValue, { color: colors.warning[600] }]}>
            {formatCurrency(totalInterest)}
          </Text>
        </View>

        {totalFees > 0 && (
          <View style={styles.calcRow}>
            <Text style={styles.calcLabel}>Total Extra Fees Over Tenure</Text>
            <Text style={[styles.calcValue, { color: colors.danger[600] }]}>
              {formatCurrency(totalFees)}
            </Text>
          </View>
        )}

        <View style={[styles.calcRow, styles.totalRow]}>
          <Text style={[styles.calcLabel, styles.boldLabel]}>True Total Cost (All Fees)</Text>
          <Text style={[styles.calcValue, styles.boldLabel]}>
            {formatCurrency(trueTotalCost)}
          </Text>
        </View>

        <View style={styles.aprBanner}>
          <View>
            <Text style={styles.aprLabel}>Effective Annual Rate (APR)</Text>
            <Text style={styles.aprSub}>Includes all processing and recurring fees</Text>
          </View>
          <View style={styles.aprValueBadge}>
            <Text style={styles.aprValueText}>{effectiveApr}%</Text>
            {aprDelta > 0 && (
              <Text style={styles.aprDeltaText}>+{aprDelta.toFixed(1)}% fee load</Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
};

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  calculatorCard: {
    backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50],
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.lg,
    ...Layout.shadows.sm,
  },
  calculatorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
  },
  calculatorTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginLeft: Layout.spacing.sm,
  },
  calculatorBody: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Layout.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  totalRow: {
    borderBottomWidth: 0,
    paddingTop: Layout.spacing.md,
  },
  calcLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[600],
  },
  boldLabel: {
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  calcValue: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  primaryValue: {
    color: colors.primary[600],
  },
  aprBanner: {
    marginTop: Layout.spacing.md,
    backgroundColor: isDark ? `${colors.primary[500]}15` : colors.primary[50],
    borderRadius: Layout.radius.sm,
    padding: Layout.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  aprLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  aprSub: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  aprValueBadge: {
    alignItems: 'flex-end',
  },
  aprValueText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.primary[700],
  },
  aprDeltaText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: colors.danger[600],
  },
});
