import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Plus,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  PieChart as PieIcon,
  CalendarClock,
  Download,
  Clock,
  ChevronRight,
} from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES, buildInvestmentDetailParams } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import {
  getPortfolioSummary,
  InvestmentHolding,
  PortfolioSummary,
  saveValuationSnapshot,
} from '../../services/investments/investmentEngine';
import {
  getAmfiSyncStatus,
  syncAmfiNavFeed,
  AmfiSyncStatus,
} from '../../services/investments/amfiNavService';
import {
  exportPortfolioCSV,
  exportPortfolioPDF,
} from '../../services/investments/investmentExportService';
import { formatCurrency } from '../../utils/currency';
import { SubscriptionGate } from '../../components/shared/SubscriptionGate';
import { EmptyState } from '../../components/shared/EmptyState';
import { SkeletonBox } from '../../components/shared/SkeletonBox';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';
import { Snackbar } from '../../components/Snackbar';

type FilterChip = 'all' | 'mutual_fund' | 'stock' | 'deposit' | 'other';

const ASSET_BAR_COLORS: Record<string, string> = {
  equity: '#38BDF8',
  debt: '#10B981',
  gold: '#F59E0B',
  hybrid: '#A78BFA',
  cash_fd: '#34D399',
};

export default function InvestmentsDashboardScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();

  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [amfiStatus, setAmfiStatus] = useState<AmfiSyncStatus>({
    lastSyncTs: null,
    lastNavDate: null,
    cachedCount: 0,
  });
  const [filter, setFilter] = useState<FilterChip>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingNav, setSyncingNav] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadPortfolio = useCallback(async () => {
    try {
      const [sum, st] = await Promise.all([
        getPortfolioSummary(true),
        getAmfiSyncStatus(),
      ]);
      setSummary(sum);
      setAmfiStatus(st);
      if (sum.holdings.length > 0) {
        saveValuationSnapshot().catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPortfolio();
    }, [loadPortfolio])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPortfolio();
    setRefreshing(false);
  };

  const handleSyncNav = async () => {
    setSyncingNav(true);
    const res = await syncAmfiNavFeed();
    setSyncingNav(false);
    if (res.success) {
      setSnackMsg(`Synced ${res.updatedHoldings} mutual fund holding(s)`);
    } else {
      setSnackMsg('Offline mode — showing cached AMFI NAVs');
    }
    await loadPortfolio();
  };

  const handleExport = () => {
    if (!summary || summary.holdings.length === 0) return;
    Alert.alert('Export Portfolio', 'Choose export format', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'CSV Spreadsheet', onPress: () => exportPortfolioCSV(summary) },
      { text: 'Formatted PDF', onPress: () => exportPortfolioPDF(summary) },
    ]);
  };

  const filteredHoldings = useMemo(() => {
    if (!summary) return [];
    if (filter === 'all') return summary.holdings;
    if (filter === 'deposit') {
      return summary.holdings.filter((h) => ['fd', 'rd', 'ppf', 'epf', 'ssy'].includes(h.type));
    }
    if (filter === 'other') {
      return summary.holdings.filter((h) => ['gold', 'nps', 'other'].includes(h.type));
    }
    return summary.holdings.filter((h) => h.type === filter);
  }, [filter, summary]);

  const gainPositive = (summary?.totalUnrealizedGain ?? 0) >= 0;

  const previewCard = (
    <LinearGradient
      colors={['#141522', '#23263B']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.heroCard, { borderRadius: radius.xl }]}
    >
      <Text style={styles.heroOverline}>PORTFOLIO TRACKER PREVIEW</Text>
      <Text style={styles.heroValue}>{formatCurrency(summary?.totalCurrentValue ?? 425000)}</Text>
      <Text style={styles.heroSub}>
        Unified MF AMFI NAVs, Stocks, FD/RD compounding, XIRR & automated SIP tracking
      </Text>
    </LinearGradient>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.screenTitle, { color: colors.gray[900] }]}>Investments</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={handleExport}
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
              pressed && styles.pressed,
            ]}
          >
            <Download size={18} color={colors.gray[700]} />
          </Pressable>
          <Pressable
            onPress={() => router.push(ROUTES.INVESTMENT_ADD as any)}
            style={({ pressed }) => [
              styles.addIconBtn,
              { backgroundColor: colors.primary[600], borderRadius: radius.md },
              pressed && styles.pressed,
            ]}
          >
            <Plus size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <SubscriptionGate
          title="Unlock Investment Tracker"
          subtitle="Track Mutual Funds with offline AMFI NAV sync, Stocks, FDs/RDs, XIRR returns & automated SIP reminders."
          highlights={[
            'Live FIFO cost basis & annualized XIRR per holding and full portfolio',
            'Offline AMFI mutual fund directory & 1-tap NAV valuation updates',
            'Indian bank FD/RD quarterly compounding & step-up SIP scheduler',
            'True Net Worth integration + 80C / 80CCD Tax Planner auto-sync',
          ]}
          previewSlot={previewCard}
        >
          {loading ? (
            <View style={{ gap: 12 }}>
              <SkeletonBox height={190} />
              <SkeletonBox height={68} />
              <SkeletonBox height={90} />
              <SkeletonBox height={90} />
            </View>
          ) : (
            <>
              {/* Obsidian Portfolio Hero Card */}
              <LinearGradient
                colors={['#141522', '#23263B']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.heroCard, { borderRadius: radius.xl }]}
              >
                <View style={styles.heroHeaderRow}>
                  <Text style={styles.heroOverline}>CURRENT PORTFOLIO VALUE</Text>
                  <Pressable
                    onPress={handleSyncNav}
                    disabled={syncingNav}
                    style={({ pressed }) => [styles.amfiPill, pressed && styles.pressed]}
                  >
                    {syncingNav ? (
                      <ActivityIndicator size="small" color="#38BDF8" />
                    ) : (
                      <RefreshCw size={12} color="#38BDF8" />
                    )}
                    <Text style={styles.amfiPillText}>
                      {syncingNav
                        ? 'Syncing...'
                        : amfiStatus.lastNavDate
                          ? `NAV ${amfiStatus.lastNavDate}`
                          : 'Sync AMFI'}
                    </Text>
                  </Pressable>
                </View>

                <Text style={styles.heroValue}>
                  {formatCurrency(summary?.totalCurrentValue ?? 0)}
                </Text>

                <View style={styles.heroStatsRow}>
                  <View style={styles.heroStatItem}>
                    <Text style={styles.heroStatLabel}>Invested</Text>
                    <Text style={styles.heroStatVal}>
                      {formatCurrency(summary?.totalInvested ?? 0)}
                    </Text>
                  </View>

                  <View style={styles.heroStatItem}>
                    <Text style={styles.heroStatLabel}>Total P&L</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      {gainPositive ? (
                        <TrendingUp size={14} color="#34D399" />
                      ) : (
                        <TrendingDown size={14} color="#F87171" />
                      )}
                      <Text
                        style={[
                          styles.heroStatVal,
                          { color: gainPositive ? '#34D399' : '#F87171' },
                        ]}
                      >
                        {gainPositive ? '+' : ''}
                        {formatCurrency(summary?.totalUnrealizedGain ?? 0)} (
                        {(summary?.totalUnrealizedPct ?? 0).toFixed(1)}%)
                      </Text>
                    </View>
                  </View>

                  <View style={styles.heroXirrBadge}>
                    <Text style={styles.heroStatLabel}>XIRR</Text>
                    <Text style={styles.heroXirrVal}>
                      {summary?.portfolioXirr !== null && summary?.portfolioXirr !== undefined
                        ? `${summary.portfolioXirr}%`
                        : 'N/A'}
                    </Text>
                  </View>
                </View>

                {/* Stacked Asset Mix Bar */}
                {(summary?.totalCurrentValue ?? 0) > 0 && (
                  <View style={styles.assetBarWrap}>
                    <View style={styles.assetBarTrack}>
                      {Object.entries(summary?.byAssetClass ?? {}).map(([cls, info]) =>
                        info.pct > 0 ? (
                          <View
                            key={cls}
                            style={{
                              width: `${info.pct}%`,
                              height: '100%',
                              backgroundColor: ASSET_BAR_COLORS[cls] || '#94A3B8',
                            }}
                          />
                        ) : null
                      )}
                    </View>
                    <View style={styles.assetLegendRow}>
                      {Object.entries(summary?.byAssetClass ?? {})
                        .filter(([, info]) => info.pct > 0)
                        .map(([cls, info]) => (
                          <View key={cls} style={styles.legendItem}>
                            <View
                              style={[
                                styles.legendDot,
                                { backgroundColor: ASSET_BAR_COLORS[cls] || '#94A3B8' },
                              ]}
                            />
                            <Text style={styles.legendText}>
                              {cls.replace('_', ' ').toUpperCase()} {Math.round(info.pct)}%
                            </Text>
                          </View>
                        ))}
                    </View>
                  </View>
                )}
              </LinearGradient>

              {/* Quick Actions Strip */}
              <View style={styles.actionsStrip}>
                <Pressable
                  onPress={() => router.push(ROUTES.INVESTMENT_SIP_PLANS as any)}
                  style={({ pressed }) => [
                    styles.actionTile,
                    { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
                    pressed && styles.pressed,
                  ]}
                >
                  <CalendarClock size={18} color={colors.primary[600]} />
                  <Text style={[styles.actionTileText, { color: colors.gray[900] }]}>SIP Plans</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push(ROUTES.INVESTMENT_ANALYTICS as any)}
                  style={({ pressed }) => [
                    styles.actionTile,
                    { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
                    pressed && styles.pressed,
                  ]}
                >
                  <PieIcon size={18} color={colors.success[600]} />
                  <Text style={[styles.actionTileText, { color: colors.gray[900] }]}>Analytics</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push(ROUTES.INVESTMENT_AMFI_SEARCH as any)}
                  style={({ pressed }) => [
                    styles.actionTile,
                    { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
                    pressed && styles.pressed,
                  ]}
                >
                  <RefreshCw size={18} color="#0BA5EC" />
                  <Text style={[styles.actionTileText, { color: colors.gray[900] }]}>AMFI Lookup</Text>
                </Pressable>
              </View>

              {(summary?.pendingUnitsTxCount ?? 0) > 0 && (
                <View style={[styles.pendingAlert, { backgroundColor: colors.warning.bg, borderRadius: radius.lg }]}>
                  <Clock size={16} color={colors.warning[700]} />
                  <Text style={[styles.pendingAlertText, { color: colors.warning[700] }]}>
                    {summary?.pendingUnitsTxCount} SIP transaction(s) waiting for NAV / unit settlement
                  </Text>
                </View>
              )}

              {/* Filter Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {(
                  [
                    { k: 'all', label: 'All' },
                    { k: 'mutual_fund', label: 'Mutual Funds' },
                    { k: 'stock', label: 'Stocks' },
                    { k: 'deposit', label: 'FD / RD / PPF' },
                    { k: 'other', label: 'Gold & Other' },
                  ] as { k: FilterChip; label: string }[]
                ).map((c) => {
                  const active = filter === c.k;
                  return (
                    <Pressable
                      key={c.k}
                      onPress={() => setFilter(c.k)}
                      style={({ pressed }) => [
                        styles.filterChip,
                        {
                          backgroundColor: active ? colors.primary[600] : colors.white,
                          borderColor: active ? colors.primary[600] : colors.gray[200],
                          borderRadius: radius.full,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          { color: active ? '#FFFFFF' : colors.gray[700] },
                        ]}
                      >
                        {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Holdings List */}
              {filteredHoldings.length === 0 ? (
                <EmptyState
                  icon={<TrendingUp size={28} color={colors.primary[600]} />}
                  title="No Holdings Yet"
                  description="Add Mutual Funds, Stocks, FDs, RDs, PPF or Gold to track true portfolio wealth and XIRR offline."
                  actionLabel="+ Add First Holding"
                  onAction={() => router.push(ROUTES.INVESTMENT_ADD as any)}
                />
              ) : (
                <View style={{ gap: 10 }}>
                  {filteredHoldings.map((item: InvestmentHolding) => {
                    const gain = item.unrealizedGain ?? 0;
                    const gainPct = item.unrealizedGainPct ?? 0;
                    const isPos = gain >= 0;
                    const badgeColor = ASSET_BAR_COLORS[item.asset_class] || colors.primary[600];

                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => router.push(buildInvestmentDetailParams(item.id))}
                        style={({ pressed }) => [
                          styles.holdingCard,
                          {
                            backgroundColor: colors.white,
                            borderColor: colors.gray[200],
                            borderRadius: radius.lg,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={[styles.monogram, { backgroundColor: `${badgeColor}1C` }]}>
                          <Text style={[styles.monogramText, { color: badgeColor }]}>
                            {item.name.slice(0, 2).toUpperCase()}
                          </Text>
                        </View>

                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={[styles.holdingName, { color: colors.gray[900] }]} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={[styles.holdingMeta, { color: colors.gray[500] }]} numberOfLines={1}>
                            {item.type.replace('_', ' ').toUpperCase()}
                            {item.total_units > 0 ? ` · ${item.total_units.toFixed(2)} u` : ''}
                            {item.interest_rate ? ` · ${item.interest_rate}% p.a.` : ''}
                          </Text>
                          {(item.pendingUnitsCount ?? 0) > 0 && (
                            <View style={[styles.unitWarnPill, { backgroundColor: colors.warning.bg }]}>
                              <Text style={[styles.unitWarnText, { color: colors.warning[700] }]}>
                                Units Pending
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[styles.holdingVal, { color: colors.gray[900] }]}>
                            {formatCurrency(item.current_value)}
                          </Text>
                          <Text
                            style={[
                              styles.holdingGain,
                              { color: isPos ? colors.success[600] : colors.danger[500] },
                            ]}
                          >
                            {isPos ? '+' : ''}
                            {formatCurrency(gain)} ({gainPct.toFixed(1)}%)
                          </Text>
                        </View>
                        <ChevronRight size={16} color={colors.gray[400]} style={{ marginLeft: 4 }} />
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </SubscriptionGate>

        <DisclaimerFooter />
      </ScrollView>

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm + 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 14, paddingBottom: 40 },
  heroCard: { padding: Layout.spacing.lg, ...Layout.shadows.lg },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  heroOverline: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.8,
  },
  amfiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(56,189,248,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  amfiPillText: { color: '#38BDF8', fontSize: 11, fontFamily: Typography.family.bold },
  heroValue: {
    color: '#FFFFFF',
    fontSize: 32,
    fontFamily: Typography.family.bold,
    fontVariant: ['tabular-nums'],
    marginBottom: 6,
  },
  heroSub: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontFamily: Typography.family.regular,
    lineHeight: 17,
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  heroStatItem: { flex: 1 },
  heroStatLabel: { color: 'rgba(255,255,255,0.58)', fontSize: 11, fontFamily: Typography.family.medium },
  heroStatVal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Typography.family.bold,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  heroXirrBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  heroXirrVal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Typography.family.bold,
    fontVariant: ['tabular-nums'],
  },
  assetBarWrap: { marginTop: 14, gap: 8 },
  assetBarTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  assetLegendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: 'rgba(255,255,255,0.78)', fontSize: 10, fontFamily: Typography.family.medium },
  actionsStrip: { flexDirection: 'row', gap: 10 },
  actionTile: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...Layout.shadows.sm,
  },
  actionTileText: { fontSize: 12, fontFamily: Typography.family.bold },
  pendingAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
  },
  pendingAlertText: { flex: 1, fontSize: 12, fontFamily: Typography.family.medium },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12, fontFamily: Typography.family.bold },
  holdingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    ...Layout.shadows.sm,
  },
  monogram: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  monogramText: { fontSize: 14, fontFamily: Typography.family.bold },
  holdingName: { fontSize: 14, fontFamily: Typography.family.bold },
  holdingMeta: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  unitWarnPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 4,
  },
  unitWarnText: { fontSize: 10, fontFamily: Typography.family.bold },
  holdingVal: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontVariant: ['tabular-nums'],
  },
  holdingGain: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
