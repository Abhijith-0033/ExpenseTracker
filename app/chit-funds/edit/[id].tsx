import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Save, DollarSign, Info, Trash2 } from 'lucide-react-native';
import { Layout, Typography, SemanticColors } from '../../../constants/Theme';
import { useTheme } from '../../../context/ThemeContext';
import { getChitFundById, updateChitFund, deleteChitFund } from '../../../services/chitfund/chitService';
import { ChitFund } from '../../../services/chitfund/ChitEngine';
import { Snackbar } from '../../../components/Snackbar';
import { FormField } from '../../../components/FormField';
import { formatCurrency } from '../../../utils/currency';
import { safeBack } from '../../../utils/navigation';

export default function EditChitFundScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const { id } = useLocalSearchParams<{ id: string }>();
  const chitFundId = parseInt(id);
  
  // Form state
  const [chitFund, setChitFund] = useState<ChitFund | null>(null);
  const [name, setName] = useState('');
  const [totalMembers, setTotalMembers] = useState('');
  const [monthlyAmount, setMonthlyAmount] = useState('');
  const [durationMonths, setDurationMonths] = useState('');
  const [startDate, setStartDate] = useState('');
  const [foremanCommission, setForemanCommission] = useState('5');
  const [myTurnMonth, setMyTurnMonth] = useState('');
  const [notes, setNotes] = useState('');
  
  // UI state
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  // Load existing chit fund data
  useEffect(() => {
    const loadChitFund = async () => {
      try {
        const chitFundData = await getChitFundById(chitFundId);
        if (!chitFundData) {
          Alert.alert('Error', 'Chit fund not found');
          router.back();
          return;
        }
        
        setChitFund(chitFundData);
        setName(chitFundData.name);
        setTotalMembers(chitFundData.total_members.toString());
        setMonthlyAmount(chitFundData.monthly_amount.toString());
        setDurationMonths(chitFundData.duration_months.toString());
        setStartDate(chitFundData.start_date);
        setForemanCommission(chitFundData.foreman_commission.toString());
        setMyTurnMonth(chitFundData.my_turn_month?.toString() || '');
        setNotes(chitFundData.notes || '');
      } catch (error) {
        console.error('Failed to load chit fund:', error);
        Alert.alert('Error', 'Failed to load chit fund details');
      } finally {
        setInitialLoading(false);
      }
    };
    
    loadChitFund();
  }, [chitFundId, router]);

  // Calculate preview values
  const members = parseInt(totalMembers) || 0;
  const monthlyAmountNum = parseFloat(monthlyAmount) || 0;
  const duration = parseInt(durationMonths) || 0;
  const commission = parseFloat(foremanCommission) || 0;
  const totalPot = monthlyAmountNum * members;
  const netPot = totalPot * (1 - commission / 100);
  const totalInvestment = monthlyAmountNum * duration;
  const expectedReturn = netPot; // Simplified - assumes one win
  const projectedRoi = totalInvestment > 0 ? ((expectedReturn - totalInvestment) / totalInvestment) * 100 : 0;

  const handleSave = async () => {
    // Validation
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter a chit fund name');
      return;
    }
    
    if (!totalMembers || parseInt(totalMembers) < 2) {
      Alert.alert('Required', 'Please enter at least 2 members');
      return;
    }
    
    if (!monthlyAmount || parseFloat(monthlyAmount) <= 0) {
      Alert.alert('Required', 'Please enter a valid monthly amount');
      return;
    }
    
    if (!durationMonths || parseInt(durationMonths) < 3) {
      Alert.alert('Required', 'Please enter at least 3 months duration');
      return;
    }
    
    if (!startDate) {
      Alert.alert('Required', 'Please enter a start date');
      return;
    }
    
    if (myTurnMonth && (parseInt(myTurnMonth) < 1 || parseInt(myTurnMonth) > parseInt(durationMonths))) {
      Alert.alert('Invalid', 'Your turn month must be between 1 and the total duration');
      return;
    }

    setLoading(true);
    
    try {
      await updateChitFund(chitFundId, {
        name: name.trim(),
        total_members: parseInt(totalMembers),
        monthly_amount: parseFloat(monthlyAmount),
        total_pot: totalPot,
        duration_months: parseInt(durationMonths),
        start_date: startDate,
        foreman_commission: parseFloat(foremanCommission),
        my_turn_month: myTurnMonth ? parseInt(myTurnMonth) : null,
        notes: notes.trim() || null,
      });

      safeBack(router, '/chit-funds');
      
    } catch (error) {
      console.error('Failed to update chit fund:', error);
      Alert.alert('Error', 'Failed to update chit fund. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Chit Fund',
      'This will permanently delete this chit fund and all its records. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteChitFund(chitFundId);
              router.replace('/chit-funds' as any);
            } catch (_error) {
              Alert.alert('Error', 'Failed to delete chit fund');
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

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Edit Chit Fund</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={handleDelete} style={[styles.deleteBtn, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[100] }]}>
            <Trash2 size={20} color={colors.danger[600]} />
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={handleSave} 
            style={[styles.saveBtn, { backgroundColor: colors.primary[600] }, loading && { backgroundColor: colors.gray[300] }]}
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
        {/* Basic Information */}
        <View style={[styles.section, { backgroundColor: colors.white }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Basic Information</Text>
          
          <FormField
            label="Chit Fund Name *"
            placeholder="e.g. Office Monthly Chit"
            value={name}
            onChangeText={setName}
          />

          <FormField
            label="Number of Members *"
            placeholder="e.g. 10"
            value={totalMembers}
            onChangeText={setTotalMembers}
            keyboardType="numeric"
          />

          <FormField
            label="Monthly Amount *"
            placeholder="e.g. 10000"
            value={monthlyAmount}
            onChangeText={setMonthlyAmount}
            keyboardType="numeric"
          />

          <FormField
            label="Duration (Months) *"
            placeholder="e.g. 12"
            value={durationMonths}
            onChangeText={setDurationMonths}
            keyboardType="numeric"
          />

          <FormField
            label="Start Date *"
            placeholder="YYYY-MM-DD"
            value={startDate}
            onChangeText={setStartDate}
          />

          <FormField
            label="Foreman Commission (%)"
            placeholder="5"
            value={foremanCommission}
            onChangeText={setForemanCommission}
            keyboardType="numeric"
          />

          <FormField
            label="My Turn Month (Optional)"
            placeholder={`e.g. 1-${durationMonths || '12'}`}
            value={myTurnMonth}
            onChangeText={setMyTurnMonth}
            keyboardType="numeric"
          />

          <FormField
            label="Notes (Optional)"
            placeholder="Add notes about this chit fund"
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </View>

        {/* Preview */}
        <View style={[styles.section, { backgroundColor: colors.white }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Preview</Text>
            <TouchableOpacity 
              onPress={() => setShowPreview(!showPreview)}
              style={styles.previewToggle}
            >
              <Info size={20} color={colors.gray[500]} />
            </TouchableOpacity>
          </View>

          {showPreview && members > 0 && monthlyAmountNum > 0 && duration > 0 && (
            <View style={[styles.previewCard, { backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50], borderColor: colors.primary[200] }]}>
              <View style={styles.previewHeader}>
                <DollarSign size={16} color={colors.primary[600]} />
                <Text style={[styles.previewTitle, { color: colors.primary[600] }]}>Financial Summary</Text>
              </View>
              
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Monthly Pot:</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(totalPot)}</Text>
              </View>
              
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Net Pot (after {commission}% commission):</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(netPot)}</Text>
              </View>
              
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Total Investment:</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(totalInvestment)}</Text>
              </View>
              
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Expected Return (if you win once):</Text>
                <Text style={[styles.previewValue, { color: colors.gray[900] }]}>{formatCurrency(expectedReturn)}</Text>
              </View>
              
              <View style={[styles.previewRow, styles.previewRowTotal, { borderTopColor: colors.primary[200] }]}>
                <Text style={[styles.previewLabel, { color: colors.gray[600] }]}>Projected ROI:</Text>
                <Text style={[
                  styles.previewValue,
                  { color: projectedRoi >= 0 ? SemanticColors.income : SemanticColors.expense }
                ]}>
                  {projectedRoi >= 0 ? '+' : ''}{projectedRoi.toFixed(2)}%
                </Text>
              </View>
            </View>
          )}

          {/* Important Notes */}
          <View style={[styles.infoCard, { backgroundColor: isDark ? `${colors.warning[500]}18` : colors.warning[50], borderColor: colors.warning[200] }]}>
            <Text style={[styles.infoTitle, { color: colors.warning[700] }]}>Important Notes</Text>
            <Text style={[styles.infoText, { color: colors.warning[700] }]}>
              • Chit funds involve regular monthly payments{'\n'}
              • Returns depend on when you win the auction{'\n'}
              • Early wins typically yield better ROI{'\n'}
              • Consider the commission rate carefully{'\n'}
              • Ensure you can make all monthly payments
            </Text>
          </View>
        </View>

        {/* Status Info */}
        {chitFund && chitFund.status === 'completed' && (
          <View style={[styles.section, { backgroundColor: colors.white }]}>
            <View style={[styles.statusInfo, { backgroundColor: isDark ? `${colors.success[500]}18` : colors.success[50], borderColor: colors.success[200] }]}>
              <Text style={[styles.statusTitle, { color: colors.success[600] }]}>Status: Completed</Text>
              <Text style={[styles.statusDescription, { color: colors.success[700] }]}>
                This chit fund has been completed. You can still edit details but the status remains completed.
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

const createStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.gray[50],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: colors.white,
  },
  backBtn: {
    padding: 4,
    marginLeft: -4,
  },
  headerTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  saveBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary[600],
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: colors.gray[300],
  },
  deleteBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 16,
  },
  section: {
    backgroundColor: colors.white,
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
    color: colors.gray[900],
    marginBottom: 16,
  },
  previewToggle: {
    padding: 8,
  },
  previewCard: {
    backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50],
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.primary[200],
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  previewTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.primary[600],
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
    borderTopColor: colors.primary[200],
    paddingTop: 12,
    marginTop: 4,
  },
  previewLabel: {
    fontSize: Typography.size.sm,
    color: colors.gray[600],
    flex: 1,
  },
  previewValue: {
    fontSize: Typography.size.sm,
    color: colors.gray[900],
    fontFamily: Typography.family.bold,
  },
  infoCard: {
    backgroundColor: isDark ? `${colors.warning[500]}1A` : colors.warning[50],
    borderRadius: Layout.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.warning[200],
  },
  infoTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.warning[700],
    marginBottom: 8,
  },
  infoText: {
    fontSize: Typography.size.sm,
    color: colors.warning[700],
    lineHeight: 20,
  },
  statusInfo: {
    backgroundColor: isDark ? `${colors.success[500]}1A` : colors.success[50],
    borderRadius: Layout.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.success[200],
  },
  statusTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.success[600],
    marginBottom: 8,
  },
  statusDescription: {
    fontSize: Typography.size.sm,
    color: colors.success[700],
    lineHeight: 20,
  },
});
