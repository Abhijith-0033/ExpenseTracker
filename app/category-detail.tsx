import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Dimensions } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, PieChart, ShoppingBag, Coffee, Car, Home, Film, TrendingUp, Hash, Zap } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarChart } from 'react-native-gifted-charts';
import { getCategories, CategoryNode } from '../services/database';
import { getCategoryMonthlyTotals, getCategoryStats, getSubcategoryBreakdown } from '../services/categoryDetailQueries';
import { getMergedClassifications } from '../satisfaction/categoryClassification';
import { formatCurrency } from '../utils/currency';
import { startOfMonth, subMonths, startOfYear, format, parseISO } from 'date-fns';
import { TransactionList } from '../components/TransactionList';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Period = string;

export default function CategoryDetailScreen() {
  return <CategoryDetailContent />;
}

function CategoryDetailContent() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, typography, radius, isDark } = useTheme();
    const params = useLocalSearchParams();
    const initialCategoryName = params.category_name as string || null;

    const [categories, setCategories] = useState<CategoryNode[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategoryName);
    const [period, setPeriod] = useState<Period>('Last 6M');

    const [chartData, setChartData] = useState<any[]>([]);
    const [stats, setStats] = useState<any>(null);
    const [subcategoryBreakdown, setSubcategoryBreakdown] = useState<any[]>([]);
    const [classifications, setClassifications] = useState<Record<string, string>>({});

    useEffect(() => {
        loadBaseData();
    }, []);

    useEffect(() => {
        if (categories.length > 0 && selectedCategory === null && !initialCategoryName) {
            // Default to first expense category
            const first = categories.find(c => c.name !== 'Income' && c.name !== 'Transfer');
            if (first) setSelectedCategory(first.name);
        }
    }, [categories, initialCategoryName, selectedCategory]);

    const dateRange = React.useMemo(() => {
        const now = new Date();
        const end = new Date(now);
        end.setHours(23, 59, 59, 999);
        let start = new Date(0); // All time

        if (period === 'Last 6M') {
            start = subMonths(startOfMonth(now), 5); // Current + 5 previous
        } else if (period === 'This Year') {
            start = startOfYear(now);
        }
        return { start, end };
    }, [period]);

    const loadCategoryData = React.useCallback(async () => {
        if (!selectedCategory) return;
        
        const { start, end } = dateRange;
        const [monthly, st, subBreakdown] = await Promise.all([
            getCategoryMonthlyTotals(selectedCategory, start, end),
            getCategoryStats(selectedCategory),
            getSubcategoryBreakdown(selectedCategory)
        ]);

        setStats(st);
        setSubcategoryBreakdown(subBreakdown);
        
        // Format chart data for BarChart
        if (monthly.length > 0) {
            const formatted = monthly.map(m => {
                const d = parseISO(m.month + '-01');
                return {
                    value: m.total,
                    label: format(d, 'MMM'),
                    frontColor: colors.primary[500],
                    topLabelComponent: () => (
                        <Text style={{color: colors.gray[500], fontSize: 11, marginBottom: 4}}>
                            {m.total > 1000 ? (m.total/1000).toFixed(1)+'k' : m.total}
                        </Text>
                    )
                };
            });
            setChartData(formatted);
        } else {
            setChartData([{ value: 0, label: '' }]);
        }
    }, [selectedCategory, dateRange, colors]);

    useEffect(() => {
        if (selectedCategory !== null) {
            loadCategoryData();
        }
    }, [selectedCategory, loadCategoryData]);

    async function loadBaseData() {
        const [cats, classMap] = await Promise.all([
            getCategories(),
            getMergedClassifications()
        ]);
        setCategories(cats.filter(c => c.name !== 'Income' && c.name !== 'Transfer'));
        setClassifications(classMap);
    }

    const getIcon = (catName: string) => {
        switch (catName) {
            case 'Food': return <Coffee size={24} color={isDark ? colors.warning[400] : colors.warning[600]} />;
            case 'Transport': return <Car size={24} color={isDark ? colors.primary[400] : colors.primary[600]} />;
            case 'Housing': return <Home size={24} color={isDark ? colors.success[400] : colors.success[600]} />;
            case 'Entertainment': return <Film size={24} color={isDark ? colors.danger[400] : colors.danger[600]} />;
            case 'Shopping': return <ShoppingBag size={24} color={isDark ? colors.primary[300] : colors.primary[800]} />;
            default: return <PieChart size={24} color={isDark ? colors.primary[400] : colors.primary[600]} />;
        }
    };

    const getIconBg = (catName: string) => {
        if (isDark) {
            switch (catName) {
                case 'Food': return 'rgba(207, 141, 50, 0.18)';
                case 'Transport': return `${colors.primary[500]}24`;
                case 'Housing': return 'rgba(77, 150, 111, 0.18)';
                case 'Entertainment': return 'rgba(212, 77, 77, 0.18)';
                case 'Shopping': return `${colors.primary[500]}30`;
                default: return `${colors.primary[500]}20`;
            }
        }
        switch (catName) {
            case 'Food': return colors.warning[100];
            case 'Transport': return colors.primary[100];
            case 'Housing': return colors.success[100];
            case 'Entertainment': return colors.danger[100];
            case 'Shopping': return colors.primary[200];
            default: return colors.primary[50];
        }
    };

    const periods: Period[] = ['Last 6M', 'This Year', 'All Time'];
    const classification = selectedCategory ? classifications[selectedCategory] : 'unknown';
    const isEssential = classification === 'essential';

    return (
        <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.gray[50] }]}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={[styles.iconBtn, { backgroundColor: colors.white, borderRadius: radius.md }]}>
                    <ArrowLeft size={24} color={colors.gray[900]} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.gray[900], fontSize: typography.size.lg }]}>Category Insights</Text>
                <View style={{ width: 40 }} />
            </View>

            {/* Category Picker (if no initial param) */}
            {!initialCategoryName && categories.length > 0 && (
                <View style={styles.pickerContainer}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickerScroll}>
                        {categories.map(cat => (
                            <TouchableOpacity
                                key={cat.id}
                                style={[
                                    styles.pickerItem,
                                    { backgroundColor: colors.white, borderColor: colors.gray[200] },
                                    selectedCategory === cat.name && {
                                        backgroundColor: isDark ? colors.primary[600] : colors.gray[900],
                                        borderColor: isDark ? colors.primary[600] : colors.gray[900],
                                    },
                                ]}
                                onPress={() => setSelectedCategory(cat.name)}
                            >
                                <Text
                                    style={[
                                        styles.pickerItemText,
                                        { color: colors.gray[600] },
                                        selectedCategory === cat.name && { color: '#FFFFFF' },
                                    ]}
                                >
                                    {cat.name}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            )}

            <TransactionList 
                category={selectedCategory}
                startDate={dateRange.start}
                endDate={dateRange.end}
                scrollEnabled={true}
                showTitle={false}
                contentContainerStyle={styles.scrollContent}
                ListHeaderComponent={
                    <>
                        {/* Hero Card */}
                        {selectedCategory && stats && (
                            <View style={[styles.heroCard, { backgroundColor: getIconBg(selectedCategory), borderRadius: radius.xl }]}>
                                <View style={styles.heroTop}>
                                    <View style={[styles.heroIconBox, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                                        {getIcon(selectedCategory)}
                                    </View>
                                    <View
                                        style={[
                                            styles.badge,
                                            {
                                                backgroundColor: isEssential
                                                    ? (isDark ? 'rgba(77, 150, 111, 0.22)' : colors.success[100])
                                                    : colors.gray[200],
                                                borderRadius: radius.md,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.badgeText,
                                                {
                                                    color: isEssential
                                                        ? (isDark ? colors.success[300] : colors.success[700])
                                                        : colors.gray[600],
                                                },
                                            ]}
                                        >
                                            {isEssential ? 'ESSENTIAL' : 'NON-ESSENTIAL'}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={[styles.heroCategoryName, { color: colors.gray[900] }]}>{selectedCategory}</Text>
                                
                                <View
                                    style={[
                                        styles.heroStatsRow,
                                        {
                                            backgroundColor: isDark ? 'rgba(28, 28, 38, 0.72)' : 'rgba(255,255,255,0.6)',
                                            borderRadius: radius.lg,
                                        },
                                    ]}
                                >
                                    <View style={styles.heroStat}>
                                        <Text style={[styles.heroStatLabel, { color: colors.gray[600] }]}>This Month</Text>
                                        <Text style={[styles.heroStatValue, { color: colors.gray[900] }]}>{formatCurrency(stats.totalThisMonth)}</Text>
                                    </View>
                                    <View style={[styles.heroStatDivider, { backgroundColor: colors.gray[300] }]} />
                                    <View style={styles.heroStat}>
                                        <Text style={[styles.heroStatLabel, { color: colors.gray[600] }]}>Monthly Avg</Text>
                                        <Text style={[styles.heroStatValue, { color: colors.gray[900] }]}>{formatCurrency(stats.monthlyAvg)}</Text>
                                    </View>
                                    <View style={[styles.heroStatDivider, { backgroundColor: colors.gray[300] }]} />
                                    <View style={styles.heroStat}>
                                        <Text style={[styles.heroStatLabel, { color: colors.gray[600] }]}>This Year</Text>
                                        <Text style={[styles.heroStatValue, { color: colors.gray[900] }]}>{formatCurrency(stats.totalThisYear ?? 0)}</Text>
                                    </View>
                                </View>
                            </View>
                        )}

                        {/* Period Filter */}
                        <View style={[styles.filterContainer, { backgroundColor: colors.gray[200], borderRadius: radius.md }]}>
                            {periods.map(p => (
                                <TouchableOpacity
                                    key={p}
                                    style={[
                                        styles.filterBtn,
                                        period === p && [styles.filterBtnActive, { backgroundColor: colors.white, borderRadius: radius.sm }],
                                    ]}
                                    onPress={() => setPeriod(p)}
                                >
                                    <Text
                                        style={[
                                            styles.filterText,
                                            { color: colors.gray[500] },
                                            period === p && { color: colors.gray[900] },
                                        ]}
                                    >
                                        {p}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Chart Section */}
                        <View style={[styles.chartCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
                            <Text style={[styles.sectionTitle, { color: colors.gray[900], fontSize: typography.size.lg }]}>Spending Trend</Text>
                            <View style={{ marginTop: 20, alignItems: 'center' }}>
                                <BarChart
                                    data={chartData}
                                    maxValue={chartData.length > 0 ? Math.max(...chartData.map(d => d.value), 10) * 1.2 : 100}
                                    width={SCREEN_WIDTH - 100}
                                    height={180}
                                    barWidth={28}
                                    spacing={24}
                                    initialSpacing={10}
                                    roundedTop
                                    hideRules
                                    xAxisThickness={1}
                                    yAxisThickness={0}
                                    yAxisTextStyle={{ color: colors.gray[400], fontSize: 11 }}
                                    xAxisLabelTextStyle={{ color: colors.gray[500], fontSize: 12, fontFamily: Typography.family.medium }}
                                    xAxisColor={colors.gray[200]}
                                    noOfSections={4}
                                    isAnimated
                                />
                            </View>
                        </View>

                        {/* Insights Row */}
                        {stats && (
                            <View style={styles.insightsGrid}>
                                <View style={[styles.insightCard, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                                    <View style={[styles.insightIcon, { backgroundColor: isDark ? 'rgba(207, 141, 50, 0.18)' : colors.warning[50] }]}>
                                        <Zap size={18} color={isDark ? colors.warning[400] : colors.warning[600]} />
                                    </View>
                                    <Text style={[styles.insightLabel, { color: colors.gray[500] }]}>Highest Month</Text>
                                    <Text style={[styles.insightValue, { color: colors.gray[900] }]} numberOfLines={1}>
                                        {stats.highestMonth.month ? format(parseISO(stats.highestMonth.month + '-01'), 'MMM yyyy') : 'N/A'}
                                    </Text>
                                    <Text style={[styles.insightSub, { color: colors.gray[400] }]}>{formatCurrency(stats.highestMonth.total)}</Text>
                                </View>
                                <View style={[styles.insightCard, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                                    <View style={[styles.insightIcon, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
                                        <TrendingUp size={18} color={isDark ? colors.primary[400] : colors.primary[600]} />
                                    </View>
                                    <Text style={[styles.insightLabel, { color: colors.gray[500] }]}>Avg per Tx</Text>
                                    <Text style={[styles.insightValue, { color: colors.gray[900] }]}>{formatCurrency(stats.avgPerTx)}</Text>
                                    <Text style={[styles.insightSub, { color: colors.gray[400] }]}>all time</Text>
                                </View>
                                <View style={[styles.insightCard, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                                    <View style={[styles.insightIcon, { backgroundColor: isDark ? 'rgba(77, 150, 111, 0.18)' : colors.success[50] }]}>
                                        <Hash size={18} color={isDark ? colors.success[400] : colors.success[600]} />
                                    </View>
                                    <Text style={[styles.insightLabel, { color: colors.gray[500] }]}>Frequency</Text>
                                    <Text style={[styles.insightValue, { color: colors.gray[900] }]}>{stats.freqThisMonth}</Text>
                                    <Text style={[styles.insightSub, { color: colors.gray[400] }]}>this month</Text>
                                </View>
                            </View>
                        )}

                        {/* Subcategory Breakdown */}
                        {subcategoryBreakdown.length > 0 && (
                            <View style={[styles.chartCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
                                <Text style={[styles.sectionTitle, { color: colors.gray[900], fontSize: typography.size.lg }]}>Subcategory Breakdown</Text>
                                <View style={{ marginTop: 16 }}>
                                    {subcategoryBreakdown.map((sub, index) => (
                                        <View key={sub.name} style={[
                                            styles.subRow, 
                                            index !== subcategoryBreakdown.length - 1 && [styles.subRowBorder, { borderBottomColor: colors.gray[100] }]
                                        ]}>
                                            <View style={styles.subLeft}>
                                                <Text style={[styles.subName, { color: colors.gray[900] }]}>{sub.name || 'Uncategorized'}</Text>
                                                <Text style={[styles.subMonthlyLabel, { color: colors.gray[500] }]}>This Month</Text>
                                            </View>
                                            <View style={styles.subRight}>
                                                <Text style={[styles.subGrandTotal, { color: colors.gray[900] }]}>{formatCurrency(sub.yearTotal ?? sub.grandTotal ?? 0)}</Text>
                                                <Text style={[styles.subMonthlyLabel, { fontSize: 11, color: colors.gray[400] }]}>Year Total</Text>
                                                <Text style={[styles.subMonthlyTotal, { color: colors.primary[600] }]}>{formatCurrency(sub.monthlyTotal)}</Text>
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        )}

                        {/* Transactions List */}
                        <Text style={[styles.sectionTitle, { color: colors.gray[900], fontSize: typography.size.lg, marginBottom: 16 }]}>Category Transactions</Text>
                    </>
                }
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
        paddingBottom: 16,
    },
    iconBtn: {
        padding: 8,
        backgroundColor: Colors.white,
        borderRadius: 12,
        ...Layout.shadows.sm,
    },
    headerTitle: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    pickerContainer: {
        marginBottom: 16,
    },
    pickerScroll: {
        paddingHorizontal: 20,
        gap: 12,
    },
    pickerItem: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: Colors.white,
        borderWidth: 1,
        borderColor: Colors.gray[200],
    },
    pickerItemActive: {
        backgroundColor: Colors.gray[900],
        borderColor: Colors.gray[900],
    },
    pickerItemText: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        color: Colors.gray[600],
    },
    pickerItemTextActive: {
        color: Colors.white,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    heroCard: {
        padding: 24,
        borderRadius: 24,
        marginBottom: 24,
        ...Layout.shadows.sm,
    },
    heroTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    heroIconBox: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        ...Layout.shadows.sm,
    },
    badge: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
    },
    badgeText: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.bold,
    },
    heroCategoryName: {
        fontSize: Typography.size.xxl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
        marginBottom: 24,
    },
    heroStatsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.6)',
        borderRadius: 16,
        padding: 16,
    },
    heroStat: {
        flex: 1,
    },
    heroStatLabel: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.medium,
        color: Colors.gray[600],
        marginBottom: 4,
    },
    heroStatValue: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    heroStatDivider: {
        width: 1,
        height: '100%',
        backgroundColor: Colors.gray[300],
        marginHorizontal: 16,
    },
    filterContainer: {
        flexDirection: 'row',
        backgroundColor: Colors.gray[200],
        borderRadius: 12,
        padding: 4,
        marginBottom: 24,
    },
    filterBtn: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 8,
    },
    filterBtnActive: {
        backgroundColor: Colors.white,
        ...Layout.shadows.sm,
    },
    filterText: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.bold,
        color: Colors.gray[500],
    },
    filterTextActive: {
        color: Colors.gray[900],
    },
    chartCard: {
        backgroundColor: Colors.white,
        borderRadius: 24,
        padding: 20,
        marginBottom: 24,
        ...Layout.shadows.sm,
    },
    sectionTitle: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    insightsGrid: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 32,
    },
    insightCard: {
        flex: 1,
        backgroundColor: Colors.white,
        borderRadius: 16,
        padding: 12,
        ...Layout.shadows.sm,
    },
    insightIcon: {
        width: 32,
        height: 32,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    insightLabel: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.medium,
        color: Colors.gray[500],
        marginBottom: 4,
    },
    insightValue: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    insightSub: {
        fontSize: 11,
        fontFamily: Typography.family.medium,
        color: Colors.gray[400],
        marginTop: 2,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
        backgroundColor: Colors.white,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: Colors.gray[100],
        borderStyle: 'dashed',
    },
    emptyText: {
        marginTop: 12,
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.medium,
        color: Colors.gray[500],
    },
    subRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
    },
    subRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.gray[100],
    },
    subLeft: {
        flex: 1,
    },
    subName: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
        marginBottom: 2,
    },
    subMonthlyLabel: {
        fontSize: 11,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
    },
    subRight: {
        alignItems: 'flex-end',
    },
    subGrandTotal: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    subMonthlyTotal: {
        fontSize: 12,
        color: Colors.primary[600],
        fontFamily: Typography.family.bold,
        marginTop: 2,
    },
});
