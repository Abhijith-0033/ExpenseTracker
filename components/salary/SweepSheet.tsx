import React, { useEffect, useState } from 'react';
import { View, Text, Modal, StyleSheet, Pressable, ScrollView, Alert } from 'react-native';
import { X, PiggyBank, Check } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { formatCurrency } from '../../utils/currency';
import { executeSurplusSweep, SalaryCycleRow } from '../../services/salary/salaryEngine';
import { getPortfolioSummary, InvestmentHolding } from '../../services/investments/investmentEngine';
import { getGoals, SavingsGoal } from '../../services/savingsGoals';

interface SweepSheetProps {
  visible: boolean;
  cycle: SalaryCycleRow | null;
  defaultFromAccountId: number | null;
  onClose: () => void;
  onSwept: () => void;
}

export const SweepSheet: React.FC<SweepSheetProps> = ({
  visible,
  cycle,
  defaultFromAccountId,
  onClose,
  onSwept,
}) => {
  const { colors, radius } = useTheme();
  const { accounts, refreshData } = useApp();

  const [destType, setDestType] = useState<'account' | 'savings_goal' | 'investment'>('account');
  const [destId, setDestId] = useState<number | null>(null);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [investments, setInvestments] = useState<InvestmentHolding[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const fromAccountId = defaultFromAccountId ?? accounts[0]?.id ?? null;
  const destAccounts = accounts.filter((a) => a.id !== fromAccountId);

  useEffect(() => {
    if (!visible) return;
    Promise.all([getGoals(), getPortfolioSummary(true)]).then(([g, p]) => {
      setGoals(g.filter((x) => x.is_completed === 0));
      setInvestments(p.holdings);
      if (destAccounts.length > 0) {
        setDestType('account');
        setDestId(destAccounts[0].id);
      } else if (g.length > 0) {
        setDestType('savings_goal');
        setDestId(g[0].id);
      } else if (p.holdings.length > 0) {
        setDestType('investment');
        setDestId(p.holdings[0].id);
      }
    });
  }, [visible]);

  if (!cycle) return null;

  const handleSweep = async () => {
    if (!fromAccountId || !destId) {
      Alert.alert('Select Destination', 'Choose a destination account, goal, or investment.');
      return;
    }
    setSubmitting(true);
    try {
      await executeSurplusSweep({
        cycleId: cycle.id,
        amount: cycle.surplus_amount,
        fromAccountId,
        destType,
        destId,
      });
      await refreshData();
      onSwept();
    } catch (e: any) {
      Alert.alert(
        'Sweep Failed',
        e?.message === 'INSUFFICIENT_BALANCE'
          ? 'Source account balance is lower than the surplus amount.'
          : e?.message || 'Failed to sweep surplus'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: colors.white, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
          ]}
          onPress={() => {}}
        >
          <View style={[styles.handle, { backgroundColor: colors.gray[300] }]} />
          <View style={styles.header}>
            <View style={[styles.badgeIcon, { backgroundColor: colors.success.bg }]}>
              <PiggyBank size={20} color={colors.success[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.gray[900] }]}>Sweep Cycle Surplus</Text>
              <Text style={[styles.sub, { color: colors.gray[500] }]}>
                Move {formatCurrency(cycle.surplus_amount)} left from {cycle.cycle_start}
              </Text>
            </View>
            <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.gray[100] }]}>
              <X size={18} color={colors.gray[700]} />
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['account', 'savings_goal', 'investment'] as const).map((t) => {
              const active = destType === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    setDestType(t);
                    if (t === 'account') setDestId(destAccounts[0]?.id ?? null);
                    else if (t === 'savings_goal') setDestId(goals[0]?.id ?? null);
                    else setDestId(investments[0]?.id ?? null);
                  }}
                  style={({ pressed }) => [
                    styles.tabChip,
                    { backgroundColor: active ? colors.primary[600] : colors.gray[100], borderRadius: radius.full },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                    {t === 'account' ? 'Account' : t === 'savings_goal' ? 'Savings Goal' : 'Investment'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 8 }}>
            {destType === 'account' &&
              destAccounts.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => setDestId(a.id)}
                  style={[
                    styles.optRow,
                    {
                      backgroundColor: destId === a.id ? colors.primary[50] : colors.gray[50],
                      borderColor: destId === a.id ? colors.primary[600] : colors.gray[200],
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <Text style={{ color: colors.gray[900], fontFamily: Typography.family.bold, fontSize: 13 }}>
                    {a.name}
                  </Text>
                  <Text style={{ color: colors.gray[500], fontSize: 12 }}>{formatCurrency(a.balance)}</Text>
                </Pressable>
              ))}

            {destType === 'savings_goal' &&
              goals.map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => setDestId(g.id)}
                  style={[
                    styles.optRow,
                    {
                      backgroundColor: destId === g.id ? colors.primary[50] : colors.gray[50],
                      borderColor: destId === g.id ? colors.primary[600] : colors.gray[200],
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <Text style={{ color: colors.gray[900], fontFamily: Typography.family.bold, fontSize: 13 }}>
                    {g.name}
                  </Text>
                  <Text style={{ color: colors.gray[500], fontSize: 12 }}>
                    {formatCurrency(g.current_amount)} / {formatCurrency(g.target_amount)}
                  </Text>
                </Pressable>
              ))}

            {destType === 'investment' &&
              investments.map((inv) => (
                <Pressable
                  key={inv.id}
                  onPress={() => setDestId(inv.id)}
                  style={[
                    styles.optRow,
                    {
                      backgroundColor: destId === inv.id ? colors.primary[50] : colors.gray[50],
                      borderColor: destId === inv.id ? colors.primary[600] : colors.gray[200],
                      borderRadius: radius.md,
                    },
                  ]}
                >
                  <Text style={{ color: colors.gray[900], fontFamily: Typography.family.bold, fontSize: 13 }}>
                    {inv.name}
                  </Text>
                  <Text style={{ color: colors.gray[500], fontSize: 12 }}>{formatCurrency(inv.current_value)}</Text>
                </Pressable>
              ))}
          </ScrollView>

          <Pressable
            onPress={handleSweep}
            disabled={submitting || !destId}
            style={({ pressed }) => [
              styles.confirmBtn,
              { backgroundColor: colors.success[600], borderRadius: radius.md },
              pressed && styles.pressed,
            ]}
          >
            <Check size={17} color="#FFFFFF" />
            <Text style={styles.confirmBtnText}>
              {submitting ? 'Sweeping...' : `Sweep ${formatCurrency(cycle.surplus_amount)} Now`}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: Layout.spacing.lg, paddingTop: 12, paddingBottom: 24, gap: 16 },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badgeIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  sub: { fontSize: 12, fontFamily: Typography.family.regular },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabChip: { paddingHorizontal: 12, paddingVertical: 8 },
  optRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderWidth: 1.5 },
  confirmBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  confirmBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
