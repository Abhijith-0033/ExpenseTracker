import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { ArrowLeft, AlertTriangle, CalendarClock, TrendingUp, TrendingDown } from 'lucide-react-native';
import { router } from 'expo-router';
import { Card } from '../components/ui/Card';
import { CashFlowDay, generateCashFlowForecast } from '../services/cashFlow';
import { formatCurrency } from '../utils/currency';
import { format, parseISO } from 'date-fns';
import { LineChart } from 'react-native-gifted-charts';
export default function CashFlowScreen() {
    const { colors, radius, isDark } = useTheme();
    const [forecast, setForecast] = useState<CashFlowDay[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedDay, setSelectedDay] = useState<CashFlowDay | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await generateCashFlowForecast(30);
            setForecast(data);
            setSelectedDay(data.length > 0 ? data[0] : null);
        } catch (e: any) {
            console.error('Failed to load cash flow forecast:', e);
            const msg = e?.message || 'Failed to load cash flow forecast.';
            setError(msg);
            Alert.alert('Error', msg);
        } finally {
            setLoading(false);
        }
    };

    const totalIncome = forecast.reduce((sum, d) => sum + d.predictedIncome, 0);
    const totalExpense = forecast.reduce((sum, d) => sum + d.predictedExpense, 0);
    const negativeDays = forecast.filter(d => d.isNegative).length;

    const renderCalendarGrid = () => {
        return (
            <View style={styles.calendarGrid}>
                {forecast.map((day, i) => {
                    const dateObj = parseISO(day.date);
                    const isSelected = selectedDay?.date === day.date;
                    const hasEvents = day.events.length > 0;
                    
                    return (
                        <TouchableOpacity 
                            key={i} 
                            style={[
                                styles.dayCell,
                                { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
                                day.isNegative && {
                                    backgroundColor: isDark ? `${colors.danger[500]}1A` : '#FEF2F2',
                                    borderColor: isDark ? `${colors.danger[500]}55` : Colors.danger[300],
                                },
                                isSelected && {
                                    backgroundColor: colors.primary[600],
                                    borderColor: colors.primary[600],
                                },
                            ]}
                            onPress={() => setSelectedDay(day)}
                        >
                            <Text style={[styles.dayName, { color: colors.gray[500] }, isSelected && styles.selectedText]}>{format(dateObj, 'E')}</Text>
                            <Text style={[styles.dayNum, { color: colors.gray[900] }, day.isNegative && { color: isDark ? colors.danger[400] : Colors.danger[700] }, isSelected && styles.selectedText]}>{format(dateObj, 'd')}</Text>
                            
                            {hasEvents && (
                                <View style={styles.dotContainer}>
                                    {day.predictedIncome > 0 && <View style={[styles.dot, {backgroundColor: colors.success[500]}]} />}
                                    {day.predictedExpense > 0 && <View style={[styles.dot, {backgroundColor: colors.danger[500]}]} />}
                                </View>
                            )}
                        </TouchableOpacity>
                    );
                })}
            </View>
        );
    };

    if (loading) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50], justifyContent: 'center', alignItems: 'center'}]}>
                <ActivityIndicator size="large" color={colors.primary[500]} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <ArrowLeft size={24} color={colors.gray[800]} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>30-Day Cash Flow</Text>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                {error && forecast.length === 0 ? (
                    <Card style={styles.errorCard}>
                        <AlertTriangle size={24} color={colors.danger[600]} style={{ marginBottom: 8 }} />
                        <Text style={[styles.errorTitle, { color: colors.gray[900] }]}>Unable to load forecast</Text>
                        <Text style={[styles.errorSub, { color: colors.gray[500] }]}>{error}</Text>
                        <TouchableOpacity style={[styles.retryBtn, { backgroundColor: colors.primary[600] }]} onPress={loadData}>
                            <Text style={styles.retryBtnText}>Retry</Text>
                        </TouchableOpacity>
                    </Card>
                ) : (
                <>
                {negativeDays > 0 && (
                    <View style={[styles.warningBanner, { backgroundColor: isDark ? `${colors.danger[500]}1A` : '#FEF2F2', borderColor: isDark ? `${colors.danger[500]}44` : Colors.danger[200] }]}>
                        <AlertTriangle size={20} color={isDark ? colors.danger[400] : Colors.danger[600]} style={{marginRight: 8}} />
                        <View style={{flex: 1}}>
                            <Text style={[styles.warningTitle, { color: isDark ? colors.danger[400] : Colors.danger[800] }]}>Low Balance Warning</Text>
                            <Text style={[styles.warningText, { color: isDark ? colors.gray[300] : Colors.danger[700] }]}>Your balance may go negative on {negativeDays} upcoming days.</Text>
                        </View>
                    </View>
                )}

                <View style={styles.summaryRow}>
                    <Card style={styles.summaryCard}>
                        <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 4}}>
                            <TrendingUp size={16} color={isDark ? colors.success[400] : Colors.success[600]} style={{marginRight: 4}} />
                            <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Expected In</Text>
                        </View>
                        <Text style={[styles.summaryVal, {color: isDark ? colors.success[400] : Colors.success[700]}]}>{formatCurrency(totalIncome)}</Text>
                    </Card>
                    <View style={{width: 12}} />
                    <Card style={styles.summaryCard}>
                        <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 4}}>
                            <TrendingDown size={16} color={isDark ? colors.danger[400] : Colors.danger[600]} style={{marginRight: 4}} />
                            <Text style={[styles.summaryLabel, { color: colors.gray[500] }]}>Expected Out</Text>
                        </View>
                        <Text style={[styles.summaryVal, {color: isDark ? colors.danger[400] : Colors.danger[700]}]}>{formatCurrency(totalExpense)}</Text>
                    </Card>
                </View>

                <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Balance Trend</Text>
                {forecast.length > 0 && (() => {
                    const values = forecast.map(d => d.runningBalance);
                    const rawMax = Math.max(...values, 0);
                    const rawMin = Math.min(...values, 0);
                    const span = Math.max(rawMax - rawMin, 100);
                    const roughStep = span / 4;
                    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
                    const niceStep = Math.ceil(roughStep / mag) * mag;
                    const chartMax = Math.max(Math.ceil(rawMax / niceStep) * niceStep, 0);
                    const chartMin = Math.min(Math.floor(rawMin / niceStep) * niceStep, 0);
                    const posSections = Math.max(Math.round(chartMax / niceStep), chartMin === 0 ? 3 : 1);
                    const negSections = chartMin < 0 ? Math.max(Math.round(Math.abs(chartMin) / niceStep), 1) : 0;

                    return (
                        <Card style={{ padding: 16, marginBottom: 24, paddingRight: 0 }}>
                            <LineChart
                                data={forecast.map(d => ({
                                    value: d.runningBalance,
                                    label: format(parseISO(d.date), 'dd')
                                }))}
                                color={negativeDays > 0 ? colors.danger[500] : colors.success[500]}
                                thickness={3}
                                hideDataPoints
                                spacing={20}
                                height={140}
                                adjustToWidth
                                maxValue={chartMax || niceStep * posSections}
                                mostNegativeValue={chartMin}
                                stepValue={niceStep}
                                noOfSections={posSections}
                                noOfSectionsBelowXAxis={negSections}
                                yAxisTextStyle={{ color: colors.gray[500], fontSize: 11 }}
                                xAxisLabelTextStyle={{ color: colors.gray[500], fontSize: 11 }}
                                yAxisColor={colors.gray[200]}
                                xAxisColor={colors.gray[200]}
                                isAnimated
                            />
                        </Card>
                    );
                })()}

                <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Forecast Calendar</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingRight: 16}}>
                    {renderCalendarGrid()}
                </ScrollView>

                {selectedDay && (
                    <View style={styles.detailsSection}>
                        <View style={[styles.detailsHeader, { borderBottomColor: colors.gray[200] }]}>
                            <Text style={[styles.detailsTitle, { color: colors.gray[900] }]}>{format(parseISO(selectedDay.date), 'EEEE, MMMM d')}</Text>
                            <View style={[styles.balanceBadge, { backgroundColor: selectedDay.isNegative ? (isDark ? `${colors.danger[500]}22` : Colors.danger[50]) : colors.gray[100] }]}>
                                <Text style={[styles.balanceLabel, { color: selectedDay.isNegative ? (isDark ? colors.danger[400] : Colors.danger[700]) : colors.gray[500] }]}>End Balance</Text>
                                <Text style={[styles.balanceVal, { color: selectedDay.isNegative ? (isDark ? colors.danger[400] : Colors.danger[700]) : colors.gray[900] }]}>{formatCurrency(selectedDay.runningBalance)}</Text>
                            </View>
                        </View>

                        {selectedDay.events.length === 0 ? (
                            <Text style={[styles.emptyEvents, { color: colors.gray[500] }]}>No expected transactions for this day.</Text>
                        ) : (
                            selectedDay.events.map((event, i) => (
                                <Card key={i} style={styles.eventCard}>
                                    <View style={[styles.eventIcon, {backgroundColor: event.type === 'income' ? (isDark ? `${colors.success[500]}22` : Colors.success[50]) : (isDark ? `${colors.danger[500]}22` : Colors.danger[50])}]}>
                                        {event.source === 'scheduled' ? <CalendarClock size={20} color={colors.danger[600]} /> :
                                         event.type === 'income' ? <TrendingUp size={20} color={colors.success[600]} /> :
                                         <TrendingDown size={20} color={colors.danger[600]} />}
                                    </View>
                                    <View style={styles.eventInfo}>
                                        <Text style={[styles.eventName, { color: colors.gray[900] }]}>{event.description}</Text>
                                        <Text style={[styles.eventSource, { color: colors.gray[500] }]}>{event.source === 'predicted' ? 'Predicted from history' : event.source === 'scheduled' ? 'Scheduled bill' : 'Recurring bill'}</Text>
                                    </View>
                                    <Text style={[styles.eventAmount, {color: event.type === 'income' ? (isDark ? colors.success[400] : Colors.success[600]) : colors.gray[900]}]}>
                                        {event.type === 'income' ? '+' : '-'}{formatCurrency(event.amount)}
                                    </Text>
                                </Card>
                            ))
                        )}
                    </View>
                )}
                </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.gray[50] },
    header: { flexDirection: 'row', alignItems: 'center', padding: 16 },
    backButton: { padding: 8, marginRight: 8, marginLeft: -8 },
    headerTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    content: { padding: 16, paddingTop: 0 },
    warningBanner: { flexDirection: 'row', backgroundColor: '#FEF2F2', padding: 16, borderRadius: 12, marginBottom: 20, borderWidth: 1, borderColor: Colors.danger[200] },
    warningTitle: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, color: Colors.danger[800], marginBottom: 2 },
    warningText: { fontSize: Typography.size.sm, color: Colors.danger[700] },
    summaryRow: { flexDirection: 'row', marginBottom: 24 },
    summaryCard: { flex: 1, padding: 16 },
    summaryLabel: { fontSize: Typography.size.xs, color: Colors.gray[500], textTransform: 'uppercase', fontFamily: Typography.family.bold },
    summaryVal: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
    sectionTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, color: Colors.gray[900], marginBottom: 16 },
    calendarGrid: { flexDirection: 'row', gap: 8, paddingBottom: 8 },
    dayCell: { width: 56, height: 72, backgroundColor: Colors.white, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.gray[200] },
    selectedDayCell: { backgroundColor: Colors.primary[600], borderColor: Colors.primary[600] },
    negativeDayCell: { backgroundColor: '#FEF2F2', borderColor: Colors.danger[300] },
    dayName: { fontSize: Typography.size.xs, color: Colors.gray[500], marginBottom: 4 },
    dayNum: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    selectedText: { color: Colors.white },
    negativeText: { color: Colors.danger[700] },
    dotContainer: { flexDirection: 'row', gap: 2, marginTop: 8, height: 4 },
    dot: { width: 4, height: 4, borderRadius: 2 },
    detailsSection: { marginTop: 32 },
    detailsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: Colors.gray[200] },
    detailsTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    balanceBadge: { alignItems: 'flex-end', backgroundColor: Colors.gray[100], paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    balanceLabel: { fontSize: Typography.size.xs, color: Colors.gray[500] },
    balanceVal: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    emptyEvents: { color: Colors.gray[500], fontStyle: 'italic', textAlign: 'center', padding: 32 },
    eventCard: { flexDirection: 'row', alignItems: 'center', padding: 16, marginBottom: 8 },
    eventIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    eventInfo: { flex: 1 },
    eventName: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.gray[900] },
    eventSource: { fontSize: Typography.size.xs, color: Colors.gray[500], marginTop: 2 },
    eventAmount: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
    errorCard: { padding: 24, alignItems: 'center', marginTop: 24 },
    errorTitle: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.gray[900], marginBottom: 4 },
    errorSub: { fontSize: Typography.size.sm, color: Colors.gray[500], textAlign: 'center', marginBottom: 16 },
    retryBtn: { backgroundColor: Colors.primary[600], paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
    retryBtnText: { color: Colors.white, fontSize: Typography.size.sm, fontFamily: Typography.family.bold },
});
