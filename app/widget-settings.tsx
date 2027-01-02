import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ArrowLeftRight,
  TrendingUp,
  RefreshCw,
  Check,
  Smartphone,
} from 'lucide-react-native';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import {
  DEFAULT_HOME_WIDGETS_CONFIG,
  DEFAULT_WIDGET_SNAPSHOT,
  formatWidgetCompactCurrency,
  getHomeWidgetsConfig,
  getSpendStatusPalette,
  HomeWidgetsConfig,
  QuickAddActionKey,
  saveHomeWidgetsConfig,
  WIDGET_THEME_LIST,
  WIDGET_THEMES,
  WidgetDataSnapshot,
  WidgetSizePreset,
  WidgetThemeId,
} from '../widgets/widgetConfig';
import { syncAndRefreshHomeWidgets } from '../widgets/widgetTaskHandler';
import { Snackbar } from '../components/Snackbar';

const SIZE_OPTIONS: Array<{ key: WidgetSizePreset; label: string }> = [
  { key: 'compact', label: 'Compact' },
  { key: 'standard', label: 'Standard' },
  { key: 'wide', label: 'Wide' },
];

const QUICK_ADD_OPTIONS: Array<{ key: QuickAddActionKey; label: string; tint: string }> = [
  { key: 'expense', label: 'Expense', tint: '#F87171' },
  { key: 'income', label: 'Income', tint: '#4ADE80' },
  { key: 'transfer', label: 'Transfer', tint: '#60A5FA' },
  { key: 'salary_hub', label: 'Salary Hub', tint: '#FBBF24' },
];

