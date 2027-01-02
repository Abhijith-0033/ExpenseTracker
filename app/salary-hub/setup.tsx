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
import { ArrowLeft, Check } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { getIncomeSources, IncomeSource } from '../../services/database';
import { RULE_TEMPLATES } from '../../services/salary/ruleEngine';
import {
  getActiveRuleSet,
  getSalaryProfile,
  saveRuleSet,
  saveSalaryProfile,
} from '../../services/salary/salaryEngine';
import { clampSalaryDay } from '../../utils/cycleUtils';

export default function SalarySetupScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { accounts } = useApp();

  const [monthlySalary, setMonthlySalary] = useState('');
  const [salaryDay, setSalaryDay] = useState('1');
  const [sources, setSources] = useState<IncomeSource[]>([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState<number[]>([]);
  const [primaryAccountId, setPrimaryAccountId] = useState<number | null>(accounts[0]?.id ?? null);
  const [templateKey, setTemplateKey] = useState('classic_50_30_20');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getIncomeSources(), getSalaryProfile(), getActiveRuleSet()]).then(
      ([srcs, profile, activeRule]) => {
        setSources(srcs);
        if (profile) {
          setMonthlySalary(profile.monthly_salary > 0 ? String(profile.monthly_salary) : '');
          setSalaryDay(String(profile.salary_day || 1));
          setSelectedSourceIds(profile.income_source_ids);
          if (profile.primary_account_id) setPrimaryAccountId(profile.primary_account_id);
        } else {
          const sal = srcs.find((s) => s.name.toLowerCase().includes('salary'));
          if (sal) setSelectedSourceIds([sal.id]);
        }
        if (activeRule?.template_key) {
          setTemplateKey(activeRule.template_key);
        }
      }
    );
  }, []);

  const toggleSource = (id: number) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleFinish = async () => {
    const sal = parseFloat(monthlySalary) || 0;
    const day = clampSalaryDay(parseInt(salaryDay, 10));

    if (sal <= 0) {
      Alert.alert('Expected Salary', 'Enter your monthly net take-home salary.');
      return;
    }

    setSaving(true);
    try {
      await saveSalaryProfile({
        monthly_salary: sal,
        salary_day: day,
        income_source_ids: selectedSourceIds,
        primary_account_id: primaryAccountId,
        auto_detect_enabled: true,
        is_setup_complete: true,
      });

      const existingRule = await getActiveRuleSet();
      const chosenTemplate = RULE_TEMPLATES.find((t) => t.key === templateKey) ?? RULE_TEMPLATES[0];

      if (!existingRule || existingRule.template_key !== templateKey) {
        await saveRuleSet({
          id: existingRule?.id,
          name: chosenTemplate.name,
          template_key: chosenTemplate.key,
          is_active: true,
          income_basis: 'received',
          income_category_ids: selectedSourceIds,
          items: chosenTemplate.items,
        });
      }

      router.back();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to save salary setup');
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
        <Text style={[styles.title, { color: colors.gray[900] }]}>Payday Setup</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>1. Expected Salary & Cycle Day</Text>
          <Text style={[styles.label, { color: colors.gray[600] }]}>Monthly Net Take-Home (₹)</Text>
          <TextInput
            value={monthlySalary}
            onChangeText={setMonthlySalary}
            keyboardType="numeric"
            placeholder="e.g. 60000"
            placeholderTextColor={colors.gray[400]}
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />

          <Text style={[styles.label, { color: colors.gray[600] }]}>Salary Credit Day (1–28)</Text>
          <TextInput
            value={salaryDay}
            onChangeText={setSalaryDay}
            keyboardType="numeric"
            placeholder="1"
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />
        </View>

        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>2. Income Source & Account</Text>
          <Text style={[styles.sub, { color: colors.gray[500] }]}>
            Which Income sources trigger the Salary Allocation Wizard? (Empty = all income)
          </Text>
          <View style={styles.chipWrap}>
            {sources.map((s) => {
              const active = selectedSourceIds.includes(s.id);
              return (
                <Pressable
                  key={s.id}
                  onPress={() => toggleSource(s.id)}
                  style={({ pressed }) => [
                    styles.chip,
                    { backgroundColor: active ? colors.primary[600] : colors.gray[100], borderRadius: radius.full },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                    {s.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.label, { color: colors.gray[600], marginTop: 8 }]}>Default Salary Account</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {accounts.map((a) => {
              const active = a.id === primaryAccountId;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => setPrimaryAccountId(a.id)}
                  style={({ pressed }) => [
                    styles.chip,
                    { backgroundColor: active ? colors.primary[600] : colors.gray[100], borderRadius: radius.full },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                    {a.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>3. Starter Allocation Template</Text>
          {RULE_TEMPLATES.filter((t) => t.key !== 'custom').map((tpl) => {
            const active = tpl.key === templateKey;
            return (
              <Pressable
                key={tpl.key}
                onPress={() => setTemplateKey(tpl.key)}
                style={({ pressed }) => [
                  styles.tplCard,
                  {
                    backgroundColor: active ? `${colors.primary[500]}14` : colors.gray[50],
                    borderColor: active ? colors.primary[600] : colors.gray[200],
                    borderRadius: radius.md,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.tplName, { color: colors.gray[900] }]}>{tpl.name}</Text>
                  <Text style={[styles.tplDesc, { color: colors.gray[500] }]}>{tpl.tagline}</Text>
                </View>
                {active && <Check size={18} color={colors.primary[600]} />}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={handleFinish}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveBtn,
            { backgroundColor: colors.primary[600], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Check size={18} color="#FFFFFF" />
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Salary Setup'}</Text>
        </Pressable>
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
  sectionTitle: { fontSize: 15, fontFamily: Typography.family.bold },
  label: { fontSize: 12, fontFamily: Typography.family.bold },
  sub: { fontSize: 12, fontFamily: Typography.family.regular },
  input: { padding: 12, borderRadius: 12, borderWidth: 1, fontSize: 14, fontFamily: Typography.family.medium },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8 },
  tplCard: { flexDirection: 'row', alignItems: 'center', padding: 12, borderWidth: 1.5, gap: 12 },
  tplName: { fontSize: 13, fontFamily: Typography.family.bold },
  tplDesc: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
