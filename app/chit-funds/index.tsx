import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { ArrowLeft, Plus, TrendingUp, Users, Calendar, AlertCircle } from 'lucide-react-native';
import { Layout, Typography, SemanticColors } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { getChitFunds, getChitMonthlyRecords, deleteChitFund } from '../../services/chitfund/chitService';
import { calculateChitFundPosition, ChitFund } from '../../services/chitfund/ChitEngine';
import { formatCurrency } from '../../utils/currency';
import { Snackbar } from '../../components/Snackbar';
import { Swipeable } from 'react-native-gesture-handler';
import { format } from 'date-fns';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';
type FilterType = string;

interface ChitFundCardProps {
  chitFund: ChitFund;
  onDelete: (chitFund: ChitFund) => void;
  router: ReturnType<typeof useRouter>;
}

const ChitFundCard = React.memo<ChitFundCardProps>(({ chitFund, onDelete, router }) => {
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const swipeRef = React.useRef<Swipeable>(null);
  const [calculation, setCalculation] = useState<any>(null);

  useEffect(() => {
    let cancelled = false;
    const loadCalculation = async () => {
      try {
        const monthlyRecords = await getChitMonthlyRecords(chitFund.id);
        const calc = calculateChitFundPosition(chitFund, monthlyRecords);
        if (!cancelled) {
          setCalculation(calc);
        }
      } catch (error) {
        console.error('Failed to load chit fund calculation:', error);
      }
    };
    loadCalculation();
    return () => {
      cancelled = true;
    };
  }, [chitFund]);

  const renderRightActions = () => {
    return (
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary[500] }]}
          onPress={() => {
            swipeRef.current?.close();
            router.push(`/chit-funds/edit/${chitFund.id}` as any);
          }}
        >
          <Text style={styles.actionText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.danger[500] }]}
          onPress={() => {
            swipeRef.current?.close();
            onDelete(chitFund);
          }}
        >
          <Text style={styles.actionText}>Delete</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (!calculation) return null;

  const progressPercentage = chitFund.duration_months > 0 ? (calculation.monthsPaid / chitFund.duration_months) * 100 : 0;
  const roiColor = calculation.roi >= 0 ? SemanticColors.income : SemanticColors.expense;
  const roiPrefix = calculation.roi >= 0 ? '+' : '';
  const startDate = chitFund.start_date ? new Date(chitFund.start_date) : null;
  const formattedStartDate = startDate && !isNaN(startDate.getTime()) ? format(startDate, 'MMM dd, yyyy') : 'N/A';

  return (
    <Swipeable ref={swipeRef} renderRightActions={renderRightActions}>
      <TouchableOpacity
        style={[styles.chitFundCard, { backgroundColor: colors.white }]}
        onPress={() => router.push(`/chit-funds/${chitFund.id}` as any)}
        activeOpacity={0.7}
      >
        {/* Header */}
        <View style={styles.cardHeader}>
          <View style={styles.fundInfo}>
            <View style={[styles.fundIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100] }]}>
              <Users size={20} color={colors.primary[600]} />
            </View>
            <View style={styles.fundDetails}>
              <Text style={[styles.fundName, { color: colors.gray[900] }]}>{chitFund.name}</Text>
              <Text style={[styles.fundDuration, { color: colors.gray[500] }]}>
                {chitFund.duration_months} months • {chitFund.total_members} members
              </Text>
            </View>
          </View>

          <View style={styles.statusSection}>
            {chitFund.status === 'completed' && (
              <View style={[styles.statusBadge, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[100] }]}>
                <Text style={[styles.statusText, { color: colors.success[600] }]}>Completed</Text>
              </View>
            )}
            {chitFund.status === 'cancelled' && (
              <View style={[styles.statusBadge, { backgroundColor: isDark ? `${colors.danger[500]}22` : colors.danger[100] }]}>
                <Text style={[styles.statusText, { color: colors.danger[600] }]}>Cancelled</Text>
              </View>
            )}
            {chitFund.status === 'active' && calculation.nextMonthDue === new Date().getDate() && (
              <View style={[styles.statusBadge, { backgroundColor: isDark ? `${colors.warning[500]}22` : colors.warning[100] }]}>
                <Text style={[styles.statusText, { color: colors.warning[600] }]}>Due Today</Text>
              </View>
            )}
          </View>
        </View>

        {/* Financial Summary */}
        <View style={styles.financialSummary}>
          <View style={styles.financialRow}>
            <Text style={[styles.financialLabel, { color: colors.gray[500] }]}>Invested</Text>
            <Text style={[styles.financialValue, { color: colors.gray[900] }]}>
              {formatCurrency(calculation.totalInvested)}
            </Text>
          </View>
          <View style={styles.financialRow}>
            <Text style={[styles.financialLabel, { color: colors.gray[500] }]}>Received</Text>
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
          <Text style={[styles.roiLabel, { color: colors.gray[600] }]}>ROI</Text>
          <Text style={[
            styles.roiValue,
            { color: roiColor }
          ]}>
            {roiPrefix}{calculation.roi.toFixed(2)}%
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
          <Text style={[styles.progressText, { color: colors.gray[500] }]}>
            {calculation.monthsPaid}/{chitFund.duration_months} months
          </Text>
        </View>

        {/* Bottom Info */}
        <View style={styles.bottomRow}>
          <View style={styles.monthlyInfo}>
            <Text style={[styles.monthlyLabel, { color: colors.gray[500] }]}>Monthly</Text>
            <Text style={[styles.monthlyAmount, { color: colors.gray[900] }]}>
              {formatCurrency(chitFund.monthly_amount)}
            </Text>
          </View>

          <View style={styles.turnInfo}>
            <Text style={[styles.turnLabel, { color: colors.gray[500] }]}>My Turn</Text>
            {chitFund.my_turn_month ? (
              <Text style={[styles.turnValue, { color: colors.gray[900] }]}>
                Month {chitFund.my_turn_month}
              </Text>
            ) : (
              <Text style={[styles.turnValue, { color: colors.gray[900] }]}>Not assigned</Text>
            )}
          </View>

          <View style={styles.dateInfo}>
            <Text style={[styles.dateLabel, { color: colors.gray[500] }]}>Started</Text>
            <Text style={[styles.dateValue, { color: colors.gray[900] }]}>
              {formattedStartDate}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Swipeable>
  );
});
ChitFundCard.displayName = 'ChitFundCard';

