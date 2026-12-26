import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Zap, DollarSign, Calendar, TrendingDown, CheckCircle, ShieldCheck } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { FormField } from '../../components/FormField';
import { getEMIRecord, getEMIPayments, computePrepaymentImpact, EMIRecord, EMIPayment, PrepaymentResult } from '../../services/emitracker/EMIEngine';

export default function PrepaymentScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const params = useLocalSearchParams<{ id?: string }>();
  const emiId = params.id ? parseInt(params.id) : 0;

  const [record, setRecord] = useState<EMIRecord | null>(null);
  const [payments, setPayments] = useState<EMIPayment[]>([]);
  const [prepayAmount, setPrepayAmount] = useState<string>('50000');
  const [strategy, setStrategy] = useState<'reduce_tenure' | 'reduce_emi'>('reduce_tenure');
  const [result, setResult] = useState<PrepaymentResult | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!emiId) {
      setLoading(false);
      return;
    }
    try {
      const rec = await getEMIRecord(emiId);
      const payList = await getEMIPayments(emiId);
      setRecord(rec);
      setPayments(payList);
    } catch (err) {
      console.error('Error loading loan for prepayment:', err);
      Alert.alert('Error', 'Failed to load loan details');
    } finally {
      setLoading(false);
    }
  }, [emiId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (record) {
      const parsedAmount = parseFloat(prepayAmount) || 0;
      const res = computePrepaymentImpact(record, payments, parsedAmount, strategy, 12);
      setResult(res);
    }
  }, [record, payments, prepayAmount, strategy]);

  const quickAmounts = [25000, 50000, 100000, 200000];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Prepayment Simulator</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {record && (
          <View style={styles.loanInfoCard}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.loanName}>{record.name}</Text>
                <Text style={styles.loanLender}>{record.lender_name || 'Loan Account'}</Text>
              </View>
              <View style={styles.rateBadge}>
                <Text style={styles.rateBadgeText}>{record.interest_rate}% p.a.</Text>
              </View>
            </View>
            <View style={styles.loanDivider} />
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.loanStatLabel}>Current Outstanding</Text>
                <Text style={styles.loanStatValue}>
                  {formatCurrency(result?.current_outstanding || record.principal)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.loanStatLabel}>Monthly EMI</Text>
                <Text style={styles.loanStatValue}>{formatCurrency(record.emi_amount)}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Amount Input */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Extra Prepayment Amount</Text>
          <FormField
            label="Lump-sum Amount (₹)"
            value={prepayAmount}
            onChangeText={setPrepayAmount}
            placeholder="e.g. 50000"
            keyboardType="decimal-pad"
            rightElement={<DollarSign size={20} color={colors.gray[400]} />}
          />

          <View style={styles.quickPillsRow}>
            {quickAmounts.map((amt) => (
              <TouchableOpacity
                key={amt}
                style={[
                  styles.quickPill,
                  parseFloat(prepayAmount) === amt && styles.quickPillSelected,
                ]}
                onPress={() => setPrepayAmount(amt.toString())}
              >
                <Text
                  style={[
                    styles.quickPillText,
                    parseFloat(prepayAmount) === amt && styles.quickPillTextSelected,
                  ]}
                >
                  +{formatCurrency(amt)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Strategy Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Choose Prepayment Strategy</Text>
          <View style={styles.strategyRow}>
            <TouchableOpacity
              style={[
                styles.strategyOption,
                strategy === 'reduce_tenure' && styles.strategyOptionSelected,
              ]}
              onPress={() => setStrategy('reduce_tenure')}
            >
              <Calendar size={20} color={strategy === 'reduce_tenure' ? colors.primary[600] : colors.gray[400]} />
              <Text
                style={[
                  styles.strategyLabel,
                  strategy === 'reduce_tenure' && styles.strategyLabelSelected,
                ]}
              >
                Reduce Tenure
              </Text>
              <Text style={styles.strategyDesc}>Keep EMI the same, cut months off loan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.strategyOption,
                strategy === 'reduce_emi' && styles.strategyOptionSelected,
              ]}
              onPress={() => setStrategy('reduce_emi')}
            >
              <TrendingDown size={20} color={strategy === 'reduce_emi' ? colors.primary[600] : colors.gray[400]} />
              <Text
                style={[
                  styles.strategyLabel,
                  strategy === 'reduce_emi' && styles.strategyLabelSelected,
                ]}
              >
                Reduce EMI
              </Text>
              <Text style={styles.strategyDesc}>Lower monthly outflow, keep tenure</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Results Banner */}
        {result && (
          <View style={styles.resultCard}>
            <View style={styles.resultHeader}>
              <Zap size={22} color="#10B981" />
              <Text style={styles.resultTitle}>Your Projected Savings</Text>
            </View>

            <View style={styles.savingsHero}>
              <Text style={styles.savingsHeroLabel}>Guaranteed Interest Saved</Text>
              <Text style={styles.savingsHeroValue}>{formatCurrency(result.interest_saved)}</Text>
            </View>

            <View style={styles.resultsGrid}>
              {strategy === 'reduce_tenure' ? (
                <>
                  <View style={styles.resultMetricBox}>
                    <Text style={styles.resultMetricLabel}>Months Cut Off</Text>
                    <Text style={styles.resultMetricValue}>{result.months_saved} Months</Text>
                    <Text style={styles.resultMetricSub}>
                      Tenure drops to {result.new_months_remaining} mo
                    </Text>
                  </View>
                  <View style={styles.resultMetricBox}>
                    <Text style={styles.resultMetricLabel}>Monthly EMI</Text>
                    <Text style={styles.resultMetricValue}>
                      {formatCurrency(result.original_emi)}
                    </Text>
                    <Text style={styles.resultMetricSub}>Unchanged</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.resultMetricBox}>
                    <Text style={styles.resultMetricLabel}>New Monthly EMI</Text>
                    <Text style={styles.resultMetricValue}>
                      {formatCurrency(result.new_emi_amount)}
                    </Text>
                    <Text style={styles.resultMetricSub}>
                      Down from {formatCurrency(result.original_emi)}
                    </Text>
                  </View>
                  <View style={styles.resultMetricBox}>
                    <Text style={styles.resultMetricLabel}>Monthly Relief</Text>
                    <Text style={[styles.resultMetricValue, { color: colors.success[600] }]}>
                      -{formatCurrency(result.original_emi - result.new_emi_amount)}/mo
                    </Text>
                    <Text style={styles.resultMetricSub}>Freed monthly cash</Text>
                  </View>
                </>
              )}
            </View>

            {/* Smart Advisor Recommendation */}
            <View style={styles.recommendationBox}>
              <View style={styles.rowCenter}>
                <ShieldCheck size={18} color="#047857" />
                <Text style={styles.recommendationTitle}>Financial Advisor Verdict</Text>
              </View>
              <Text style={styles.recommendationBody}>{result.recommendation_reason}</Text>
            </View>
          </View>
        )}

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
  loanInfoCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loanName: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  loanLender: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  rateBadge: {
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  rateBadgeText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: colors.primary[700],
  },
  loanDivider: {
    height: 1,
    backgroundColor: colors.gray[100],
    marginVertical: Layout.spacing.md,
  },
  loanStatLabel: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
  },
  loanStatValue: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginTop: 2,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.sm,
  },
  cardTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: Layout.spacing.md,
  },
  quickPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.spacing.xs,
    marginTop: Layout.spacing.xs,
  },
  quickPill: {
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 6,
    borderRadius: Layout.radius.full,
    borderWidth: 1,
    borderColor: colors.gray[200],
    backgroundColor: colors.gray[50],
  },
  quickPillSelected: {
    backgroundColor: colors.primary[600],
    borderColor: colors.primary[600],
  },
  quickPillText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: colors.gray[700],
  },
  quickPillTextSelected: {
    color: '#FFFFFF',
    fontFamily: Typography.family.bold,
  },
  strategyRow: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
  },
  strategyOption: {
    flex: 1,
    backgroundColor: colors.gray[50],
    borderWidth: 1.5,
    borderColor: colors.gray[200],
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
    alignItems: 'center',
  },
  strategyOptionSelected: {
    borderColor: colors.primary[600],
    backgroundColor: isDark ? `${colors.primary[500]}15` : colors.primary[50],
  },
  strategyLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[700],
    marginTop: Layout.spacing.xs,
  },
  strategyLabelSelected: {
    color: colors.primary[700],
  },
  strategyDesc: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    textAlign: 'center',
    marginTop: 4,
  },
  resultCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.md,
    ...Layout.shadows.sm,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Layout.spacing.md,
  },
  resultTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  savingsHero: {
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#A7F3D0',
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
  },
  savingsHeroLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: '#065F46',
  },
  savingsHeroValue: {
    fontSize: 26,
    fontFamily: Typography.family.bold,
    color: '#047857',
    marginTop: 4,
  },
  resultsGrid: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
    marginBottom: Layout.spacing.md,
  },
  resultMetricBox: {
    flex: 1,
    backgroundColor: colors.gray[50],
    padding: Layout.spacing.md,
    borderRadius: Layout.radius.md,
  },
  resultMetricLabel: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: colors.gray[500],
  },
  resultMetricValue: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginTop: 2,
  },
  resultMetricSub: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  recommendationBox: {
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#F0FDF4',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#DCFCE7',
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
  },
  recommendationTitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: '#065F46',
  },
  recommendationBody: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: '#047857',
    marginTop: 4,
    lineHeight: 16,
  },
});
