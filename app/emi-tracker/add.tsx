import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Save, CreditCard, Calendar, DollarSign, Percent, Clock, CheckCircle, Plus, Trash2, ShieldCheck } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { formatCurrency } from '../../utils/currency';
import { FormField } from '../../components/FormField';
import {
  getEMIRecord,
  updateEMIRecord,
  createEMIRecord,
  calculateEMI,
  getEMIFees,
  addEMIFee,
  deleteEMIFee,
  computeEffectiveAPR,
  computeTotalOneTimeFees,
  computeMonthlyFees,
  EMIRecord,
  EMIFee,
} from '../../services/emitracker/EMIEngine';
import { getAccounts } from '../../services/database';
import { EMICalculatorPreview } from '../../components/emi/EMICalculatorPreview';
import { RecurringFeeModal } from '../../components/emi/RecurringFeeModal';
import DateTimePicker from '@react-native-community/datetimepicker';

export default function AddEMIScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const params = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!params.id;

  const [formData, setFormData] = useState({
    name: '',
    lender_name: '',
    principal: '',
    interest_rate: '',
    tenure_months: '',
    start_date: new Date(),
    due_day: '5',
    is_autopay: false,
    autopay_account_id: '',
    category: 'EMI',
    notes: '',
    processing_fee: '',
    documentation_fee: '',
    prepayment_penalty_pct: '',
    late_fee_per_month: '',
    foreclosure_penalty_pct: '',
    tax_section: 'none',
    is_floating_rate: false,
  });

  const [recurringFees, setRecurringFees] = useState<Array<{ id?: number; fee_name: string; amount: number; frequency: 'monthly' | 'quarterly' | 'annually' | 'once' }>>([]);
  const [feeModalVisible, setFeeModalVisible] = useState(false);
  const [accounts, setAccounts] = useState<{ id: number; name: string; balance: number }[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [emiCalculation, setEMICalculation] = useState<{
    emi_amount: number;
    total_amount: number;
    total_interest: number;
    monthly_fees: number;
    total_fees: number;
    effective_apr: number;
  } | null>(null);

  const calculateLiveValues = useCallback(() => {
    const principal = parseFloat(formData.principal) || 0;
    const interestRate = parseFloat(formData.interest_rate) || 0;
    const tenureMonths = parseInt(formData.tenure_months) || 0;

    if (principal > 0 && tenureMonths > 0) {
      const emi = calculateEMI(principal, interestRate, tenureMonths);
      const totalAmount = emi * tenureMonths;
      const totalInterest = Math.max(0, totalAmount - principal);

      const mockFees: EMIFee[] = recurringFees.map((f, idx) => ({
        id: f.id || idx + 1,
        emi_id: 0,
        fee_name: f.fee_name,
        fee_type: 'recurring',
        amount: f.amount,
        frequency: f.frequency,
        applies_from_month: 1,
        applies_to_month: null,
        notes: null,
        created_at: '',
      }));

      const monthlyFees = computeMonthlyFees(mockFees, 1);
      const oneTimeFees = (parseFloat(formData.processing_fee) || 0) + (parseFloat(formData.documentation_fee) || 0);

      let totalRecurringFees = 0;
      for (let m = 1; m <= tenureMonths; m++) {
        totalRecurringFees += computeMonthlyFees(mockFees, m);
      }
      const totalFees = oneTimeFees + totalRecurringFees;

      const mockRecord: EMIRecord = {
        id: 0,
        name: formData.name,
        lender_name: formData.lender_name || null,
        principal,
        total_amount: totalAmount,
        emi_amount: emi,
        interest_rate: interestRate,
        tenure_months: tenureMonths,
        start_date: formData.start_date.toISOString().split('T')[0],
        due_day: parseInt(formData.due_day) || 5,
        is_autopay: formData.is_autopay ? 1 : 0,
        autopay_account_id: formData.autopay_account_id ? parseInt(formData.autopay_account_id) : null,
        status: 'active',
        category: formData.category,
        notes: formData.notes || null,
        processing_fee: parseFloat(formData.processing_fee) || 0,
        documentation_fee: parseFloat(formData.documentation_fee) || 0,
        created_at: '',
        updated_at: '',
      };

      const apr = computeEffectiveAPR(mockRecord, mockFees);

      setEMICalculation({
        emi_amount: emi,
        total_amount: totalAmount,
        total_interest: totalInterest,
        monthly_fees: monthlyFees,
        total_fees: totalFees,
        effective_apr: apr,
      });
    } else {
      setEMICalculation(null);
    }
  }, [formData, recurringFees]);

  useEffect(() => {
    calculateLiveValues();
  }, [calculateLiveValues]);

  const loadAccounts = useCallback(async () => {
    try {
      const accs = await getAccounts();
      setAccounts(accs.filter((a) => a.type !== 'meta_categories'));
    } catch (error) {
      console.error('Error loading accounts:', error);
    }
  }, []);

  const loadEMIRecord = useCallback(async (id: number) => {
    try {
      const record = await getEMIRecord(id);
      if (record) {
        setFormData({
          name: record.name,
          lender_name: record.lender_name || '',
          principal: record.principal.toString(),
          interest_rate: record.interest_rate.toString(),
          tenure_months: record.tenure_months.toString(),
          start_date: new Date(record.start_date),
          due_day: record.due_day.toString(),
          is_autopay: record.is_autopay === 1,
          autopay_account_id: record.autopay_account_id?.toString() || '',
          category: record.category,
          notes: record.notes || '',
          processing_fee: record.processing_fee ? record.processing_fee.toString() : '',
          documentation_fee: record.documentation_fee ? record.documentation_fee.toString() : '',
          prepayment_penalty_pct: record.prepayment_penalty_pct ? record.prepayment_penalty_pct.toString() : '',
          late_fee_per_month: record.late_fee_per_month ? record.late_fee_per_month.toString() : '',
          foreclosure_penalty_pct: record.foreclosure_penalty_pct ? record.foreclosure_penalty_pct.toString() : '',
          tax_section: record.tax_section || 'none',
          is_floating_rate: record.is_floating_rate === 1,
        });

        const feesList = await getEMIFees(id);
        setRecurringFees(feesList.map((f) => ({
          id: f.id,
          fee_name: f.fee_name,
          amount: f.amount,
          frequency: f.frequency,
        })));
      }
    } catch (error) {
      console.error('Error loading EMI record:', error);
      Alert.alert('Error', 'Failed to load EMI record');
    }
  }, []);

  useEffect(() => {
    loadAccounts();
    if (isEdit && params.id) {
      loadEMIRecord(parseInt(params.id));
    }
  }, [isEdit, loadAccounts, loadEMIRecord, params.id]);

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Alert.alert('Validation Error', 'Please enter EMI name');
      return;
    }
    const principal = parseFloat(formData.principal);
    if (!formData.principal || isNaN(principal) || principal <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid principal amount');
      return;
    }
    const tenureMonths = parseInt(formData.tenure_months);
    if (!formData.tenure_months || isNaN(tenureMonths) || tenureMonths <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid tenure in months');
      return;
    }
    if (formData.is_autopay && !formData.autopay_account_id) {
      Alert.alert('Validation Error', 'Please select an account for AutoPay');
      return;
    }

    setLoading(true);
    try {
      const interestRate = parseFloat(formData.interest_rate) || 0;
      const processingFee = parseFloat(formData.processing_fee) || 0;
      const docFee = parseFloat(formData.documentation_fee) || 0;
      const totalOneTimeFees = processingFee + docFee;

      const recordData: Omit<EMIRecord, 'id' | 'created_at' | 'updated_at'> = {
        name: formData.name.trim(),
        lender_name: formData.lender_name.trim() || null,
        principal,
        total_amount: emiCalculation?.total_amount || principal,
        emi_amount: emiCalculation?.emi_amount || principal / tenureMonths,
        interest_rate: interestRate,
        tenure_months: tenureMonths,
        start_date: formData.start_date.toISOString().split('T')[0],
        due_day: parseInt(formData.due_day) || 5,
        is_autopay: formData.is_autopay ? 1 : 0,
        autopay_account_id: formData.is_autopay ? parseInt(formData.autopay_account_id) : null,
        status: 'active',
        category: formData.category,
        notes: formData.notes.trim() || null,
        processing_fee: processingFee,
        documentation_fee: docFee,
        prepayment_penalty_pct: parseFloat(formData.prepayment_penalty_pct) || 0,
        late_fee_per_month: parseFloat(formData.late_fee_per_month) || 0,
        foreclosure_penalty_pct: parseFloat(formData.foreclosure_penalty_pct) || 0,
        tax_section: formData.tax_section !== 'none' ? formData.tax_section : null,
        is_floating_rate: formData.is_floating_rate ? 1 : 0,
        total_one_time_fees: totalOneTimeFees,
        effective_apr: emiCalculation?.effective_apr || interestRate,
      };

      if (isEdit && params.id) {
        const emiId = parseInt(params.id);
        await updateEMIRecord(emiId, recordData);

        for (const fee of recurringFees) {
          if (!fee.id) {
            await addEMIFee(emiId, {
              fee_name: fee.fee_name,
              fee_type: 'recurring',
              amount: fee.amount,
              frequency: fee.frequency,
              applies_from_month: 1,
              applies_to_month: null,
              notes: null,
            });
          }
        }
        Alert.alert('Success', 'EMI updated successfully');
      } else {
        const newEmiId = await createEMIRecord(recordData);
        for (const fee of recurringFees) {
          await addEMIFee(newEmiId, {
            fee_name: fee.fee_name,
            fee_type: 'recurring',
            amount: fee.amount,
            frequency: fee.frequency,
            applies_from_month: 1,
            applies_to_month: null,
            notes: null,
          });
        }
        Alert.alert('Success', 'EMI created successfully');
      }

      router.back();
    } catch (error) {
      console.error('Error saving EMI:', error);
      Alert.alert('Error', 'Failed to save EMI');
    } finally {
      setLoading(false);
    }
  };

  const handleAddRecurringFee = (fee: { fee_name: string; amount: number; frequency: 'monthly' | 'quarterly' | 'annually' | 'once' }) => {
    setRecurringFees((prev) => [...prev, fee]);
  };

  const handleRemoveRecurringFee = async (index: number) => {
    const fee = recurringFees[index];
    if (fee.id) {
      try {
        await deleteEMIFee(fee.id);
      } catch (err) {
        console.error('Error deleting fee:', err);
      }
    }
    setRecurringFees((prev) => prev.filter((_, i) => i !== index));
  };

  const taxOptions = [
    { label: 'None / Other', value: 'none' },
    { label: 'Home Loan (80C & 24b)', value: '80C_home' },
    { label: 'Education Loan (80E)', value: '80E_edu' },
    { label: 'Affordable Housing (80EEA)', value: '80EEA' },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEdit ? 'Edit EMI' : 'Add EMI'}</Text>
        <TouchableOpacity onPress={handleSave} style={styles.saveButton} disabled={loading}>
          <Save size={20} color={colors.primary[600]} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {emiCalculation && (
          <EMICalculatorPreview
            baseEmi={emiCalculation.emi_amount}
            monthlyFees={emiCalculation.monthly_fees}
            totalAmount={emiCalculation.total_amount}
            totalFees={emiCalculation.total_fees}
            totalInterest={emiCalculation.total_interest}
            effectiveApr={emiCalculation.effective_apr}
            statedRate={parseFloat(formData.interest_rate) || 0}
          />
        )}

        <FormField
          label="EMI Name"
          value={formData.name}
          onChangeText={(text) => setFormData({ ...formData, name: text })}
          placeholder="e.g., Home Loan, Car Loan"
          required
        />

        <FormField
          label="Lender Name (Optional)"
          value={formData.lender_name}
          onChangeText={(text) => setFormData({ ...formData, lender_name: text })}
          placeholder="e.g., HDFC Bank, SBI"
        />

        <FormField
          label="Principal Amount"
          value={formData.principal}
          onChangeText={(text) => setFormData({ ...formData, principal: text })}
          placeholder="0.00"
          keyboardType="decimal-pad"
          required
          rightElement={<DollarSign size={20} color={colors.gray[400]} />}
        />

        <FormField
          label="Interest Rate (% per annum)"
          value={formData.interest_rate}
          onChangeText={(text) => setFormData({ ...formData, interest_rate: text })}
          placeholder="0.00"
          keyboardType="decimal-pad"
          rightElement={<Percent size={20} color={colors.gray[400]} />}
        />

        <FormField
          label="Tenure (Months)"
          value={formData.tenure_months}
          onChangeText={(text) => setFormData({ ...formData, tenure_months: text })}
          placeholder="e.g., 12, 24, 36"
          keyboardType="number-pad"
          required
          rightElement={<Clock size={20} color={colors.gray[400]} />}
        />

        {/* Rate Type Selector */}
        <View style={styles.cardSection}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.sectionLabel}>Floating Interest Rate</Text>
              <Text style={styles.sectionSub}>Subject to RBI repo rate adjustments</Text>
            </View>
            <Switch
              value={formData.is_floating_rate}
              onValueChange={(val) => setFormData({ ...formData, is_floating_rate: val })}
              trackColor={{ false: colors.gray[200], true: colors.primary[600] }}
            />
          </View>
        </View>

        {/* Date & Due Day */}
        <View style={styles.dateField}>
          <Text style={styles.fieldLabel}>Start Date</Text>
          <TouchableOpacity style={styles.dateButton} onPress={() => setShowDatePicker(true)}>
            <Calendar size={20} color={colors.gray[400]} />
            <Text style={styles.dateText}>
              {formData.start_date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
            </Text>
          </TouchableOpacity>
        </View>

        {showDatePicker && (
          <DateTimePicker
            value={formData.start_date}
            mode="date"
            display="default"
            onChange={(_event, selectedDate) => {
              setShowDatePicker(false);
              if (selectedDate) setFormData({ ...formData, start_date: selectedDate });
            }}
          />
        )}

        <View style={styles.dueDaySection}>
          <Text style={styles.fieldLabel}>Due Day of Month</Text>
          <View style={styles.dayOptionsContainer}>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
              <TouchableOpacity
                key={day}
                style={[styles.dayOption, parseInt(formData.due_day) === day && styles.dayOptionSelected]}
                onPress={() => setFormData({ ...formData, due_day: day.toString() })}
              >
                <Text style={[styles.dayOptionText, parseInt(formData.due_day) === day && styles.dayOptionTextSelected]}>
                  {day}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Additional Fees & Stability Section */}
        <View style={styles.cardSection}>
          <Text style={styles.cardSectionTitle}>Additional Fees & Terms (Optional)</Text>
          <FormField
            label="One-Time Processing Fee (₹)"
            value={formData.processing_fee}
            onChangeText={(text) => setFormData({ ...formData, processing_fee: text })}
            placeholder="0.00"
            keyboardType="decimal-pad"
          />
          <FormField
            label="Documentation & Legal Fee (₹)"
            value={formData.documentation_fee}
            onChangeText={(text) => setFormData({ ...formData, documentation_fee: text })}
            placeholder="0.00"
            keyboardType="decimal-pad"
          />
          <FormField
            label="Foreclosure Penalty (%)"
            value={formData.foreclosure_penalty_pct}
            onChangeText={(text) => setFormData({ ...formData, foreclosure_penalty_pct: text })}
            placeholder="e.g. 2 for 2%"
            keyboardType="decimal-pad"
          />
          <FormField
            label="Prepayment Penalty (%)"
            value={formData.prepayment_penalty_pct}
            onChangeText={(text) => setFormData({ ...formData, prepayment_penalty_pct: text })}
            placeholder="0.00"
            keyboardType="decimal-pad"
          />
          <FormField
            label="Late Payment Fee / Month (₹)"
            value={formData.late_fee_per_month}
            onChangeText={(text) => setFormData({ ...formData, late_fee_per_month: text })}
            placeholder="0.00"
            keyboardType="decimal-pad"
          />

          {/* Recurring Fees List */}
          <View style={styles.recurringFeesHeader}>
            <Text style={styles.fieldLabel}>Recurring Fees & Charges</Text>
            <TouchableOpacity style={styles.addFeePill} onPress={() => setFeeModalVisible(true)}>
              <Plus size={14} color="#FFFFFF" />
              <Text style={styles.addFeePillText}>Add Fee</Text>
            </TouchableOpacity>
          </View>

          {recurringFees.map((fee, idx) => (
            <View key={idx} style={styles.recurringFeeRow}>
              <View>
                <Text style={styles.recurringFeeName}>{fee.fee_name}</Text>
                <Text style={styles.recurringFeeFreq}>{fee.frequency}</Text>
              </View>
              <View style={styles.rowCenter}>
                <Text style={styles.recurringFeeAmount}>{formatCurrency(fee.amount)}</Text>
                <TouchableOpacity onPress={() => handleRemoveRecurringFee(idx)} style={styles.trashBtn}>
                  <Trash2 size={16} color={colors.danger[600]} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>

        {/* Tax Category */}
        <View style={styles.cardSection}>
          <View style={styles.rowCenter}>
            <ShieldCheck size={18} color={colors.primary[600]} />
            <Text style={[styles.cardSectionTitle, { marginLeft: 8, marginBottom: 0 }]}>Tax Deduction Classification</Text>
          </View>
          <View style={styles.taxOptionsContainer}>
            {taxOptions.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[styles.taxChip, formData.tax_section === opt.value && styles.taxChipSelected]}
                onPress={() => setFormData({ ...formData, tax_section: opt.value })}
              >
                <Text style={[styles.taxChipText, formData.tax_section === opt.value && styles.taxChipTextSelected]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* AutoPay Section */}
        <View style={styles.cardSection}>
          <TouchableOpacity
            style={styles.autopayToggle}
            onPress={() => setFormData({ ...formData, is_autopay: !formData.is_autopay })}
          >
            <View style={styles.autopayToggleContent}>
              <CreditCard size={20} color={formData.is_autopay ? colors.primary[600] : colors.gray[400]} />
              <Text style={styles.autopayToggleLabel}>Enable AutoPay</Text>
            </View>
            <View style={[styles.autopayToggleSwitch, { backgroundColor: formData.is_autopay ? colors.primary[600] : colors.gray[200] }]}>
              <View style={[styles.autopayToggleKnob, { transform: [{ translateX: formData.is_autopay ? 20 : 0 }] }]} />
            </View>
          </TouchableOpacity>

          {formData.is_autopay && (
            <View style={styles.autopayAccountSection}>
              <Text style={styles.autopayAccountLabel}>Select Account for AutoPay</Text>
              {accounts.map((account) => (
                <TouchableOpacity
                  key={account.id}
                  style={[styles.accountOption, formData.autopay_account_id === account.id.toString() && styles.accountOptionSelected]}
                  onPress={() => setFormData({ ...formData, autopay_account_id: account.id.toString() })}
                >
                  <View style={styles.accountOptionContent}>
                    <Text style={styles.accountName}>{account.name}</Text>
                    <Text style={styles.accountBalance}>{formatCurrency(account.balance)}</Text>
                  </View>
                  {formData.autopay_account_id === account.id.toString() && (
                    <CheckCircle size={20} color={colors.primary[600]} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <FormField
          label="Notes (Optional)"
          value={formData.notes}
          onChangeText={(text) => setFormData({ ...formData, notes: text })}
          placeholder="Add any notes..."
          multiline
        />

        <View style={{ height: 40 }} />
      </ScrollView>

      <RecurringFeeModal
        visible={feeModalVisible}
        onClose={() => setFeeModalVisible(false)}
        onAddFee={handleAddRecurringFee}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.gray[50],
    paddingTop: 60,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.lg,
    paddingBottom: Layout.spacing.md,
    backgroundColor: colors.white,
    ...Layout.shadows.sm,
  },
  backButton: { padding: Layout.spacing.sm },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  saveButton: { padding: Layout.spacing.sm },
  content: { flex: 1, padding: Layout.spacing.lg },
  dateField: { marginBottom: Layout.spacing.lg },
  fieldLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[700],
    marginBottom: Layout.spacing.sm,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
    borderWidth: 1,
    borderColor: colors.gray[200],
  },
  dateText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.regular,
    color: colors.gray[900],
    marginLeft: Layout.spacing.sm,
  },
  dueDaySection: { marginBottom: Layout.spacing.lg },
  dayOptionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.spacing.sm,
  },
  dayOption: {
    width: 40,
    height: 40,
    borderRadius: Layout.radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.gray[200],
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayOptionSelected: {
    backgroundColor: colors.primary[600],
    borderColor: colors.primary[600],
  },
  dayOptionText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  dayOptionTextSelected: { color: '#FFFFFF' },
  cardSection: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.lg,
    marginBottom: Layout.spacing.lg,
    ...Layout.shadows.sm,
  },
  cardSectionTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: Layout.spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  sectionSub: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    marginTop: 2,
  },
  recurringFeesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Layout.spacing.sm,
    marginBottom: Layout.spacing.sm,
  },
  addFeePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary[600],
    paddingHorizontal: Layout.spacing.sm,
    paddingVertical: 4,
    borderRadius: Layout.radius.full,
    gap: 4,
  },
  addFeePillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  recurringFeeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.gray[50],
    padding: Layout.spacing.sm,
    borderRadius: Layout.radius.sm,
    marginBottom: Layout.spacing.xs,
  },
  recurringFeeName: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[800],
  },
  recurringFeeFreq: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
    textTransform: 'capitalize',
  },
  recurringFeeAmount: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginRight: Layout.spacing.sm,
  },
  trashBtn: { padding: 4 },
  taxOptionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.spacing.sm,
    marginTop: Layout.spacing.md,
  },
  taxChip: {
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm,
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    borderColor: colors.gray[200],
    backgroundColor: colors.gray[50],
  },
  taxChipSelected: {
    backgroundColor: isDark ? `${colors.primary[500]}25` : colors.primary[50],
    borderColor: colors.primary[600],
  },
  taxChipText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: colors.gray[700],
  },
  taxChipTextSelected: {
    color: colors.primary[700],
    fontFamily: Typography.family.bold,
  },
  autopayToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  autopayToggleContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  autopayToggleLabel: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginLeft: Layout.spacing.sm,
  },
  autopayToggleSwitch: {
    width: 48,
    height: 28,
    borderRadius: 16,
    padding: 2,
  },
  autopayToggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    ...Layout.shadows.sm,
  },
  autopayAccountSection: {
    marginTop: Layout.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.gray[100],
    paddingTop: Layout.spacing.lg,
  },
  autopayAccountLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[700],
    marginBottom: Layout.spacing.md,
  },
  accountOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.gray[50],
    borderRadius: Layout.radius.md,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  accountOptionSelected: {
    borderColor: colors.primary[600],
    backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50],
  },
  accountOptionContent: { flex: 1 },
  accountName: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: 2,
  },
  accountBalance: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: colors.gray[500],
  },
});
