import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Scale, Award, CheckCircle2 } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { FormField } from '../../components/FormField';
import { calculateEMI, computeEffectiveAPR, EMIRecord } from '../../services/emitracker/EMIEngine';

interface Scenario {
  name: string;
  principal: string;
  interest_rate: string;
  tenure_months: string;
  extra_fees: string;
}

export default function CompareLoansScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);

  const [scenarioA, setScenarioA] = useState<Scenario>({
    name: 'Offer A (e.g. HDFC)',
    principal: '2500000',
    interest_rate: '8.5',
    tenure_months: '240',
    extra_fees: '10000',
  });

  const [scenarioB, setScenarioB] = useState<Scenario>({
    name: 'Offer B (e.g. SBI)',
    principal: '2500000',
    interest_rate: '8.75',
    tenure_months: '180',
    extra_fees: '5000',
  });

  const [activeTab, setActiveTab] = useState<'A' | 'B'>('A');

  const calcScenario = (sc: Scenario) => {
    const P = parseFloat(sc.principal) || 0;
    const r = parseFloat(sc.interest_rate) || 0;
    const n = parseInt(sc.tenure_months) || 1;
    const fees = parseFloat(sc.extra_fees) || 0;

    const emi = calculateEMI(P, r, n);
    const totalPayment = emi * n;
    const totalInterest = Math.max(0, totalPayment - P);
    const trueTotalCost = totalPayment + fees;

    const mockRecord: EMIRecord = {
      id: 0,
      name: sc.name,
      lender_name: null,
      principal: P,
      total_amount: totalPayment,
      emi_amount: emi,
      interest_rate: r,
      tenure_months: n,
      start_date: '2026-01-01',
      due_day: 5,
      is_autopay: 0,
      autopay_account_id: null,
      status: 'active',
      category: 'EMI',
      notes: null,
      processing_fee: fees,
      created_at: '',
      updated_at: '',
    };

    const apr = computeEffectiveAPR(mockRecord, []);

    return {
      emi,
      totalInterest,
      trueTotalCost,
      apr,
    };
  };

  const resA = useMemo(() => calcScenario(scenarioA), [scenarioA]);
  const resB = useMemo(() => calcScenario(scenarioB), [scenarioB]);

  const costDiff = Math.abs(resA.trueTotalCost - resB.trueTotalCost);
  const cheaperScenario = resA.trueTotalCost < resB.trueTotalCost ? 'A' : 'B';
  const emiDiff = Math.abs(resA.emi - resB.emi);
  const lowerEmiScenario = resA.emi < resB.emi ? 'A' : 'B';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Compare Loan Offers</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Comparison Result Banner */}
        <View style={styles.winnerCard}>
          <View style={styles.winnerHeader}>
            <Award size={22} color="#10B981" />
            <Text style={styles.winnerTitle}>
              {cheaperScenario === 'A' ? scenarioA.name : scenarioB.name} Saves More
            </Text>
          </View>
          <Text style={styles.winnerBody}>
            Overall, <Text style={{ fontFamily: Typography.family.bold }}>Scenario {cheaperScenario}</Text> saves{' '}
            <Text style={{ fontFamily: Typography.family.bold, color: '#047857' }}>{formatCurrency(costDiff)}</Text>{' '}
            in total borrowing cost across the loan tenure.
          </Text>
          {lowerEmiScenario !== cheaperScenario && (
            <Text style={styles.winnerSub}>
              Note: Scenario {lowerEmiScenario} has a {formatCurrency(emiDiff)} lower monthly EMI due to longer tenure, but costs more in total interest.
            </Text>
          )}
        </View>

        {/* Side-by-Side Comparison Table */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Offer Comparison</Text>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableColHeader, { flex: 1.2 }]}>Metric</Text>
            <Text style={[styles.tableColHeader, { flex: 1, textAlign: 'right' }]}>Offer A</Text>
            <Text style={[styles.tableColHeader, { flex: 1, textAlign: 'right' }]}>Offer B</Text>
          </View>

          <View style={styles.tableRow}>
            <Text style={[styles.tableLabel, { flex: 1.2 }]}>Monthly EMI</Text>
            <Text style={[styles.tableVal, { flex: 1 }, resA.emi < resB.emi && styles.greenText]}>
              {formatCurrency(resA.emi)}
            </Text>
            <Text style={[styles.tableVal, { flex: 1 }, resB.emi < resA.emi && styles.greenText]}>
              {formatCurrency(resB.emi)}
            </Text>
          </View>

          <View style={styles.tableRow}>
            <Text style={[styles.tableLabel, { flex: 1.2 }]}>Total Interest</Text>
            <Text style={[styles.tableVal, { flex: 1 }, resA.totalInterest < resB.totalInterest && styles.greenText]}>
              {formatCurrency(resA.totalInterest)}
            </Text>
            <Text style={[styles.tableVal, { flex: 1 }, resB.totalInterest < resA.totalInterest && styles.greenText]}>
              {formatCurrency(resB.totalInterest)}
            </Text>
          </View>

          <View style={styles.tableRow}>
            <Text style={[styles.tableLabel, { flex: 1.2 }]}>True Total Cost</Text>
            <Text style={[styles.tableVal, { flex: 1, fontFamily: Typography.family.bold }, cheaperScenario === 'A' && styles.greenText]}>
              {formatCurrency(resA.trueTotalCost)}
            </Text>
            <Text style={[styles.tableVal, { flex: 1, fontFamily: Typography.family.bold }, cheaperScenario === 'B' && styles.greenText]}>
              {formatCurrency(resB.trueTotalCost)}
            </Text>
          </View>

          <View style={[styles.tableRow, { borderBottomWidth: 0 }]}>
            <Text style={[styles.tableLabel, { flex: 1.2 }]}>Effective APR</Text>
            <Text style={[styles.tableVal, { flex: 1 }]}>{resA.apr}%</Text>
            <Text style={[styles.tableVal, { flex: 1 }]}>{resB.apr}%</Text>
          </View>
        </View>

        {/* Inputs Segmented Control */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'A' && styles.tabBtnActive]}
            onPress={() => setActiveTab('A')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'A' && styles.tabBtnTextActive]}>
              Edit Scenario A
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'B' && styles.tabBtnActive]}
            onPress={() => setActiveTab('B')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'B' && styles.tabBtnTextActive]}>
              Edit Scenario B
            </Text>
          </TouchableOpacity>
        </View>

        {/* Scenario Input Card */}
        {activeTab === 'A' ? (
          <View style={styles.card}>
            <FormField
              label="Offer Name"
              value={scenarioA.name}
              onChangeText={(text) => setScenarioA({ ...scenarioA, name: text })}
              placeholder="e.g. Bank A"
            />
            <FormField
              label="Loan Amount (₹)"
              value={scenarioA.principal}
              onChangeText={(text) => setScenarioA({ ...scenarioA, principal: text })}
              keyboardType="decimal-pad"
            />
            <FormField
              label="Interest Rate (% p.a.)"
              value={scenarioA.interest_rate}
              onChangeText={(text) => setScenarioA({ ...scenarioA, interest_rate: text })}
              keyboardType="decimal-pad"
            />
            <FormField
              label="Tenure (Months)"
              value={scenarioA.tenure_months}
              onChangeText={(text) => setScenarioA({ ...scenarioA, tenure_months: text })}
              keyboardType="number-pad"
            />
            <FormField
              label="Processing & Other Fees (₹)"
              value={scenarioA.extra_fees}
              onChangeText={(text) => setScenarioA({ ...scenarioA, extra_fees: text })}
              keyboardType="decimal-pad"
            />
          </View>
        ) : (
          <View style={styles.card}>
            <FormField
              label="Offer Name"
              value={scenarioB.name}
              onChangeText={(text) => setScenarioB({ ...scenarioB, name: text })}
              placeholder="e.g. Bank B"
            />
            <FormField
              label="Loan Amount (₹)"
              value={scenarioB.principal}
              onChangeText={(text) => setScenarioB({ ...scenarioB, principal: text })}
              keyboardType="decimal-pad"
            />
            <FormField
              label="Interest Rate (% p.a.)"
              value={scenarioB.interest_rate}
              onChangeText={(text) => setScenarioB({ ...scenarioB, interest_rate: text })}
              keyboardType="decimal-pad"
            />
            <FormField
              label="Tenure (Months)"
              value={scenarioB.tenure_months}
              onChangeText={(text) => setScenarioB({ ...scenarioB, tenure_months: text })}
              keyboardType="number-pad"
            />
            <FormField
              label="Processing & Other Fees (₹)"
              value={scenarioB.extra_fees}
              onChangeText={(text) => setScenarioB({ ...scenarioB, extra_fees: text })}
              keyboardType="decimal-pad"
            />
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
  winnerCard: {
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(16, 185, 129, 0.3)' : '#A7F3D0',
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.md,
  },
  winnerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Layout.spacing.xs,
  },
  winnerTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: '#065F46',
  },
  winnerBody: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    color: colors.gray[700],
    lineHeight: 18,
  },
  winnerSub: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[600],
    marginTop: 8,
    lineHeight: 16,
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
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1.5,
    borderBottomColor: colors.gray[200],
    paddingBottom: Layout.spacing.sm,
    marginBottom: Layout.spacing.xs,
  },
  tableColHeader: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    color: colors.gray[500],
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Layout.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  tableLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[600],
  },
  tableVal: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[900],
    textAlign: 'right',
  },
  greenText: {
    color: '#047857',
    fontFamily: Typography.family.bold,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.gray[200],
    borderRadius: Layout.radius.md,
    padding: 3,
    marginBottom: Layout.spacing.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.radius.sm,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: colors.white,
    ...Layout.shadows.sm,
  },
  tabBtnText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[600],
  },
  tabBtnTextActive: {
    fontFamily: Typography.family.bold,
    color: colors.primary[700],
  },
});
