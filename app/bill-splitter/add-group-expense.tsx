import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  User,
  Calendar as CalendarIcon,
  Check,
  Receipt,
  Trash2,
  X,
  Plus,
  Minus,
  Users,
} from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { evaluateMathExpression } from '../../utils/mathExpression';
import {
  getGroupMembers,
  addExpense,
  getExpenseById,
  updateExpense,
  deleteExpense,
  BillGroupMember,
  CreateExpenseParams,
  MultiPayerEntry,
} from '../../services/billSplitter';
import {
  EXPENSE_CATEGORIES,
  guessCategoryFromTitle,
  toPaise,
  allocate,
  formatPaise,
} from '../../services/billSplitterEngine';
import { ConfirmActionSheet, ConfirmActionType } from '../../components/ConfirmActionSheet';

export default function AddGroupExpenseScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const params = useLocalSearchParams();
  const groupId = parseInt(params.groupId as string, 10);
  const expenseId = params.id ? parseInt(params.id as string, 10) : null;
  const isEditing = !!expenseId;

  // Form State
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('other');
  const [paidBy, setPaidBy] = useState<number | null>(null);
  const [useMultiPayer, setUseMultiPayer] = useState(false);
  const [multiPayers, setMultiPayers] = useState<Record<number, string>>({}); // memberId -> amount str
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Split State: 'equal' | 'exact' | 'shares'
  const [splitMode, setSplitMode] = useState<'equal' | 'exact' | 'shares'>('equal');
  const [selectedMembers, setSelectedMembers] = useState<number[]>([]);
  const [customAmounts, setCustomAmounts] = useState<Record<number, string>>({});
  const [shareWeights, setShareWeights] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState('');

  const [members, setMembers] = useState<BillGroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    actionType: ConfirmActionType;
    onConfirm: () => void;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const m = await getGroupMembers(groupId);
      setMembers(m);

      if (isEditing && expenseId) {
        const exp = await getExpenseById(expenseId);
        if (exp) {
          setTitle(exp.title);
          setAmount(exp.amount.toString());
          setPaidBy(exp.paid_by_member_id);
          setDate(new Date(exp.date));
          setNotes(exp.notes || '');
          setCategory(exp.category || 'other');

          // Multi-Payer
          if (exp.multi_payer) {
            try {
              const parsed: MultiPayerEntry[] = JSON.parse(exp.multi_payer);
              const map: Record<number, string> = {};
              parsed.forEach(p => {
                map[p.memberId] = (p.amountPaise / 100).toString();
              });
              setMultiPayers(map);
              setUseMultiPayer(true);
            } catch (_e) {}
          }

          // Splits
          const involved = exp.splits.map(s => s.member_id);
          setSelectedMembers(involved);

          const mode = (exp.split_mode as any) || 'equal';
          setSplitMode(mode);

          if (mode === 'exact') {
            const amountsMap: Record<number, string> = {};
            exp.splits.forEach(s => {
              amountsMap[s.member_id] = s.amount.toString();
            });
            setCustomAmounts(amountsMap);
          } else if (mode === 'shares') {
            const weightsMap: Record<number, number> = {};
            m.forEach(member => {
              weightsMap[member.id] = 1;
            });
            exp.splits.forEach(sp => {
              weightsMap[sp.member_id] = Math.max(1, Math.round((sp as any).share_weight || 1));
            });
            setShareWeights(weightsMap);
          }
        }
      } else {
        setSelectedMembers(m.map(member => member.id));
        if (m.length > 0) setPaidBy(m[0].id);

        const initialWeights: Record<number, number> = {};
        m.forEach(member => {
          initialWeights[member.id] = 1;
        });
        setShareWeights(initialWeights);
      }
    } catch (_e) {
      Alert.alert('Error', 'Failed to load expense details');
    } finally {
      setLoading(false);
    }
  }, [groupId, isEditing, expenseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle title change & auto-guess category
  const handleTitleChange = (text: string) => {
    setTitle(text);
    if (!isEditing) {
      setCategory(guessCategoryFromTitle(text));
    }
  };

  const parsedAmount = evaluateMathExpression(amount);
  const totalPaise = toPaise(parsedAmount);

  // Multi-Payer handlers
  const handleMultiPayerChange = (memberId: number, val: string) => {
    setMultiPayers(prev => ({ ...prev, [memberId]: val }));
  };

  const totalMultiPaid = useMemo(() => {
    return Object.values(multiPayers).reduce((sum, v) => sum + evaluateMathExpression(v), 0);
  }, [multiPayers]);

  // Splits handlers
  const toggleMemberSelection = (id: number) => {
    if (selectedMembers.includes(id)) {
      if (selectedMembers.length === 1) {
        Alert.alert('Error', 'At least one person must be involved in the split');
        return;
      }
      setSelectedMembers(prev => prev.filter(m => m !== id));
    } else {
      setSelectedMembers(prev => [...prev, id]);
    }
  };

  const handleCustomAmountChange = (id: number, text: string) => {
    setCustomAmounts(prev => ({ ...prev, [id]: text }));
  };

  const totalExactAmount = useMemo(() => {
    return selectedMembers.reduce((sum, id) => {
      return sum + (parseFloat(customAmounts[id]) || 0);
    }, 0);
  }, [selectedMembers, customAmounts]);

  const changeWeight = (id: number, delta: number) => {
    setShareWeights(prev => {
      const current = prev[id] ?? 1;
      const next = Math.max(1, current + delta);
      return { ...prev, [id]: next };
    });
  };

  // Live shares calculation in paise
  const sharesAllocationPaise = useMemo(() => {
    if (splitMode === 'shares') {
      const activeWeights: Record<number, number> = {};
      selectedMembers.forEach(id => {
        activeWeights[id] = shareWeights[id] ?? 1;
      });
      return allocate(totalPaise, activeWeights);
    } else if (splitMode === 'equal') {
      const equalWeights: Record<number, number> = {};
      selectedMembers.forEach(id => {
        equalWeights[id] = 1;
      });
      return allocate(totalPaise, equalWeights);
    }
    return {};
  }, [splitMode, totalPaise, selectedMembers, shareWeights]);

  // Validation
  const isValid = useMemo(() => {
    if (!title.trim()) return false;
    if (parsedAmount <= 0) return false;
    if (selectedMembers.length === 0) return false;

    // Payer validation
    if (useMultiPayer) {
      if (Math.abs(totalMultiPaid - parsedAmount) > 0.05) return false;
    } else {
      if (!paidBy) return false;
    }

    // Split validation
    if (splitMode === 'exact') {
      return Math.abs(totalExactAmount - parsedAmount) < 0.05;
    }

    return true;
  }, [
    title,
    parsedAmount,
    selectedMembers,
    useMultiPayer,
    totalMultiPaid,
    paidBy,
    splitMode,
    totalExactAmount,
  ]);

  const handleSave = async () => {
    if (!isValid) return;
    setSaving(true);

    try {
      let splits: { memberId: number; amount: number }[] = [];
      let multiPayersData: MultiPayerEntry[] | undefined;

      if (splitMode === 'equal' || splitMode === 'shares') {
        splits = Object.entries(sharesAllocationPaise).map(([idStr, paiseVal]) => ({
          memberId: Number(idStr),
          amount: paiseVal / 100,
        }));
      } else {
        splits = selectedMembers.map(id => ({
          memberId: id,
          amount: parseFloat(customAmounts[id]) || 0,
        }));
      }

      if (useMultiPayer) {
        multiPayersData = Object.entries(multiPayers)
          .filter(([, v]) => (parseFloat(v) || 0) > 0)
          .map(([idStr, v]) => ({
            memberId: Number(idStr),
            amountPaise: toPaise(parseFloat(v) || 0),
          }));
      }

      const defaultPayerId = paidBy ?? members[0]?.id ?? 1;

      const expenseParams: CreateExpenseParams = {
        groupId,
        title: title.trim(),
        amount: parsedAmount,
        paidByMemberId: defaultPayerId,
        multiPayers: multiPayersData,
        category,
        splitMode,
        date: date.getTime(),
        notes: notes.trim() || undefined,
        splits,
      };

      if (isEditing && expenseId) {
        await updateExpense(expenseId, expenseParams);
      } else {
        await addExpense(expenseParams);
      }
      router.back();
    } catch (_e) {
      Alert.alert('Error', 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!expenseId) return;

    setConfirmSheet({
      title: 'Delete Expense?',
      description: `Are you sure you want to delete "${title}"? Group balances will be updated immediately.`,
      confirmLabel: 'Delete',
      actionType: 'delete',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          setSaving(true);
          await deleteExpense(expenseId);
          router.back();
        } catch (_e) {
          Alert.alert('Error', 'Failed to delete expense');
          setSaving(false);
        }
      },
    });
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.gray[50] }]}>
        <ActivityIndicator size="large" color={colors.primary[600]} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: colors.gray[50] }]}
    >
      <View style={[styles.header, { backgroundColor: colors.white, borderBottomColor: colors.gray[100] }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>{isEditing ? 'Edit Expense' : 'Add Expense'}</Text>
        {isEditing ? (
          <TouchableOpacity onPress={handleDelete} style={styles.actionBtn}>
            <Trash2 size={22} color={colors.danger[600]} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={() => router.back()} style={styles.actionBtn}>
            <X size={22} color={colors.gray[700]} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Title Input */}
        <View style={styles.mainInputContainer}>
          <View style={[styles.iconCircle, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
            <Receipt size={24} color={colors.primary[600]} />
          </View>
          <TextInput
            style={[styles.titleInput, { color: colors.gray[900] }]}
            placeholder="What was this expense for?"
            placeholderTextColor={colors.gray[400]}
            value={title}
            onChangeText={handleTitleChange}
            autoFocus={!isEditing}
          />
        </View>

        {/* Amount Section */}
        <View style={styles.amountSection}>
          <Text style={[styles.currencySymbol, { color: colors.gray[400] }]}>₹</Text>
          <TextInput
            style={[styles.amountInput, { color: colors.gray[900] }]}
            placeholder="0"
            placeholderTextColor={colors.gray[300]}
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
        </View>

        {/* Category Picker Chips */}
        <View style={styles.categoryPickerSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScroll}>
            {EXPENSE_CATEGORIES.map(cat => {
              const isSelected = category === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.catChip,
                    { backgroundColor: colors.white, borderColor: colors.gray[200] },
                    isSelected && { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50], borderColor: colors.primary[600] },
                  ]}
                  onPress={() => setCategory(cat.id)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.catEmoji}>{cat.emoji}</Text>
                  <Text style={[styles.catLabel, { color: colors.gray[700] }, isSelected && { color: colors.primary[700], fontWeight: '700' }]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Paid By Section */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
          <View style={styles.payerModeHeader}>
            <View style={styles.rowLabel}>
              <User size={18} color={colors.gray[600]} />
              <Text style={[styles.labelText, { color: colors.gray[700] }]}>Paid by</Text>
            </View>

            <View style={[styles.payerToggleRow, { backgroundColor: colors.gray[100] }]}>
              <TouchableOpacity
                style={[styles.modePill, !useMultiPayer && [styles.modePillActive, { backgroundColor: colors.white }]]}
                onPress={() => setUseMultiPayer(false)}
              >
                <Text style={[styles.modePillText, { color: colors.gray[500] }, !useMultiPayer && { color: colors.primary[700], fontWeight: '700' }]}>Single</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modePill, useMultiPayer && [styles.modePillActive, { backgroundColor: colors.white }]]}
                onPress={() => setUseMultiPayer(true)}
              >
                <Text style={[styles.modePillText, { color: colors.gray[500] }, useMultiPayer && { color: colors.primary[700], fontWeight: '700' }]}>Multiple</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!useMultiPayer ? (
            /* Single Payer Chip Selection */
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.payerScroll}>
              {members.map(m => (
                <TouchableOpacity
                  key={m.id}
                  style={[
                    styles.payerChip,
                    { backgroundColor: colors.gray[100], borderColor: colors.gray[200] },
                    paidBy === m.id && { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
                  ]}
                  onPress={() => setPaidBy(m.id)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.payerText, { color: colors.gray[700] }, paidBy === m.id && styles.payerTextActive]}>
                    {m.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            /* Multiple Payers Input List */
            <View style={styles.multiPayerInputsList}>
              {members.map(m => (
                <View key={`payer-${m.id}`} style={styles.multiPayerRow}>
                  <Text style={[styles.multiPayerName, { color: colors.gray[900] }]}>{m.name}</Text>
                  <View style={[styles.multiPayerInputBox, { backgroundColor: colors.gray[50], borderColor: colors.gray[200] }]}>
                    <Text style={[styles.currencyPrefix, { color: colors.gray[500] }]}>₹</Text>
                    <TextInput
                      style={[styles.multiPayerInput, { color: colors.gray[900] }]}
                      placeholder="0"
                      placeholderTextColor={colors.gray[300]}
                      keyboardType="numeric"
                      value={multiPayers[m.id] || ''}
                      onChangeText={val => handleMultiPayerChange(m.id, val)}
                    />
                  </View>
                </View>
              ))}

              <View style={styles.validationRow}>
                <Text style={[styles.validationText, Math.abs(totalMultiPaid - parsedAmount) <= 0.05 ? { color: colors.success[600] } : { color: colors.danger[600] }]}>
                  Paid Total: ₹{totalMultiPaid.toFixed(2)} / ₹{parsedAmount.toFixed(2)}
                </Text>
              </View>
            </View>
          )}

          <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />

          {/* Date Picker */}
          <TouchableOpacity style={styles.dateRow} onPress={() => setShowDatePicker(true)}>
            <View style={styles.rowLabel}>
              <CalendarIcon size={18} color={colors.gray[600]} />
              <Text style={[styles.labelText, { color: colors.gray[700] }]}>Date</Text>
            </View>
            <View style={[styles.dateValue, { backgroundColor: colors.gray[50] }]}>
              <Text style={[styles.dateText, { color: colors.gray[800] }]}>{format(date, 'MMM d, yyyy')}</Text>
            </View>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) setDate(selectedDate);
              }}
            />
          )}
        </View>

        {/* Split Section */}
        <Text style={[styles.sectionHeader, { color: colors.gray[900] }]}>Split With</Text>
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
          {/* 3-Mode Split Toggle */}
          <View style={[styles.splitToggle, { backgroundColor: colors.gray[100] }]}>
            <TouchableOpacity
              style={[styles.toggleBtn, splitMode === 'equal' && [styles.toggleBtnActive, { backgroundColor: colors.white }]]}
              onPress={() => setSplitMode('equal')}
            >
              <Text style={[styles.toggleText, { color: colors.gray[600] }, splitMode === 'equal' && { color: colors.primary[700], fontWeight: '700' }]}>Equally</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.toggleBtn, splitMode === 'exact' && [styles.toggleBtnActive, { backgroundColor: colors.white }]]}
              onPress={() => setSplitMode('exact')}
            >
              <Text style={[styles.toggleText, { color: colors.gray[600] }, splitMode === 'exact' && { color: colors.primary[700], fontWeight: '700' }]}>Exact ₹</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.toggleBtn, splitMode === 'shares' && [styles.toggleBtnActive, { backgroundColor: colors.white }]]}
              onPress={() => setSplitMode('shares')}
            >
              <Text style={[styles.toggleText, { color: colors.gray[600] }, splitMode === 'shares' && { color: colors.primary[700], fontWeight: '700' }]}>Shares</Text>
            </TouchableOpacity>
          </View>

          {/* Members Split Rows */}
          {members.map(member => {
            const isSelected = selectedMembers.includes(member.id);
            const allocatedPaise = sharesAllocationPaise[member.id] || 0;

            return (
              <View key={`split-member-${member.id}`} style={[styles.memberRow, { borderBottomColor: colors.gray[100] }]}>
                <TouchableOpacity
                  style={styles.memberCheck}
                  onPress={() => toggleMemberSelection(member.id)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.checkbox, { borderColor: colors.gray[300] }, isSelected && { backgroundColor: colors.primary[600], borderColor: colors.primary[600] }]}>
                    {isSelected && <Check size={14} color="white" />}
                  </View>
                  <Text style={[styles.memberName, { color: colors.gray[900] }]}>{member.name}</Text>
                </TouchableOpacity>

                {isSelected && (
                  <View style={styles.memberAmount}>
                    {splitMode === 'equal' && (
                      <Text style={[styles.splitAmountText, { color: colors.gray[900] }]}>{formatPaise(allocatedPaise)}</Text>
                    )}

                    {splitMode === 'exact' && (
                      <View style={[styles.customInputContainer, { backgroundColor: colors.gray[50], borderColor: colors.gray[200] }]}>
                        <Text style={[styles.currencyPrefix, { color: colors.gray[500] }]}>₹</Text>
                        <TextInput
                          style={[styles.customInput, { color: colors.gray[900] }]}
                          placeholder="0"
                          placeholderTextColor={colors.gray[300]}
                          keyboardType="numeric"
                          value={customAmounts[member.id] || ''}
                          onChangeText={text => handleCustomAmountChange(member.id, text)}
                        />
                      </View>
                    )}

                    {splitMode === 'shares' && (
                      <View style={styles.sharesControlsRow}>
                        <TouchableOpacity
                          style={[styles.stepperBtn, { backgroundColor: colors.gray[100] }]}
                          onPress={() => changeWeight(member.id, -1)}
                        >
                          <Minus size={14} color={colors.gray[700]} />
                        </TouchableOpacity>

                        <Text style={[styles.shareCount, { color: colors.gray[900] }]}>{shareWeights[member.id] ?? 1}x</Text>

                        <TouchableOpacity
                          style={[styles.stepperBtn, { backgroundColor: colors.gray[100] }]}
                          onPress={() => changeWeight(member.id, 1)}
                        >
                          <Plus size={14} color={colors.gray[700]} />
                        </TouchableOpacity>

                        <Text style={[styles.sharePaisePreview, { color: colors.gray[500] }]}>{formatPaise(allocatedPaise)}</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })}

          {splitMode === 'exact' && (
            <View style={styles.validationRow}>
              <Text style={[styles.validationText, isValid ? { color: colors.success[600] } : { color: colors.danger[600] }]}>
                Total: ₹{totalExactAmount.toFixed(2)} / ₹{parsedAmount.toFixed(2)}
              </Text>
              {!isValid && parsedAmount > 0 && Math.abs(totalExactAmount - parsedAmount) > 0.05 && (
                <Text style={[styles.errorText, { color: colors.danger[600] }]}>
                  {totalExactAmount > parsedAmount
                    ? `Over by ₹${(totalExactAmount - parsedAmount).toFixed(2)}`
                    : `Short by ₹${(parsedAmount - totalExactAmount).toFixed(2)}`}
                </Text>
              )}
            </View>
          )}
        </View>

        {/* Optional Notes */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200] }]}>
          <Text style={[styles.notesLabel, { color: colors.gray[700] }]}>Notes (Optional)</Text>
          <TextInput
            style={[styles.notesInput, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], color: colors.gray[900] }]}
            placeholder="Add bill details, receipts, or notes..."
            placeholderTextColor={colors.gray[400]}
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </View>
      </ScrollView>

      {/* Save Button */}
      <View style={[styles.footer, { backgroundColor: colors.white, borderTopColor: colors.gray[100] }]}>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: colors.primary[600] }, (!isValid || saving) && { backgroundColor: colors.primary[300] }]}
          onPress={handleSave}
          disabled={!isValid || saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>
              {isEditing ? 'Update Expense' : 'Save Expense'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {confirmSheet && (
        <ConfirmActionSheet
          visible={!!confirmSheet}
          title={confirmSheet.title}
          description={confirmSheet.description}
          confirmLabel={confirmSheet.confirmLabel}
          actionType={confirmSheet.actionType}
          onConfirm={confirmSheet.onConfirm}
          onCancel={() => setConfirmSheet(null)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.gray[50],
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.lg,
    paddingTop: 60,
    paddingBottom: Layout.spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  backBtn: {
    padding: Layout.spacing.xs,
    marginLeft: -Layout.spacing.xs,
  },
  headerTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '700',
    color: colors.gray[900],
    flex: 1,
    textAlign: 'center',
  },
  actionBtn: {
    padding: Layout.spacing.xs,
    marginRight: -Layout.spacing.xs,
  },
  scrollContent: {
    padding: Layout.spacing.lg,
    paddingBottom: 120,
  },
  mainInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 24,
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  titleInput: {
    flex: 1,
    fontSize: Typography.size.lg,
    fontWeight: '700',
    color: colors.gray[900],
  },
  amountSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Layout.spacing.md,
  },
  currencySymbol: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.gray[400],
    marginRight: 8,
  },
  amountInput: {
    fontSize: 44,
    fontWeight: '800',
    color: colors.gray[900],
    minWidth: 100,
  },
  categoryPickerSection: {
    marginBottom: Layout.spacing.lg,
  },
  catScroll: {
    gap: Layout.spacing.xs,
    paddingVertical: Layout.spacing.xs,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Layout.radius.full,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.gray[200],
  },
  catChipActive: {
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50],
    borderColor: colors.primary[600],
  },
  catEmoji: {
    fontSize: 14,
    marginRight: 8,
  },
  catLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: colors.gray[700],
  },
  catLabelActive: {
    color: colors.primary[700],
    fontWeight: '700',
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.lg,
    borderWidth: 1,
    borderColor: colors.gray[200],
    ...Layout.shadows.sm,
  },
  payerModeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  rowLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  labelText: {
    fontSize: Typography.size.sm,
    color: colors.gray[700],
    fontWeight: '700',
  },
  payerToggleRow: {
    flexDirection: 'row',
    backgroundColor: colors.gray[100],
    borderRadius: Layout.radius.md,
    padding: 2,
  },
  modePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  modePillActive: {
    backgroundColor: colors.white,
    ...Layout.shadows.sm,
  },
  modePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.gray[500],
  },
  modePillTextActive: {
    color: colors.primary[700],
    fontWeight: '700',
  },
  payerScroll: {
    alignItems: 'center',
    paddingVertical: Layout.spacing.xs,
    gap: Layout.spacing.xs,
  },
  payerChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Layout.radius.full,
    backgroundColor: colors.gray[100],
    borderWidth: 1,
    borderColor: colors.gray[200],
  },
  payerChipActive: {
    backgroundColor: colors.primary[600],
    borderColor: colors.primary[600],
  },
  payerText: {
    fontSize: Typography.size.xs,
    color: colors.gray[700],
    fontWeight: '600',
  },
  payerTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  multiPayerInputsList: {
    gap: Layout.spacing.xs,
    paddingVertical: Layout.spacing.xs,
  },
  multiPayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  multiPayerName: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: colors.gray[900],
  },
  multiPayerInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.gray[50],
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    borderColor: colors.gray[200],
    paddingHorizontal: 12,
    paddingVertical: 4,
    width: 120,
  },
  multiPayerInput: {
    flex: 1,
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: colors.gray[900],
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: colors.gray[100],
    marginVertical: Layout.spacing.sm,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  dateValue: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Layout.radius.md,
    backgroundColor: colors.gray[50],
  },
  dateText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: colors.gray[800],
  },
  sectionHeader: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: colors.gray[900],
    marginBottom: Layout.spacing.xs,
    marginLeft: 4,
  },
  splitToggle: {
    flexDirection: 'row',
    backgroundColor: colors.gray[100],
    borderRadius: Layout.radius.md,
    padding: 3,
    marginBottom: Layout.spacing.md,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: Layout.radius.sm,
  },
  toggleBtnActive: {
    backgroundColor: colors.white,
    ...Layout.shadows.sm,
  },
  toggleText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: colors.gray[600],
  },
  toggleTextActive: {
    color: colors.primary[700],
    fontWeight: '700',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Layout.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  memberCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.gray[300],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkboxChecked: {
    backgroundColor: colors.primary[600],
    borderColor: colors.primary[600],
  },
  memberName: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: colors.gray[900],
  },
  memberAmount: {
    alignItems: 'flex-end',
  },
  splitAmountText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: colors.gray[900],
  },
  customInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.gray[50],
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    borderColor: colors.gray[200],
    paddingHorizontal: 8,
    paddingVertical: 2,
    width: 100,
  },
  currencyPrefix: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: colors.gray[500],
    marginRight: 4,
  },
  customInput: {
    flex: 1,
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: colors.gray[900],
    textAlign: 'right',
  },
  sharesControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 24,
    backgroundColor: colors.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareCount: {
    fontSize: Typography.size.xs,
    fontWeight: '800',
    color: colors.gray[900],
    minWidth: 20,
    textAlign: 'center',
  },
  sharePaisePreview: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.gray[500],
    minWidth: 50,
    textAlign: 'right',
  },
  validationRow: {
    marginTop: Layout.spacing.sm,
    alignItems: 'flex-end',
  },
  validationText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  valid: {
    color: colors.success[600],
  },
  invalid: {
    color: colors.danger[600],
  },
  errorText: {
    fontSize: 11,
    color: colors.danger[600],
    marginTop: 2,
  },
  notesLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: colors.gray[700],
    marginBottom: 8,
  },
  notesInput: {
    backgroundColor: colors.gray[50],
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    borderColor: colors.gray[200],
    padding: Layout.spacing.sm,
    fontSize: Typography.size.sm,
    color: colors.gray[900],
    minHeight: 60,
    textAlignVertical: 'top',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    padding: Layout.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
  },
  saveBtn: {
    backgroundColor: colors.primary[600],
    borderRadius: Layout.radius.lg,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: colors.primary[300],
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: Typography.size.md,
    fontWeight: '700',
  },
});
