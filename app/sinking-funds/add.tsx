import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Switch, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { format } from 'date-fns';
import { Colors, Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { parseDate } from '../../utils/dateUtils';
import { addSinkingFund } from '../../services/sinkingfunds/sinkingFundService';
import { calculateMonthlyContribution } from '../../services/sinkingfunds/SinkingFundEngine';
import { Snackbar } from '../../components/Snackbar';
export default function AddSinkingFundScreen() {
  const router = useRouter();
  const { colors, radius, isDark } = useTheme();
  const today = format(new Date(), 'yyyy-MM-dd');
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  const monthlyContrib = useMemo(() => {
    const ta = parseFloat(targetAmount);
    if (!ta || !targetDate || !startDate) return 0;
    return calculateMonthlyContribution(ta, startDate, targetDate);
  }, [targetAmount, targetDate, startDate]);

  const handleSave = async () => {
    if (saving || submitted) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Validation Error', 'Please enter a fund name.');
      return;
    }

    const ta = parseFloat(targetAmount);
    if (!Number.isFinite(ta) || ta <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid positive target amount.');
      return;
    }

    const trimmedTargetDate = targetDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedTargetDate) || !parseDate(trimmedTargetDate)) {
      Alert.alert('Validation Error', 'Please enter a valid target date in YYYY-MM-DD format.');
      return;
    }

    const trimmedStartDate = startDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedStartDate) || !parseDate(trimmedStartDate)) {
      Alert.alert('Validation Error', 'Please enter a valid start date in YYYY-MM-DD format.');
      return;
    }

    if (trimmedTargetDate < trimmedStartDate) {
      Alert.alert('Validation Error', 'Target date must be on or after the start date.');
      return;
    }

    try {
      setSaving(true);
      await addSinkingFund({
        name: trimmedName,
        target_amount: ta,
        target_date: trimmedTargetDate,
        start_date: trimmedStartDate,
        monthly_contribution: monthlyContrib,
        current_saved: 0,
        status: 'active',
        is_recurring_annual: isRecurring ? 1 : 0,
        notes: notes.trim() || undefined,
      } as any);
      setSubmitted(true);
      setSnackbarVisible(true);
      navTimerRef.current = setTimeout(() => router.back(), 800);
    } catch (e: any) {
      console.error('Failed to add sinking fund:', e);
      Alert.alert('Error', e?.message || 'Failed to create sinking fund.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>New Sinking Fund</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
          <Text style={[styles.label, { color: colors.gray[700] }]}>Fund Name *</Text>
          <TextInput style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} value={name} onChangeText={setName} placeholder="e.g. Annual Insurance, Diwali Shopping" placeholderTextColor={colors.gray[400]} />

          <Text style={[styles.label, { color: colors.gray[700] }]}>Target Amount (₹) *</Text>
          <TextInput style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} keyboardType="numeric" value={targetAmount} onChangeText={setTargetAmount} placeholder="e.g. 50000" placeholderTextColor={colors.gray[400]} />

          <Text style={[styles.label, { color: colors.gray[700] }]}>Target Date *</Text>
          <TextInput style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} value={targetDate} onChangeText={setTargetDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.gray[400]} />

          <Text style={[styles.label, { color: colors.gray[700] }]}>Start Date</Text>
          <TextInput style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.gray[400]} />

          {monthlyContrib > 0 && (
            <View style={[styles.contributionPreview, { backgroundColor: isDark ? `${colors.primary[500]}1A` : Colors.primary[50], borderRadius: radius.md }]}>
              <Text style={[styles.contributionLabel, { color: colors.primary[600] }]}>Monthly Contribution Required</Text>
              <Text style={[styles.contributionAmount, { color: isDark ? colors.primary[400] : Colors.primary[700] }]}>{formatCurrency(monthlyContrib)}/month</Text>
            </View>
          )}

          <Text style={[styles.label, { color: colors.gray[700] }]}>Notes (Optional)</Text>
          <TextInput style={[styles.input, styles.textArea, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} value={notes} onChangeText={setNotes} multiline placeholder="e.g. LIC renewal, school fees..." placeholderTextColor={colors.gray[400]} />

          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.gray[700] }]}>Recurring Annual?</Text>
              <Text style={[styles.toggleSub, { color: colors.gray[400] }]}>Auto-recreate next year after target date</Text>
            </View>
            <Switch value={isRecurring} onValueChange={setIsRecurring} trackColor={{ true: colors.primary[500], false: colors.gray[200] }} thumbColor="#FFFFFF" />
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primary[600], borderRadius: radius.lg }, (saving || submitted) && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={saving || submitted}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>Create Fund</Text>
            )}
          </TouchableOpacity>
        </View>
        <View style={{ height: 60 }} />
      </ScrollView>

      <Snackbar visible={snackbarVisible} message="Sinking fund created" onDismiss={() => setSnackbarVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray[50] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20, backgroundColor: Colors.white },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900] },
  scroll: { flex: 1, padding: 16 },
  card: { backgroundColor: Colors.white, borderRadius: Layout.radius.lg, padding: 20, ...Layout.shadows.sm },
  label: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, color: Colors.gray[700], marginBottom: 8, marginTop: 12 },
  input: { backgroundColor: Colors.gray[50], padding: 16, borderRadius: Layout.radius.lg, marginBottom: 4, fontSize: Typography.size.md, borderWidth: 1, borderColor: Colors.gray[200] },
  textArea: { height: 80, textAlignVertical: 'top' },
  contributionPreview: { backgroundColor: Colors.primary[50], borderRadius: Layout.radius.md, padding: 16, marginVertical: 12, alignItems: 'center' },
  contributionLabel: { fontSize: Typography.size.sm, color: Colors.primary[600], fontFamily: Typography.family.medium },
  contributionAmount: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.primary[700], marginTop: 4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  toggleSub: { fontSize: Typography.size.xs, color: Colors.gray[400] },
  saveBtn: { backgroundColor: Colors.primary[600], padding: 16, borderRadius: Layout.radius.lg, alignItems: 'center', marginTop: 24 },
  saveBtnText: { color: Colors.white, fontSize: Typography.size.md, fontFamily: Typography.family.bold },
});