export default function ChitFundsScreen() {
  return <ChitFundsContent />;
}

function ChitFundsContent() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = createStyles(colors, isDark);
  const [chitFunds, setChitFunds] = useState<ChitFund[]>([]);
  const [filteredChitFunds, setFilteredChitFunds] = useState<ChitFund[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [summary, setSummary] = useState({
    totalInvested: 0,
    totalReceived: 0,
    netPosition: 0,
    activeFunds: 0,
    upcomingPayments: 0,
    myTurns: 0
  });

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

  const fetchData = useCallback(async () => {
    try {
      const allChitFunds = await getChitFunds();
      setChitFunds(allChitFunds);
      setFilteredChitFunds(allChitFunds);
      
      // Calculate summary
      let totalInvested = 0;
      let totalReceived = 0;
      let netPosition = 0;
      let activeFunds = 0;
      let upcomingPayments = 0;
      let myTurns = 0;
      
      for (const chitFund of allChitFunds.filter(f => f.status === 'active')) {
        const monthlyRecords = await getChitMonthlyRecords(chitFund.id);
        const calculation = calculateChitFundPosition(chitFund, monthlyRecords);
        
        totalInvested += calculation.totalInvested;
        totalReceived += calculation.totalReceived;
        netPosition += calculation.netPosition;
        activeFunds++;
        
        if (calculation.nextMonthDue !== null) {
          upcomingPayments++;
        }
        
        if (chitFund.my_turn_month !== null) {
          myTurns++;
        }
      }
      
      setSummary({ totalInvested, totalReceived, netPosition, activeFunds, upcomingPayments, myTurns });
    } catch (error) {
      console.error('Failed to fetch chit funds:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  useEffect(() => {
    let filtered = chitFunds;
    
    switch (activeFilter) {
      case 'active':
        filtered = chitFunds.filter(f => f.status === 'active');
        break;
      case 'completed':
        filtered = chitFunds.filter(f => f.status === 'completed');
        break;
      case 'cancelled':
        filtered = chitFunds.filter(f => f.status === 'cancelled');
        break;
    }
    
    setFilteredChitFunds(filtered);
  }, [activeFilter, chitFunds]);

  const handleDelete = useCallback((chitFund: ChitFund) => {
    setConfirmSheet({
      title: 'Delete Chit Fund?',
      description: `This will permanently delete '${chitFund.name}' and all its records.`,
      confirmLabel: 'Delete',
      actionType: 'delete',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteChitFund(chitFund.id);
          fetchData();
          setSnackbarMessage('Chit fund deleted');
          setSnackbarVisible(true);
        } catch (_error) {
          Alert.alert('Error', 'Failed to delete chit fund');
        }
      }
    });
  }, [fetchData]);

  const FilterTabs = () => (
    <View style={[styles.filterContainer, { backgroundColor: colors.white }]}>
      {(['all', 'active', 'completed', 'cancelled'] as FilterType[]).map((filter) => (
        <TouchableOpacity
          key={filter}
          style={[
            styles.filterTab,
            activeFilter === filter && { backgroundColor: isDark ? `${colors.primary[500]}26` : colors.primary[100] }
          ]}
          onPress={() => setActiveFilter(filter)}
        >
          <Text style={[
            styles.filterText,
            { color: colors.gray[600] },
            activeFilter === filter && { color: colors.primary[600], fontFamily: Typography.family.bold }
          ]}>
            {filter.charAt(0).toUpperCase() + filter.slice(1)}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Chit Funds</Text>
        <TouchableOpacity onPress={() => router.push('/chit-funds/add' as any)} style={[styles.addBtn, { backgroundColor: colors.primary[600] }]}>
          <Plus size={24} color="white" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: colors.white }]}>
          <View style={styles.summaryItem}>
            <View style={[styles.summaryIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100] }]}>
              <TrendingUp size={20} color={colors.primary[600]} />
            </View>
            <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Total Invested</Text>
            <Text style={[styles.summaryAmount, { color: colors.gray[900] }]}>
              {formatCurrency(summary.totalInvested)}
            </Text>
          </View>
          
          <View style={[styles.divider, { backgroundColor: colors.gray[200] }]} />
          
          <View style={styles.summaryItem}>
            <View style={[styles.summaryIcon, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.primary[100] }]}>
              <Calendar size={20} color={colors.success[600]} />
            </View>
            <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Net Position</Text>
            <Text style={[
              styles.summaryAmount,
              { color: summary.netPosition >= 0 ? colors.success[600] : colors.danger[600] }
            ]}>
              {formatCurrency(summary.netPosition)}
            </Text>
          </View>
        </View>

        {/* Quick Stats */}
        <View style={[styles.quickStats, { backgroundColor: colors.white }]}>
          <View style={styles.quickStatItem}>
            <Text style={[styles.quickStatValue, { color: colors.gray[900] }]}>{summary.activeFunds}</Text>
            <Text style={[styles.quickStatLabel, { color: colors.gray[500] }]}>Active Funds</Text>
          </View>
          <View style={styles.quickStatItem}>
            <Text style={[styles.quickStatValue, { color: colors.gray[900] }]}>{summary.upcomingPayments}</Text>
            <Text style={[styles.quickStatLabel, { color: colors.gray[500] }]}>Due Payments</Text>
          </View>
          <View style={styles.quickStatItem}>
            <Text style={[styles.quickStatValue, { color: colors.gray[900] }]}>{summary.myTurns}</Text>
            <Text style={[styles.quickStatLabel, { color: colors.gray[500] }]}>My Turns</Text>
          </View>
        </View>

        {/* Filter Tabs */}
        <FilterTabs />

        {/* Chit Fund List */}
        {loading ? (
          <ActivityIndicator size="large" color={colors.primary[500]} style={{ marginTop: 40 }} />
        ) : filteredChitFunds.length > 0 ? (
          filteredChitFunds.map((chitFund) => (
            <ChitFundCard key={chitFund.id} chitFund={chitFund} onDelete={handleDelete} router={router} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <AlertCircle size={48} color={colors.gray[400]} />
            <Text style={[styles.emptyTitle, { color: colors.gray[600] }]}>No chit funds tracked</Text>
            <Text style={[styles.emptySubtitle, { color: colors.gray[500] }]}>
              Track your chit fund investments with detailed analytics and ROI tracking
            </Text>
            <TouchableOpacity 
              style={[styles.emptyActionBtn, { backgroundColor: colors.primary[600] }]} 
              onPress={() => router.push('/chit-funds/add' as any)}
            >
              <Text style={styles.emptyActionText}>Add Chit Fund</Text>
            </TouchableOpacity>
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
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary[600],
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 16,
  },
  summaryCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: 20,
    marginTop: 16,
    marginBottom: 20,
    ...Layout.shadows.md,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: Typography.size.sm,
    color: colors.gray[500],
    fontFamily: Typography.family.medium,
    marginBottom: 4,
  },
  summaryAmount: {
    fontSize: Typography.size.xxl,
    fontFamily: Typography.family.bold,
  },
  divider: {
    width: 1,
    backgroundColor: colors.gray[200],
    marginHorizontal: 20,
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
  quickStatValue: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
    marginBottom: 4,
  },
  quickStatLabel: {
    fontSize: Typography.size.sm,
    color: colors.gray[500],
    fontFamily: Typography.family.medium,
  },
  filterContainer: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: 4,
    marginBottom: 20,
    ...Layout.shadows.sm,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Layout.radius.md,
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[100],
  },
  filterText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: colors.gray[600],
  },
  filterTextActive: {
    color: colors.primary[600],
    fontFamily: Typography.family.bold,
  },
  chitFundCard: {
    backgroundColor: colors.white,
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginBottom: 12,
    ...Layout.shadows.sm,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingLeft: 10,
  },
  actionBtn: {
    width: 72,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: Layout.radius.lg,
    marginLeft: 8,
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  fundInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  fundIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  statusSection: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  statusText: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
  },
  financialSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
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
    height: 6,
    backgroundColor: colors.gray[200],
    borderRadius: Layout.radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Layout.radius.full,
  },
  progressText: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
    textAlign: 'center',
    marginTop: 4,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  monthlyInfo: {
    alignItems: 'center',
  },
  monthlyLabel: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
    marginBottom: 2,
  },
  monthlyAmount: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  turnInfo: {
    alignItems: 'center',
  },
  turnLabel: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
    marginBottom: 2,
  },
  turnValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  dateInfo: {
    alignItems: 'center',
  },
  dateLabel: {
    fontSize: Typography.size.xs,
    color: colors.gray[500],
    marginBottom: 2,
  },
  dateValue: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: colors.gray[900],
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 60,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: colors.gray[600],
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: Typography.size.md,
    color: colors.gray[500],
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  emptyActionBtn: {
    backgroundColor: colors.primary[600],
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: Layout.radius.lg,
  },
  emptyActionText: {
    color: '#FFFFFF',
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
});
