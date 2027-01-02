import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { format } from 'date-fns';
import { ArrowLeft, Check } from 'lucide-react-native';
import { Layout, Typography } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';
import { useApp } from '../../../context/AppContext';
import { getPortfolioSummary, InvestmentHolding } from '../../../services/investments/investmentEngine';
import { createSipPlan, SipPlan } from '../../../services/investments/sipEngine';
import { EmptyState } from '../../../components/shared/EmptyState';
import { ROUTES } from '../../../constants/routes';

export default function AddSipPlanScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ investmentId?: string }>();
  const { colors, radius } = useTheme();
  const { accounts } = useApp();

  const [holdings, setHoldings] = useState<InvestmentHolding[]>([]);
  const [selectedHoldingId, setSelectedHoldingId] = useState<number | null>(
    params.investmentId ? Number(params.investmentId) : null
  );
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<SipPlan['frequency']>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState('5');
  const [stepUpPercent, setStepUpPercent] = useState('0');
  const [startDate, setStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(accounts[0]?.id ?? null);
  const [autoMode, setAutoMode] = useState<SipPlan['auto_mode']>('confirm');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPortfolioSummary(true).then((sum) => {
      setHoldings(sum.holdings);
      if (!selectedHoldingId && sum.holdings.length > 0) {
        setSelectedHoldingId(sum.holdings[0].id);
      }
    });
  }, [selectedHoldingId]);

  const handleSave = async () => {
    const amt = parseFloat(amount);
    const day = Math.max(1, Math.min(28, parseInt(dayOfMonth, 10) || 5));
    const step = parseFloat(stepUpPercent) || 0;

    if (!selectedHoldingId) {
      Alert.alert('Select Holding', 'Choose an investment holding first.');
      return;
    }
    if (!amt || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive SIP amount.');
      return;
    }

    setSaving(true);
    try {
      await createSipPlan({
        investment_id: selectedHoldingId,
        amount: amt,
        frequency,
        day_of_month: day,
        start_date: startDate,
        step_up_percent: step,
        account_id: selectedAccountId,
        auto_mode: autoMode,
      });
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to save SIP schedule');
    } finally {
      setSaving(false);
    }
  };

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
        <Text style={[styles.title, { color: colors.gray[900] }]}>New SIP Schedule</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {holdings.length === 0 ? (
          <EmptyState
            icon={<Check size={24} color={colors.primary[600]} />}
            title="Create a Holding First"
            description="Add a Mutual Fund, RD, or Gold holding before attaching a recurring SIP plan."
            actionLabel="Add Holding"
            onAction={() => router.replace(ROUTES.INVESTMENT_ADD as any)}
          />
        ) : (
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
            <Text style={[styles.label, { color: colors.gray[700] }]}>Investment Holding</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {holdings.map((h) => {
                const active = h.id === selectedHoldingId;
                return (
                  <Pressable
                    key={h.id}
                    onPress={() => setSelectedHoldingId(h.id)}
                    style={({ pressed }) => [
                      styles.chip,
                      { backgroundColor: active ? colors.primary[600] : colors.gray[100], borderRadius: radius.full },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                      {h.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, { color: colors.gray[700] }]}>SIP Installment (₹)</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="e.g. 5000"
              placeholderTextColor={colors.gray[400]}
              style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
            />

            <Text style={[styles.label, { color: colors.gray[700] }]}>Frequency</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['weekly', 'monthly', 'quarterly'] as SipPlan['frequency'][]).map((f) => {
                const active = frequency === f;
                return (
                  <Pressable
                    key={f}
                    onPress={() => setFrequency(f)}
                    style={({ pressed }) => [
                      styles.freqChip,
                      { backgroundColor: active ? colors.primary[600] : colors.gray[100], borderRadius: radius.md },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                      {f.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.gray[700] }]}>Day (1–28)</Text>
                <TextInput
                  value={dayOfMonth}
                  onChangeText={setDayOfMonth}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.gray[700] }]}>Annual Step-up (%)</Text>
                <TextInput
                  value={stepUpPercent}
                  onChangeText={setStepUpPercent}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.gray[700] }]}>Next Due Date (YYYY-MM-DD)</Text>
            <TextInput
              value={startDate}
              onChangeText={setStartDate}
              style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
            />

            <Text style={[styles.label, { color: colors.gray[700] }]}>Debit Account</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {accounts.map((acc) => {
                const active = acc.id === selectedAccountId;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setSelectedAccountId(acc.id)}
                    style={({ pressed }) => [
                      styles.chip,
                      { backgroundColor: active ? colors.primary[600] : colors.gray[100], borderRadius: radius.full },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.label, { color: colors.gray[700] }]}>Execution Mode</Text>
            {(
              [
                { k: 'confirm', label: 'Ask Before Debit (Notification Actions)' },
                { k: 'auto_nav', label: 'Auto-Log with Cached NAV' },
                { k: 'auto_pending', label: 'Auto-Log Amount (Settle Units Later)' },
              ] as { k: SipPlan['auto_mode']; label: string }[]
            ).map((opt) => {
              const active = autoMode === opt.k;
              return (
                <Pressable
                  key={opt.k}
                  onPress={() => setAutoMode(opt.k)}
                  style={({ pressed }) => [
                    styles.modeRow,
                    {
                      backgroundColor: active ? `${colors.primary[500]}14` : colors.gray[50],
                      borderColor: active ? colors.primary[600] : colors.gray[200],
                      borderRadius: radius.md,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: colors.gray[900], fontSize: 12, fontFamily: Typography.family.medium, flex: 1 }}>
                    {opt.label}
                  </Text>
                  {active && <Check size={16} color={colors.primary[600]} />}
                </Pressable>
              );
            })}

            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: colors.primary[600], borderRadius: radius.md },
                pressed && styles.pressed,
              ]}
            >
              <Check size={18} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save SIP Plan'}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  backBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 16, paddingBottom: 40 },
  card: { padding: 16, borderWidth: 1, gap: 12, ...Layout.shadows.sm },
  label: { fontSize: 12, fontFamily: Typography.family.bold, marginTop: 4 },
  input: { padding: 12, borderRadius: 12, borderWidth: 1, fontSize: Typography.size.sm, fontFamily: Typography.family.medium },
  chip: { paddingHorizontal: 12, paddingVertical: 8 },
  freqChip: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  modeRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderWidth: 1.5 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, marginTop: 8 },
  saveBtnText: { color: '#FFFFFF', fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
