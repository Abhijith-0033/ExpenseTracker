import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert, ActivityIndicator, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Users, Calendar, DollarSign, Percent, Edit, Trash2, Crown, CheckCircle } from 'lucide-react-native';
import { Layout, Typography, SemanticColors } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { getChitFundById, getChitMonthlyRecords, getChitMembers, updateChitMonthlyRecord, deleteChitMonthlyRecord } from '../../services/chitfund/chitService';
import { getAccounts, Account } from '../../services/database';
import { calculateChitFundPosition, analyzeChitFundPerformance, ChitFund, ChitMonthlyRecord } from '../../services/chitfund/ChitEngine';
import { formatCurrency } from '../../utils/currency';
import { Snackbar } from '../../components/Snackbar';
import { AccountSelector } from '../../components/AccountSelector';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import { format } from 'date-fns';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';
import { useApp } from '../../context/AppContext';

export default function ChitFundDetailScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const { refreshData } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const chitFundId = parseInt(id);
  
  const [chitFund, setChitFund] = useState<ChitFund | null>(null);
  const [monthlyRecords, setMonthlyRecords] = useState<ChitMonthlyRecord[]>([]);
  const [_members, setMembers] = useState<any[]>([]);
  const [calculation, setCalculation] = useState<any>(null);
  const [_analysis, setAnalysis] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ChitMonthlyRecord | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);

  // Snackbar state
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    actionType: 'delete' | 'edit' | 'approve' | 'pay' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  // Form state for editing monthly record
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [winnerName, setWinnerName] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [recordNote, setRecordNote] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const chitFundData = await getChitFundById(chitFundId);
      if (!chitFundData) {
        Alert.alert('Error', 'Chit fund not found');
        router.back();
        return;
      }
      
      const recordsData = await getChitMonthlyRecords(chitFundId);
      const membersData = await getChitMembers(chitFundId);
      const calculationData = calculateChitFundPosition(chitFundData, recordsData);
      const analysisData = analyzeChitFundPerformance(chitFundData, recordsData);
      
      setChitFund(chitFundData);
      setMonthlyRecords(recordsData);
      setMembers(membersData);
      setCalculation(calculationData);
      setAnalysis(analysisData);

      const accountsData = await getAccounts();
      setAccounts(accountsData);
    } catch (error) {
      console.error('Failed to fetch chit fund details:', error);
      Alert.alert('Error', 'Failed to load chit fund details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [chitFundId, router]);

  useEffect(() => {
    if (!isNaN(chitFundId) && chitFundId > 0) {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [chitFundId, fetchData]);

  const handleEditRecord = (record: ChitMonthlyRecord) => {
    setEditingRecord(record);
    setPaymentAmount(record.amount_paid?.toString() || '');
    setPaymentDate(record.payment_date || '');
    setWinnerName(record.winner_name || '');
    setBidAmount(record.bid_amount?.toString() || '');
    setRecordNote(record.notes || '');
    setSelectedAccountId(record.account_id || null);
    setEditModalVisible(true);
  };

  const handleSaveRecord = async () => {
    if (!editingRecord) return;
    
    try {
      await updateChitMonthlyRecord(editingRecord.id, {
        amount_paid: paymentAmount ? parseFloat(paymentAmount) : null,
        payment_date: paymentDate || null,
        payment_status: paymentAmount ? 'paid' : 'pending',
        winner_name: winnerName || null,
        winner_is_me: winnerName === 'Me' ? 1 : 0,
        bid_amount: bidAmount ? parseFloat(bidAmount) : null,
        notes: recordNote || null,
        account_id: selectedAccountId
      });

      await refreshData();
      setEditModalVisible(false);
      setEditingRecord(null);
      await fetchData();
      setSnackbarMessage('Record updated successfully');
      setSnackbarVisible(true);
    } catch (_error) {
      Alert.alert('Error', 'Failed to update record');
    }
  };

  const handleDeleteRecord = async (recordId: number) => {
    setConfirmSheet({
      title: 'Delete Record?',
      description: 'This record will be permanently deleted from your chit fund history.',
      confirmLabel: 'Delete',
      actionType: 'delete',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteChitMonthlyRecord(recordId);
          await refreshData();
          await fetchData();
          setSnackbarMessage('Record deleted');
          setSnackbarVisible(true);
        } catch (_error) {
          Alert.alert('Error', 'Failed to delete record');
        }
      }
    });
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <ActivityIndicator size="large" color={colors.primary[500]} style={{ marginTop: 100 }} />
      </View>
    );
  }

  if (!chitFund || !calculation) {
    return (
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <Text style={[styles.errorText, { color: colors.gray[500] }]}>Chit fund not found</Text>
      </View>
    );
  }

  const progressPercentage = chitFund.duration_months > 0 ? (calculation.monthsPaid / chitFund.duration_months) * 100 : 0;
  const roiColor = calculation.roi >= 0 ? SemanticColors.income : SemanticColors.expense;

  // Prepare chart data
  const roiChartData = monthlyRecords
    .filter(r => r.winner_name !== null && r.net_received !== null)
    .map((record, index) => ({
      value: record.net_received || 0,
      label: `M${record.month_number}`,
      dataPointText: formatCurrency(record.net_received || 0)
    }));

  const paymentChartData = monthlyRecords
    .filter(r => r.amount_paid !== null)
    .map((record) => ({
      value: record.amount_paid || 0,
      label: `M${record.month_number}`,
      dataPointText: formatCurrency(record.amount_paid || 0)
    }));

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>{chitFund.name}</Text>
        <TouchableOpacity 
          onPress={() => router.push(`/chit-funds/edit/${chitFund.id}` as any)} 
          style={[styles.editBtn, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100] }]}
        >
          <Edit size={20} color={colors.primary[600]} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.white }]}>
          <View style={styles.heroHeader}>
            <View style={styles.fundInfo}>
              <View style={[styles.fundIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100] }]}>
                <Users size={24} color={colors.primary[600]} />
              </View>
              <View style={styles.fundDetails}>
                <Text style={[styles.fundName, { color: colors.gray[900] }]}>{chitFund.name}</Text>
                <Text style={[styles.fundDuration, { color: colors.gray[500] }]}>
                  {chitFund.duration_months} months • {chitFund.total_members} members
                </Text>
              </View>
            </View>
            
            {chitFund.status === 'completed' && (
              <View style={[styles.statusBadge, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[100] }]}>
                <CheckCircle size={16} color={colors.success[600]} />
                <Text style={[styles.statusText, { color: colors.success[600] }]}>Completed</Text>
              </View>
            )}
          </View>

          {/* Financial Summary */}
          <View style={styles.financialSummary}>
            <View style={styles.financialRow}>
              <Text style={[styles.financialLabel, { color: colors.gray[500] }]}>Total Invested</Text>
              <Text style={[styles.financialValue, { color: colors.gray[900] }]}>
                {formatCurrency(calculation.totalInvested)}
              </Text>
            </View>
            <View style={styles.financialRow}>
              <Text style={[styles.financialLabel, { color: colors.gray[500] }]}>Total Received</Text>
              <Text style={[styles.financialValue, { color: colors.gray[900] }]}>
                {formatCurrency(calculation.totalReceived)}
              </Text>
            </View>
            <View style={styles.financialRow}>
              <Text style={[styles.financialLabel, { color: colors.gray[500] }]}>Net Position</Text>
              <Text style={[
                styles.financialValue,
                { color: roiColor }
              ]}>
                {formatCurrency(calculation.netPosition)}
              </Text>
            </View>
          </View>

          {/* ROI */}
          <View style={[styles.roiSection, { backgroundColor: colors.gray[50] }]}>
            <Text style={[styles.roiLabel, { color: colors.gray[600] }]}>Return on Investment</Text>
            <Text style={[
              styles.roiValue,
              { color: roiColor }
            ]}>
              {calculation.roi >= 0 ? '+' : ''}{calculation.roi.toFixed(2)}%
            </Text>
            <Text style={[styles.annualizedRoi, { color: colors.gray[500] }]}>
              ({calculation.annualizedRoi.toFixed(2)}% annualized)
            </Text>
          </View>

          {/* Progress */}
          <View style={styles.progressContainer}>
            <View style={[styles.progressTrack, { backgroundColor: colors.gray[200] }]}>
              <View style={[
                styles.progressFill,
                { 
                  width: `${Math.min(progressPercentage, 100)}%`,
                  backgroundColor: colors.primary[500]
                }
              ]} />
            </View>
            <Text style={[styles.progressText, { color: colors.gray[600] }]}>
              {calculation.monthsPaid}/{chitFund.duration_months} months completed
            </Text>
          </View>
        </View>

        {/* Quick Stats */}
        <View style={[styles.quickStats, { backgroundColor: colors.white }]}>
          <View style={styles.quickStatItem}>
            <DollarSign size={16} color={colors.gray[500]} />
            <Text style={[styles.quickStatLabel, { color: colors.gray[500] }]}>Monthly Amount</Text>
            <Text style={[styles.quickStatValue, { color: colors.gray[900] }]}>{formatCurrency(chitFund.monthly_amount)}</Text>
          </View>
          
          <View style={styles.quickStatItem}>
            <Percent size={16} color={colors.gray[500]} />
            <Text style={[styles.quickStatLabel, { color: colors.gray[500] }]}>Commission</Text>
            <Text style={[styles.quickStatValue, { color: colors.gray[900] }]}>{chitFund.foreman_commission}%</Text>
          </View>
          
          <View style={styles.quickStatItem}>
            <Calendar size={16} color={colors.gray[500]} />
            <Text style={[styles.quickStatLabel, { color: colors.gray[500] }]}>Started</Text>
            <Text style={[styles.quickStatValue, { color: colors.gray[900] }]}>{format(new Date(chitFund.start_date), 'MMM dd, yyyy')}</Text>
          </View>
        </View>

        {/* My Turn Status */}
        {chitFund.my_turn_month && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>My Turn Status</Text>
            <View style={[styles.turnStatus, { backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50] }]}>
              <Crown size={20} color={colors.primary[600]} />
              <View style={styles.turnInfo}>
                <Text style={[styles.turnMonth, { color: colors.primary[600] }]}>Month {chitFund.my_turn_month}</Text>
                <Text style={[styles.turnStatusText, { color: colors.primary[700] }]}>
                  {calculation.myTurnStatus === 'completed' ? '✅ Completed' :
                   calculation.myTurnStatus === 'upcoming' ? '📅 Upcoming' :
                   calculation.myTurnStatus === 'passed' ? '⏰ Passed' : '📋 Not assigned'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Best Month Analysis */}
        {calculation.bestMonth && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Best Month Performance</Text>
            <View style={[styles.monthAnalysis, { backgroundColor: isDark ? `${colors.success[500]}18` : colors.success[50] }]}>
              <View style={styles.monthHeader}>
                <Text style={[styles.monthTitle, { color: colors.success[700] }]}>Month {calculation.bestMonth.monthNumber}</Text>
                <Text style={[styles.monthRoi, { color: colors.success[600] }]}>
                  ROI: {calculation.bestMonth.roi.toFixed(2)}%
                </Text>
              </View>
              <Text style={[styles.monthAmount, { color: colors.success[700] }]}>
                Net Received: {formatCurrency(calculation.bestMonth.netReceived)}
              </Text>
            </View>
          </View>
        )}

        {/* ROI Trend Chart */}
        {roiChartData.length > 1 && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>ROI Trend</Text>
            <LineChart
              data={roiChartData}
              height={200}
              spacing={40}
              initialSpacing={20}
              color={roiColor}
              thickness={2}
              backgroundColor={colors.white}
              hideDataPoints={false}
              dataPointsRadius={4}
              dataPointsColor={roiColor}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 10 }}
              xAxisLabelTextStyle={{ color: colors.gray[500], fontSize: 10 }}
            />
          </View>
        )}

        {/* Payment History Chart */}
        {paymentChartData.length > 0 && (
          <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Payment History</Text>
            <BarChart
              data={paymentChartData}
              height={200}
              spacing={30}
              initialSpacing={20}
              barWidth={20}
              frontColor={colors.primary[500]}
              backgroundColor={colors.white}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 10 }}
              xAxisLabelTextStyle={{ color: colors.gray[500], fontSize: 10 }}
            />
          </View>
        )}

        {/* Monthly Records */}
        <View style={[styles.sectionCard, { backgroundColor: colors.white }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Monthly Records</Text>
          </View>
          
          {monthlyRecords.length > 0 ? (
            monthlyRecords.map((record) => (
              <View key={record.id} style={[styles.monthlyRecord, { borderColor: colors.gray[200] }]}>
                <View style={styles.recordHeader}>
                  <Text style={[styles.recordMonth, { color: colors.gray[900] }]}>Month {record.month_number}</Text>
                  <View style={styles.recordActions}>
                    <TouchableOpacity 
                      onPress={() => handleEditRecord(record)}
                      style={[styles.recordActionBtn, { backgroundColor: colors.gray[100] }]}
                    >
                      <Edit size={16} color={colors.primary[600]} />
                    </TouchableOpacity>
                    <TouchableOpacity 
                      onPress={() => handleDeleteRecord(record.id)}
                      style={[styles.recordActionBtn, { backgroundColor: colors.gray[100] }]}
                    >
                      <Trash2 size={16} color={colors.danger[600]} />
                    </TouchableOpacity>
                  </View>
                </View>
                
                <View style={styles.recordContent}>
                  <View style={styles.recordRow}>
                    <Text style={[styles.recordLabel, { color: colors.gray[600] }]}>Payment:</Text>
                    <Text style={[styles.recordValue, { color: colors.gray[900] }]}>
                      {record.amount_paid ? formatCurrency(record.amount_paid) : 'Not paid'}
                    </Text>
                  </View>
                  
                  <View style={styles.recordRow}>
                    <Text style={[styles.recordLabel, { color: colors.gray[600] }]}>Status:</Text>
                    <Text style={[
                      styles.recordValue,
                      { 
                        color: record.payment_status === 'paid' ? colors.success[600] :
                               record.payment_status === 'missed' ? colors.danger[600] : colors.gray[600]
                      }
                    ]}>
                      {record.payment_status.charAt(0).toUpperCase() + record.payment_status.slice(1)}
                    </Text>
                  </View>
                  
                  {record.winner_name && (
                    <View style={styles.recordRow}>
                      <Text style={[styles.recordLabel, { color: colors.gray[600] }]}>Winner:</Text>
                      <Text style={[styles.recordValue, { color: colors.gray[900] }]}>
                        {record.winner_name} {record.winner_is_me ? '(You)' : ''}
                      </Text>
                    </View>
                  )}
                  
                  {record.net_received !== null && (
                    <View style={styles.recordRow}>
                      <Text style={[styles.recordLabel, { color: colors.gray[600] }]}>Net Received:</Text>
                      <Text style={[
                        styles.recordValue,
                        { color: SemanticColors.income }
                      ]}>
                        {formatCurrency(record.net_received)}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            ))
          ) : (
            <View style={styles.emptyRecords}>
              <Text style={[styles.emptyRecordsText, { color: colors.gray[500] }]}>No monthly records yet</Text>
            </View>
          )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Edit Record Modal */}
      {editModalVisible && editingRecord && (
        <KeyboardAvoidingView 
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.white, maxHeight: '90%' }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>Edit Month {editingRecord.month_number}</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Text style={[styles.modalClose, { color: colors.gray[500] }]}>×</Text>
              </TouchableOpacity>
            </View>
            
            <Text style={[styles.label, { color: colors.gray[700] }]}>Payment Amount</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], color: colors.gray[900] }]}
              placeholder="0.00"
              placeholderTextColor={colors.gray[400]}
              keyboardType="numeric"
              value={paymentAmount}
              onChangeText={setPaymentAmount}
            />
            
            <Text style={[styles.label, { color: colors.gray[700] }]}>Payment Date</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], color: colors.gray[900] }]}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.gray[400]}
              value={paymentDate}
              onChangeText={setPaymentDate}
            />
            
            <Text style={[styles.label, { color: colors.gray[700] }]}>Winner Name</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], color: colors.gray[900] }]}
              placeholder="Winner name or 'Me'"
              placeholderTextColor={colors.gray[400]}
              value={winnerName}
              onChangeText={setWinnerName}
            />
            
            <Text style={[styles.label, { color: colors.gray[700] }]}>Bid Amount</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], color: colors.gray[900] }]}
              placeholder="0.00"
              placeholderTextColor={colors.gray[400]}
              keyboardType="numeric"
              value={bidAmount}
              onChangeText={setBidAmount}
            />
            
            <Text style={[styles.label, { color: colors.gray[700] }]}>Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], color: colors.gray[900] }]}
              placeholder="Add notes..."
              placeholderTextColor={colors.gray[400]}
              multiline
              value={recordNote}
              onChangeText={setRecordNote}
            />

            <Text style={[styles.label, { color: colors.gray[700] }]}>Account</Text>
            <AccountSelector
              accounts={accounts}
              selectedAccountId={selectedAccountId}
              onSelect={setSelectedAccountId}
            />
            
            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={[styles.modalBtn, styles.cancelBtn, { backgroundColor: colors.gray[100] }]} 
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={[styles.cancelBtnText, { color: colors.gray[700] }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalBtn, styles.saveBtn, { backgroundColor: colors.primary[600] }]} 
                onPress={handleSaveRecord}
              >
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
            </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Snackbar */}
      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
      />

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
    flex: 1,
    textAlign: 'center',
  },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 16,
  },
  heroCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginTop: 16,
    marginBottom: 20,
    ...Layout.shadows.md,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  fundInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  fundIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  fundDetails: {
    flex: 1,
  },
  fundName: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: 4,
  },
  fundDuration: {
    fontSize: Typography.size.sm,
    color: colors.gray[500],
    fontFamily: Typography.family.medium,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  statusText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    marginLeft: 4,
  },
  financialSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  financialRow: {
    alignItems: 'center',
  },
  financialLabel: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
    marginBottom: 2,
  },
  financialValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  roiSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    backgroundColor: colors.gray[50],
    padding: 12,
    borderRadius: Layout.radius.md,
  },
  roiLabel: {
    fontSize: Typography.size.sm,
    color: colors.gray[600],
    fontFamily: Typography.family.medium,
  },
  roiValue: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  annualizedRoi: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
  },
  progressContainer: {
    marginBottom: 16,
  },
  progressTrack: {
    height: 8,
    backgroundColor: colors.gray[200],
    borderRadius: Layout.radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Layout.radius.full,
  },
  progressText: {
    fontSize: Typography.size.sm,
    color: colors.gray[600],
    textAlign: 'center',
    marginTop: 4,
  },
  quickStats: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginBottom: 20,
    ...Layout.shadows.sm,
  },
  quickStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  quickStatLabel: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
    marginTop: 4,
    marginBottom: 2,
  },
  quickStatValue: {
    fontSize: Typography.size.sm,
    color: colors.gray[900],
    fontFamily: Typography.family.bold,
  },
  sectionCard: {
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
  },
  turnStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? `${colors.primary[500]}1A` : colors.primary[50],
    padding: 16,
    borderRadius: Layout.radius.lg,
  },
  turnInfo: {
    marginLeft: 12,
  },
  turnMonth: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.primary[600],
    marginBottom: 4,
  },
  turnStatusText: {
    fontSize: Typography.size.sm,
    color: colors.primary[700],
  },
  monthAnalysis: {
    backgroundColor: isDark ? `${colors.success[500]}1A` : colors.success[50],
    padding: 16,
    borderRadius: Layout.radius.lg,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  monthTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.success[700],
  },
  monthRoi: {
    fontSize: Typography.size.sm,
    color: colors.success[600],
    fontFamily: Typography.family.medium,
  },
  monthAmount: {
    fontSize: Typography.size.sm,
    color: colors.gray[700],
  },
  monthlyRecord: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  recordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  recordMonth: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  recordActions: {
    flexDirection: 'row',
    gap: 8,
  },
  recordActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordContent: {
    paddingLeft: 8,
  },
  recordRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  recordLabel: {
    fontSize: Typography.size.sm,
    color: colors.gray[600],
  },
  recordValue: {
    fontSize: Typography.size.sm,
    color: colors.gray[900],
    fontFamily: Typography.family.medium,
  },
  emptyRecords: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  emptyRecordsText: {
    fontSize: Typography.size.md,
    color: colors.gray[500],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  modalClose: {
    fontSize: Typography.size.xxl,
    color: colors.gray[500],
  },
  label: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    marginBottom: 8,
    color: colors.gray[700],
  },
  input: {
    backgroundColor: colors.gray[50],
    padding: 16,
    borderRadius: Layout.radius.lg,
    marginBottom: 20,
    fontSize: Typography.size.md,
    color: colors.gray[900],
    borderWidth: 1,
    borderColor: colors.gray[200],
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: Layout.radius.lg,
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: colors.gray[100],
  },
  cancelBtnText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: colors.gray[700],
  },
  saveBtn: {
    backgroundColor: colors.primary[600],
  },
  saveBtnText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: '#FFFFFF',
  },
  errorText: {
    fontSize: Typography.size.lg,
    color: colors.gray[500],
    textAlign: 'center',
    marginTop: 100,
  },
});
