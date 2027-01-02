import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LineChart, PieChart } from 'react-native-gifted-charts';
import { ArrowLeft, Download } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import {
  getPortfolioSummary,
  getValuationHistory,
  PortfolioSummary,
} from '../../services/investments/investmentEngine';
import { exportPortfolioCSV, exportPortfolioPDF } from '../../services/investments/investmentExportService';
import { formatCurrency } from '../../utils/currency';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';
import { EmptyState } from '../../components/shared/EmptyState';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const PIE_COLORS: Record<string, string> = {
  equity: '#38BDF8',
  debt: '#10B981',
  gold: '#F59E0B',
  hybrid: '#8B5CF6',
  cash_fd: '#34D399',
};

const TARGET_DEFAULTS: Record<string, number> = {
  equity: 60,
  debt: 25,
  gold: 10,
  hybrid: 5,
};

export default function InvestmentAnalyticsScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();

  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [history, setHistory] = useState<{ date: string; total_invested: number; total_value: number }[]>([]);

  const loadData = useCallback(async () => {
    const [sum, hist] = await Promise.all([
      getPortfolioSummary(true),
      getValuationHistory(30),
    ]);
    setSummary(sum);
    setHistory(hist);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const pieData = Object.entries(summary?.byAssetClass ?? {})
    .filter(([, v]) => v.current > 0)
    .map(([cls, v]) => ({
      value: v.current,
      color: PIE_COLORS[cls] || '#94A3B8',
      text: `${Math.round(v.pct)}%`,
      label: cls.replace('_', ' ').toUpperCase(),
    }));

  const valueSeries = history.map((h) => ({
    value: Math.round(h.total_value),
    label: h.date.slice(5),
  }));

  const topGainers = [...(summary?.holdings ?? [])]
    .sort((a, b) => (b.unrealizedGainPct ?? 0) - (a.unrealizedGainPct ?? 0))
    .slice(0, 3);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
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
        <Text style={[styles.title, { color: colors.gray[900] }]}>Portfolio Analytics</Text>
        <Pressable
          onPress={() => summary && exportPortfolioPDF(summary)}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Download size={18} color={colors.gray[700]} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {!summary || summary.holdings.length === 0 ? (
          <EmptyState
            icon={<Download size={26} color={colors.primary[600]} />}
            title="No Portfolio Data"
            description="Add holdings to view asset allocation, drift vs target, XIRR and growth history."
          />
        ) : (
          <>
            {/* Valuation Growth Chart */}
            {valueSeries.length >= 2 && (
              <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
                <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Portfolio Valuation Trend</Text>
                <LineChart
                  data={valueSeries}
                  width={SCREEN_WIDTH - 96}
                  height={160}
                  color={colors.primary[600]}
                  thickness={2.5}
                  areaChart
                  startFillColor={`${colors.primary[500]}35`}
                  endFillColor={`${colors.primary[500]}02`}
                  hideDataPoints={valueSeries.length > 10}
                  noOfSections={4}
                  yAxisTextStyle={{ color: colors.gray[500], fontSize: 11 }}
                  xAxisLabelTextStyle={{ color: colors.gray[500], fontSize: 11 }}
                />
              </View>
            )}

            {/* Asset Allocation Donut + Target Drift */}
            <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Asset Mix & Target Drift</Text>
              {pieData.length > 0 && (
                <View style={{ alignItems: 'center', marginVertical: 12 }}>
                  <PieChart
                    data={pieData}
                    donut
                    radius={78}
                    innerRadius={48}
                    innerCircleColor={colors.white}
                    centerLabelComponent={() => (
                      <View style={{ alignItems: 'center' }}>
                        <Text style={{ fontSize: 11, color: colors.gray[500], fontFamily: Typography.family.medium }}>XIRR</Text>
                        <Text style={{ fontSize: 15, color: colors.gray[900], fontFamily: Typography.family.bold }}>
                          {summary.portfolioXirr !== null ? `${summary.portfolioXirr}%` : 'N/A'}
                        </Text>
                      </View>
                    )}
                  />
                </View>
              )}

              <View style={{ gap: 8, marginTop: 8 }}>
                {Object.entries(TARGET_DEFAULTS).map(([cls, targetPct]) => {
                  const actualPct =
                    cls === 'debt'
                      ? (summary.byAssetClass.debt?.pct ?? 0) + (summary.byAssetClass.cash_fd?.pct ?? 0)
                      : summary.byAssetClass[cls as keyof typeof summary.byAssetClass]?.pct ?? 0;
                  const drift = Math.round((actualPct - targetPct) * 10) / 10;
                  return (
                    <View key={cls} style={styles.driftRow}>
                      <View style={[styles.dot, { backgroundColor: PIE_COLORS[cls] }]} />
                      <Text style={[styles.driftName, { color: colors.gray[800] }]}>{cls.toUpperCase()}</Text>
                      <Text style={[styles.driftMeta, { color: colors.gray[500] }]}>
                        Actual {actualPct.toFixed(0)}% · Target {targetPct}%
                      </Text>
                      <Text
                        style={[
                          styles.driftDelta,
                          { color: Math.abs(drift) <= 5 ? colors.success[600] : colors.warning[600] },
                        ]}
                      >
                        {drift > 0 ? `+${drift}%` : `${drift}%`}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Realized & Top Performers */}
            <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Realized P&L (FIFO)</Text>
                <Text
                  style={{
                    fontSize: 16,
                    fontFamily: Typography.family.bold,
                    color: summary.totalRealizedGain >= 0 ? colors.success[600] : colors.danger[500],
                  }}
                >
                  {summary.totalRealizedGain >= 0 ? '+' : ''}
                  {formatCurrency(summary.totalRealizedGain)}
                </Text>
              </View>

              <Text style={[styles.subHeading, { color: colors.gray[500] }]}>Top Holdings by Return</Text>
              {topGainers.map((g) => (
                <View key={g.id} style={styles.gainerRow}>
                  <Text style={[styles.gainerName, { color: colors.gray[900] }]} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      fontFamily: Typography.family.bold,
                      color: (g.unrealizedGainPct ?? 0) >= 0 ? colors.success[600] : colors.danger[500],
                    }}
                  >
                    {(g.unrealizedGainPct ?? 0) >= 0 ? '+' : ''}
                    {(g.unrealizedGainPct ?? 0).toFixed(1)}%
                  </Text>
                </View>
              ))}

              <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
                <Pressable
                  onPress={() => exportPortfolioCSV(summary)}
                  style={({ pressed }) => [
                    styles.exportBtn,
                    { backgroundColor: colors.gray[100], borderRadius: radius.md },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: colors.gray[800], fontSize: 12, fontFamily: Typography.family.bold }}>
                    Export CSV
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => exportPortfolioPDF(summary)}
                  style={({ pressed }) => [
                    styles.exportBtn,
                    { backgroundColor: colors.primary[600], borderRadius: radius.md },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontFamily: Typography.family.bold }}>
                    Export PDF Report
                  </Text>
                </Pressable>
              </View>
            </View>
          </>
        )}

        <DisclaimerFooter />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  iconBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 16, paddingBottom: 40 },
  card: { padding: 16, borderWidth: 1, gap: 12, ...Layout.shadows.sm },
  cardTitle: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  driftRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 4 },
  driftName: { fontSize: 12, fontFamily: Typography.family.bold, width: 60 },
  driftMeta: { flex: 1, fontSize: 11, fontFamily: Typography.family.regular },
  driftDelta: { fontSize: 12, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  subHeading: { fontSize: 11, fontFamily: Typography.family.bold, marginTop: 4, textTransform: 'uppercase' },
  gainerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  gainerName: { flex: 1, marginRight: 12, fontSize: 13, fontFamily: Typography.family.medium },
  exportBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
