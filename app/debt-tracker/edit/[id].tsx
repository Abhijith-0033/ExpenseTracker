import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Save, Eye, EyeOff, TrendingUp, Trash2 } from 'lucide-react-native';
import { Colors, Layout, Typography, SemanticColors } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';
import { getDebtRecordById, updateDebtRecord, deleteDebtRecord } from '../../../services/debttracker/debtService';
import { calculateInterestPreview, DebtRecord } from '../../../services/debttracker/DebtEngine';
import { Snackbar } from '../../../components/Snackbar';
import { FormField } from '../../../components/FormField';
import { formatCurrency } from '../../../utils/currency';
import { safeBack } from '../../../utils/navigation';

export default function EditDebtScreen() {
  const router = useRouter();
  const { colors, radius, isDark } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const debtId = parseInt(id);
  
  // Form state
  const [debt, setDebt] = useState<DebtRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [principal, setPrincipal] = useState('');
  const [interestRate, setInterestRate] = useState('0');
  const [interestType, setInterestType] = useState<DebtRecord['interest_type']>('none');
  const [repaymentFreq, setRepaymentFreq] = useState<DebtRecord['repayment_freq']>('monthly');
  const [customFreqDays, setCustomFreqDays] = useState('');
  const [startDate, setStartDate] = useState('');
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [direction, setDirection] = useState<DebtRecord['direction']>('borrowed');
  
  // UI state
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  // Load existing debt data
  useEffect(() => {
    const loadDebt = async () => {
      try {
        const debtData = await getDebtRecordById(debtId);
        if (!debtData) {
          Alert.alert('Error', 'Debt not found');
          router.back();
          return;
        }
        
        setDebt(debtData);
        setName(debtData.name);
        setDescription(debtData.description || '');
        setPrincipal(debtData.principal.toString());
        setInterestRate(debtData.interest_rate.toString());
        setInterestType(debtData.interest_type);
        setRepaymentFreq(debtData.repayment_freq);
        setCustomFreqDays(debtData.custom_freq_days?.toString() || '');
        setStartDate(debtData.start_date);
        setExpectedEndDate(debtData.expected_end_date || '');
        setDirection(debtData.direction);
      } catch (error) {
        console.error('Failed to load debt:', error);
        Alert.alert('Error', 'Failed to load debt details');
      } finally {
        setInitialLoading(false);
      }
    };
    
    loadDebt();
  }, [debtId, router]);

  // Calculate interest preview
  const principalAmount = parseFloat(principal) || 0;
  const rate = parseFloat(interestRate) || 0;
  const interestPreview = calculateInterestPreview(principalAmount, rate, interestType, 1);

  const handleSave = async () => {
    // Validation
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter a debt name');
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
    
    if (repaymentFreq === 'custom' && (!customFreqDays || parseInt(customFreqDays) <= 0)) {
      Alert.alert('Required', 'Please enter valid custom frequency days');
      return;
    }

    setLoading(true);
    
    try {
      await updateDebtRecord(debtId, {
        name: name.trim(),
        description: description.trim() || undefined,
        principal: parseFloat(principal),
        interest_rate: rate,
        interest_type: interestType,
        repayment_freq: repaymentFreq,
        custom_freq_days: repaymentFreq === 'custom' ? parseInt(customFreqDays) : undefined,
        start_date: startDate,
        expected_end_date: expectedEndDate.trim() || undefined,
        direction: direction,
      });

      safeBack(router, '/debt-tracker');
      
    } catch (error) {
      console.error('Failed to update debt:', error);
      Alert.alert('Error', 'Failed to update debt. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Debt',
      'This will permanently delete this debt and all its payment history. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDebtRecord(debtId);
              router.replace('/debt-tracker' as any);
            } catch (_error) {
              Alert.alert('Error', 'Failed to delete debt');
            }
          }
        }
      ]
    );
  };

  if (initialLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <ActivityIndicator size="large" color={colors.primary[500]} style={{ marginTop: 100 }} />
      </View>
    );
  }

  const renderInterestTypeOption = (type: DebtRecord['interest_type'], label: string) => (
    <TouchableOpacity
      key={type}
      style={[
        styles.optionButton,
        { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md },
        interestType === type && { backgroundColor: isDark ? `${colors.primary[500]}28` : Colors.primary[50], borderColor: colors.primary[600] }
      ]}
      onPress={() => setInterestType(type)}
    >
      <Text style={[
        styles.optionButtonText,
        { color: colors.gray[600] },
        interestType === type && { color: colors.primary[600], fontFamily: Typography.family.bold }
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderRepaymentFreqOption = (freq: DebtRecord['repayment_freq'], label: string) => (
    <TouchableOpacity
      key={freq}
      style={[
        styles.optionButton,
        { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md },
        repaymentFreq === freq && { backgroundColor: isDark ? `${colors.primary[500]}28` : Colors.primary[50], borderColor: colors.primary[600] }
      ]}
      onPress={() => setRepaymentFreq(freq)}
    >
      <Text style={[
        styles.optionButtonText,
        { color: colors.gray[600] },
        repaymentFreq === freq && { color: colors.primary[600], fontFamily: Typography.family.bold }
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderDirectionOption = (dir: DebtRecord['direction'], label: string, color: string) => (
    <TouchableOpacity
      key={dir}
      style={[
        styles.directionOption,
        { borderColor: colors.gray[200], borderRadius: radius.lg },
        direction === dir && { backgroundColor: color, borderColor: color }
      ]}
      onPress={() => setDirection(dir)}
    >
      <Text style={[
        styles.directionOptionText,
        { color: colors.gray[600] },
        direction === dir && { color: 'white' }
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Edit Debt</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={handleDelete} style={[styles.deleteBtn, { backgroundColor: isDark ? `${colors.danger[500]}22` : Colors.danger[50] }]}>
            <Trash2 size={20} color={isDark ? colors.danger[400] : Colors.danger[600]} />
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={handleSave} 
            style={[styles.saveBtn, { backgroundColor: colors.primary[600] }, loading && styles.saveBtnDisabled]}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Save size={20} color="white" />
            )}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Direction Selection */}
        <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Debt Direction</Text>
          <View style={styles.directionOptions}>
            {renderDirectionOption('borrowed', 'I borrowed money', SemanticColors.expense)}
            {renderDirectionOption('lent', 'I lent money', SemanticColors.income)}
          </View>
        </View>

        {/* Basic Information */}
        <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Basic Information</Text>
          
          <FormField
            label="Person/Entity Name *"
            placeholder="e.g. John Doe, Bank Name"
            value={name}
            onChangeText={setName}
          />

          <FormField
            label="Description (Optional)"
            placeholder="Add notes about this debt"
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <FormField
            label="Principal Amount *"
            placeholder="0.00"
            value={principal}
            onChangeText={setPrincipal}
            keyboardType="numeric"
          />

          <FormField
            label="Start Date *"
            placeholder="YYYY-MM-DD"
            value={startDate}
            onChangeText={setStartDate}
          />

          <FormField
            label="Expected End Date (Optional)"
            placeholder="YYYY-MM-DD"
            value={expectedEndDate}
            onChangeText={setExpectedEndDate}
          />
        </View>

        {/* Interest Settings */}
        <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Interest Settings</Text>
            <TouchableOpacity 
              onPress={() => setShowPreview(!showPreview)}
              style={styles.previewToggle}
            >
              {showPreview ? <EyeOff size={20} color={colors.gray[500]} /> : <Eye size={20} color={colors.gray[500]} />}
            </TouchableOpacity>
          </View>

          <FormField
            label="Interest Rate (%)"
            placeholder="0"
            value={interestRate}
            onChangeText={setInterestRate}
            keyboardType="numeric"
          />

          <Text style={[styles.fieldLabel, { color: colors.gray[700] }]}>Interest Type</Text>
          <View style={styles.optionsContainer}>
            {renderInterestTypeOption('none', 'No Interest')}
            {renderInterestTypeOption('simple', 'Simple Interest')}
            {renderInterestTypeOption('compound_monthly', 'Compound Monthly')}
            {renderInterestTypeOption('compound_quarterly', 'Compound Quarterly')}
            {renderInterestTypeOption('compound_half_yearly', 'Compound Half-Yearly')}
            {renderInterestTypeOption('compound_yearly', 'Compound Yearly')}
          </View>

          {/* Interest Preview */}
          {showPreview && rate > 0 && (
            <View style={[styles.previewCard, { backgroundColor: isDark ? `${colors.primary[500]}15` : colors.primary[50], borderColor: colors.primary[200] }]}>
              <View style={styles.previewHeader}>
                <TrendingUp size={16} color={colors.primary[600]} />
                <Text style={[styles.previewTitle, { color: colors.primary[600] }]}>1-Year Interest Preview</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Principal:</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(principalAmount)}</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Interest (1 year):</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(interestPreview.interestAmount)}</Text>
              </View>
              <View style={[styles.previewRow, styles.previewRowTotal, { borderTopColor: colors.primary[200] }]}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Total after 1 year:</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(interestPreview.totalAmount)}</Text>
              </View>
            </View>
          )}
        </View>

        {/* Repayment Settings */}
        <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Repayment Settings</Text>
          
          <Text style={[styles.fieldLabel, { color: colors.gray[700] }]}>Repayment Frequency</Text>
          <View style={styles.optionsContainer}>
            {renderRepaymentFreqOption('daily', 'Daily')}
            {renderRepaymentFreqOption('weekly', 'Weekly')}
            {renderRepaymentFreqOption('monthly', 'Monthly')}
            {renderRepaymentFreqOption('custom', 'Custom')}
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

        {/* Status Info */}
        {debt && debt.status === 'completed' && (
          <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
            <View style={[styles.statusInfo, { backgroundColor: isDark ? `${colors.success[500]}1A` : Colors.success[50] }]}>
              <Text style={[styles.statusTitle, { color: isDark ? colors.success[400] : Colors.success[700] }]}>Status: Completed</Text>
              <Text style={[styles.statusDescription, { color: isDark ? colors.success[400] : Colors.success[600] }]}>
                This debt has been marked as completed. You can still edit details but the status remains completed.
              </Text>
            </View>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Snackbar */}
      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray[50],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: Colors.white,
  },
  backBtn: {
    padding: 4,
    marginLeft: -4,
  },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  saveBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary[600],
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: Colors.gray[300],
  },
  deleteBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.danger[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 16,
  },
  section: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginBottom: 16,
    ...Layout.shadows.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    marginBottom: 8,
    color: Colors.gray[700],
  },
  directionOptions: {
    flexDirection: 'row',
    gap: 12,
  },
  directionOption: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: Layout.radius.lg,
    borderWidth: 2,
    borderColor: Colors.gray[200],
    alignItems: 'center',
  },
  directionOptionText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[700],
  },
  optionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  optionButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.gray[100],
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  optionButtonSelected: {
    backgroundColor: Colors.primary[100],
    borderColor: Colors.primary[500],
  },
  optionButtonText: {
    fontSize: Typography.size.sm,
    color: Colors.gray[600],
    fontFamily: Typography.family.medium,
  },
  optionButtonTextSelected: {
    color: Colors.primary[600],
    fontFamily: Typography.family.bold,
  },
  previewToggle: {
    padding: 8,
  },
  previewCard: {
    backgroundColor: Colors.primary[50],
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  previewTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.primary[600],
    marginLeft: 8,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  previewRowTotal: {
    borderTopWidth: 1,
    borderTopColor: Colors.primary[200],
    paddingTop: 12,
    marginTop: 4,
  },
  previewLabel: {
    fontSize: Typography.size.sm,
    color: Colors.gray[600],
  },
  previewValue: {
    fontSize: Typography.size.sm,
    color: Colors.gray[900],
    fontFamily: Typography.family.bold,
  },
  statusInfo: {
    backgroundColor: Colors.success[50],
    borderRadius: Layout.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.success[200],
  },
  statusTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.success[600],
    marginBottom: 8,
  },
  statusDescription: {
    fontSize: Typography.size.sm,
    color: Colors.success[700],
    lineHeight: 20,
  },
});
