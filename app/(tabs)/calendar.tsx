import React, { useState, useEffect, useMemo } from 'react';
import { getTransactionsForMonth, getTransactionsForDay, Transaction } from '../../services/database';
import { getAllUpcomingBills, UpcomingBill } from '../../services/upcomingBills';
import { ErrorBoundary } from 'react-error-boundary';
import { TabErrorFallback } from '../../components/ErrorBoundary';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from 'expo-router';
import { TransactionList } from '../../components/TransactionList';
import { HeatmapCalendar } from '../../components/HeatmapCalendar';
import { format, addMonths, subMonths, isSameMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, TrendingUp, Clock } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../../constants/Theme';
import { formatCurrency } from '../../utils/currency';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

function CalendarContent() {
    const _insets = useSafeAreaInsets();
    const router = useRouter();
    const { dataVersion } = useApp();
    const { colors, radius, isDark } = useTheme();
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [txsForMonth, setTxsForMonth] = useState<Transaction[]>([]);
    const [txsForSelectedDate, setTxsForSelectedDate] = useState<Transaction[]>([]);
    const [upcomingBills, setUpcomingBills] = useState<UpcomingBill[]>([]);

    useEffect(() => {
        getTransactionsForMonth(currentMonth).then(setTxsForMonth).catch(console.error);
    }, [currentMonth, dataVersion]);

    useEffect(() => {
        getTransactionsForDay(selectedDate).then(setTxsForSelectedDate).catch(console.error);
    }, [selectedDate, dataVersion]);

    useEffect(() => {
        getAllUpcomingBills().then(setUpcomingBills).catch(console.error);
    }, [dataVersion]);

    const selectedDateKey = format(selectedDate, 'yyyy-MM-dd');
    const billsForSelectedDate = useMemo(() => {
        return upcomingBills.filter(b => b.due_date === selectedDateKey);
    }, [upcomingBills, selectedDateKey]);

    const dailyIncome = txsForSelectedDate.filter(t => t.type === 'income' || (t.category === 'Income' && !t.type)).reduce((sum, t) => sum + t.amount, 0);
    const dailyExpense = txsForSelectedDate.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
    const _dailyTotal = dailyExpense - dailyIncome;

    const monthlyTotal = txsForMonth.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);

    const navigateMonth = (dir: number) => {
        const nextMonth = dir > 0 ? addMonths(currentMonth, 1) : subMonths(currentMonth, 1);
        setCurrentMonth(nextMonth);
        const today = new Date();
        if (isSameMonth(nextMonth, today)) {
            setSelectedDate(today);
        } else {
            setSelectedDate(startOfMonth(nextMonth));
        }
    };

    const handleDayPress = (date: Date) => {
        setSelectedDate(date);
    };

    const listHeaderContent = (
        <View>
            <View style={[styles.headerCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
                <LinearGradient
                    colors={[colors.white, colors.gray[50]]}
                    style={styles.headerGradient}
                >
                    <View style={styles.headerTop}>
                        <View>
                            <Text style={[styles.headerSubtitle, { color: colors.gray[500] }]}>Expense Timeline</Text>
                            <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Financial Calendar</Text>
                        </View>
                        <View style={[styles.calendarCircle, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
                            <CalendarIcon size={22} color={colors.primary[600]} />
                        </View>
                    </View>

                    <View style={[styles.monthSelector, { backgroundColor: colors.gray[100], borderRadius: radius.lg }]}>
                        <TouchableOpacity
                            onPress={() => navigateMonth(-1)}
                            style={[styles.selectorBtn, { backgroundColor: colors.white, borderRadius: radius.md }]}
                            activeOpacity={0.7}
                        >
                            <ChevronLeft size={22} color={colors.gray[800]} />
                        </TouchableOpacity>
                        <View style={styles.monthDisplay}>
                            <Text style={[styles.monthText, { color: colors.gray[900] }]}>{format(currentMonth, 'MMMM yyyy')}</Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => navigateMonth(1)}
                            style={[styles.selectorBtn, { backgroundColor: colors.white, borderRadius: radius.md }]}
                            activeOpacity={0.7}
                        >
                            <ChevronRight size={22} color={colors.gray[800]} />
                        </TouchableOpacity>
                    </View>
                </LinearGradient>
            </View>

            <View style={[styles.calendarWrapper, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
                <HeatmapCalendar
                    month={currentMonth}
                    transactions={txsForMonth}
                    onDayPress={handleDayPress}
                    selectedDate={selectedDate}
                    upcomingBills={upcomingBills}
                />
            </View>

            <View style={styles.summaryRow}>
                <View style={[styles.summaryCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
                    <View style={[styles.summaryIndicator, { backgroundColor: colors.danger[400] }]} />
                    <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Daily Spent</Text>
                    <Text style={[styles.summaryValue, { color: colors.gray[900] }]}>{formatCurrency(dailyExpense)}</Text>
                </View>
                <View style={[styles.summaryCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
                    <View style={[styles.summaryIndicator, { backgroundColor: colors.primary[400] }]} />
                    <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Monthly Total</Text>
                    <Text style={[styles.summaryValue, { color: colors.gray[900] }]}>{formatCurrency(monthlyTotal)}</Text>
                </View>
            </View>

            <View style={styles.listSection}>
                <View style={styles.listHeader}>
                    <View>
                        <Text style={[styles.selectedDateText, { color: colors.gray[900] }]}>{format(selectedDate, 'EEEE, MMM do')}</Text>
                        <Text style={[styles.txCountText, { color: colors.gray[500] }]}>
                            {txsForSelectedDate.length} {txsForSelectedDate.length === 1 ? 'Transaction' : 'Transactions'}
                            {billsForSelectedDate.length > 0 ? ` · ${billsForSelectedDate.length} Due` : ''}
                        </Text>
                    </View>
                    {dailyIncome > 0 && (
                        <View style={[styles.incomePill, { backgroundColor: isDark ? `${colors.success[500]}22` : colors.success[50] }]}>
                            <TrendingUp size={12} color={isDark ? colors.success[400] : colors.success[600]} />
                            <Text style={[styles.incomePillText, { color: isDark ? colors.success[400] : colors.success[600] }]}>+{formatCurrency(dailyIncome)}</Text>
                        </View>
                    )}
                </View>

                {/* Upcoming Obligations for Selected Day */}
                {billsForSelectedDate.length > 0 && (
                    <View style={[styles.upcomingObligationsCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
                        <View style={[styles.upcomingObligationsHeader, { borderBottomColor: colors.gray[100] }]}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Clock size={14} color={colors.primary[600]} />
                                <Text style={[styles.upcomingObligationsTitle, { color: colors.gray[500] }]}>
                                    UPCOMING OBLIGATIONS ({billsForSelectedDate.length})
                                </Text>
                            </View>
                            <TouchableOpacity onPress={() => router.push('/upcoming-bills')}>
                                <Text style={[styles.upcomingObligationsLink, { color: colors.primary[600] }]}>Manage →</Text>
                            </TouchableOpacity>
                        </View>

                        {billsForSelectedDate.map(bill => (
                            <View key={bill.id} style={styles.upcomingBillItem}>
                                <View style={[styles.upcomingBillIconBox, { backgroundColor: colors.gray[100] }]}>
                                    <Text style={{ fontSize: 16 }}>{bill.icon || '📄'}</Text>
                                </View>
                                <View style={{ flex: 1, marginHorizontal: 12 }}>
                                    <Text style={[styles.upcomingBillTitle, { color: colors.gray[900] }]} numberOfLines={1}>{bill.name}</Text>
                                    <Text style={[styles.upcomingBillSub, { color: colors.gray[400] }]}>
                                        {bill.category} · {bill.recurrence ? bill.recurrence.toUpperCase() : 'ONCE'}
                                    </Text>
                                </View>
                                <View style={{ alignItems: 'flex-end' }}>
                                    <Text style={[styles.upcomingBillAmount, { color: colors.gray[900] }]}>{formatCurrency(bill.amount)}</Text>
                                    <View
                                        style={[
                                            styles.upcomingStatusBadge,
                                            {
                                                backgroundColor: bill.status === 'overdue'
                                                    ? (isDark ? `${colors.danger[500]}22` : '#FEE2E2')
                                                    : (isDark ? `${colors.primary[500]}22` : '#EFF6FF'),
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.upcomingStatusText,
                                                {
                                                    color: bill.status === 'overdue'
                                                        ? (isDark ? colors.danger[400] : '#DC2626')
                                                        : (isDark ? colors.primary[400] : '#2563EB'),
                                                },
                                            ]}
                                        >
                                            {bill.status === 'overdue' ? 'Overdue' : 'Due Today'}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        ))}
                    </View>
                )}
            </View>
        </View>
    );

    return (
        <SafeAreaView style={[styles.mainContainer, { backgroundColor: colors.gray[50] }]} edges={['top']}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
            <TransactionList
                transactions={txsForSelectedDate}
                scrollEnabled={true}
                showTitle={false}
                limit={0}
                ListHeaderComponent={listHeaderContent}
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    mainContainer: {
        flex: 1,
        backgroundColor: Colors.gray[50],
    },
    container: {
        flex: 1,
    },
    headerCard: {
        marginBottom: 16,
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: Colors.white,
        ...Layout.shadows.md,
    },
    headerGradient: {
        padding: 24,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    headerSubtitle: {
        fontSize: Typography.size.xs,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    headerTitle: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    calendarCircle: {
        width: 44,
        height: 44,
        borderRadius: 24,
        backgroundColor: Colors.primary[50],
        justifyContent: 'center',
        alignItems: 'center',
    },
    monthSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.gray[100],
        borderRadius: 16,
        padding: 4,
    },
    selectorBtn: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
        ...Layout.shadows.sm,
    },
    monthDisplay: {
        paddingHorizontal: 12,
    },
    monthText: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    calendarWrapper: {
        marginBottom: 16,
        backgroundColor: Colors.white,
        borderRadius: 24,
        padding: 16,
        ...Layout.shadows.sm,
    },
    summaryRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 20,
    },
    summaryCard: {
        flex: 1,
        backgroundColor: Colors.white,
        borderRadius: 20,
        padding: 16,
        ...Layout.shadows.sm,
        borderWidth: 1,
        borderColor: Colors.gray[50],
    },
    summaryIndicator: {
        width: 24,
        height: 4,
        borderRadius: 2,
        marginBottom: 12,
    },
    summaryLabel: {
        fontSize: Typography.size.xs,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    listSection: {
    },
    listHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    selectedDateText: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    txCountText: {
        fontSize: Typography.size.sm,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
        marginTop: 2,
    },
    incomePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.success[50],
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 20,
        gap: 8,
    },
    incomePillText: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.bold,
        color: Colors.success[600],
    },
    txListWrapper: {
        backgroundColor: Colors.gray[50],
        borderRadius: 24,
        padding: 4,
    },
    emptyState: {
        padding: 40,
        alignItems: 'center',
    },
    emptyText: {
        color: Colors.gray[400],
        fontStyle: 'italic',
        fontFamily: Typography.family.regular,
        fontSize: Typography.size.sm,
    },
    upcomingObligationsCard: {
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.xl,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: Colors.gray[200],
        ...Layout.shadows.sm,
    },
    upcomingObligationsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: Colors.gray[100],
    },
    upcomingObligationsTitle: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
        color: Colors.gray[500],
        letterSpacing: 0.5,
    },
    upcomingObligationsLink: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
        color: Colors.primary[600],
    },
    upcomingBillItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
    },
    upcomingBillIconBox: {
        width: 32,
        height: 32,
        borderRadius: 12,
        backgroundColor: Colors.gray[50],
        justifyContent: 'center',
        alignItems: 'center',
    },
    upcomingBillTitle: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    upcomingBillSub: {
        fontSize: 11,
        fontFamily: Typography.family.regular,
        color: Colors.gray[400],
        marginTop: 1,
    },
    upcomingBillAmount: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    upcomingStatusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 8,
        marginTop: 2,
    },
    upcomingStatusText: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
        textTransform: 'uppercase',
    },
});

export default function CalendarScreen() {
    return (
        <ErrorBoundary FallbackComponent={TabErrorFallback}>
            <CalendarContent />
        </ErrorBoundary>
    );
}
