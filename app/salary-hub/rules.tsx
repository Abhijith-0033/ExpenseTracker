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
import { ArrowLeft, Plus, Trash2, Check } from 'lucide-react-native';
import { ASSIGNABLE_BUCKETS } from '../../constants/bucketTypes';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  RULE_TEMPLATES,
  RuleItemInput,
  validateRuleItems,
} from '../../services/salary/ruleEngine';
import {
  getActiveRuleSet,
  getSalaryProfile,
  saveRuleSet,
} from '../../services/salary/salaryEngine';
import { BucketIcon } from '../../components/buckets/BucketIcon';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';

export default function RuleEditorScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { accounts } = useApp();

  const [ruleSetId, setRuleSetId] = useState<number | undefined>(undefined);
  const [name, setName] = useState('My Salary Plan');
  const [templateKey, setTemplateKey] = useState('classic_50_30_20');
  const [items, setItems] = useState<RuleItemInput[]>(RULE_TEMPLATES[0].items);
  const [referenceIncome, setReferenceIncome] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getActiveRuleSet(), getSalaryProfile()]).then(([active, profile]) => {
      if (profile) setReferenceIncome(profile.monthly_salary);
      if (active) {
        setRuleSetId(active.id);
        setName(active.name);
        setTemplateKey(active.template_key);
        setItems(active.items.length > 0 ? active.items : RULE_TEMPLATES[0].items);
      }
    });
  }, []);

  const validation = validateRuleItems(items, referenceIncome);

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
        return { ...item, bucket_type: nextBucket.key, label: nextBucket.label };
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
        income_basis: 'received',
        items: items.map((x, idx) => ({ ...x, order_index: idx })),
      });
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
                <Pressable onPress={() => cycleBucket(idx)} style={styles.bucketSelect}>
                  <BucketIcon bucket={item.bucket_type} size={17} />
                  <Text style={[styles.bucketLabel, { color: colors.gray[900] }]}>{item.label}</Text>
                </Pressable>
                <Pressable onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))} hitSlop={8}>
                  <Trash2 size={16} color={colors.danger[500]} />
                </Pressable>
              </View>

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
  itemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bucketSelect: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bucketLabel: { fontSize: 14, fontFamily: Typography.family.bold },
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