function RingPreview({
  size,
  strokeWidth,
  progressPct,
  trackColor,
  progressColor,
  label,
  subLabel,
  textColor,
  subTextColor,
}: {
  size: number;
  strokeWidth: number;
  progressPct: number;
  trackColor: string;
  progressColor: string;
  label: string;
  subLabel?: string;
  textColor: string;
  subTextColor: string;
}) {
  const clamped = Math.max(0, Math.min(100, progressPct));
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cy} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
        <Circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={progressColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      </Svg>
      <View style={StyleSheet.absoluteFillObject as any} pointerEvents="none">
        <View style={styles.ringCenter}>
          <Text style={{ fontSize: Math.round(size * 0.21), fontFamily: Typography.family.bold, color: textColor }}>
            {label}
          </Text>
          {subLabel ? (
            <Text style={{ fontSize: Math.round(size * 0.11), fontFamily: Typography.family.bold, color: subTextColor }}>
              {subLabel}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function ThemePicker({
  selected,
  onSelect,
}: {
  selected: WidgetThemeId;
  onSelect: (id: WidgetThemeId) => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.chipRow}>
      {WIDGET_THEME_LIST.map((t) => {
        const active = selected === t.id;
        return (
          <Pressable
            key={t.id}
            onPress={() => onSelect(t.id)}
            style={({ pressed }) => [
              styles.themeChip,
              {
                backgroundColor: colors.gray[50],
                borderColor: active ? colors.primary[600] : colors.gray[200],
                borderRadius: radius.md,
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.themeDot, { backgroundColor: t.background, borderColor: t.accent }]} />
            <Text style={[styles.chipText, { color: active ? colors.primary[700] : colors.gray[700] }]}>
              {t.name.split(' ')[0]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SizePicker({
  selected,
  onSelect,
}: {
  selected: WidgetSizePreset;
  onSelect: (s: WidgetSizePreset) => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.gray[100], borderRadius: radius.md }]}>
      {SIZE_OPTIONS.map((opt) => {
        const active = selected === opt.key;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onSelect(opt.key)}
            style={[
              styles.segmentBtn,
              {
                backgroundColor: active ? colors.white : 'transparent',
                borderRadius: radius.sm,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12,
                fontFamily: Typography.family.bold,
                color: active ? colors.primary[600] : colors.gray[500],
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function WidgetSettingsScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();

  const [config, setConfig] = useState<HomeWidgetsConfig>(DEFAULT_HOME_WIDGETS_CONFIG);
  const [snapshot, setSnapshot] = useState<WidgetDataSnapshot>(DEFAULT_WIDGET_SNAPSHOT);
  const [refreshing, setRefreshing] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getHomeWidgetsConfig(), syncAndRefreshHomeWidgets()]).then(([cfg, snap]) => {
      setConfig(cfg);
      if (snap) setSnapshot(snap);
    });
  }, []);

  const persistConfig = useCallback(async (next: HomeWidgetsConfig) => {
    setConfig(next);
    await saveHomeWidgetsConfig(next);
    await syncAndRefreshHomeWidgets();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const snap = await syncAndRefreshHomeWidgets();
      if (snap) setSnapshot(snap);
      setSnackMsg('Widgets synced and updated');
    } catch {
      setSnackMsg('Could not refresh widgets');
    } finally {
      setRefreshing(false);
    }
  };

  const toggleQuickAction = (key: QuickAddActionKey) => {
    const cur = config.quickAdd.actions;
    const exists = cur.includes(key);
    if (exists && cur.length <= 2) {
      setSnackMsg('Keep at least 2 quick actions');
      return;
    }
    const nextActions = exists ? cur.filter((a) => a !== key) : [...cur, key];
    persistConfig({
      ...config,
      quickAdd: { ...config.quickAdd, actions: nextActions },
    });
  };

  // Safe to Spend Preview Data
  const stsTheme = WIDGET_THEMES[config.safeToSpend.theme];
  const sts = snapshot.safeToSpend;
  const stsSample = sts.isSetupComplete
    ? sts
    : {
        isSetupComplete: true,
        pocketLabel: 'Lifestyle',
        leftToday: 420,
        dailyLimitToday: 600,
        spentToday: 180,
        remainingCycle: 8400,
        plannedTotal: 15000,
        spentCycle: 6600,
        daysRemaining: 14,
        elapsedDays: 16,
        totalDays: 30,
        overCycleAmount: 0,
        isOverToday: false,
        isOverCycle: false,
        updatedAt: Date.now(),
      };
  const stsSpentPct =
    stsSample.dailyLimitToday > 0
      ? Math.min(100, Math.round((stsSample.spentToday / stsSample.dailyLimitToday) * 100))
      : 0;
  const stsRemPct = Math.max(0, 100 - stsSpentPct);
  const stsIsOver = stsSample.isOverCycle || stsSample.isOverToday;
  const stsPalette = getSpendStatusPalette({
    spentToday: stsSample.spentToday,
    dailyLimitToday: stsSample.dailyLimitToday,
    isOverToday: stsSample.isOverToday,
    isOverCycle: stsSample.isOverCycle,
    spentCycle: stsSample.spentCycle,
    plannedTotal: stsSample.plannedTotal,
    elapsedDays: stsSample.elapsedDays,
    totalDays: stsSample.totalDays,
  });
  const stsUseFixed = config.safeToSpend.colorMode === 'fixed';
  const stsBg = stsUseFixed ? stsTheme.background : stsPalette.gradientStart;
  const stsBorder = stsUseFixed ? stsTheme.border : stsPalette.border;
  const stsTrack = stsUseFixed ? stsTheme.track : stsPalette.track;
  const stsAccent = stsUseFixed ? (stsIsOver ? stsTheme.danger : stsTheme.accent) : stsPalette.accent;
  const stsText = stsUseFixed ? stsTheme.textPrimary : stsPalette.textPrimary;
  const stsSub = stsUseFixed ? stsTheme.textMuted : stsPalette.textMuted;
  const stsCenterLabel = stsIsOver
    ? 'OVER'
    : config.safeToSpend.centerDisplay === 'amount'
      ? formatWidgetCompactCurrency(Math.max(0, stsSample.leftToday))
      : `${stsRemPct}%`;

  // Quick Add Preview Theme
  const qaTheme = WIDGET_THEMES[config.quickAdd.theme];

  // Savings Goal Preview Data
  const sgTheme = WIDGET_THEMES[config.savingsGoal.theme];
  const activeGoal =
    (config.savingsGoal.selectedGoalId
      ? snapshot.savingsGoals.find((g) => g.id === config.savingsGoal.selectedGoalId)
      : undefined) ?? snapshot.savingsGoals[0];
  const sgSample = activeGoal ?? {
    id: 0,
    name: 'Emergency Fund',
    icon: '🛡️',
    color: sgTheme.success,
    currentAmount: 68000,
    targetAmount: 100000,
    deadline: '',
    progressPct: 68,
  };
  const sgRemaining = Math.max(0, sgSample.targetAmount - sgSample.currentAmount);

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
        <Text style={[styles.title, { color: colors.gray[900] }]}>Home Screen Widgets</Text>
        <Pressable
          onPress={handleRefresh}
          disabled={refreshing}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.primary[600], borderColor: colors.primary[600], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <RefreshCw size={17} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.noteCard, { backgroundColor: colors.primary[50], borderColor: colors.primary[200], borderRadius: radius.lg }]}>
          <Smartphone size={18} color={colors.primary[600]} />
          <Text style={[styles.noteText, { color: colors.primary[800] }]}>
            {Platform.OS === 'android'
              ? 'Long-press your phone home screen → Widgets → Gastos to pin any widget below. Changes here update pinned widgets instantly in a native/dev build.'
              : 'Home screen widgets are configured for Android in this build. You can preview and customize them here.'}
          </Text>
        </View>

        {/* 1. SAFE TO SPEND TODAY */}
        <View style={[styles.sectionCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>1. Safe to Spend Today</Text>

          <View
            style={[
              styles.previewBox,
              {
                backgroundColor: stsBg,
                borderColor: stsBorder,
                borderWidth: 1.5,
                width: config.safeToSpend.size === 'compact' ? 140 : config.safeToSpend.size === 'wide' ? 200 : 165,
                height: config.safeToSpend.size === 'compact' ? 130 : 150,
                alignSelf: 'center',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
          >
            <View style={{ position: 'absolute', top: 8, right: 8 }}>
              <RefreshCw size={12} color={stsSub} />
            </View>
            <RingPreview
              size={config.safeToSpend.size === 'compact' ? 92 : 108}
              strokeWidth={10}
              progressPct={stsIsOver ? 100 : stsRemPct}
              trackColor={stsTrack}
              progressColor={stsAccent}
              label={stsCenterLabel}
              subLabel={stsIsOver ? 'LIMIT' : 'LEFT'}
              textColor={stsText}
              subTextColor={stsSub}
            />
          </View>

          <Text style={[styles.noteText, { color: colors.gray[500], textAlign: 'center', marginTop: 8 }]}>
            {stsUseFixed
              ? 'Using your selected fixed theme. Tap ↻ on widget to refresh.'
              : 'Color shifts green → amber → orange → red by spend & cycle pace.'}
          </Text>

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Layout Style</Text>
          <View style={styles.segmentRow}>
            {([
              { key: 'card', label: 'White Card + Stats' },
              { key: 'ring_only', label: 'Ring Graph Only' },
            ] as const).map((opt) => {
              const active = config.safeToSpend.layoutStyle === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => persistConfig({ ...config, safeToSpend: { ...config.safeToSpend, layoutStyle: opt.key } })}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? colors.primary[600] : colors.gray[100],
                      borderColor: active ? colors.primary[600] : colors.gray[200],
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontFamily: Typography.family.bold, color: active ? '#FFFFFF' : colors.gray[700] }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Visible Details</Text>
          {([
            { key: 'showRing', label: 'Show Mini Ring Graph' },
            { key: 'showStatusPill', label: 'Show Status Pill (Safe / Over Limit)' },
            { key: 'showDaysLeft', label: 'Show Days Left Pill' },
            { key: 'showProgressBar', label: 'Show Progress Bar' },
            { key: 'showRollover', label: 'Show Daily Rollover Note' },
            { key: 'showTodayLimit', label: "Show Today's Limit" },
            { key: 'showSpentToday', label: 'Show Spent Today' },
            { key: 'showPocketLeft', label: 'Show Pocket Left' },
            { key: 'showAllowedSpend', label: 'Show Allowed Spend' },
            { key: 'showTotalSpent', label: 'Show Total Spent' },
            { key: 'showCycleUsed', label: 'Show Cycle Used %' },
          ] as const).map((item) => (
            <View key={item.key} style={styles.toggleRow}>
              <Text style={[styles.toggleLabel, { color: colors.gray[800] }]}>{item.label}</Text>
              <Switch
                value={Boolean(config.safeToSpend[item.key])}
                onValueChange={(val) =>
                  persistConfig({
                    ...config,
                    safeToSpend: { ...config.safeToSpend, [item.key]: val },
                  })
                }
                trackColor={{ false: colors.gray[300], true: colors.primary[500] }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))}

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Color Mode</Text>
          <View style={styles.segmentRow}>
            {([
              { key: 'auto', label: 'Auto by spend' },
              { key: 'fixed', label: 'Fixed theme' },
            ] as const).map((opt) => {
              const active = config.safeToSpend.colorMode === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => persistConfig({ ...config, safeToSpend: { ...config.safeToSpend, colorMode: opt.key } })}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? colors.primary[600] : colors.gray[100],
                      borderColor: active ? colors.primary[600] : colors.gray[200],
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontFamily: Typography.family.bold, color: active ? '#FFFFFF' : colors.gray[700] }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Center Value</Text>
          <View style={styles.segmentRow}>
            {([
              { key: 'percent', label: '% Left' },
              { key: 'amount', label: '₹ Left' },
            ] as const).map((opt) => {
              const active = config.safeToSpend.centerDisplay === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => persistConfig({ ...config, safeToSpend: { ...config.safeToSpend, centerDisplay: opt.key } })}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? colors.primary[600] : colors.gray[100],
                      borderColor: active ? colors.primary[600] : colors.gray[200],
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontFamily: Typography.family.bold, color: active ? '#FFFFFF' : colors.gray[700] }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>
            {stsUseFixed ? 'Theme' : 'Theme (used in Fixed mode)'}
          </Text>
          <ThemePicker
            selected={config.safeToSpend.theme}
            onSelect={(theme) => persistConfig({ ...config, safeToSpend: { ...config.safeToSpend, theme } })}
          />

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Size Layout</Text>
          <SizePicker
            selected={config.safeToSpend.size}
            onSelect={(size) => persistConfig({ ...config, safeToSpend: { ...config.safeToSpend, size } })}
          />
        </View>

        {/* 2. QUICK ADD BAR */}
        <View style={[styles.sectionCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>2. Quick Add Bar</Text>

          <View
            style={[
              styles.qaPreviewBox,
              { backgroundColor: qaTheme.background, borderColor: qaTheme.border },
            ]}
          >
            {config.quickAdd.actions.map((key) => {
              const meta = QUICK_ADD_OPTIONS.find((o) => o.key === key)!;
              const Icon =
                key === 'expense'
                  ? ArrowDown
                  : key === 'income'
                    ? ArrowUp
                    : key === 'transfer'
                      ? ArrowLeftRight
                      : TrendingUp;
              return (
                <View
                  key={key}
                  style={[styles.qaBtn, { backgroundColor: qaTheme.surface, borderColor: qaTheme.border }]}
                >
                  <Icon size={17} color={meta.tint} />
                  <Text style={{ fontSize: config.quickAdd.size === 'compact' ? 9 : 10, fontFamily: Typography.family.bold, color: qaTheme.textPrimary, marginTop: 3 }} numberOfLines={1}>
                    {config.quickAdd.size === 'compact' ? meta.label.split(' ')[0] : meta.label}
                  </Text>
                </View>
              );
            })}
          </View>

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Theme</Text>
          <ThemePicker
            selected={config.quickAdd.theme}
            onSelect={(theme) => persistConfig({ ...config, quickAdd: { ...config.quickAdd, theme } })}
          />

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Size Layout</Text>
          <SizePicker
            selected={config.quickAdd.size}
            onSelect={(size) => persistConfig({ ...config, quickAdd: { ...config.quickAdd, size } })}
          />

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Buttons</Text>
          <View style={styles.chipRow}>
            {QUICK_ADD_OPTIONS.map((opt) => {
              const active = config.quickAdd.actions.includes(opt.key);
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => toggleQuickAction(opt.key)}
                  style={({ pressed }) => [
                    styles.actionToggleChip,
                    {
                      backgroundColor: active ? colors.primary[50] : colors.gray[50],
                      borderColor: active ? colors.primary[500] : colors.gray[200],
                      borderRadius: radius.full,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  {active && <Check size={12} color={colors.primary[600]} />}
                  <Text style={[styles.chipText, { color: active ? colors.primary[700] : colors.gray[600] }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 3. SAVINGS GOAL PROGRESS */}
        <View style={[styles.sectionCard, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>3. Savings Goal Progress</Text>

          <View
            style={[
              styles.previewBox,
              {
                backgroundColor: sgTheme.background,
                borderColor: sgTheme.border,
                width: config.savingsGoal.size === 'compact' ? '58%' : '100%',
                alignSelf: 'center',
                flexDirection: config.savingsGoal.size === 'compact' ? 'column' : 'row',
                alignItems: 'center',
              },
            ]}
          >
            {config.savingsGoal.size === 'compact' ? (
              <>
                <Text style={{ fontSize: 11, fontFamily: Typography.family.bold, color: sgTheme.textPrimary }} numberOfLines={1}>
                  {`${sgSample.icon} ${sgSample.name}`}
                </Text>
                <View style={{ marginVertical: 8 }}>
                  <RingPreview
                    size={58}
                    strokeWidth={6}
                    progressPct={sgSample.progressPct}
                    trackColor={sgTheme.track}
                    progressColor={sgSample.color || sgTheme.success}
                    label={`${Math.round(sgSample.progressPct)}%`}
                    textColor={sgTheme.textPrimary}
                    subTextColor={sgTheme.textMuted}
                  />
                </View>
                <Text style={{ fontSize: 14, fontFamily: Typography.family.bold, color: sgTheme.textPrimary }}>
                  {formatWidgetCompactCurrency(sgSample.currentAmount)}
                </Text>
                <Text style={{ fontSize: 11, color: sgTheme.textMuted }}>
                  {`of ${formatWidgetCompactCurrency(sgSample.targetAmount)}`}
                </Text>
              </>
            ) : (
              <>
                <View style={{ marginRight: 12 }}>
                  <RingPreview
                    size={config.savingsGoal.size === 'wide' ? 72 : 64}
                    strokeWidth={7}
                    progressPct={sgSample.progressPct}
                    trackColor={sgTheme.track}
                    progressColor={sgSample.color || sgTheme.success}
                    label={`${Math.round(sgSample.progressPct)}%`}
                    subLabel="DONE"
                    textColor={sgTheme.textPrimary}
                    subTextColor={sgTheme.textMuted}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontSize: 13, fontFamily: Typography.family.bold, color: sgTheme.textPrimary }} numberOfLines={1}>
                    {`${sgSample.icon} ${sgSample.name}`}
                  </Text>
                  <Text style={{ fontSize: 16, fontFamily: Typography.family.bold, color: sgTheme.textPrimary }}>
                    {`${formatWidgetCompactCurrency(sgSample.currentAmount)} saved`}
                  </Text>
                  <Text style={{ fontSize: 11, color: sgTheme.textMuted }} numberOfLines={1}>
                    {config.savingsGoal.showRemaining
                      ? `${formatWidgetCompactCurrency(sgRemaining)} left to ${formatWidgetCompactCurrency(sgSample.targetAmount)}`
                      : `Target ${formatWidgetCompactCurrency(sgSample.targetAmount)}`}
                  </Text>
                  <View style={[styles.barTrack, { backgroundColor: sgTheme.track }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, Math.round(sgSample.progressPct))}%`,
                          backgroundColor: sgSample.color || sgTheme.success,
                        },
                      ]}
                    />
                  </View>
                </View>
              </>
            )}
          </View>

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Theme</Text>
          <ThemePicker
            selected={config.savingsGoal.theme}
            onSelect={(theme) => persistConfig({ ...config, savingsGoal: { ...config.savingsGoal, theme } })}
          />

          <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Size Layout</Text>
          <SizePicker
            selected={config.savingsGoal.size}
            onSelect={(size) => persistConfig({ ...config, savingsGoal: { ...config.savingsGoal, size } })}
          />

          {snapshot.savingsGoals.length > 0 && (
            <>
              <Text style={[styles.controlLabel, { color: colors.gray[500] }]}>Goal to Display</Text>
              <View style={styles.chipRow}>
                <Pressable
                  onPress={() => persistConfig({ ...config, savingsGoal: { ...config.savingsGoal, selectedGoalId: null } })}
                  style={[
                    styles.actionToggleChip,
                    {
                      backgroundColor: config.savingsGoal.selectedGoalId === null ? colors.primary[50] : colors.gray[50],
                      borderColor: config.savingsGoal.selectedGoalId === null ? colors.primary[500] : colors.gray[200],
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: config.savingsGoal.selectedGoalId === null ? colors.primary[700] : colors.gray[600] }]}>
                    Auto (Nearest)
                  </Text>
                </Pressable>
                {snapshot.savingsGoals.map((g) => {
                  const active = config.savingsGoal.selectedGoalId === g.id;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => persistConfig({ ...config, savingsGoal: { ...config.savingsGoal, selectedGoalId: g.id } })}
                      style={[
                        styles.actionToggleChip,
                        {
                          backgroundColor: active ? colors.primary[50] : colors.gray[50],
                          borderColor: active ? colors.primary[500] : colors.gray[200],
                          borderRadius: radius.full,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? colors.primary[700] : colors.gray[600] }]} numberOfLines={1}>
                        {`${g.icon} ${g.name}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: colors.gray[800] }]}>Show Remaining Amount</Text>
            <Switch
              value={config.savingsGoal.showRemaining}
              onValueChange={(showRemaining) => persistConfig({ ...config, savingsGoal: { ...config.savingsGoal, showRemaining } })}
              trackColor={{ false: colors.gray[300], true: colors.primary[500] }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>
      </ScrollView>

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm + 4,
  },
  iconBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 16, paddingBottom: 40 },
  noteCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1 },
  noteText: { flex: 1, fontSize: 12, fontFamily: Typography.family.medium, lineHeight: 17 },
  sectionCard: { padding: 16, borderWidth: 1, gap: 12, ...Layout.shadows.sm },
  sectionTitle: { fontSize: 15, fontFamily: Typography.family.bold },
  previewBox: { padding: 16, borderRadius: 20, borderWidth: 1, minHeight: 112 },
  previewTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8 },
  previewPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  previewMetrics: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 4 },
  barTrack: { height: 6, borderRadius: 999, width: '100%', overflow: 'hidden', marginVertical: 3 },
  barFill: { height: '100%', borderRadius: 999 },
  ringCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  qaPreviewBox: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 20, borderWidth: 1 },
  qaBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1 },
  controlLabel: { fontSize: 11, fontFamily: Typography.family.bold, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1.5 },
  themeDot: { width: 14, height: 14, borderRadius: 8, borderWidth: 2 },
  chipText: { fontSize: 12, fontFamily: Typography.family.bold },
  segmented: { flexDirection: 'row', padding: 3, gap: 3 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  actionToggleChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  toggleLabel: { fontSize: 13, fontFamily: Typography.family.medium },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
