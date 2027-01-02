import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Modal, ActivityIndicator, Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { CreditCard, Clock, CheckCircle2, X, Wallet, ChevronRight } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { getBillsDueInDays, markBillPaid, UpcomingBill } from '../services/upcomingBills';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/currency';
import { parseDate } from '../utils/dateUtils';
import { format, differenceInCalendarDays, startOfDay } from 'date-fns';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// INLINE TOAST / STATUS BANNER
// Replaces Alert.alert for in-app notification feedback
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
interface ToastState {
  visible: boolean;
  message: string;
  type: 'success' | 'error';
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ACCOUNT PICKER BOTTOM SHEET
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
interface AccountPickerSheetProps {
  visible: boolean;
  bill: UpcomingBill | null;
  accounts: { id: number; name: string; balance: number; type: string }[];
  onSelect: (accountId: number) => void;
  onClose: () => void;
  isLoading: boolean;
}

const AccountPickerSheet = ({ visible, bill, accounts, onSelect, onClose, isLoading }: AccountPickerSheetProps) => {
  const { colors, isDark } = useTheme();
  if (!visible || !bill) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={sheetStyles.overlay} onPress={onClose}>
        <Pressable style={[sheetStyles.sheet, { backgroundColor: colors.white }]} onPress={() => {}}>
          {/* Handle */}
          <View style={[sheetStyles.handle, { backgroundColor: colors.gray[300] }]} />

          {/* Header */}
          <View style={sheetStyles.header}>
            <View>
              <Text style={[sheetStyles.title, { color: colors.gray[900] }]}>Pay from which account?</Text>
              <Text style={[sheetStyles.subtitle, { color: colors.gray[500] }]} numberOfLines={1}>
                {bill.name} — {formatCurrency(bill.amount)}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={12} style={[sheetStyles.closeBtn, { backgroundColor: colors.gray[100] }]}>
              <X size={20} color={colors.gray[500]} />
            </TouchableOpacity>
          </View>

          {/* Bill amount pill */}
          <View style={[sheetStyles.amountPill, { backgroundColor: isDark ? `${colors.primary[500]}22` : '#EFF6FF' }]}>
            <Text style={[sheetStyles.amountPillText, { color: isDark ? colors.primary[300] : colors.primary[700] }]}>Amount to deduct: {formatCurrency(bill.amount)}</Text>
          </View>

          {/* Account list */}
          <ScrollView style={sheetStyles.accountList} showsVerticalScrollIndicator={false}>
            {accounts.map((account, idx) => {
              const isLast = idx === accounts.length - 1;
              const insufficientFunds = account.balance < bill.amount;
              return (
                <TouchableOpacity
                  key={account.id}
                  style={[
                    sheetStyles.accountRow,
                    !isLast && [sheetStyles.accountRowBorder, { borderBottomColor: colors.gray[100] }],
                    insufficientFunds && sheetStyles.accountRowDim,
                  ]}
                  onPress={() => !isLoading && onSelect(account.id)}
                  disabled={isLoading}
                  activeOpacity={0.7}
                >
                  <View style={[sheetStyles.accountIcon, { backgroundColor: insufficientFunds ? colors.gray[100] : (isDark ? `${colors.primary[500]}22` : '#EFF6FF') }]}>
                    <Wallet size={18} color={insufficientFunds ? colors.gray[400] : colors.primary[600]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[sheetStyles.accountName, { color: colors.gray[900] }, insufficientFunds && { color: colors.gray[400] }]}>
                      {account.name}
                    </Text>
                    <Text style={[sheetStyles.accountBalance, { color: colors.gray[500] }, insufficientFunds && { color: colors.danger[400] }]}>
                      {insufficientFunds ? 'Insufficient funds · ' : ''}{formatCurrency(account.balance)}
                    </Text>
                  </View>
                  {isLoading ? (
                    <ActivityIndicator size="small" color={colors.primary[500]} />
                  ) : (
                    <ChevronRight size={16} color={insufficientFunds ? colors.gray[300] : colors.gray[400]} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {accounts.length === 0 && (
            <View style={sheetStyles.noAccountsState}>
              <Text style={[sheetStyles.noAccountsText, { color: colors.gray[500] }]}>No accounts found. Please add an account first.</Text>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MAIN WIDGET
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export const UpcomingBillsWidget = ({ hideBalance = false }: { hideBalance?: boolean }) => {
  const router = useRouter();
  const { accounts, refreshData } = useApp();
  const { colors, radius } = useTheme();

  const [bills, setBills] = useState<UpcomingBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedBill, setSelectedBill] = useState<UpcomingBill | null>(null);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);
  const [toast, setToast] = useState<ToastState>({ visible: false, message: '', type: 'success' });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ visible: true, message, type });
    toastTimerRef.current = setTimeout(() => setToast(t => ({ ...t, visible: false })), 3000);
  }, []);

  const loadBills = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getBillsDueInDays(30);
      setBills(data.slice(0, 5));
    } catch (e) {
      console.error('Failed to load upcoming bills in widget:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const handleMarkPaidPress = (bill: UpcomingBill) => {
    if (accounts.length === 0) {
      showToast('Please create an account first to log this payment.', 'error');
      return;
    }
    setSelectedBill(bill);
  };

  const handleAccountSelected = async (accountId: number) => {
    if (!selectedBill || isMarkingPaid) return;

    try {
      setIsMarkingPaid(true);
      await markBillPaid(selectedBill.id, accountId);
      await refreshData();
      await loadBills();
      setSelectedBill(null);
      showToast(`✅ ${selectedBill.name} marked as paid!`, 'success');
    } catch (e: any) {
      console.error('markBillPaid failed:', e);
      setSelectedBill(null);
      showToast(`Failed to record payment: ${e?.message || 'Unknown error'}`, 'error');
    } finally {
      setIsMarkingPaid(false);
    }
  };

  const overdueCount = bills.filter(b => b.status === 'overdue').length;

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.title}>UPCOMING OBLIGATIONS</Text>
          {overdueCount > 0 && (
            <View style={styles.overdueBadge}>
              <Text style={styles.overdueBadgeText}>{overdueCount} OVERDUE</Text>
            </View>
          )}
        </View>
        <TouchableOpacity onPress={() => router.push('/upcoming-bills')}>
          <Text style={styles.viewAllBtnText}>Manage ({bills.length}) →</Text>
        </TouchableOpacity>
      </View>

      {/* Inline Toast */}
      {toast.visible && (
        <View style={[styles.toast, toast.type === 'error' ? styles.toastError : styles.toastSuccess]}>
          <Text style={styles.toastText}>{toast.message}</Text>
        </View>
      )}

      {loading && bills.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={colors.primary[500]} />
        </View>
      ) : bills.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.white, borderColor: colors.gray[100], borderRadius: radius.xl }]}>
          <CreditCard size={28} color={colors.gray[300]} style={{ marginBottom: 8 }} />
          <Text style={[styles.emptyText, { color: colors.gray[500] }]}>No bills due in the next 30 days</Text>
          <TouchableOpacity
            style={styles.addBillLink}
            onPress={() => router.push('/upcoming-bills/add')}
          >
            <Text style={[styles.addBillLinkText, { color: colors.primary[600] }]}>+ Add a Bill</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {bills.map((bill) => {
            const dueDate = parseDate(bill.due_date) ?? new Date();
            const daysLeft = differenceInCalendarDays(dueDate, startOfDay(new Date()));

            let statusColor = colors.success[600];
            let statusBg = '#DCFCE7';
            let statusText = `${daysLeft}d left`;

            if (daysLeft < 0) {
              statusColor = '#DC2626';
              statusBg = '#FEE2E2';
              statusText = 'Overdue';
            } else if (daysLeft === 0) {
              statusColor = '#D97706';
              statusBg = '#FEF3C7';
              statusText = 'Due Today';
            } else if (daysLeft === 1) {
              statusColor = '#D97706';
              statusBg = '#FEF3C7';
              statusText = 'Tomorrow';
            } else if (daysLeft <= 3) {
              statusColor = '#D97706';
              statusBg = '#FEF3C7';
            }

            const isProcessing = isMarkingPaid && selectedBill?.id === bill.id;

            return (
              <View key={bill.id} style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[100], borderRadius: radius.xl }]}>
                <View style={styles.cardTopRow}>
                  <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {statusText}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.payBtn, { backgroundColor: colors.primary[600] }, isProcessing && { opacity: 0.6 }]}
                    disabled={isProcessing}
                    onPress={() => handleMarkPaidPress(bill)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {isProcessing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" style={{ transform: [{ scale: 0.7 }] }} />
                    ) : (
                      <CheckCircle2 size={13} color="#FFFFFF" />
                    )}
                  </TouchableOpacity>
                </View>

                <View style={styles.cardHeader}>
                  <View style={[styles.iconContainer, { backgroundColor: colors.gray[50] }]}>
                    <Text style={{ fontSize: 16 }}>{bill.icon || '📄'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.billName, { color: colors.gray[900] }]} numberOfLines={1}>
                      {bill.name}
                    </Text>
                    <Text style={[styles.dueDateText, { color: colors.gray[400] }]}>Due {format(dueDate, 'dd MMM')}</Text>
                  </View>
                </View>

                <View style={[styles.footer, { borderTopColor: colors.gray[100] }]}>
                  <Text style={[styles.amountText, { color: colors.gray[900] }]}>
                    {hideBalance ? '••••' : formatCurrency(bill.amount)}
                  </Text>
                  <Clock size={12} color={colors.gray[400]} style={{ marginLeft: 'auto' }} />
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Account Picker Bottom Sheet */}
      <AccountPickerSheet
        visible={!!selectedBill}
        bill={selectedBill}
        accounts={accounts}
        onSelect={handleAccountSelected}
        onClose={() => setSelectedBill(null)}
        isLoading={isMarkingPaid}
      />
    </View>
  );
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// STYLES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const sheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 36,
    maxHeight: '75%',
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.gray[300],
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  subtitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  amountPill: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
    alignItems: 'center',
  },
  amountPillText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.primary[700],
  },
  accountList: {
    maxHeight: 320,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    gap: 12,
  },
  accountRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  accountRowDim: {
    opacity: 0.65,
  },
  accountIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accountName: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  accountBalance: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: Colors.gray[500],
    marginTop: 2,
  },
  noAccountsState: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  noAccountsText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: Colors.gray[500],
    textAlign: 'center',
  },
});

