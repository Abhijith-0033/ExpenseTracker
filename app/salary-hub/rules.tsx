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
import { useRouter } from 'expo-router';
import { ArrowLeft, Plus, Trash2, Check, Flame } from 'lucide-react-native';
import { ASSIGNABLE_BUCKETS, isGoalBucket } from '../../constants/bucketTypes';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  computePlan,
  resolveDailySpendItems,
  RULE_TEMPLATES,
  RuleItemInput,
  validateRuleItems,
} from '../../services/salary/ruleEngine';
import {
  getActiveRuleSet,
  getSalaryProfile,
  saveRuleSet,
} from '../../services/salary/salaryEngine';
import { formatCurrency } from '../../utils/currency';
import { BucketIcon } from '../../components/buckets/BucketIcon';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';

export default function RuleEditorScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { accounts, refreshData } = useApp();

  const [ruleSetId, setRuleSetId] = useState<number | undefined>(undefined);
  const [name, setName] = useState('My Salary Plan');
  const [templateKey, setTemplateKey] = useState('classic_50_30_20');
  const [items, setItems] = useState<RuleItemInput[]>(RULE_TEMPLATES[0].items);
  const [referenceIncome, setReferenceIncome] = useState(0);
  const [preservedRuleMeta, setPreservedRuleMeta] = useState<{
    income_basis: 'received' | 'manual';
    manual_income: number;
    income_category_ids: number[];
    trigger_min_amount: number;
  }>({
    income_basis: 'received',
    manual_income: 0,
    income_category_ids: [],
    trigger_min_amount: 5000,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getActiveRuleSet(), getSalaryProfile()]).then(([active, profile]) => {
      if (profile) setReferenceIncome(profile.monthly_salary);
      if (active) {
        setRuleSetId(active.id);
        setName(active.name);
        setTemplateKey(active.template_key);
        setItems(active.items.length > 0 ? active.items : RULE_TEMPLATES[0].items);
        setPreservedRuleMeta({
          income_basis: active.income_basis ?? 'received',
          manual_income: active.manual_income ?? 0,
          income_category_ids: active.income_category_ids ?? [],
          trigger_min_amount: active.trigger_min_amount ?? 5000,
        });
      }
    });
  }, []);

  const validation = validateRuleItems(items, referenceIncome);
  const previewPlan = computePlan(referenceIncome > 0 ? referenceIncome : 0, items);
  const { selected: dailyPreviewItems } = resolveDailySpendItems(previewPlan.items);
  const dailyPreviewTotal = dailyPreviewItems.reduce((s, i) => s + Math.max(0, i.plannedAmount), 0);
  const dailyPreviewLabels = Array.from(new Set(dailyPreviewItems.map((i) => i.label || i.bucket_type))).join(' + ');

  const applyTemplate = (tplKey: string) => {
    const tpl = RULE_TEMPLATES.find((t) => t.key === tplKey);
    if (!tpl) return;
    setTemplateKey(tpl.key);
    setName(tpl.name);
    setItems(tpl.items.map((x, idx) => ({ ...x, order_index: idx })));
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        bucket_type: 'needs',
        label: 'New Bucket',
        mode: 'percent',
        value: Math.max(0, Math.min(10, validation.remainingPercent)),
        dest_type: 'none',
        dest_id: null,
        order_index: prev.length,
      },
    ]);
  };

  const cycleBucket = (idx: number) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const curIdx = ASSIGNABLE_BUCKETS.findIndex((b) => b.key === item.bucket_type);
        const nextBucket = ASSIGNABLE_BUCKETS[(curIdx + 1) % ASSIGNABLE_BUCKETS.length];
        const canBeDaily = !isGoalBucket(nextBucket.key) && nextBucket.key !== 'debt';
        return {
          ...item,
          bucket_type: nextBucket.key,
          label: nextBucket.label,
          is_daily_allowance: canBeDaily ? item.is_daily_allowance ?? 0 : 0,
        };
      })
    );
  };

  const toggleDailyAllowance = (idx: number) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        return { ...item, is_daily_allowance: item.is_daily_allowance ? 0 : 1 };
      })
    );
  };

  const cycleAccountDest = (idx: number) => {
    if (accounts.length === 0) return;
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (item.dest_type !== 'account' || !item.dest_id) {
          return { ...item, dest_type: 'account', dest_id: accounts[0].id };
        }
        const curAccIdx = accounts.findIndex((a) => a.id === item.dest_id);
        if (curAccIdx === -1 || curAccIdx + 1 >= accounts.length) {
          return { ...item, dest_type: 'none', dest_id: null };
        }
        return { ...item, dest_type: 'account', dest_id: accounts[curAccIdx + 1].id };
      })
    );
  };

  const handleSave = async () => {
    if (!validation.valid) {
      Alert.alert('Check Rule Totals', validation.errors.join('\n'));
      return;
    }
    setSaving(true);
    try {
      await saveRuleSet({
        id: ruleSetId,
        name: name.trim() || 'Salary Rule',
        template_key: templateKey,
        is_active: true,
        income_basis: preservedRuleMeta.income_basis,
        manual_income: preservedRuleMeta.manual_income,
        income_category_ids: preservedRuleMeta.income_category_ids,
        trigger_min_amount: preservedRuleMeta.trigger_min_amount,
        items: items.map((x, idx) => ({
          ...x,
          order_index: idx,
          is_daily_allowance: !isGoalBucket(x.bucket_type) && x.bucket_type !== 'debt' && x.is_daily_allowance ? 1 : 0,
        })),
      });
      await refreshData();
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to save rule');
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
        <Text style={[styles.title, { color: colors.gray[900] }]}>Rule Editor</Text>
        <Pressable
          onPress={addItem}
          style={({ pressed }) => [
            styles.addBtn,
            { backgroundColor: colors.primary[600], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Plus size={19} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {RULE_TEMPLATES.map((tpl) => {
            const active = templateKey === tpl.key;
            return (
              <Pressable
                key={tpl.key}
                onPress={() => applyTemplate(tpl.key)}
                style={({ pressed }) => [
                  styles.tplChip,
                  {
                    backgroundColor: active ? colors.primary[600] : colors.white,
                    borderColor: active ? colors.primary[600] : colors.gray[200],
                    borderRadius: radius.full,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                  {tpl.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Rule set name"
          placeholderTextColor={colors.gray[400]}
          style={[styles.nameInput, { backgroundColor: colors.white, color: colors.gray[900], borderColor: colors.gray[200], borderRadius: radius.lg }]}
        />

        {items.map((item, idx) => {
          const destAcc = item.dest_type === 'account' ? accounts.find((a) => a.id === item.dest_id) : null;
          return (
            <View
              key={`${idx}-${item.bucket_type}`}
              style={[styles.itemCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}
            >
              <View style={styles.itemTop}>
                <View style={styles.bucketSelect}>
                  <Pressable
                    onPress={() => cycleBucket(idx)}
                    style={({ pressed }) => [styles.bucketIconTap, { backgroundColor: colors.gray[100] }, pressed && styles.pressed]}
                  >
                    <BucketIcon bucket={item.bucket_type} size={17} />
                  </Pressable>
                  <TextInput
                    value={item.label}
                    onChangeText={(txt) =>
                      setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, label: txt } : x)))
                    }
                    placeholder="Bucket name"
                    placeholderTextColor={colors.gray[400]}
                    style={[styles.bucketLabelInput, { color: colors.gray[900] }]}
                  />
                </View>
                <Pressable onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))} hitSlop={8}>
                  <Trash2 size={16} color={colors.danger[500]} />
                </Pressable>
              </View>

              {!isGoalBucket(item.bucket_type) && item.bucket_type !== 'debt' && (
                <Pressable
                  onPress={() => toggleDailyAllowance(idx)}
                  style={({ pressed }) => [
                    styles.dailyChip,
                    {
                      backgroundColor: item.is_daily_allowance ? colors.primary[50] : colors.gray[50],
                      borderColor: item.is_daily_allowance ? colors.primary[500] : colors.gray[200],
                      borderRadius: radius.full,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Flame
                    size={13}
                    color={item.is_daily_allowance ? colors.primary[600] : colors.gray[400]}
                  />
                  <Text
                    style={{
                      fontSize: 11,
                      fontFamily: Typography.family.bold,
                      color: item.is_daily_allowance ? colors.primary[700] : colors.gray[500],
                    }}
                  >
                    {item.is_daily_allowance ? 'Daily Spend Pocket (Active)' : 'Use for Daily Spend'}
                  </Text>
                </Pressable>
              )}

              <View style={styles.itemBottom}>
                <View style={[styles.modeToggle, { backgroundColor: colors.gray[100], borderRadius: radius.md }]}>
                  {(['percent', 'fixed'] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() =>
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, mode: m } : x)))
                      }
                      style={[
                        styles.modeBtn,
                        { backgroundColor: item.mode === m ? colors.white : 'transparent', borderRadius: radius.sm },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontFamily: Typography.family.bold, color: item.mode === m ? colors.primary[600] : colors.gray[500] }}>
                        {m === 'percent' ? '%' : '₹'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={String(item.value)}
                  onChangeText={(txt) => {
                    const num = parseFloat(txt) || 0;
                    setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, value: num } : x)));
                  }}
                  keyboardType="numeric"
                  style={[styles.valInput, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />

                <Pressable
                  onPress={() => cycleAccountDest(idx)}
                  style={[styles.destPill, { backgroundColor: colors.gray[100], borderRadius: radius.md }]}
                >
                  <Text style={{ fontSize: 11, fontFamily: Typography.family.medium, color: colors.gray[700] }} numberOfLines={1}>
                    {destAcc ? `→ ${destAcc.name}` : 'Track Only'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        <DisclaimerFooter />
      </ScrollView>

      {/* Sticky Live Remaining % Validation Meter */}
      <View style={[styles.footer, { backgroundColor: colors.white, borderTopColor: colors.gray[200] }]}>
        <View style={styles.meterRow}>
          <Text style={[styles.meterLabel, { color: colors.gray[600] }]}>
            Allocated: {validation.totalPercent}%
          </Text>
          <Text
            style={[
              styles.meterRemain,
              {
                color:
                  validation.remainingPercent < 0
                    ? colors.danger[500]
                    : validation.remainingPercent === 0
                      ? colors.success[600]
                      : colors.warning[600],
              },
            ]}
          >
            {validation.remainingPercent >= 0
              ? `Remaining: ${validation.remainingPercent}%`
              : `Over by ${Math.abs(validation.remainingPercent)}%`}
          </Text>
        </View>

        <View style={[styles.dailyPreviewRow, { backgroundColor: colors.primary[50], borderRadius: radius.sm }]}>
          <Flame size={13} color={colors.primary[600]} />
          <Text style={[styles.dailyPreviewText, { color: colors.primary[700] }]} numberOfLines={1}>
            {dailyPreviewLabels
              ? referenceIncome > 0
                ? `Daily Spend (${dailyPreviewLabels}): ${formatCurrency(dailyPreviewTotal)} (~${formatCurrency(Math.round(dailyPreviewTotal / 30))}/day)`
                : `Daily Spend tracks: ${dailyPreviewLabels}`
              : 'Toggle "Use for Daily Spend" on a bucket (e.g. Lifestyle)'}
          </Text>
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving || !validation.valid}
          style={({ pressed }) => [
            styles.saveBtn,
            {
              backgroundColor: validation.valid ? colors.primary[600] : colors.gray[300],
              borderRadius: radius.md,
            },
            pressed && validation.valid && styles.pressed,
          ]}
        >
          <Check size={18} color="#FFFFFF" />
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Active Rule'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  backBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  addBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 12, paddingBottom: 120 },
  tplChip: { paddingHorizontal: 13, paddingVertical: 8, borderWidth: 1 },
  nameInput: { padding: 13, borderWidth: 1, fontSize: 14, fontFamily: Typography.family.bold },
  itemCard: { padding: 13, borderWidth: 1, gap: 10, ...Layout.shadows.sm },
  itemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bucketSelect: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bucketIconTap: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  bucketLabelInput: { flex: 1, fontSize: 14, fontFamily: Typography.family.bold, paddingVertical: 2 },
  dailyChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1 },
  dailyPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  dailyPreviewText: { flex: 1, fontSize: 11, fontFamily: Typography.family.bold },
  itemBottom: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modeToggle: { flexDirection: 'row', padding: 3 },
  modeBtn: { paddingHorizontal: 10, paddingVertical: 5 },
  valInput: { width: 72, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, textAlign: 'center', fontSize: 13, fontFamily: Typography.family.bold },
  destPill: { flex: 1, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center' },
  footer: { padding: Layout.spacing.md, borderTopWidth: 1, gap: 10 },
  meterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meterLabel: { fontSize: 12, fontFamily: Typography.family.bold },
  meterRemain: { fontSize: 12, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
