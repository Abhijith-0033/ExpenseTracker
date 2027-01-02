import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { ArrowLeft, CheckCircle2, Plus, X } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  Account,
  addDebtPerson,
  Debt,
  deleteDebtPerson,
  getAccounts,
  getDebts,
  settleDebtCompletely,
} from '../../services/database';
import { getDebtSummary } from '../../services/debts';
import { DebtCard } from '../../components/DebtCard';
import { formatCurrency } from '../../utils/currency';
import { AccountSelector } from '../../components/AccountSelector';
import { SettleDebtModal } from '../../components/debt/SettleDebtModal';
import { Snackbar } from '../../components/Snackbar';
import { safeBack } from '../../utils/navigation';

const QUICK_AMOUNTS = [100, 500, 1000, 5000];

export default function DebtsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();
  const initialType = (params.type as 'debt' | 'receivable') || 'debt';

  const [activeTab, setActiveTab] = useState<'debt' | 'receivable'>(initialType);
  const [statusFilter, setStatusFilter] = useState<'active' | 'completed'>('active');
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({ totalDebt: 0, totalReceivable: 0, netPosition: 0 });
  const [accounts, setAccounts] = useState<Account[]>([]);

  // Quick Add Modal State
  const [isModalVisible, setModalVisible] = useState(false);
  const [newDirection, setNewDirection] = useState<'debt' | 'receivable'>(initialType);
  const [newName, setNewName] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savingAdd, setSavingAdd] = useState(false);

  // Quick Settle Modal State
  const [settleTarget, setSettleTarget] = useState<Debt | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const fetchData = React.useCallback(async () => {
    try {
      const [data, sum, accs] = await Promise.all([
        getDebts(activeTab),
        getDebtSummary(),
        getAccounts(),
      ]);
      setDebts(data);
      setSummary(sum);
      setAccounts(accs.filter((a) => a.type !== 'meta_categories' && !(a as any).is_system));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useFocusEffect(
    React.useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const activeList = useMemo(() => debts.filter((d) => (d.amount ?? 0) > 0), [debts]);
  const completedList = useMemo(() => debts.filter((d) => (d.amount ?? 0) <= 0), [debts]);
  const displayedDebts = statusFilter === 'active' ? activeList : completedList;

  const openAddModal = () => {
    setNewDirection(activeTab);
    setNewName('');
    setNewAmount('');
    setNewNotes('');
    setSelectedAccountId(null);
    setErrors({});
    setModalVisible(true);
  };

  const handleAdd = async () => {
    if (savingAdd) return;
    if (!newName.trim()) {
      setErrors({ name: 'Person name is required' });
      return;
    }
    setErrors({});
    setSavingAdd(true);
    try {
      await addDebtPerson(
        newName.trim(),
        newDirection,
        newNotes.trim(),
        parseFloat(newAmount) || 0,
        selectedAccountId ?? undefined
      );
      setModalVisible(false);
      setActiveTab(newDirection);
      setStatusFilter('active');
      await Promise.all([fetchData(), refreshData()]);
      setSnackMsg('Debt record saved');
    } catch (_e) {
      Alert.alert('Error', 'Failed to add debt entry');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleSettleConfirm = async (accountId: number | null, note: string) => {
    if (!settleTarget) return;
    try {
      const settled = await settleDebtCompletely(settleTarget.id, accountId, note);
      const targetName = settleTarget.name;
      const isRec = settleTarget.type === 'receivable';
      setSettleTarget(null);
      await Promise.all([fetchData(), refreshData()]);
      const acc = accounts.find((a) => a.id === accountId);
      setSnackMsg(
        acc
          ? `${targetName} settled (${formatCurrency(settled)} ${
              isRec ? 'added to' : 'paid from'
            } ${acc.name})`
          : `${targetName} marked completed`
      );
    } catch (e: any) {
      Alert.alert('Error', e?.message === 'ALREADY_SETTLED' ? 'Already settled' : 'Failed to settle debt');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteDebtPerson(id);
      await Promise.all([fetchData(), refreshData()]);
      setSnackMsg('Entry deleted');
    } catch (_e) {
      Alert.alert('Error', 'Failed to delete entry');
    }
  };

  const currentTotal = activeTab === 'debt' ? summary.totalDebt : summary.totalReceivable;

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <StatusBar barStyle="dark-content" />

        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.white }]}>
          <Pressable onPress={() => safeBack(router)} style={styles.backBtn}>
            <ArrowLeft size={24} color={colors.gray[900]} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Debt Tracker</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Direction Tabs */}
        <View style={[styles.tabs, { backgroundColor: colors.gray[200] }]}>
          <Pressable
            style={[
              styles.tab,
              activeTab === 'debt' && [styles.activeTab, { backgroundColor: colors.white }],
            ]}
            onPress={() => setActiveTab('debt')}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === 'debt' ? colors.gray[900] : colors.gray[500] },
              ]}
            >
              You Owe (Debts)
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.tab,
              activeTab === 'receivable' && [styles.activeTab, { backgroundColor: colors.white }],
            ]}
            onPress={() => setActiveTab('receivable')}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === 'receivable' ? colors.gray[900] : colors.gray[500] },
              ]}
            >
              Owed To You
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary[600]} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Summary Card */}
            <View style={styles.summaryRow}>
              <View
                style={[
                  styles.summaryCard,
                  {
                    backgroundColor:
                      activeTab === 'debt' ? `${colors.danger[500]}14` : `${colors.success[500]}14`,
                  },
                ]}
              >
                <Text style={[styles.summaryLabel, { color: colors.gray[600] }]}>
                  {activeTab === 'debt' ? 'TOTAL YOU OWE' : 'TOTAL OWED TO YOU'}
                </Text>
                <Text
                  style={[
                    styles.summaryValue,
                    { color: activeTab === 'debt' ? colors.danger[600] : colors.success[600] },
                  ]}
                >
                  {formatCurrency(currentTotal)}
                </Text>
              </View>
            </View>

            {/* Active vs Completed Filter */}
            <View style={styles.statusRow}>
              <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>
                {activeTab === 'debt' ? 'People You Owe' : 'People Who Owe You'}
              </Text>
              <View style={[styles.statusPills, { backgroundColor: colors.gray[200], borderRadius: radius.full }]}>
                <Pressable
                  onPress={() => setStatusFilter('active')}
                  style={[
                    styles.statusPill,
                    statusFilter === 'active' && { backgroundColor: colors.white },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: statusFilter === 'active' ? colors.gray[900] : colors.gray[500] },
                    ]}
                  >
                    Active ({activeList.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setStatusFilter('completed')}
                  style={[
                    styles.statusPill,
                    statusFilter === 'completed' && { backgroundColor: colors.white },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: statusFilter === 'completed' ? colors.success[600] : colors.gray[500] },
                    ]}
                  >
                    Settled ({completedList.length})
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Debt List */}
            {displayedDebts.length === 0 ? (
              <View style={styles.emptyState}>
                {statusFilter === 'completed' ? (
                  <CheckCircle2 size={34} color={colors.gray[300]} style={{ marginBottom: 8 }} />
                ) : null}
                <Text style={[styles.emptyText, { color: colors.gray[500] }]}>
                  {statusFilter === 'completed'
                    ? `No settled ${activeTab === 'debt' ? 'debts' : 'receivables'} yet.`
                    : `No active ${activeTab === 'debt' ? 'debts' : 'receivables'} recorded yet.`}
                </Text>
              </View>
            ) : (
              displayedDebts.map((item) => (
                <DebtCard
                  key={item.id}
                  item={item}
                  onPress={() => router.push(`/debts/${item.id}` as any)}
                  onIncrease={() => router.push(`/debts/${item.id}` as any)}
                  onReduce={() => router.push(`/debts/${item.id}` as any)}
                  onSettle={() => setSettleTarget(item)}
                  onDelete={() => handleDelete(item.id)}
                />
              ))
            )}
            <View style={{ height: 96 }} />
          </ScrollView>
        )}

        {/* FAB */}
        <Pressable
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: colors.primary[600] },
            pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] },
          ]}
          onPress={openAddModal}
        >
          <Plus size={28} color="#fff" />
        </Pressable>

        {/* Streamlined 3-Step Add Modal */}
        <Modal visible={isModalVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: colors.white }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>
                  Quick Record Debt
                </Text>
                <Pressable onPress={() => setModalVisible(false)}>
                  <X size={24} color={colors.gray[600]} />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={[styles.stepTag, { color: colors.primary[600] }]}>1. TYPE & PERSON</Text>
                <View style={styles.dirSwitchRow}>
                  <Pressable
                    onPress={() => setNewDirection('debt')}
                    style={[
                      styles.dirPill,
                      {
                        borderColor: newDirection === 'debt' ? colors.danger[500] : colors.gray[200],
                        backgroundColor:
                          newDirection === 'debt' ? `${colors.danger[500]}14` : colors.gray[50],
                        borderRadius: radius.md,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: '700',
                        color: newDirection === 'debt' ? colors.danger[600] : colors.gray[600],
                      }}
                    >
                      I Borrowed
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setNewDirection('receivable')}
                    style={[
                      styles.dirPill,
                      {
                        borderColor:
                          newDirection === 'receivable' ? colors.success[500] : colors.gray[200],
                        backgroundColor:
                          newDirection === 'receivable'
                            ? `${colors.success[500]}14`
                            : colors.gray[50],
                        borderRadius: radius.md,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: '700',
                        color:
                          newDirection === 'receivable' ? colors.success[600] : colors.gray[600],
                      }}
                    >
                      I Lent (They Owe Me)
                    </Text>
                  </Pressable>
                </View>

                <Text style={[styles.label, { color: colors.gray[700] }]}>Person Name *</Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.gray[50],
                      borderColor: errors.name ? colors.danger[500] : colors.gray[200],
                      color: colors.gray[900],
                    },
                  ]}
                  placeholder="Enter person or friend name"
                  placeholderTextColor={colors.gray[400]}
                  value={newName}
                  onChangeText={setNewName}
                />

                <Text style={[styles.stepTag, { color: colors.primary[600] }]}>2. AMOUNT & NOTE</Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.gray[50],
                      borderColor: colors.gray[200],
                      color: colors.gray[900],
                    },
                  ]}
                  placeholder="Amount (₹)"
                  placeholderTextColor={colors.gray[400]}
                  keyboardType="decimal-pad"
                  value={newAmount}
                  onChangeText={setNewAmount}
                />
                <View style={styles.quickAmtRow}>
                  {QUICK_AMOUNTS.map((amt) => (
                    <Pressable
                      key={amt}
                      onPress={() => setNewAmount(String(amt))}
                      style={({ pressed }) => [
                        styles.quickAmtChip,
                        {
                          backgroundColor:
                            newAmount === String(amt) ? `${colors.primary[500]}18` : colors.gray[100],
                          borderColor:
                            newAmount === String(amt) ? colors.primary[600] : colors.gray[200],
                          borderRadius: radius.full,
                        },
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color:
                            newAmount === String(amt) ? colors.primary[600] : colors.gray[700],
                        }}
                      >
                        {formatCurrency(amt)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={[styles.stepTag, { color: colors.primary[600] }]}>
                  3. LINK ACCOUNT (OPTIONAL)
                </Text>
                <AccountSelector
                  accounts={accounts}
                  selectedAccountId={selectedAccountId}
                  onSelect={(accId) => setSelectedAccountId(accId)}
                />

                <Text style={[styles.label, { color: colors.gray[700], marginTop: 16 }]}>
                  Notes (Optional)
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.gray[50],
                      borderColor: colors.gray[200],
                      color: colors.gray[900],
                    },
                  ]}
                  placeholder="Add optional details..."
                  placeholderTextColor={colors.gray[400]}
                  value={newNotes}
                  onChangeText={setNewNotes}
                />

                <Pressable
                  style={({ pressed }) => [
                    styles.saveBtn,
                    { backgroundColor: colors.primary[600] },
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={handleAdd}
                  disabled={savingAdd}
                >
                  {savingAdd ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.saveBtnText}>Save Entry</Text>
                  )}
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Quick 1-Tap Settle Completely Sheet */}
        {settleTarget && (
          <SettleDebtModal
            visible={!!settleTarget}
            debtName={settleTarget.name}
            remainingAmount={settleTarget.amount}
            isReceivable={settleTarget.type === 'receivable'}
            accounts={accounts}
            onConfirm={handleSettleConfirm}
            onClose={() => setSettleTarget(null)}
          />
        )}

        <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backBtn: { padding: 8, marginLeft: -8 },
  headerTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tabs: {
    flexDirection: 'row',
    padding: 4,
    margin: 16,
    borderRadius: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 12,
  },
  activeTab: {
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.sm,
  },
  scrollContent: { padding: 16 },
  summaryRow: { marginBottom: 20 },
  summaryCard: {
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  summaryValue: { fontSize: Typography.size.xxxl, fontFamily: Typography.family.bold },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  statusPills: { flexDirection: 'row', padding: 3 },
  statusPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  emptyState: { alignItems: 'center', marginTop: 40 },
  emptyText: { fontFamily: Typography.family.medium },
  fab: {
    position: 'absolute',
    bottom: 30,
    right: 24,
    width: 58,
    height: 58,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: Colors.primary[600],
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  stepTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  dirSwitchRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  dirPill: { flex: 1, borderWidth: 1.5, paddingVertical: 12, alignItems: 'center' },
  label: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, marginBottom: 8 },
  input: {
    padding: 16,
    borderRadius: Layout.radius.lg,
    marginBottom: 12,
    fontSize: Typography.size.md,
    borderWidth: 1,
  },
  quickAmtRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  quickAmtChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
  saveBtn: {
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  saveBtnText: { color: 'white', fontSize: Typography.size.md, fontFamily: Typography.family.bold },
});
