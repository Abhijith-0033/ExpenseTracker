import React, { useEffect, useState } from 'react';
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
import { ArrowLeft, Check } from 'lucide-react-native';
import { Layout, Typography } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';
import { useApp } from '../../../context/AppContext';
import {
  editInvestmentTransaction,
  getHoldingDetail,
  InvestmentHolding,
  recordBonusUnits,
  recordBuyOrSip,
  recordDividendOrInterest,
  recordSellOrMaturity,
} from '../../../services/investments/investmentEngine';
import { formatCurrency } from '../../../utils/currency';

type TxMode = 'buy' | 'sip' | 'sell' | 'maturity' | 'dividend' | 'interest' | 'bonus';

export default function AddEditInvestmentTxScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ investmentId?: string; editTxId?: string; mode?: string }>();
  const investmentId = Number(params.investmentId);
  const editTxId = params.editTxId ? Number(params.editTxId) : null;

  const { colors, radius } = useTheme();
  const { accounts, refreshData } = useApp();

  const [holding, setHolding] = useState<InvestmentHolding | null>(null);
  const [mode, setMode] = useState<TxMode>((params.mode as TxMode) || 'buy');
  const [amount, setAmount] = useState('');
  const [units, setUnits] = useState('');
  const [price, setPrice] = useState('');
  const [fees, setFees] = useState('0');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const [linkBank, setLinkBank] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(accounts[0]?.id ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!investmentId) return;
    getHoldingDetail(investmentId).then(({ holding: h, transactions }) => {
      if (h) {
        setHolding(h);
        if (!editTxId && h.current_price > 0) {
          setPrice(String(h.current_price));
        }
        if (h.account_id && !editTxId) {
          setSelectedAccountId(h.account_id);
        }
      }
      if (editTxId) {
        const existing = transactions.find((t) => t.id === editTxId);
        if (existing) {
          setMode(existing.type as TxMode);
          setAmount(String(existing.amount));
          setUnits(String(existing.units));
          setPrice(String(existing.price_per_unit));
          setFees(String(existing.fees || 0));
          setDate(existing.date);
          setNotes(existing.notes || '');
          setLinkBank(existing.account_id !== null);
          if (existing.account_id) setSelectedAccountId(existing.account_id);
        }
      }
    });
  }, [editTxId, investmentId]);

  useEffect(() => {
    if (['buy', 'sip', 'sell'].includes(mode) && !editTxId) {
      const a = parseFloat(amount);
      const p = parseFloat(price);
      if (a > 0 && p > 0) {
        setUnits((a / p).toFixed(4));
      }
    }
  }, [amount, price, mode, editTxId]);

  const handleSave = async () => {
    const amt = parseFloat(amount) || 0;
    const u = parseFloat(units) || 0;
    const p = parseFloat(price) || 0;
    const f = parseFloat(fees) || 0;

    if (mode === 'bonus' && u <= 0) {
      Alert.alert('Invalid Units', 'Enter bonus units received.');
      return;
    }
    if (mode !== 'bonus' && amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive amount.');
      return;
    }

    setSaving(true);
    try {
      const accId = linkBank ? selectedAccountId : null;
      if (editTxId) {
        await editInvestmentTransaction(editTxId, {
          amount: amt,
          units: u,
          pricePerUnit: p,
          fees: f,
          date,
          accountId: accId,
          notes,
        });
      } else if (mode === 'buy' || mode === 'sip') {
        await recordBuyOrSip({
          investmentId,
          amount: amt,
          units: u > 0 ? u : undefined,
          pricePerUnit: p,
          fees: f,
          date,
          sourceAccountId: accId,
          type: mode,
          notes,
        });
      } else if (mode === 'sell' || mode === 'maturity') {
        await recordSellOrMaturity({
          investmentId,
          amount: amt,
          units: u > 0 ? u : undefined,
          pricePerUnit: p,
          fees: f,
          date,
          destAccountId: accId,
          type: mode,
          notes,
        });
      } else if (mode === 'dividend' || mode === 'interest') {
        await recordDividendOrInterest({
          investmentId,
          amount: amt,
          type: mode,
          date,
          destAccountId: accId,
          notes,
        });
      } else if (mode === 'bonus') {
        await recordBonusUnits({ investmentId, units: u, date, notes });
      }

      await refreshData();
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e?.message === 'INSUFFICIENT_BALANCE' ? 'Insufficient balance in selected bank account.' : e?.message || 'Failed to save transaction');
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
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.gray[900] }]}>
            {editTxId ? 'Edit Investment Entry' : 'Record Investment Entry'}
          </Text>
          {holding && <Text style={[styles.subtitle, { color: colors.gray[500] }]}>{holding.name}</Text>}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {!editTxId && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(['buy', 'sip', 'sell', 'maturity', 'dividend', 'interest', 'bonus'] as TxMode[]).map((m) => {
              const active = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  style={({ pressed }) => [
                    styles.modeChip,
                    {
                      backgroundColor: active ? colors.primary[600] : colors.white,
                      borderColor: active ? colors.primary[600] : colors.gray[200],
                      borderRadius: radius.full,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : colors.gray[700], fontSize: 12, fontFamily: Typography.family.bold }}>
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          {mode !== 'bonus' && (
            <>
              <Text style={[styles.label, { color: colors.gray[600] }]}>Amount (₹)</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.gray[400]}
                style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
              />
            </>
          )}

          {['buy', 'sip', 'sell', 'bonus'].includes(mode) && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {mode !== 'bonus' && (
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.gray[600] }]}>NAV / Price</Text>
                  <TextInput
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="numeric"
                    style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                  />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.gray[600] }]}>Units / Qty</Text>
                <TextInput
                  value={units}
                  onChangeText={setUnits}
                  keyboardType="numeric"
                  style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
                />
              </View>
            </View>
          )}

          <Text style={[styles.label, { color: colors.gray[600] }]}>Date (YYYY-MM-DD)</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />

          <Text style={[styles.label, { color: colors.gray[600] }]}>Notes (Optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Brokerage order ID or folio note"
            placeholderTextColor={colors.gray[400]}
            style={[styles.input, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
          />

          {mode !== 'bonus' && (
            <>
              <View style={styles.switchRow}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={[styles.switchTitle, { color: colors.gray[900] }]}>
                    {['buy', 'sip'].includes(mode) ? 'Deduct from Bank Account' : 'Credit to Bank Account'}
                  </Text>
                </View>
                <Switch
                  value={linkBank}
                  onValueChange={setLinkBank}
                  trackColor={{ false: colors.gray[300], true: colors.primary[200] }}
                  thumbColor={linkBank ? colors.primary[600] : colors.gray[100]}
                />
              </View>

              {linkBank && accounts.length > 0 && (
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
            </>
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
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Entry'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  backBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  subtitle: { fontSize: 12, fontFamily: Typography.family.regular },
  scrollContent: { padding: Layout.spacing.md, gap: 14, paddingBottom: 40 },
  modeChip: { paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1 },
  card: { padding: 16, borderWidth: 1, gap: 8, ...Layout.shadows.sm },
  label: { fontSize: 12, fontFamily: Typography.family.bold, marginTop: 4 },
  input: { padding: 12, borderRadius: 10, borderWidth: 1, fontSize: Typography.size.sm, fontFamily: Typography.family.medium },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  switchTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  accChip: { paddingHorizontal: 12, paddingVertical: 7 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15 },
  saveBtnText: { color: '#FFFFFF', fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