const styles = StyleSheet.create({
  container: {
    marginBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  title: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
    color: Colors.gray[400],
    letterSpacing: 0.8,
  },
  viewAllBtnText: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
    color: Colors.primary[600],
  },
  toast: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  toastSuccess: {
    backgroundColor: '#DCFCE7',
  },
  toastError: {
    backgroundColor: '#FEE2E2',
  },
  toastText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  scrollContent: {
    gap: 12,
    paddingRight: 12,
  },
  card: {
    width: 176,
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: 16,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
    justifyContent: 'space-between',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Layout.radius.full,
  },
  statusText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    textTransform: 'uppercase',
  },
  payBtn: {
    width: 26,
    height: 26,
    borderRadius: 12,
    backgroundColor: Colors.primary[600],
    justifyContent: 'center',
    alignItems: 'center',
    ...Layout.shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: Colors.gray[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  billName: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  dueDateText: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: Colors.gray[400],
    marginTop: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.gray[100],
    paddingTop: 8,
  },
  amountText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.gray[100],
    ...Layout.shadows.sm,
  },
  emptyText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: Colors.gray[500],
  },
  addBillLink: {
    marginTop: 8,
  },
  addBillLinkText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.primary[600],
  },
  loadingContainer: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overdueBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Layout.radius.full,
  },
  overdueBadgeText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    color: '#DC2626',
  },
});
