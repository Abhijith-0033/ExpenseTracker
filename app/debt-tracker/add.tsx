import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronDown, ChevronUp, Eye, EyeOff, Save, TrendingUp } from 'lucide-react-native';
import { Colors, Layout, Typography, SemanticColors } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { Account, getAccounts } from '../../services/database';
import { addDebtRecord } from '../../services/debttracker/debtService';
import { calculateInterestPreview, DebtRecord } from '../../services/debttracker/DebtEngine';
import { Snackbar } from '../../components/Snackbar';
import { FormField } from '../../components/FormField';
import { AccountSelector } from '../../components/AccountSelector';
import { formatCurrency } from '../../utils/currency';
import { subDays } from 'date-fns';

const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

export default function AddDebtScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  // Step 1: Essential fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [principal, setPrincipal] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [direction, setDirection] = useState<DebtRecord['direction']>('borrowed');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);

  // Step 2: Optional formal loan fields
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [interestRate, setInterestRate] = useState('0');
  const [interestType, setInterestType] = useState<DebtRecord['interest_type']>('none');
  const [repaymentFreq, setRepaymentFreq] = useState<DebtRecord['repayment_freq']>('monthly');
  const [customFreqDays, setCustomFreqDays] = useState('');
  const [expectedEndDate, setExpectedEndDate] = useState('');

  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  useEffect(() => {
    getAccounts()
      .then((accs) =>
        setAccounts(accs.filter((a) => a.type !== 'meta_categories' && !(a as any).is_system))
      )
      .catch(() => {});
  }, []);

  const principalAmount = parseFloat(principal) || 0;
  const rate = parseFloat(interestRate) || 0;
  const interestPreview = calculateInterestPreview(principalAmount, rate, interestType, 1);

  const todayISO = new Date().toISOString().split('T')[0];
  const yesterdayISO = subDays(new Date(), 1).toISOString().split('T')[0];

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter a person or lender name');
      return;
    }

    if (!principal || parseFloat(principal) <= 0) {
      Alert.alert('Required', 'Please enter a valid principal amount');
      return;
    }

    if (!startDate) {
      Alert.alert('Required', 'Please enter a start date');
      return;
    }

    if (repaymentFreq === 'custom' && (!customFreqDays || parseInt(customFreqDays, 10) <= 0)) {
      Alert.alert('Required', 'Please enter valid custom frequency days');
      return;
    }

    setLoading(true);

    try {
      await addDebtRecord(
        {
          name: name.trim(),
          description: description.trim() || undefined,
          principal: parseFloat(principal),
          interest_rate: rate,
          interest_type: interestType,
          repayment_freq: repaymentFreq,
          custom_freq_days:
            repaymentFreq === 'custom' ? parseInt(customFreqDays, 10) : undefined,
          start_date: startDate,
          expected_end_date: expectedEndDate.trim() || undefined,
          status: 'active',
          direction,
        },
        { accountId: selectedAccountId }
      );

      await refreshData();
      setSnackbarMessage('Debt recorded successfully');
      setSnackbarVisible(true);

      setTimeout(() => {
        router.back();
      }, 600);
    } catch (error) {
      console.error('Failed to add debt:', error);
      Alert.alert('Error', 'Failed to add debt. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderDirectionOption = (dir: DebtRecord['direction'], label: string, color: string) => {
    const active = direction === dir;
    return (
      <Pressable
        key={dir}
        style={[
          styles.directionOption,
          { borderColor: active ? color : colors.gray[200], backgroundColor: active ? color : colors.white },
        ]}
        onPress={() => setDirection(dir)}
      >
        <Text style={[styles.directionOptionText, { color: active ? 'white' : colors.gray[700] }]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Record Debt</Text>
        <Pressable
          onPress={handleSave}
          style={[styles.saveBtn, { backgroundColor: loading ? colors.gray[300] : colors.primary[600] }]}
          disabled={loading}
        >
          {loading ? <ActivityIndicator size="small" color="white" /> : <Save size={20} color="white" />}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Step 1: Quick Essential Entry */}
        <View style={[styles.section, { backgroundColor: colors.white }]}>
          <Text style={[styles.stepTag, { color: colors.primary[600] }]}>STEP 1 · QUICK ENTRY</Text>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Debt Direction</Text>
          <View style={styles.directionOptions}>
            {renderDirectionOption('borrowed', 'I borrowed', SemanticColors.expense)}
            {renderDirectionOption('lent', 'I lent (Owed to me)', SemanticColors.income)}
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: colors.white }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Who & How Much</Text>

          <FormField
            label="Person / Entity Name *"
            placeholder="e.g. Rahul, Friend, Bank"
            value={name}
            onChangeText={setName}
          />

          <FormField
            label="Amount (₹) *"
            placeholder="0"
            value={principal}
            onChangeText={setPrincipal}
            keyboardType="decimal-pad"
          />

          <View style={styles.quickRow}>
            {QUICK_AMOUNTS.map((amt) => (
              <Pressable
                key={amt}
                onPress={() => setPrincipal(String(amt))}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor:
                      principal === String(amt) ? `${colors.primary[500]}1A` : colors.gray[100],
                    borderColor:
                      principal === String(amt) ? colors.primary[600] : colors.gray[200],
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: principal === String(amt) ? colors.primary[600] : colors.gray[700],
                  }}
                >
                  {formatCurrency(amt)}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.fieldLabel, { color: colors.gray[700] }]}>Date</Text>
          <View style={styles.quickRow}>
            {[
              { label: 'Today', val: todayISO },
              { label: 'Yesterday', val: yesterdayISO },
            ].map((d) => (
              <Pressable
                key={d.label}
                onPress={() => setStartDate(d.val)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor:
                      startDate === d.val ? `${colors.primary[500]}1A` : colors.gray[100],
                    borderColor: startDate === d.val ? colors.primary[600] : colors.gray[200],
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: startDate === d.val ? colors.primary[600] : colors.gray[700],
                  }}
                >
                  {d.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <FormField
            label="Start Date (YYYY-MM-DD) *"
            placeholder="YYYY-MM-DD"
            value={startDate}
            onChangeText={setStartDate}
          />

          <FormField
            label="Notes (Optional)"
            placeholder="Add context or reminder note"
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <Text style={[styles.fieldLabel, { color: colors.gray[700] }]}>
            {direction === 'borrowed'
              ? 'Deposit borrowed money into account? (Optional)'
              : 'Deduct lent money from account? (Optional)'}
          </Text>
          <AccountSelector
            accounts={accounts}
            selectedAccountId={selectedAccountId}
            onSelect={setSelectedAccountId}
            includeNoAccount
          />
        </View>

        {/* Step 2: Optional Interest & Schedule */}
        <Pressable
          onPress={() => setShowAdvanced(!showAdvanced)}
          style={[
            styles.advancedToggle,
            { backgroundColor: colors.white, borderRadius: radius.lg },
          ]}
        >
          <View>
            <Text style={[styles.stepTag, { color: colors.gray[500], marginBottom: 2 }]}>
              STEP 2 · OPTIONAL
            </Text>
            <Text style={[styles.advancedTitle, { color: colors.gray[800] }]}>
              Interest Rate, Due Date & Schedule
            </Text>
          </View>
          {showAdvanced ? (
            <ChevronUp size={20} color={colors.gray[600]} />
          ) : (
            <ChevronDown size={20} color={colors.gray[600]} />
          )}
        </Pressable>

        {showAdvanced && (
          <>
            <View style={[styles.section, { backgroundColor: colors.white }]}>
              <FormField
                label="Expected End / Due Date (Optional)"
                placeholder="YYYY-MM-DD"
                value={expectedEndDate}
                onChangeText={setExpectedEndDate}
              />

              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.gray[900], marginBottom: 0 }]}>
                  Interest Settings
                </Text>
                <Pressable onPress={() => setShowPreview(!showPreview)} style={styles.previewToggle}>
                  {showPreview ? (
                    <EyeOff size={20} color={colors.gray[500]} />
                  ) : (
                    <Eye size={20} color={colors.gray[500]} />
                  )}
                </Pressable>
              </View>

              <FormField
                label="Interest Rate (%)"
                placeholder="0"
                value={interestRate}
                onChangeText={setInterestRate}
                keyboardType="decimal-pad"
              />

              <Text style={[styles.fieldLabel, { color: colors.gray[700] }]}>Interest Type</Text>
              <View style={styles.optionsContainer}>
                {(
                  [
                    ['none', 'No Interest'],
                    ['simple', 'Simple Interest'],
                    ['compound_monthly', 'Compound Monthly'],
                    ['compound_quarterly', 'Compound Quarterly'],
                    ['compound_half_yearly', 'Compound Half-Yearly'],
                    ['compound_yearly', 'Compound Yearly'],
                  ] as const
                ).map(([type, label]) => (
                  <Pressable
                    key={type}
                    style={[
                      styles.optionButton,
                      interestType === type && styles.optionButtonSelected,
                    ]}
                    onPress={() => setInterestType(type)}
                  >
                    <Text
                      style={[
                        styles.optionButtonText,
                        interestType === type && styles.optionButtonTextSelected,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {showPreview && rate > 0 && (
                <View style={styles.previewCard}>
                  <View style={styles.previewHeader}>
                    <TrendingUp size={16} color={Colors.primary[600]} />
                    <Text style={styles.previewTitle}>1-Year Interest Preview</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Principal:</Text>
                    <Text style={styles.previewValue}>{formatCurrency(principalAmount)}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Interest (1 year):</Text>
                    <Text style={styles.previewValue}>
                      {formatCurrency(interestPreview.interestAmount)}
                    </Text>
                  </View>
                  <View style={[styles.previewRow, styles.previewRowTotal]}>
                    <Text style={styles.previewLabel}>Total after 1 year:</Text>
                    <Text style={styles.previewValue}>
                      {formatCurrency(interestPreview.totalAmount)}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            <View style={[styles.section, { backgroundColor: colors.white }]}>
              <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>
                Repayment Schedule
              </Text>
              <View style={styles.optionsContainer}>
                {(
                  [
                    ['daily', 'Daily'],
                    ['weekly', 'Weekly'],
                    ['monthly', 'Monthly'],
                    ['custom', 'Custom'],
                  ] as const
                ).map(([freq, label]) => (
                  <Pressable
                    key={freq}
                    style={[
                      styles.optionButton,
                      repaymentFreq === freq && styles.optionButtonSelected,
                    ]}
                    onPress={() => setRepaymentFreq(freq)}
                  >
                    <Text
                      style={[
                        styles.optionButtonText,
                        repaymentFreq === freq && styles.optionButtonTextSelected,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {repaymentFreq === 'custom' && (
                <FormField
                  label="Custom Frequency (days)"
                  placeholder="e.g. 14 for bi-weekly"
                  value={customFreqDays}
                  onChangeText={setCustomFreqDays}
                  keyboardType="numeric"
                />
              )}
            </View>
          </>
        )}

        <Pressable
          onPress={handleSave}
          disabled={loading}
          style={({ pressed }) => [
            styles.primarySubmit,
            { backgroundColor: colors.primary[600], borderRadius: radius.xl },
            pressed && { opacity: 0.9 },
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <Text style={styles.primarySubmitText}>Save Debt Record</Text>
          )}
        </Pressable>

        <View style={{ height: 80 }} />
      </ScrollView>

      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
      />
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
  backBtn: { padding: 4, marginLeft: -4 },
  headerTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  saveBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  section: {
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginBottom: 16,
    ...Layout.shadows.sm,
  },
  stepTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, marginBottom: 16 },
  fieldLabel: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, marginBottom: 8 },
  directionOptions: { flexDirection: 'row', gap: 12 },
  directionOption: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: Layout.radius.lg,
    borderWidth: 2,
    alignItems: 'center',
  },
  directionOptionText: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  quickRow: { flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  quickChip: { paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1 },
  advancedToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    marginBottom: 16,
    ...Layout.shadows.sm,
  },
  advancedTitle: { fontSize: 15, fontWeight: '700' },
  optionsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  optionButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.gray[100],
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  optionButtonSelected: {
    backgroundColor: Colors.primary[100],
    borderColor: Colors.primary[500],
  },
  optionButtonText: { fontSize: Typography.size.sm, color: Colors.gray[600], fontFamily: Typography.family.medium },
  optionButtonTextSelected: { color: Colors.primary[600], fontFamily: Typography.family.bold },
  previewToggle: { padding: 8 },
  previewCard: {
    backgroundColor: Colors.primary[50],
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  previewHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  previewTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.primary[600],
    marginLeft: 8,
  },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  previewRowTotal: {
    borderTopWidth: 1,
    borderTopColor: Colors.primary[200],
    paddingTop: 12,
    marginTop: 4,
  },
  previewLabel: { fontSize: Typography.size.sm, color: Colors.gray[600] },
  previewValue: { fontSize: Typography.size.sm, color: Colors.gray[900], fontFamily: Typography.family.bold },
  primarySubmit: { paddingVertical: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  primarySubmitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
