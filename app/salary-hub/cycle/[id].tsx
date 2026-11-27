import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Layout, Typography } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';
import { getSalaryCycleById, SalaryCycleRow } from '../../../services/salary/salaryEngine';
import { computeCycleActuals } from '../../../services/salary/salaryQueries';
import { BUCKET_LIST, BucketType } from '../../../constants/bucketTypes';
import { formatCurrency } from '../../../utils/currency';
import { AdherenceRing } from '../../../components/shared/AdherenceRing';
import { BucketIcon } from '../../../components/buckets/BucketIcon';

export default function SalaryCycleDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const cycleId = Number(params.id);
  const { colors, radius } = useTheme();

  const [cycle, setCycle] = useState<SalaryCycleRow | null>(null);
  const [bucketTotals, setBucketTotals] = useState<Record<BucketType, number> | null>(null);

  useEffect(() => {
    if (!cycleId) return;
    getSalaryCycleById(cycleId).then(async (row) => {
      setCycle(row);
      if (row) {
        const actuals = await computeCycleActuals(row.cycle_start, row.cycle_end, []);
        setBucketTotals(actuals.byBucket);
      }
    });
  }, [cycleId]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.title, { color: colors.gray[900] }]}>Cycle Breakdown</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: Layout.spacing.md, gap: 14 }}>
        {cycle && (
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <AdherenceRing score={cycle.adherence_score ?? 0} size={86} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.dates, { color: colors.gray[900] }]}>
                  {cycle.cycle_start} – {cycle.cycle_end}
                </Text>
                <Text style={[styles.meta, { color: colors.gray[600] }]}>
                  Salary Credited: {formatCurrency(cycle.actual_salary)}
                </Text>
                <Text style={[styles.meta, { color: colors.gray[600] }]}>
                  Surplus: {formatCurrency(cycle.surplus_amount)} {cycle.surplus_swept === 1 ? '(Swept)' : ''}
                </Text>
              </View>
            </View>
          </View>
        )}

        {bucketTotals &&
          BUCKET_LIST.filter((b) => (bucketTotals[b.key] ?? 0) > 0).map((b) => (
            <View
              key={b.key}
              style={[styles.rowCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}
            >
              <BucketIcon bucket={b.key} size={18} color={b.color} />
              <Text style={[styles.rowLabel, { color: colors.gray[900] }]}>{b.label}</Text>
              <Text style={[styles.rowAmt, { color: colors.gray[900] }]}>
                {formatCurrency(bucketTotals[b.key] || 0)}
              </Text>
            </View>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  backBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  card: { padding: 16, borderWidth: 1, ...Layout.shadows.sm },
  dates: { fontSize: 15, fontFamily: Typography.family.bold },
  meta: { fontSize: 12, fontFamily: Typography.family.medium, marginTop: 3 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderWidth: 1, ...Layout.shadows.sm },
  rowLabel: { flex: 1, fontSize: 14, fontFamily: Typography.family.bold },
  rowAmt: { fontSize: 14, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
