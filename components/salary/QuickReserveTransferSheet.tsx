import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { X, PiggyBank, ShieldCheck, ArrowRightLeft, Wallet } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { formatCurrency } from '../../utils/currency';
import { executeQuickReserveTransfer } from '../../services/salary/salaryEngine';

export type ReserveTransferTarget = 'savings' | 'emergency';

interface QuickReserveTransferSheetProps {
  visible: boolean;
  targetType: ReserveTransferTarget;
  defaultFromAccountId: number | null;
  suggestedAmount?: number;
  onClose: () => void;
  onTransferred: (amount: number, destAccountName: string) => void;
}

const QUICK_PRESETS = [1000, 2000, 5000, 10000];

/**
 * 1-click quick transfer sheet to move funds from Salary / Spend accounts
 * directly into a Savings or Emergency Buffer account.
 */
export const QuickReserveTransferSheet: React.FC<QuickReserveTransferSheetProps> = ({
  visible,
  targetType,
  defaultFromAccountId,
  suggestedAmount = 0,
  onClose,
  onTransferred,
}) => {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { accounts, refreshData } = useApp();

  const [fromId, setFromId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(null);
  const [amountText, setAmountText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const targetAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      const p = (acc.purpose || 'general').toLowerCase();
      if (p === targetType) return true;
      if (p === 'general') {
        const nm = (acc.name || '').toLowerCase();
        const tp = (acc.type || '').toLowerCase();
        if (targetType === 'emergency') {
          return nm.includes('emergency') || tp.includes('emergency');
        }
        return nm.includes('saving') || tp.includes('saving');
      }
      return false;
    });
  }, [accounts, targetType]);

  const sourceAccounts = useMemo(
    () => accounts.filter((acc) => acc.id !== toId),
    [accounts, toId]
  );

  useEffect(() => {
    if (!visible) return;
    const firstTarget = targetAccounts[0] ?? null;
    setToId(firstTarget?.id ?? null);

    const preferredSource =
      accounts.find((a) => a.id === defaultFromAccountId && a.id !== firstTarget?.id) ??
      accounts.find((a) => a.id !== firstTarget?.id && (a.purpose === 'primary_spend' || a.purpose === 'general')) ??
      accounts.find((a) => a.id !== firstTarget?.id) ??
      null;
    setFromId(preferredSource?.id ?? null);

    setAmountText(suggestedAmount > 0 ? String(Math.round(suggestedAmount)) : '2000');
  }, [visible, targetAccounts, accounts, defaultFromAccountId, suggestedAmount]);

  const isEmergency = targetType === 'emergency';
  const accentColor = isEmergency ? colors.primary[600] : colors.success[600];
  const selectedDestAcc = targetAccounts.find((a) => a.id === toId) ?? null;

  const handleTransfer = async () => {
    const amt = parseFloat(amountText) || 0;
    if (!fromId || !toId) {
      Alert.alert('Select Accounts', 'Please choose both source and destination accounts.');
      return;
    }
    if (amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter an amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    try {
      await executeQuickReserveTransfer({
        fromAccountId: fromId,
        toAccountId: toId,
        amount: amt,
        note: isEmergency ? 'Quick Emergency Buffer Top-Up' : 'Quick Savings Reserve Transfer',
      });
      await refreshData();
      onTransferred(amt, selectedDestAcc?.name || (isEmergency ? 'Emergency Fund' : 'Savings'));
    } catch (e: any) {
      Alert.alert(
        'Transfer Failed',
        e?.message === 'INSUFFICIENT_BALANCE'
          ? 'Your source account balance is lower than this transfer amount.'
          : e?.message || 'Failed to complete reserve transfer.'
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
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: isEmergency ? colors.primary[50] : colors.success.bg },
              ]}
            >
              {isEmergency ? (
                <ShieldCheck size={20} color={accentColor} />
              ) : (
                <PiggyBank size={20} color={accentColor} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.gray[900] }]}>
                {isEmergency ? 'Transfer to Emergency Fund' : 'Transfer to Savings'}
              </Text>
              <Text style={[styles.subtitle, { color: colors.gray[500] }]}>
                1-click reserve funding updates your Salary Rule progress
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: colors.gray[100] },
                pressed && styles.pressed,
              ]}
            >
              <X size={18} color={colors.gray[700]} />
            </Pressable>
          </View>

          {targetAccounts.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg },
              ]}
            >
              <Wallet size={26} color={accentColor} />
              <Text style={[styles.emptyTitle, { color: colors.gray[900] }]}>
                No {isEmergency ? 'Emergency' : 'Savings'} Account Tagged
              </Text>
              <Text style={[styles.emptyDesc, { color: colors.gray[500] }]}>
                Create or edit an account and set its Purpose to &quot;{isEmergency ? 'Emergency Fund' : 'Savings Account'}&quot; to enable 1-click transfers.
              </Text>
              <Pressable
                onPress={() => {
                  onClose();
                  router.push(ROUTES.MANAGE_ACCOUNTS as any);
                }}
                style={({ pressed }) => [
                  styles.manageBtn,
                  { backgroundColor: accentColor, borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.manageBtnText}>Go to Accounts</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              <View>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>Amount (₹)</Text>
                <TextInput
                  value={amountText}
                  onChangeText={setAmountText}
                  keyboardType="numeric"
                  placeholder="Enter amount"
                  placeholderTextColor={colors.gray[400]}
                  style={[
                    styles.amountInput,
                    { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200], borderRadius: radius.md },
                  ]}
                />
                <View style={styles.presetRow}>
                  {QUICK_PRESETS.map((amt) => (
                    <Pressable
                      key={amt}
                      onPress={() => setAmountText(String(amt))}
                      style={({ pressed }) => [
                        styles.presetChip,
                        {
                          backgroundColor: parseFloat(amountText) === amt ? `${accentColor}1A` : colors.gray[100],
                          borderColor: parseFloat(amountText) === amt ? accentColor : colors.gray[200],
                          borderRadius: radius.full,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          { color: parseFloat(amountText) === amt ? accentColor : colors.gray[700] },
                        ]}
                      >
                        +₹{amt.toLocaleString('en-IN')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>From Account</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {sourceAccounts.map((acc) => {
                    const active = acc.id === fromId;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => setFromId(acc.id)}
                        style={({ pressed }) => [
                          styles.accChip,
                          {
                            backgroundColor: active ? colors.primary[600] : colors.gray[50],
                            borderColor: active ? colors.primary[600] : colors.gray[200],
                            borderRadius: radius.md,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={[styles.accName, { color: active ? '#FFFFFF' : colors.gray[900] }]}>
                          {acc.name}
                        </Text>
                        <Text style={[styles.accBal, { color: active ? 'rgba(255,255,255,0.8)' : colors.gray[500] }]}>
                          {formatCurrency(acc.balance)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View>
                <Text style={[styles.fieldLabel, { color: colors.gray[600] }]}>
                  To {isEmergency ? 'Emergency' : 'Savings'} Account
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {targetAccounts.map((acc) => {
                    const active = acc.id === toId;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => setToId(acc.id)}
                        style={({ pressed }) => [
                          styles.accChip,
                          {
                            backgroundColor: active ? accentColor : colors.gray[50],
                            borderColor: active ? accentColor : colors.gray[200],
                            borderRadius: radius.md,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={[styles.accName, { color: active ? '#FFFFFF' : colors.gray[900] }]}>
                          {acc.name}
                        </Text>
                        <Text style={[styles.accBal, { color: active ? 'rgba(255,255,255,0.8)' : colors.gray[500] }]}>
                          {formatCurrency(acc.balance)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <Pressable
                onPress={handleTransfer}
                disabled={submitting || !fromId || !toId}
                style={({ pressed }) => [
                  styles.submitBtn,
                  { backgroundColor: accentColor, borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <ArrowRightLeft size={16} color="#FFFFFF" />
                <Text style={styles.submitBtnText}>
                  {submitting
                    ? 'Transferring...'
                    : `Transfer ${formatCurrency(parseFloat(amountText) || 0)} Now`}
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: Layout.spacing.lg, paddingTop: 12, paddingBottom: 28, gap: 16, maxHeight: '82%' },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  subtitle: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 1 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { fontSize: 12, fontFamily: Typography.family.bold, marginBottom: 8 },
  amountInput: {
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 18,
    fontFamily: Typography.family.bold,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  presetChip: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1 },
  presetText: { fontSize: 11, fontFamily: Typography.family.bold },
  accChip: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1.5, minWidth: 110 },
  accName: { fontSize: 12, fontFamily: Typography.family.bold },
  accBal: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    marginTop: 4,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: Typography.family.bold },
  emptyBox: { padding: 20, borderWidth: 1, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 14, fontFamily: Typography.family.bold },
  emptyDesc: { fontSize: 12, fontFamily: Typography.family.regular, textAlign: 'center', lineHeight: 17 },
  manageBtn: { paddingHorizontal: 16, paddingVertical: 12, marginTop: 4 },
  manageBtnText: { color: '#FFFFFF', fontSize: 13, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
