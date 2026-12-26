import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Switch,
  Alert,
} from 'react-native';
import { X, ArrowRightLeft, Check } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { computePlan, PlannedAllocationItem } from '../../services/salary/ruleEngine';
import { executeAtomicAllocation, SalaryRuleSet } from '../../services/salary/salaryEngine';
import { BucketIcon } from '../buckets/BucketIcon';
import { formatCurrency } from '../../utils/currency';

interface AllocationWizardSheetProps {
  visible: boolean;
  incomeAmount: number;
  sourceAccountId: number;
  cycleId: number;
  runId: number | null;
  ruleSet: SalaryRuleSet;
  onClose: () => void;
  onCompleted: () => void;
}

interface EditableRow extends PlannedAllocationItem {
  moveInput: string;
  included: boolean;
}

export const AllocationWizardSheet: React.FC<AllocationWizardSheetProps> = ({
  visible,
  incomeAmount,
  sourceAccountId,
  cycleId,
  runId,
  ruleSet,
  onClose,
  onCompleted,
}) => {
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [rows, setRows] = useState<EditableRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const plan = computePlan(incomeAmount, ruleSet.items);
    setRows(
      plan.items.map((item) => ({
        ...item,
        moveInput: String(item.plannedAmount),
        included: item.dest_type !== 'none' && item.dest_id !== null,
      }))
    );
  }, [incomeAmount, ruleSet.items, visible]);

  const handleAction = async (mode: 'move' | 'track_only' | 'skip') => {
    setSubmitting(true);
    try {
      await executeAtomicAllocation({
        runId,
        cycleId,
        sourceAccountId,
        mode,
        items: rows.map((r) => ({
          ruleItemId: r.id,
          label: r.label,
          bucket_type: r.bucket_type,
          plannedAmount: r.plannedAmount,
          moveAmount: parseFloat(r.moveInput) || 0,
          dest_type: r.dest_type,
          dest_id: r.dest_id,
          included: r.included,
        })),
      });
      await refreshData();
      onCompleted();
    } catch (e: any) {
      Alert.alert(
        'Allocation Failed',
        e?.message === 'INSUFFICIENT_BALANCE'
          ? 'Your salary account balance is lower than the total selected transfers. Nothing was moved.'
          : e?.message || 'Could not complete allocation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const hasMovableItems = rows.some((r) => r.included && r.dest_type !== 'none' && r.dest_id);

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
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.gray[900] }]}>Salary Allocation Plan</Text>
              <Text style={[styles.subtitle, { color: colors.gray[500] }]}>
                You received {formatCurrency(incomeAmount)}. Split via {ruleSet.name}.
              </Text>
            </View>
            <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.gray[100] }]}>
              <X size={18} color={colors.gray[700]} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 370 }} contentContainerStyle={{ gap: 10 }}>
            {rows.map((row, idx) => {
              const hasDest = row.dest_type !== 'none' && row.dest_id !== null;
              return (
                <View
                  key={`${row.bucket_type}-${idx}`}
                  style={[
                    styles.rowCard,
                    { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md },
                  ]}
                >
                  <BucketIcon bucket={row.bucket_type} size={18} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.gray[900] }]}>{row.label}</Text>
                    <Text style={[styles.rowMeta, { color: colors.gray[500] }]}>
                      {hasDest ? `Linked ${row.dest_type.replace('_', ' ')}` : 'Tracking only (no transfer)'}
                    </Text>
                  </View>

                  {hasDest ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        value={row.moveInput}
                        onChangeText={(txt) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, moveInput: txt } : item))
                          )
                        }
                        keyboardType="numeric"
                        style={[
                          styles.amtInput,
                          { backgroundColor: colors.white, color: colors.gray[900], borderColor: colors.gray[200] },
                        ]}
                      />
                      <Switch
                        value={row.included}
                        onValueChange={(v) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, included: v } : item))
                          )
                        }
                        trackColor={{ false: colors.gray[300], true: colors.primary[200] }}
                        thumbColor={row.included ? colors.primary[600] : colors.gray[100]}
                      />
                    </View>
                  ) : (
                    <Text style={[styles.plannedText, { color: colors.gray[800] }]}>
                      {formatCurrency(row.plannedAmount)}
                    </Text>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.actions}>
            {hasMovableItems && (
              <Pressable
                onPress={() => handleAction('move')}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.primary[600], borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <ArrowRightLeft size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {submitting ? 'Moving Funds...' : 'Move Now & Track'}
                </Text>
              </Pressable>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => handleAction('track_only')}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { backgroundColor: colors.gray[100], borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Check size={15} color={colors.gray[800]} />
                <Text style={[styles.secondaryBtnText, { color: colors.gray[800] }]}>Just Track</Text>
              </Pressable>

              <Pressable
                onPress={() => handleAction('skip')}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  { backgroundColor: colors.gray[100], borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.gray[600] }]}>Skip Cycle</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: Layout.spacing.lg, paddingTop: 10, paddingBottom: 24, gap: 14 },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  subtitle: { fontSize: 12, fontFamily: Typography.family.regular, marginTop: 2 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1 },
  rowTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  rowMeta: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 1 },
  amtInput: { width: 82, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, textAlign: 'right', fontSize: 13, fontFamily: Typography.family.bold },
  plannedText: { fontSize: 13, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  actions: { gap: 10, marginTop: 4 },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: Typography.family.bold },
  secondaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12 },
  secondaryBtnText: { fontSize: 13, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
