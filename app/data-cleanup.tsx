import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Trash2, Calendar, AlertTriangle, History } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format, subMonths, subYears, startOfYear } from 'date-fns';
import { Colors, Typography, Layout } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { previewDeleteByDateRange, deleteTransactionsByDateRange, getDataDeletionLog } from '../services/database';
import { ConfirmActionSheet } from '../components/ConfirmActionSheet';
import { useApp } from '../context/AppContext';

const PRESETS = [
  { label: 'Last 1 Month', getRange: () => ({ start: subMonths(new Date(), 1), end: new Date() }) },
  { label: 'Last 3 Months', getRange: () => ({ start: subMonths(new Date(), 3), end: new Date() }) },
  { label: 'Last 6 Months', getRange: () => ({ start: subMonths(new Date(), 6), end: new Date() }) },
  { label: 'Last 1 Year', getRange: () => ({ start: subYears(new Date(), 1), end: new Date() }) },
  { label: 'This Year', getRange: () => ({ start: startOfYear(new Date()), end: new Date() }) },
];

export default function DataCleanupScreen() {
  const router = useRouter();
  const { refreshData } = useApp();
  const { colors, radius, isDark } = useTheme();

  const [startDate, setStartDate] = useState<Date>(subMonths(new Date(), 3));
  const [endDate, setEndDate] = useState<Date>(new Date());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletionLog, setDeletionLog] = useState<any[]>([]);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    loadLog();
  }, []);

  const loadLog = async () => {
    try {
      const log = await getDataDeletionLog();
      setDeletionLog(log);
    } catch (e) {
      console.error('Failed to load deletion log:', e);
    }
  };

  const handlePreset = (preset: typeof PRESETS[0]) => {
    const { start, end } = preset.getRange();
    setStartDate(start);
    setEndDate(end);
    setPreviewCount(null);
  };

  const handlePreview = async () => {
    if (previewing) return;
    const startStr = format(startDate, 'yyyy-MM-dd');
    const endStr = format(endDate, 'yyyy-MM-dd');
    if (startStr > endStr) {
      Alert.alert('Invalid Range', 'Start date must be on or before end date.');
      return;
    }
    setPreviewing(true);
    try {
      const count = await previewDeleteByDateRange(startStr, endStr);
      setPreviewCount(count);
    } catch (e) {
      console.error('Failed to preview records:', e);
      Alert.alert('Error', 'Failed to preview affected records.');
    } finally {
      setPreviewing(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    const startStr = format(startDate, 'yyyy-MM-dd');
    const endStr = format(endDate, 'yyyy-MM-dd');
    if (startStr > endStr) {
      Alert.alert('Invalid Range', 'Start date must be on or before end date.');
      return;
    }
    setDeleting(true);
    try {
      const deleted = await deleteTransactionsByDateRange(startStr, endStr);
      await refreshData();
      setPreviewCount(null);
      Alert.alert('Done', `${deleted} transaction(s) deleted successfully.`);
      await loadLog();
    } catch (_e) {
      Alert.alert('Error', 'Failed to delete records.');
    } finally {
      setDeleting(false);
      setShowConfirm(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.white, borderBottomColor: colors.gray[100] }]}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: colors.gray[100] }]}>
          <ArrowLeft size={22} color={colors.gray[800]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Delete Records</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Warning Card */}
        <View style={[styles.warningCard, { backgroundColor: isDark ? `${colors.danger[500]}1A` : Colors.danger[50], borderColor: isDark ? `${colors.danger[500]}40` : Colors.danger[100], borderRadius: radius.xl }]}>
          <AlertTriangle size={24} color={isDark ? colors.danger[400] : Colors.danger[600]} style={{ marginBottom: 8 }} />
          <Text style={[styles.warningTitle, { color: isDark ? colors.danger[400] : Colors.danger[700] }]}>Permanent Data Deletion</Text>
          <Text style={[styles.warningDesc, { color: isDark ? colors.gray[300] : Colors.danger[600] }]}>
            All transactions in the selected date range will be permanently removed. Account balances will be automatically corrected. This cannot be undone.
          </Text>
        </View>

        {/* Preset Buttons */}
        <Text style={[styles.sectionTitle, { color: colors.gray[500] }]}>Quick Select</Text>
        <View style={styles.presetGrid}>
          {PRESETS.map((p) => (
            <TouchableOpacity key={p.label} style={[styles.presetBtn, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md }]} onPress={() => handlePreset(p)}>
              <Text style={[styles.presetBtnText, { color: colors.gray[700] }]}>{p.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Date Pickers */}
        <Text style={[styles.sectionTitle, { color: colors.gray[500] }]}>Custom Range</Text>
        <View style={styles.dateRow}>
          <TouchableOpacity style={[styles.datePill, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]} onPress={() => setShowStartPicker(true)}>
            <Calendar size={16} color={colors.primary[600]} />
            <View>
              <Text style={[styles.datePillLabel, { color: colors.gray[400] }]}>From</Text>
              <Text style={[styles.datePillValue, { color: colors.gray[900] }]}>{format(startDate, 'dd MMM yyyy')}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.datePill, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]} onPress={() => setShowEndPicker(true)}>
            <Calendar size={16} color={colors.primary[600]} />
            <View>
              <Text style={[styles.datePillLabel, { color: colors.gray[400] }]}>To</Text>
              <Text style={[styles.datePillValue, { color: colors.gray[900] }]}>{format(endDate, 'dd MMM yyyy')}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Preview */}
        <TouchableOpacity style={[styles.previewBtn, { backgroundColor: colors.white, borderColor: colors.primary[400], borderRadius: radius.lg }]} onPress={handlePreview} disabled={previewing}>
          {previewing ? <ActivityIndicator color={colors.primary[600]} /> : (
            <Text style={[styles.previewBtnText, { color: colors.primary[600] }]}>Preview Affected Records</Text>
          )}
        </TouchableOpacity>

        {previewCount !== null && (
          <View
            style={[
              styles.previewResult,
              {
                backgroundColor: previewCount === 0
                  ? (isDark ? `${colors.success[500]}1A` : Colors.success[50])
                  : (isDark ? `${colors.danger[500]}1A` : Colors.danger[50]),
                borderRadius: radius.lg,
              },
            ]}
          >
            <Text style={[styles.previewCount, { color: previewCount > 0 ? (isDark ? colors.danger[400] : Colors.danger[600]) : colors.gray[900] }]}>
              {previewCount}
            </Text>
            <Text style={[styles.previewLabel, { color: colors.gray[500] }]}>
              {previewCount === 0 ? 'No records found in this range' : 'transactions will be permanently deleted'}
            </Text>
          </View>
        )}

        {/* Delete Button */}
        {previewCount !== null && previewCount > 0 && (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => setShowConfirm(true)}
            disabled={deleting}
          >
            {deleting ? <ActivityIndicator color="#FFFFFF" /> : (
              <>
                <Trash2 size={18} color="#FFFFFF" />
                <Text style={styles.deleteBtnText}>Delete {previewCount} Records</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Deletion Log */}
        {deletionLog.length > 0 && (
          <View style={styles.logSection}>
            <View style={styles.logHeader}>
              <History size={16} color={colors.gray[500]} />
              <Text style={[styles.sectionTitle, { color: colors.gray[500] }]}>Past Deletions</Text>
            </View>
            {deletionLog.map((entry) => {
              const rawDel = entry.deleted_at;
              const isoDel = typeof rawDel === 'string'
                ? (rawDel.includes('T') ? rawDel : rawDel.replace(' ', 'T') + 'Z')
                : '';
              const parsedDel = isoDel ? new Date(isoDel) : null;
              const formattedDel = parsedDel && !isNaN(parsedDel.getTime())
                ? format(parsedDel, 'dd MMM yyyy, hh:mm a')
                : (rawDel || 'Unknown date');

              return (
                <View key={entry.id} style={[styles.logItem, { backgroundColor: colors.white }]}>
                  <View>
                    <Text style={[styles.logRange, { color: colors.gray[800] }]}>{entry.start_date} → {entry.end_date}</Text>
                    <Text style={[styles.logDate, { color: colors.gray[400] }]}>{formattedDel}</Text>
                  </View>
                  <View style={[styles.logCountBadge, { backgroundColor: isDark ? `${colors.danger[500]}22` : Colors.danger[50] }]}>
                    <Text style={[styles.logCountText, { color: isDark ? colors.danger[400] : Colors.danger[700] }]}>{entry.records_deleted} deleted</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {showStartPicker && (
        <DateTimePicker value={startDate} mode="date" maximumDate={endDate}
          onChange={(_, d) => { setShowStartPicker(false); if (d) setStartDate(d); setPreviewCount(null); }}
        />
      )}
      {showEndPicker && (
        <DateTimePicker value={endDate} mode="date" minimumDate={startDate} maximumDate={new Date()}
          onChange={(_, d) => { setShowEndPicker(false); if (d) setEndDate(d); setPreviewCount(null); }}
        />
      )}

      <ConfirmActionSheet
        visible={showConfirm}
        title={`Delete ${previewCount} Transactions?`}
        description={`All records from ${format(startDate, 'MMM dd, yyyy')} to ${format(endDate, 'MMM dd, yyyy')} will be permanently removed. Account balances will be adjusted.`}
        confirmLabel="Delete Records"
        actionType="delete"
        onConfirm={handleDelete}
        onCancel={() => setShowConfirm(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray[50] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, backgroundColor: Colors.white, borderBottomWidth: 1, borderBottomColor: Colors.gray[100] },
  backBtn: { padding: 8, borderRadius: 12, backgroundColor: Colors.gray[100] },
  headerTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, color: Colors.gray[900] },
  scrollContent: { padding: 20, gap: 16, paddingBottom: 60 },
  warningCard: { backgroundColor: Colors.danger[50], borderRadius: 20, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: Colors.danger[100] },
  warningTitle: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.danger[700], marginBottom: 8 },
  warningDesc: { fontSize: Typography.size.sm, color: Colors.danger[600], textAlign: 'center', lineHeight: 20 },
  sectionTitle: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, color: Colors.gray[500], textTransform: 'uppercase', letterSpacing: 0.5 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.gray[200] },
  presetBtnText: { fontSize: Typography.size.sm, fontFamily: Typography.family.medium, color: Colors.gray[700] },
  dateRow: { flexDirection: 'row', gap: 12 },
  datePill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.gray[200], ...Layout.shadows.sm },
  datePillLabel: { fontSize: 11, fontFamily: Typography.family.bold, color: Colors.gray[400], textTransform: 'uppercase' },
  datePillValue: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.gray[900] },
  previewBtn: { backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.primary[400], borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  previewBtnText: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.primary[600] },
  previewResult: { backgroundColor: Colors.danger[50], borderRadius: 16, padding: 20, alignItems: 'center' },
  previewResultEmpty: { backgroundColor: Colors.success[50] },
  previewCount: { fontSize: 40, fontFamily: Typography.family.bold, color: Colors.gray[900] },
  previewLabel: { fontSize: Typography.size.sm, color: Colors.gray[500], textAlign: 'center', marginTop: 4 },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.danger[600], borderRadius: 16, paddingVertical: 16 },
  deleteBtnText: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.white },
  logSection: { gap: 12, marginTop: 16 },
  logHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.white, borderRadius: 16, padding: 16, ...Layout.shadows.sm },
  logRange: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, color: Colors.gray[800] },
  logDate: { fontSize: 11, fontFamily: Typography.family.regular, color: Colors.gray[400], marginTop: 2 },
  logCountBadge: { backgroundColor: Colors.danger[50], borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 },
  logCountText: { fontSize: Typography.size.xs, fontFamily: Typography.family.bold, color: Colors.danger[700] },
});
