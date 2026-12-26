import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { format } from 'date-fns';
import { ArrowLeft, Search, Check } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { getCachedNavByCode } from '../../services/investments/amfiNavService';
import { createHoldingWithInitialEntry, InvestmentType } from '../../services/investments/investmentEngine';
import { fdMaturityValue, rdMaturityValue } from '../../utils/mathUtils';
import { inferAssetClass } from '../../utils/investmentMath';
import { formatCurrency } from '../../utils/currency';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';

const INVESTMENT_TYPES: { key: InvestmentType; label: string }[] = [
  { key: 'mutual_fund', label: 'Mutual Fund' },
  { key: 'stock', label: 'Stock' },
  { key: 'fd', label: 'Fixed Deposit' },
  { key: 'rd', label: 'Recurring Dep' },
  { key: 'ppf', label: 'PPF' },
  { key: 'epf', label: 'EPF' },
  { key: 'nps', label: 'NPS' },
  { key: 'gold', label: 'Gold / SGB' },
  { key: 'ssy', label: 'SSY' },
  { key: 'other', label: 'Other' },
];

export default function AddInvestmentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ schemeCode?: string }>();
  const { colors, radius } = useTheme();
  const { accounts, refreshData } = useApp();

  const [type, setType] = useState<InvestmentType>('mutual_fund');
  const [name, setName] = useState('');
  const [symbolCode, setSymbolCode] = useState('');
  const [schemeCategory, setSchemeCategory] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [units, setUnits] = useState('');
  const [price, setPrice] = useState('');
  const [interestRate, setInterestRate] = useState('7.0');
  const [tenureMonths, setTenureMonths] = useState('12');
  const [startDate, setStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [maturityDate] = useState('');
  const [deductFromAccount, setDeductFromAccount] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(accounts[0]?.id ?? null);
  const [taxSection, setTaxSection] = useState<string | null>(null);
  const [logTaxNow, setLogTaxNow] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (accounts.length > 0 && !selectedAccountId) {
      setSelectedAccountId(accounts[0].id);
    }
  }, [accounts, selectedAccountId]);

  useEffect(() => {
    if (params.schemeCode) {
      getCachedNavByCode(params.schemeCode).then((scheme) => {
        if (scheme) {
          setType('mutual_fund');
          setName(scheme.scheme_name);
          setSymbolCode(scheme.scheme_code);
          setSchemeCategory(scheme.scheme_category);
          setPrice(scheme.nav.toString());
          if ((scheme.scheme_category || '').toLowerCase().includes('elss')) {
            setTaxSection('80C');
          }
        }
      });
    }
  }, [params.schemeCode]);

  // Auto compute units when amount & price entered for MF/Stock/Gold
  useEffect(() => {
    if (['mutual_fund', 'stock', 'gold'].includes(type)) {
      const a = parseFloat(amount);
      const p = parseFloat(price);
      if (a > 0 && p > 0) {
        setUnits((a / p).toFixed(4));
      }
    }
  }, [amount, price, type]);

  useEffect(() => {
    if (type === 'ppf' || type === 'ssy') setTaxSection('80C');
    else if (type === 'nps') setTaxSection('80CCD(1B)');
  }, [type]);

  const projectedMaturity = useMemo(() => {
    const amt = parseFloat(amount) || 0;
    const rate = parseFloat(interestRate) || 0;
    const months = parseInt(tenureMonths, 10) || 12;
    if (amt <= 0 || !['fd', 'rd'].includes(type)) return null;
    return type === 'fd'
      ? fdMaturityValue(amt, rate, months / 12, 4)
      : rdMaturityValue(amt, rate, months);
  }, [amount, interestRate, tenureMonths, type]);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Missing Name', 'Please enter an investment or scheme name.');
      return;
    }
    const amt = parseFloat(amount) || 0;
    const u = parseFloat(units) || 0;
    const p = parseFloat(price) || 0;

    setSaving(true);
    try {
      await createHoldingWithInitialEntry({
        name: name.trim(),
        type,
        asset_class: inferAssetClass(type, schemeCategory),
        symbol_or_code: symbolCode.trim() || null,
        scheme_category: schemeCategory,
        account_id: selectedAccountId,
        interest_rate: ['fd', 'rd', 'ppf', 'epf', 'ssy'].includes(type)
          ? parseFloat(interestRate) || 7
          : null,
        monthly_installment: type === 'rd' ? amt : null,
        start_date: startDate,
        maturity_date: maturityDate.trim() || null,
        tax_section: taxSection,
        initialAmount: amt,
        initialUnits: u > 0 ? u : undefined,
        initialPrice: p > 0 ? p : undefined,
        deductFromAccount: deductFromAccount && amt > 0,
        logTaxDeduction: logTaxNow && !!taxSection,
      });
      await refreshData();
      router.back();
    } catch (e: any) {
      if (e?.message === 'INSUFFICIENT_BALANCE') {
        Alert.alert('Insufficient Balance', 'Chosen bank account balance is lower than the initial investment amount.');
      } else {
        Alert.alert('Error', e?.message || 'Failed to save investment');
      }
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
        <Text style={[styles.title, { color: colors.gray[900] }]}>Add Holding</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Asset Type Picker */}
        <Text style={[styles.label, { color: colors.gray[700] }]}>Asset Type</Text>
        <View style={styles.typeGrid}>
          {INVESTMENT_TYPES.map((t) => {
            const active = type === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setType(t.key)}
                style={({ pressed }) => [
                  styles.typeChip,
                  {
                    backgroundColor: active ? colors.primary[600] : colors.white,
                    borderColor: active ? colors.primary[600] : colors.gray[200],
                    borderRadius: radius.full,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.typeChipText, { color: active ? '#FFFFFF' : colors.gray[700] }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {type === 'mutual_fund' && (
          <Pressable
            onPress={() =>
              router.push({
                pathname: ROUTES.INVESTMENT_AMFI_SEARCH as any,
                params: { from: 'add' },
              })
            }
            style={({ pressed }) => [
              styles.amfiSearchBtn,
              { backgroundColor: colors.primary[50], borderColor: colors.primary[200], borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <Search size={16} color={colors.primary[600]} />
            <Text style={[styles.amfiSearchText, { color: colors.primary[700] }]}>
              Search & Auto-Fill from AMFI Directory
            </Text>
          </Pressable>
        )}

        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>Name</Text>
          <TextInput
            placeholder={type === 'fd' ? 'e.g. HDFC 1-Yr Fixed Deposit' : 'e.g. Parag Parikh Flexi Cap Direct Growth'}
            placeholderTextColor={colors.gray[400]}
            value={name}
            onChangeText={setName}
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />

          {['mutual_fund', 'stock'].includes(type) && (
            <>
              <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>
                {type === 'mutual_fund' ? 'AMFI Scheme Code (Optional)' : 'Ticker Symbol (Optional)'}
              </Text>
              <TextInput
                placeholder={type === 'mutual_fund' ? 'e.g. 122639' : 'e.g. RELIANCE'}
                placeholderTextColor={colors.gray[400]}
                value={symbolCode}
                onChangeText={setSymbolCode}
                style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
              />
            </>
          )}

          <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>
            {type === 'rd' ? 'First Installment Amount (₹)' : 'Initial Invested Amount (₹)'}
          </Text>
          <TextInput
            placeholder="0"
            placeholderTextColor={colors.gray[400]}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />

          {['mutual_fund', 'stock', 'gold'].includes(type) && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>NAV / Price (₹)</Text>
                <TextInput
                  placeholder="0.00"
                  placeholderTextColor={colors.gray[400]}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>Units / Qty</Text>
                <TextInput
                  placeholder="0.0000"
                  placeholderTextColor={colors.gray[400]}
                  value={units}
                  onChangeText={setUnits}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
            </View>
          )}

          {['fd', 'rd', 'ppf', 'epf', 'ssy'].includes(type) && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>Interest Rate (% p.a.)</Text>
                <TextInput
                  value={interestRate}
                  onChangeText={setInterestRate}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>Tenure (Months)</Text>
                <TextInput
                  value={tenureMonths}
                  onChangeText={setTenureMonths}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
            </View>
          )}

          {projectedMaturity !== null && (
            <View style={[styles.maturityBox, { backgroundColor: colors.success.bg, borderRadius: radius.md }]}>
              <Text style={[styles.maturityLabel, { color: colors.success[700] }]}>
                Projected Maturity ({tenureMonths}m @ {interestRate}%)
              </Text>
              <Text style={[styles.maturityVal, { color: colors.success[700] }]}>
                {formatCurrency(projectedMaturity)}
              </Text>
            </View>
          )}

          <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>Start Date (YYYY-MM-DD)</Text>
          <TextInput
            value={startDate}
            onChangeText={setStartDate}
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={[styles.switchTitle, { color: colors.gray[900] }]}>Deduct from Bank Account</Text>
              <Text style={[styles.switchSub, { color: colors.gray[500] }]}>
                Records an atomic transfer from chosen account without inflating expenses
              </Text>
            </View>
            <Switch
              value={deductFromAccount}
              onValueChange={setDeductFromAccount}
              trackColor={{ false: colors.gray[300], true: colors.primary[200] }}
              thumbColor={deductFromAccount ? colors.primary[600] : colors.gray[100]}
            />
          </View>

          {deductFromAccount && accounts.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
              {accounts.map((acc) => {
                const selected = acc.id === selectedAccountId;
                return (
                  <Pressable
                    key={acc.id}
                    onPress={() => setSelectedAccountId(acc.id)}
                    style={({ pressed }) => [
                      styles.accChip,
                      {
                        backgroundColor: selected ? colors.primary[600] : colors.gray[100],
                        borderRadius: radius.full,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={{ color: selected ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                      {acc.name} ({formatCurrency(acc.balance)})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {taxSection && (
            <View style={styles.switchRow}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={[styles.switchTitle, { color: colors.gray[900] }]}>
                  Sync to Tax Planner ({taxSection})
                </Text>
                <Text style={[styles.switchSub, { color: colors.gray[500] }]}>
                  Logs this deposit under Section {taxSection} for current FY
                </Text>
              </View>
              <Switch
                value={logTaxNow}
                onValueChange={setLogTaxNow}
                trackColor={{ false: colors.gray[300], true: colors.success[200] }}
                thumbColor={logTaxNow ? colors.success[600] : colors.gray[100]}
              />
            </View>
          )}
        </View>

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
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Holding'}</Text>
        </Pressable>

        <DisclaimerFooter />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm + 4,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 12, paddingBottom: 40 },
  label: { fontSize: 13, fontFamily: Typography.family.bold },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1 },
  typeChipText: { fontSize: 12, fontFamily: Typography.family.bold },
  amfiSearchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderWidth: 1,
  },
  amfiSearchText: { fontSize: 13, fontFamily: Typography.family.bold },
  card: { padding: 16, borderWidth: 1, gap: 8, ...Layout.shadows.sm },
  fieldLabel: { fontSize: 12, fontFamily: Typography.family.bold, marginTop: 4 },
  input: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
  },
  maturityBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    marginTop: 4,
  },
  maturityLabel: { fontSize: 12, fontFamily: Typography.family.medium },
  maturityVal: { fontSize: 15, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  switchTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  switchSub: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  accChip: { paddingHorizontal: 12, paddingVertical: 7 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    marginTop: 6,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
