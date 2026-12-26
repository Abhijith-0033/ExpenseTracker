import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { format } from 'date-fns';
import { Colors, Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { parseDate } from '../../utils/dateUtils';
import { addTaxDeduction, getCurrentFY } from '../../services/taxplanner/taxPlannerService';
import { TaxDeduction } from '../../services/taxplanner/TaxEngine';
import { Snackbar } from '../../components/Snackbar';

const SECTION_OPTIONS = ['80C', '80D', '80CCD1B', '80E', '80G', 'other'] as const;
type Section = typeof SECTION_OPTIONS[number];

const INSTRUMENTS: Record<string, string[]> = {
  '80C':    ['PPF', 'ELSS', 'LIC Premium', 'EPF', 'NSC', 'Tax-Saver FD', 'Other'],
  '80D':    ['Health Insurance Premium', 'Preventive Health Checkup'],
  '80CCD1B': ['NPS Contribution'],
  '80E':    ['Education Loan Interest'],
  '80G':    ['Donation'],
  'other':  ['Other'],
};

export default function AddDeductionScreen() {
  const router = useRouter();
  const { colors, radius, isDark } = useTheme();
  const [section, setSection] = useState<Section>('80C');
  const [instrument, setInstrument] = useState(INSTRUMENTS['80C'][0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  const handleSectionChange = (s: Section) => {
    setSection(s);
    setInstrument(INSTRUMENTS[s][0]);
  };

  const handleSave = async () => {
    if (saving || submitted) return;

    const amt = parseFloat(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid positive amount.');
      return;
    }

    const trimmedDate = date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate) || !parseDate(trimmedDate)) {
      Alert.alert('Validation Error', 'Please enter a valid investment date in YYYY-MM-DD format.');
      return;
    }

    const deduction: Omit<TaxDeduction, 'id'> = {
      financial_year: getCurrentFY(),
      section: section === '80CCD1B' ? '80CCD1B' : section as any,
      instrument_type: instrument,
      amount: amt,
      date_invested: trimmedDate,
      notes: notes.trim() || undefined,
    };

    try {
      setSaving(true);
      await addTaxDeduction(deduction);
      setSubmitted(true);
      setSnackbarVisible(true);
      navTimerRef.current = setTimeout(() => router.back(), 800);
    } catch (e: any) {
      console.error('Failed to add tax deduction:', e);
      Alert.alert('Error', e?.message || 'Failed to save investment.');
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
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Add Investment</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
          {/* Section picker */}
          <Text style={[styles.label, { color: colors.gray[700] }]}>Section</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
            {SECTION_OPTIONS.map(s => (
              <TouchableOpacity
                key={s}
                style={[styles.sectionChip, { backgroundColor: colors.gray[100] }, section === s && { backgroundColor: colors.primary[600] }]}
                onPress={() => handleSectionChange(s)}
              >
                <Text style={[styles.sectionChipText, { color: colors.gray[600] }, section === s && styles.sectionChipTextActive]}>
                  {s === '80CCD1B' ? '80CCD(1B)' : s}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Instrument picker */}
          <Text style={[styles.label, { color: colors.gray[700] }]}>Instrument Type</Text>
          <View style={{ marginBottom: 16 }}>
            {INSTRUMENTS[section].map(inst => (
              <TouchableOpacity
                key={inst}
                style={[
                  styles.instrumentOption,
                  { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md },
                  instrument === inst && { backgroundColor: isDark ? `${colors.primary[500]}28` : Colors.primary[100], borderColor: colors.primary[500] },
                ]}
                onPress={() => setInstrument(inst)}
              >
                <Text style={[styles.instrumentText, { color: colors.gray[700] }, instrument === inst && { color: isDark ? colors.primary[300] : Colors.primary[700], fontFamily: Typography.family.bold }]}>{inst}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Amount */}
          <Text style={[styles.label, { color: colors.gray[700] }]}>Amount (₹) *</Text>
          <TextInput style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} keyboardType="numeric" value={amount} onChangeText={setAmount} placeholder="0" placeholderTextColor={colors.gray[400]} />

          {/* Date */}
          <Text style={[styles.label, { color: colors.gray[700] }]}>Date Invested</Text>
          <TextInput style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.gray[400]} />

          {/* Notes */}
          <Text style={[styles.label, { color: colors.gray[700] }]}>Notes (Optional)</Text>
          <TextInput style={[styles.input, styles.textArea, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.lg, color: colors.gray[900] }]} value={notes} onChangeText={setNotes} placeholder="e.g. PPF account number..." placeholderTextColor={colors.gray[400]} multiline />

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: colors.primary[600], borderRadius: radius.lg }, (saving || submitted) && { opacity: 0.7 }]}
            onPress={handleSave}
            disabled={saving || submitted}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>Save Investment</Text>
            )}
          </TouchableOpacity>
        </View>
        <View style={{ height: 60 }} />
      </ScrollView>

      <Snackbar visible={snackbarVisible} message="Investment saved" onDismiss={() => setSnackbarVisible(false)} />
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
  sectionChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: Layout.radius.full, backgroundColor: Colors.gray[100], marginRight: 8 },
  sectionChipActive: { backgroundColor: Colors.primary[600] },
  sectionChipText: { fontSize: Typography.size.sm, color: Colors.gray[600], fontFamily: Typography.family.medium },
  sectionChipTextActive: { color: Colors.white, fontFamily: Typography.family.bold },
  instrumentOption: { padding: 14, borderRadius: Layout.radius.md, backgroundColor: Colors.gray[50], marginBottom: 6, borderWidth: 1, borderColor: Colors.gray[200] },
  instrumentOptionActive: { backgroundColor: Colors.primary[100], borderColor: Colors.primary[500] },
  instrumentText: { fontSize: Typography.size.md, color: Colors.gray[700], fontFamily: Typography.family.medium },
  instrumentTextActive: { color: Colors.primary[700], fontFamily: Typography.family.bold },
  saveBtn: { backgroundColor: Colors.primary[600], padding: 16, borderRadius: Layout.radius.lg, alignItems: 'center', marginTop: 24 },
  saveBtnText: { color: Colors.white, fontSize: Typography.size.md, fontFamily: Typography.family.bold },
});
