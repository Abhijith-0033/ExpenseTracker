import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import {
  ArrowLeft,
  Settings2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  PiggyBank,
  ShieldCheck,
  CalendarClock,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES, buildSalaryCycleDetailParams } from '../../constants/routes';
import { getBucketMeta } from '../../constants/bucketTypes';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  computeSalaryFitnessChecklist,
  CycleSnapshot,
  FitnessCheckItem,
  getCurrentCycleSnapshot,
} from '../../services/salary/salaryEngine';
import { formatCurrency } from '../../utils/currency';
import { AdherenceRing } from '../../components/shared/AdherenceRing';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { BucketIcon } from '../../components/buckets/BucketIcon';
import { EmptyState } from '../../components/shared/EmptyState';
import { SkeletonBox } from '../../components/shared/SkeletonBox';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';
import { AllocationWizardSheet } from '../../components/salary/AllocationWizardSheet';
import { SweepSheet } from '../../components/salary/SweepSheet';
import { QuickReserveTransferSheet, ReserveTransferTarget } from '../../components/salary/QuickReserveTransferSheet';
import { Snackbar } from '../../components/Snackbar';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type HubTab = 'journey' | 'rules' | 'health' | 'history';

export default function SalaryHubScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { accounts } = useApp();

  const [tab, setTab] = useState<HubTab>('journey');
  const [snapshot, setSnapshot] = useState<CycleSnapshot | null>(null);
  const [fitness, setFitness] = useState<{ scoreCount: number; checks: FitnessCheckItem[] }>({
    scoreCount: 0,
    checks: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [sweepOpen, setSweepOpen] = useState(false);
  const [reserveTarget, setReserveTarget] = useState<ReserveTransferTarget | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const snap = await getCurrentCycleSnapshot();
      setSnapshot(snap);
      const fit = await computeSalaryFitnessChecklist(snap);
      setFitness(fit);
    } catch (e: any) {
      console.error('Failed to load salary hub snapshot:', e);
      setSnackMsg(e?.message || 'Failed to load salary hub data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSnapshot();
    }, [loadSnapshot])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSnapshot();
  };

  const renderJourneyTab = () => {
    if (!snapshot) return null;
    const {
      cycleRange,
      dailyAllowance,
      dailyPocketHasMappedCategories,
      dailyBurnSeries,
      upcomingCommitments,
    } = snapshot;
    const cycleProgressPct = Math.round((cycleRange.elapsedDays / cycleRange.totalDays) * 100);
    const pocketLabel = dailyAllowance.bucketLabels.length > 0
      ? dailyAllowance.bucketLabels.join(' + ')
      : 'Lifestyle';

    const actualLine = dailyBurnSeries.map((d) => ({ value: d.actual, label: d.day }));
    const idealLine = dailyBurnSeries.map((d) => ({ value: d.ideal, label: d.day }));

    return (
      <View style={{ gap: 16 }}>
        {/* Obsidian Safe-to-Spend Hero Card */}
        <LinearGradient
          colors={['#141522', '#23263B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderRadius: radius.xl }]}
        >
          <View style={styles.heroTop}>
            <Text style={styles.heroOverline} numberOfLines={1}>
              {`SAFE TO SPEND · ${pocketLabel.toUpperCase()}`}
            </Text>
            <View style={styles.cyclePill}>
              <Text style={styles.cyclePillText}>{cycleRange.label}</Text>
            </View>
          </View>

          <Text style={[styles.heroVal, dailyAllowance.isOverToday && { color: '#FCA5A5' }]}>
            {formatCurrency(Math.max(0, dailyAllowance.leftToday))}
          </Text>
          <Text style={styles.heroSub}>
            {dailyAllowance.isOverCycle
              ? `Over ${pocketLabel} plan by ${formatCurrency(dailyAllowance.overCycleAmount)} · ${cycleRange.daysRemaining} days left`
              : dailyAllowance.isOverToday
                ? `Over today's pace by ${formatCurrency(Math.abs(dailyAllowance.leftToday))} · ${cycleRange.daysRemaining} days left`
                : `Left today from ${pocketLabel} · ${cycleRange.daysRemaining} days left`}
          </Text>

          <View style={styles.runwayTrack}>
            <View style={[styles.runwayFill, { width: `${cycleProgressPct}%` }]} />
          </View>

          <View style={styles.heroFooterRow}>
            <View>
              <Text style={styles.heroFooterLabel}>Today&apos;s Limit</Text>
              <Text style={styles.heroFooterVal}>{formatCurrency(dailyAllowance.dailyLimitToday)}</Text>
            </View>
            <View>
              <Text style={styles.heroFooterLabel}>Spent Today</Text>
              <Text style={styles.heroFooterVal}>{formatCurrency(dailyAllowance.spentToday)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.heroFooterLabel}>Pocket Left</Text>
              <Text style={styles.heroFooterVal}>{formatCurrency(dailyAllowance.remainingCycle)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Hint if Daily Spend bucket has no mapped categories yet */}
        {!dailyPocketHasMappedCategories && dailyAllowance.bucketTypes.length > 0 && (
          <Pressable
            onPress={() => router.push('/manage-categories?tab=review' as any)}
            style={({ pressed }) => [
              styles.actionBanner,
              { backgroundColor: colors.warning.bg, borderColor: colors.warning[200], borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <AlertCircle size={18} color={colors.warning[700]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerTitle, { color: colors.warning[800] }]}>
                No categories mapped to {pocketLabel}
              </Text>
              <Text style={[styles.bannerSub, { color: colors.warning[700] }]}>
                Map your fun/interest categories so daily spend tracks accurately
              </Text>
            </View>
            <ChevronRight size={18} color={colors.warning[700]} />
          </Pressable>
        )}

        {/* Pending Allocation Action */}
        {snapshot.pendingRun && snapshot.activeRuleSet && (
          <Pressable
            onPress={() => setWizardOpen(true)}
            style={({ pressed }) => [
              styles.actionBanner,
              { backgroundColor: colors.primary[50], borderColor: colors.primary[200], borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <Sparkles size={18} color={colors.primary[600]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerTitle, { color: colors.primary[800] }]}>
                Allocate Salary ({formatCurrency(snapshot.pendingRun.incomeAmount)})
              </Text>
              <Text style={[styles.bannerSub, { color: colors.primary[700] }]}>
                Tap to run 1-tap transfers & investments for this cycle
              </Text>
            </View>
            <ChevronRight size={18} color={colors.primary[600]} />
          </Pressable>
        )}

        {/* Surplus Sweep Action */}
        {snapshot.sweepableSurplusCycle && (
          <Pressable
            onPress={() => setSweepOpen(true)}
            style={({ pressed }) => [
              styles.actionBanner,
              { backgroundColor: colors.success.bg, borderColor: colors.success[200], borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <PiggyBank size={18} color={colors.success[700]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerTitle, { color: colors.success[800] }]}>
                Sweep Last Cycle Surplus ({formatCurrency(snapshot.sweepableSurplusCycle.surplus_amount)})
              </Text>
              <Text style={[styles.bannerSub, { color: colors.success[700] }]}>
                Move leftover cash into Savings or Mutual Funds
              </Text>
            </View>
            <ChevronRight size={18} color={colors.success[700]} />
          </Pressable>
        )}

        {/* Quick Reserve Transfers: 1-Click to Savings or Emergency */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Quick Fund Reserves</Text>
          <View style={styles.quickReserveRow}>
            <Pressable
              onPress={() => setReserveTarget('savings')}
              style={({ pressed }) => [
                styles.quickReserveBtn,
                { backgroundColor: colors.success.bg, borderColor: colors.success[200], borderRadius: radius.md },
                pressed && styles.pressed,
              ]}
            >
              <PiggyBank size={18} color={colors.success[700]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.quickReserveTitle, { color: colors.success[800] }]}>To Savings</Text>
                <Text style={[styles.quickReserveSub, { color: colors.success[700] }]}>1-tap transfer</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setReserveTarget('emergency')}
              style={({ pressed }) => [
                styles.quickReserveBtn,
                { backgroundColor: colors.primary[50], borderColor: colors.primary[200], borderRadius: radius.md },
                pressed && styles.pressed,
              ]}
            >
              <ShieldCheck size={18} color={colors.primary[600]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.quickReserveTitle, { color: colors.primary[800] }]}>To Emergency</Text>
                <Text style={[styles.quickReserveSub, { color: colors.primary[700] }]}>1-tap buffer</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* Spending Pace Burn-Down Curve */}
        {actualLine.length >= 2 && (
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
            <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>
              {`${pocketLabel} Burn-Down vs Ideal Pace`}
            </Text>
            <LineChart
              data={actualLine}
              data2={idealLine}
              width={SCREEN_WIDTH - 96}
              height={155}
              color={colors.primary[600]}
              color2={colors.gray[400]}
              thickness={2.5}
              thickness2={1.5}
              strokeDashArray2={[4, 4]}
              hideDataPoints
              noOfSections={4}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 11 }}
              xAxisLabelTextStyle={{ color: colors.gray[500], fontSize: 11 }}
            />
          </View>
        )}

        {/* Upcoming Commitments Before Next Payday */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <View style={styles.cardHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CalendarClock size={16} color={colors.primary[600]} />
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Commitments Before Payday</Text>
            </View>
            <Text style={[styles.commitTotal, { color: colors.gray[900] }]}>
              {formatCurrency(upcomingCommitments.total)}
            </Text>
          </View>
          {upcomingCommitments.items.length === 0 ? (
            <Text style={[styles.emptyLine, { color: colors.gray[500] }]}>
              No pending EMIs, SIPs, or Bills remaining before payday.
            </Text>
          ) : (
            upcomingCommitments.items.slice(0, 5).map((c, idx) => (
              <View key={idx} style={styles.commitRow}>
                <Text style={[styles.commitName, { color: colors.gray[800] }]} numberOfLines={1}>
                  {c.label}
                </Text>
                <Text style={[styles.commitDate, { color: colors.gray[400] }]}>{c.dueDate}</Text>
                <Text style={[styles.commitAmt, { color: colors.gray[900] }]}>{formatCurrency(c.amount)}</Text>
              </View>
            ))
          )}
        </View>
      </View>
    );
  };

  const renderRulesTab = () => {
    if (!snapshot) return null;
    const { evaluations, adherenceScore, unmappedSpendTotal, activeRuleSet, pastCycles } = snapshot;

    const groupedBars = evaluations.flatMap((ev) => [
      { value: ev.plannedAmount, label: getBucketMeta(ev.bucket_type).shortLabel, frontColor: colors.gray[300], spacing: 4 },
      { value: ev.actualAmount, frontColor: getBucketMeta(ev.bucket_type).color, spacing: 14 },
    ]);

    const cycleBars = pastCycles.map((c) => ({
      value: c.adherenceScore,
      label: c.label,
      frontColor: c.adherenceScore >= 85 ? colors.success[500] : c.adherenceScore >= 65 ? colors.warning[500] : colors.danger[500],
    }));

    return (
      <View style={{ gap: 16 }}>
        {/* Adherence Score Header Card */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <AdherenceRing score={adherenceScore} size={90} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>
                {activeRuleSet?.name || 'Classic 50/30/20'}
              </Text>
              <Text style={[styles.subText, { color: colors.gray[500] }]}>
                Cycle budget: {formatCurrency(snapshot.effectiveIncome)}
                {snapshot.unallocatedAmount > 0 ? ` · Unallocated: ${formatCurrency(snapshot.unallocatedAmount)}` : ''}
              </Text>
              <Pressable
                onPress={() => router.push(ROUTES.SALARY_RULES as any)}
                style={({ pressed }) => [
                  styles.editRulesBtn,
                  { backgroundColor: colors.primary[50], borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <SlidersHorizontal size={13} color={colors.primary[600]} />
                <Text style={[styles.editRulesText, { color: colors.primary[700] }]}>Customize Rules</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Unmapped or Out-of-Rule Spending Warning */}
        {(unmappedSpendTotal > 0 || (snapshot.outOfRuleSpendTotal || 0) > 0) && (
          <Pressable
            onPress={() => router.push('/manage-categories?tab=review' as any)}
            style={({ pressed }) => [
              styles.actionBanner,
              { backgroundColor: colors.warning.bg, borderColor: colors.warning[200], borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <AlertCircle size={18} color={colors.warning[700]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.bannerTitle, { color: colors.warning[800] }]}>
                {formatCurrency(unmappedSpendTotal + (snapshot.outOfRuleSpendTotal || 0))} spending not counted in active rule
              </Text>
              <Text style={[styles.bannerSub, { color: colors.warning[700] }]}>
                Map categories in Review Types to match {activeRuleSet?.name || 'your rule'}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.warning[700]} />
          </Pressable>
        )}

        {/* Per-Bucket Breakdown Cards */}
        {evaluations.map((ev, idx) => {
          const meta = getBucketMeta(ev.bucket_type);
          const statusColor =
            ev.status === 'ok' || ev.status === 'funded'
              ? colors.success[600]
              : ev.status === 'warning' || ev.status === 'behind'
                ? colors.warning[600]
                : colors.danger[500];
          const statusLabel =
            ev.status === 'ok'
              ? 'On Track'
              : ev.status === 'warning'
                ? 'Near Limit'
                : ev.status === 'over'
                  ? 'Over Budget'
                  : ev.status === 'funded'
                    ? 'Funded'
                    : 'Behind';
          const barFillPct = Math.min(100, Math.max(0, ev.progressPct));

          return (
            <View
              key={`${ev.bucket_type}-${idx}`}
              style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}
            >
              <View style={styles.bucketRowTop}>
                <View style={[styles.bucketIconBox, { backgroundColor: `${meta.color}1C` }]}>
                  <BucketIcon bucket={ev.bucket_type} size={17} color={meta.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bucketTitle, { color: colors.gray[900] }]}>{ev.label}</Text>
                  <Text style={[styles.bucketNumbers, { color: colors.gray[500] }]}>
                    {formatCurrency(ev.actualAmount)} of {formatCurrency(ev.plannedAmount)}
                  </Text>
                </View>
                <StatusBadge label={statusLabel} color={statusColor} />
              </View>

              <View style={[styles.progressTrack, { backgroundColor: colors.gray[100] }]}>
                <View style={[styles.progressFill, { width: `${barFillPct}%`, backgroundColor: statusColor }]} />
              </View>

              <Text style={[styles.remainingLine, { color: colors.gray[500] }]}>
                {ev.remainingAmount >= 0
                  ? `${formatCurrency(ev.remainingAmount)} left`
                  : `${formatCurrency(Math.abs(ev.remainingAmount))} over plan`}
              </Text>
            </View>
          );
        })}

        {/* Planned vs Actual Grouped Bars */}
        {groupedBars.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
            <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Planned vs Actual</Text>
            <BarChart
              data={groupedBars}
              width={SCREEN_WIDTH - 96}
              height={150}
              barWidth={14}
              noOfSections={4}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 11 }}
              xAxisLabelTextStyle={{ color: colors.gray[600], fontSize: 11 }}
            />
          </View>
        )}

        {/* 6-Cycle Adherence Trend */}
        {cycleBars.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
            <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>6-Cycle Adherence Score</Text>
            <BarChart
              data={cycleBars}
              width={SCREEN_WIDTH - 96}
              height={130}
              maxValue={100}
              barWidth={22}
              noOfSections={4}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 11 }}
              xAxisLabelTextStyle={{ color: colors.gray[600], fontSize: 11 }}
            />
          </View>
        )}
      </View>
    );
  };

  const renderHealthTab = () => {
    if (!snapshot) return null;
    const growthData = snapshot.pastCycles
      .filter((c) => c.income > 0)
      .map((c) => ({ value: c.income, label: c.label }));

    return (
      <View style={{ gap: 16 }}>
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Salary Fitness Scorecard</Text>
            <StatusBadge
              label={`${fitness.scoreCount} / 5 Healthy`}
              color={fitness.scoreCount >= 4 ? colors.success[600] : colors.warning[600]}
              size="md"
            />
          </View>

          <View style={{ gap: 12, marginTop: 8 }}>
            {fitness.checks.map((chk) => (
              <View
                key={chk.key}
                style={[
                  styles.checkRow,
                  { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md },
                ]}
              >
                {chk.passed ? (
                  <CheckCircle2 size={18} color={colors.success[600]} />
                ) : (
                  <AlertCircle size={18} color={colors.warning[600]} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.checkTitle, { color: colors.gray[900] }]}>{chk.title}</Text>
                  <Text style={[styles.checkSub, { color: colors.gray[500] }]}>{chk.subtitle}</Text>
                </View>
                {!chk.passed && (chk.actionRoute || chk.actionType === 'transfer_emergency') && (
                  <Pressable
                    onPress={() => {
                      if (chk.actionType === 'transfer_emergency') {
                        setReserveTarget('emergency');
                      } else if (chk.actionRoute) {
                        router.push(chk.actionRoute as any);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.fixBtn,
                      { backgroundColor: colors.primary[600], borderRadius: radius.sm },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.fixBtnText}>{chk.actionLabel}</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </View>

        {growthData.length >= 2 && (
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg }]}>
            <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Salary Growth Trajectory</Text>
            <LineChart
              data={growthData}
              width={SCREEN_WIDTH - 96}
              height={145}
              color={colors.success[600]}
              thickness={2.5}
              areaChart
              startFillColor={`${colors.success[500]}35`}
              endFillColor={`${colors.success[500]}05`}
              yAxisTextStyle={{ color: colors.gray[500], fontSize: 11 }}
              xAxisLabelTextStyle={{ color: colors.gray[600], fontSize: 11 }}
            />
          </View>
        )}
      </View>
    );
  };

  const renderHistoryTab = () => {
    if (!snapshot) return null;
    return (
      <View style={{ gap: 12 }}>
        {snapshot.pastCycles
          .slice()
          .reverse()
          .map((c, idx) => (
            <Pressable
              key={`${c.startStr}-${idx}`}
              onPress={() => {
                if (c.cycleId) {
                  router.push(buildSalaryCycleDetailParams(c.cycleId));
                } else {
                  router.push(ROUTES.SALARY_HISTORY as any);
                }
              }}
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center' },
                pressed && styles.pressed,
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>{c.label} Cycle</Text>
                <Text style={[styles.subText, { color: colors.gray[500] }]}>
                  Income: {formatCurrency(c.income)} · Surplus: {formatCurrency(c.surplus)}
                </Text>
              </View>
              <StatusBadge
                label={`${c.adherenceScore}% Score`}
                color={c.adherenceScore >= 80 ? colors.success[600] : colors.warning[600]}
              />
              <ChevronRight size={16} color={colors.gray[400]} style={{ marginLeft: 8 }} />
            </Pressable>
          ))}
      </View>
    );
  };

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
        <Text style={[styles.screenTitle, { color: colors.gray[900] }]}>Salary Hub</Text>
        <Pressable
          onPress={() => router.push(ROUTES.SALARY_SETUP as any)}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Settings2 size={18} color={colors.gray[700]} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading ? (
          <View style={{ gap: 12 }}>
            <SkeletonBox height={180} />
            <SkeletonBox height={100} />
            <SkeletonBox height={100} />
          </View>
        ) : !snapshot?.profile?.is_setup_complete ? (
          <EmptyState
            icon={<Sparkles size={28} color={colors.primary[600]} />}
            title="Set Up Your Payday Plan"
            description="Configure your salary date, expected income, and pick a customizable rule template (e.g. 50/30/20 or Pay Yourself First) in under 30 seconds."
            actionLabel="Setup Salary Hub"
            onAction={() => router.push(ROUTES.SALARY_SETUP as any)}
          />
        ) : (
          <>
            {/* 4-Tab Pill Switcher */}
            <View style={[styles.tabBar, { backgroundColor: colors.gray[100], borderRadius: radius.full }]}>
              {(['journey', 'rules', 'health', 'history'] as HubTab[]).map((t) => {
                const active = tab === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setTab(t)}
                    style={({ pressed }) => [
                      styles.tabItem,
                      { backgroundColor: active ? colors.white : 'transparent', borderRadius: radius.full },
                      active && Layout.shadows.sm,
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { color: active ? colors.primary[600] : colors.gray[500] },
                      ]}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {tab === 'journey' && renderJourneyTab()}
            {tab === 'rules' && renderRulesTab()}
            {tab === 'health' && renderHealthTab()}
            {tab === 'history' && renderHistoryTab()}
          </>
        )}

        <DisclaimerFooter />
      </ScrollView>

      {snapshot?.pendingRun && snapshot?.activeRuleSet && (
        <AllocationWizardSheet
          visible={wizardOpen}
          incomeAmount={snapshot.pendingRun.incomeAmount}
          sourceAccountId={snapshot.profile?.primary_account_id ?? accounts[0]?.id ?? 0}
          cycleId={snapshot.pendingRun.cycleId}
          runId={snapshot.pendingRun.runId}
          ruleSet={snapshot.activeRuleSet}
          onClose={() => setWizardOpen(false)}
          onCompleted={() => {
            setWizardOpen(false);
            setSnackMsg('Salary allocation updated');
            loadSnapshot();
          }}
        />
      )}

      <SweepSheet
        visible={sweepOpen}
        cycle={snapshot?.sweepableSurplusCycle ?? null}
        defaultFromAccountId={snapshot?.profile?.primary_account_id ?? accounts[0]?.id ?? null}
        onClose={() => setSweepOpen(false)}
        onSwept={() => {
          setSweepOpen(false);
          setSnackMsg('Surplus swept safely');
          loadSnapshot();
        }}
      />

      {reserveTarget && (
        <QuickReserveTransferSheet
          visible={!!reserveTarget}
          targetType={reserveTarget}
          defaultFromAccountId={snapshot?.profile?.primary_account_id ?? accounts[0]?.id ?? null}
          suggestedAmount={
            reserveTarget === 'savings'
              ? Math.max(0, snapshot?.evaluations.find((e) => e.bucket_type === 'savings')?.remainingAmount ?? 0)
              : 0
          }
          onClose={() => setReserveTarget(null)}
          onTransferred={(amt, destName) => {
            setReserveTarget(null);
            setSnackMsg(`Transferred ${formatCurrency(amt)} to ${destName}`);
            loadSnapshot();
          }}
        />
      )}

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
  iconBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  screenTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 16, paddingBottom: 40 },
  tabBar: { flexDirection: 'row', padding: 4, gap: 4 },
  tabItem: { flex: 1, paddingVertical: 8, alignItems: 'center' },
  tabText: { fontSize: 12, fontFamily: Typography.family.bold },
  heroCard: { padding: Layout.spacing.lg, ...Layout.shadows.lg },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  heroOverline: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontFamily: Typography.family.bold, letterSpacing: 0.7 },
  cyclePill: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  cyclePillText: { color: '#FFFFFF', fontSize: 11, fontFamily: Typography.family.bold },
  heroVal: { color: '#FFFFFF', fontSize: 32, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'], marginBottom: 4 },
  heroSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontFamily: Typography.family.regular },
  runwayTrack: { height: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden', marginVertical: 16 },
  runwayFill: { height: '100%', backgroundColor: '#38BDF8', borderRadius: 999 },
  heroFooterRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  heroFooterLabel: { color: 'rgba(255,255,255,0.58)', fontSize: 11, fontFamily: Typography.family.medium },
  heroFooterVal: { color: '#FFFFFF', fontSize: 13, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'], marginTop: 2 },
  actionBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1 },
  bannerTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  bannerSub: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 1 },
  card: { padding: 16, borderWidth: 1, gap: 12, ...Layout.shadows.sm },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  subText: { fontSize: 12, fontFamily: Typography.family.regular },
  commitTotal: { fontSize: 14, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  commitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  commitName: { flex: 1, fontSize: 13, fontFamily: Typography.family.medium },
  commitDate: { fontSize: 11, fontFamily: Typography.family.regular },
  commitAmt: { fontSize: 13, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  emptyLine: { fontSize: 12, fontFamily: Typography.family.regular },
  editRulesBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, marginTop: 4 },
  editRulesText: { fontSize: 12, fontFamily: Typography.family.bold },
  bucketRowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bucketIconBox: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bucketTitle: { fontSize: 14, fontFamily: Typography.family.bold },
  bucketNumbers: { fontSize: 12, fontFamily: Typography.family.regular, marginTop: 1 },
  progressTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  remainingLine: { fontSize: 11, fontFamily: Typography.family.medium },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1 },
  checkTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  checkSub: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 1 },
  fixBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  fixBtnText: { color: '#FFFFFF', fontSize: 11, fontFamily: Typography.family.bold },
  quickReserveRow: { flexDirection: 'row', gap: 12 },
  quickReserveBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1 },
  quickReserveTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  quickReserveSub: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 1 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
