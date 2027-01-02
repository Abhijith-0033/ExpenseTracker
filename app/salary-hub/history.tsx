import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { ArrowLeft, Calendar, ChevronRight } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { buildSalaryCycleDetailParams } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import { getAllSalaryCycles, SalaryCycleRow } from '../../services/salary/salaryEngine';
import { formatCurrency } from '../../utils/currency';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { EmptyState } from '../../components/shared/EmptyState';

export default function SalaryHistoryScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const [cycles, setCycles] = useState<SalaryCycleRow[]>([]);

  const load = useCallback(async () => {
    const rows = await getAllSalaryCycles();
    setCycles(rows);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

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
        <Text style={[styles.title, { color: colors.gray[900] }]}>Cycle History</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={cycles}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: Layout.spacing.md, gap: 12 }}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={true}
        ListEmptyComponent={
          <EmptyState
            icon={<Calendar size={26} color={colors.primary[600]} />}
            title="No Salary Cycles Recorded"
            description="Your past payday cycles, adherence scores, and surplus sweeps will appear here."
          />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(buildSalaryCycleDetailParams(item.id))}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.cycleDates, { color: colors.gray[900] }]}>
                {item.cycle_start} → {item.cycle_end}
              </Text>
              <Text style={[styles.cycleSub, { color: colors.gray[500] }]}>
                Credited: {formatCurrency(item.actual_salary)} · Surplus: {formatCurrency(item.surplus_amount)}
              </Text>
            </View>
            <StatusBadge
              label={`${Math.round(item.adherence_score ?? 0)}%`}
              color={(item.adherence_score ?? 0) >= 80 ? colors.success[600] : colors.warning[600]}
            />
            <ChevronRight size={16} color={colors.gray[400]} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  backBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: 1, ...Layout.shadows.sm },
  cycleDates: { fontSize: 14, fontFamily: Typography.family.bold },
  cycleSub: { fontSize: 12, fontFamily: Typography.family.regular, marginTop: 2 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
