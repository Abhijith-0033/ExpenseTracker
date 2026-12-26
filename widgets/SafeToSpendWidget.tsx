'use no memo';
import React from 'react';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import {
  formatWidgetCompactCurrency,
  getSpendStatusPalette,
  HomeWidgetsConfig,
  WIDGET_THEMES,
  WidgetSafeToSpendSnapshot,
} from './widgetConfig';
import { buildRefreshIconSvg, buildRingGaugeSvg } from './widgetSvg';

interface SafeToSpendWidgetProps {
  data: WidgetSafeToSpendSnapshot;
  config: HomeWidgetsConfig['safeToSpend'];
  width?: number;
  height?: number;
}

const LIGHT_STATUS_COLORS: Record<
  'safe' | 'caution' | 'warning' | 'danger',
  { amount: string; pillBg: string; pillText: string; track: string }
> = {
  safe: { amount: '#059669', pillBg: '#ECFDF5', pillText: '#047857', track: '#E2E8F0' },
  caution: { amount: '#D97706', pillBg: '#FFFBEB', pillText: '#B45309', track: '#E2E8F0' },
  warning: { amount: '#EA580C', pillBg: '#FFF7ED', pillText: '#C2410C', track: '#E2E8F0' },
  danger: { amount: '#DC2626', pillBg: '#FEF2F2', pillText: '#B91C1C', track: '#F1F5F9' },
};

export function SafeToSpendWidget({ data, config, width = 260, height = 130 }: SafeToSpendWidgetProps) {
  'use no memo';
  const theme = WIDGET_THEMES[config.theme] ?? WIDGET_THEMES.light;
  const isLightTheme = theme.id === 'light';

  if (!data.isSetupComplete) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'gastos://salary-hub/setup' }}
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: theme.background as any,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: theme.border as any,
          padding: 12,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <TextWidget
          text="SAFE TO SPEND"
          style={{ fontSize: 10, fontWeight: '700', color: theme.accent as any, letterSpacing: 0.6 }}
        />
        <TextWidget
          text="Tap to set up"
          style={{ fontSize: 12, color: theme.textMuted as any, marginTop: 4 }}
        />
      </FlexWidget>
    );
  }

  const spentPctToday =
    data.dailyLimitToday > 0
      ? Math.min(100, Math.round((data.spentToday / data.dailyLimitToday) * 100))
      : data.spentToday > 0
        ? 100
        : 0;
  const remainingPctToday = Math.max(0, 100 - spentPctToday);
  const cycleUsedPct =
    data.plannedTotal > 0
      ? Math.min(100, Math.round((data.spentCycle / data.plannedTotal) * 100))
      : data.spentCycle > 0
        ? 100
        : 0;
  const isOver = data.isOverCycle || data.isOverToday;

  const autoPalette = getSpendStatusPalette({
    spentToday: data.spentToday,
    dailyLimitToday: data.dailyLimitToday,
    isOverToday: data.isOverToday,
    isOverCycle: data.isOverCycle,
    spentCycle: data.spentCycle,
    plannedTotal: data.plannedTotal,
    elapsedDays: data.elapsedDays,
    totalDays: data.totalDays,
  });

  const useFixed = config.colorMode === 'fixed';
  const statusLight = LIGHT_STATUS_COLORS[autoPalette.tone];

  // Ring-only mode (compact graphical widget)
  if (config.layoutStyle === 'ring_only') {
    const bgColor = useFixed ? theme.background : isLightTheme ? '#FFFFFF' : autoPalette.gradientStart;
    const borderColor = useFixed ? theme.border : isLightTheme ? '#E2E8F0' : autoPalette.border;
    const trackColor = useFixed ? theme.track : isLightTheme ? statusLight.track : autoPalette.track;
    const progressColor = useFixed
      ? isOver
        ? theme.danger
        : theme.accent
      : isLightTheme
        ? statusLight.amount
        : autoPalette.accent;
    const textColor = useFixed ? theme.textPrimary : isLightTheme ? statusLight.amount : autoPalette.textPrimary;
    const subTextColor = useFixed ? theme.textMuted : isLightTheme ? '#64748B' : autoPalette.textMuted;

    const centerText = isOver
      ? 'OVER'
      : config.centerDisplay === 'amount'
        ? formatWidgetCompactCurrency(Math.max(0, data.leftToday))
        : `${remainingPctToday}%`;
    const centerSubText = isOver ? 'LIMIT' : 'LEFT';

    const minSide = Math.max(76, Math.min(width, height));
    const ringSize = Math.max(66, Math.min(138, minSide - 22));
    const strokeWidth = Math.max(7, Math.round(ringSize * 0.1));

    const ringSvg = buildRingGaugeSvg({
      size: ringSize,
      strokeWidth,
      progressPct: isOver ? 100 : remainingPctToday,
      trackColor,
      progressColor,
      centerText,
      centerSubText,
      textColor,
      subTextColor,
    });
    const refreshSvg = buildRefreshIconSvg(subTextColor, 14);

    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'gastos://salary-hub' }}
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: bgColor as any,
          borderRadius: 22,
          borderWidth: 1.5,
          borderColor: borderColor as any,
          padding: 8,
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'flex-end' }}>
          <FlexWidget clickAction="REFRESH_WIDGET" style={{ paddingHorizontal: 4, paddingVertical: 2 }}>
            <SvgWidget svg={refreshSvg} style={{ width: 13, height: 13 }} />
          </FlexWidget>
        </FlexWidget>
        <FlexWidget style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
          <SvgWidget svg={ringSvg} style={{ width: ringSize, height: ringSize }} />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Plain-white / theme Card layout mirroring dashboard Safe to Spend
  const bgColor = theme.background;
  const borderColor = theme.border;
  const mutedText = theme.textMuted;
  const primaryText = theme.textPrimary;
  const amountColor = useFixed
    ? isOver
      ? theme.danger
      : theme.accent
    : isLightTheme
      ? statusLight.amount
      : autoPalette.accent;
  const pillBg = useFixed
    ? theme.pillBg
    : isLightTheme
      ? statusLight.pillBg
      : autoPalette.pillBg;
  const pillText = useFixed
    ? theme.pillText
    : isLightTheme
      ? statusLight.pillText
      : autoPalette.accent;
  const trackColor = useFixed ? theme.track : isLightTheme ? statusLight.track : autoPalette.track;

  const baselineDailyLimit =
    data.totalDays > 0 ? Math.round(data.plannedTotal / data.totalDays) : 0;
  const dailyDelta = data.dailyLimitToday - baselineDailyLimit;

  const statItems: Array<{ key: string; label: string; value: string; color: string }> = [];
  if (config.showTodayLimit) {
    statItems.push({ key: 'today', label: 'Limit', value: formatWidgetCompactCurrency(data.dailyLimitToday), color: primaryText });
  }
  if (config.showSpentToday) {
    statItems.push({ key: 'spent', label: 'Spent', value: formatWidgetCompactCurrency(data.spentToday), color: primaryText });
  }
  if (config.showPocketLeft) {
    statItems.push({ key: 'left', label: 'Left', value: formatWidgetCompactCurrency(data.remainingCycle), color: primaryText });
  }
  if (config.showAllowedSpend) {
    statItems.push({ key: 'allowed', label: 'Allow', value: formatWidgetCompactCurrency(data.plannedTotal), color: primaryText });
  }
  if (config.showTotalSpent) {
    statItems.push({ key: 'total', label: 'Total', value: formatWidgetCompactCurrency(data.spentCycle), color: primaryText });
  }
  if (config.showCycleUsed) {
    statItems.push({ key: 'used', label: 'Used', value: `${cycleUsedPct}%`, color: amountColor });
  }

  const refreshSvg = buildRefreshIconSvg(mutedText, 13);
  const miniRingSvg = config.showRing
    ? buildRingGaugeSvg({
        size: 46,
        strokeWidth: 5,
        progressPct: isOver ? 100 : remainingPctToday,
        trackColor,
        progressColor: amountColor,
        centerText: isOver ? '!' : `${remainingPctToday}%`,
        centerSubText: '',
        textColor: amountColor,
        subTextColor: mutedText,
      })
    : '';

  const barPct = Math.max(0, Math.min(100, spentPctToday));

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'gastos://salary-hub' }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: bgColor as any,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: borderColor as any,
        padding: 12,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Header row */}
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <FlexWidget style={{ flex: 1 }}>
          <TextWidget
            text={`SAFE TO SPEND · ${data.pocketLabel.toUpperCase()}`}
            maxLines={1}
            style={{ fontSize: 9, fontWeight: '700', color: mutedText as any, letterSpacing: 0.4 }}
          />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          {config.showStatusPill && (
            <FlexWidget style={{ backgroundColor: pillBg as any, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, marginRight: 4 }}>
              <TextWidget text={autoPalette.label} style={{ fontSize: 8, fontWeight: '700', color: pillText as any }} />
            </FlexWidget>
          )}
          {config.showDaysLeft && (
            <FlexWidget style={{ backgroundColor: theme.surface as any, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, marginRight: 4 }}>
              <TextWidget text={`${data.daysRemaining}d`} style={{ fontSize: 8, fontWeight: '700', color: theme.textSecondary as any }} />
            </FlexWidget>
          )}
          <FlexWidget clickAction="REFRESH_WIDGET" style={{ paddingHorizontal: 2, paddingVertical: 1 }}>
            <SvgWidget svg={refreshSvg} style={{ width: 12, height: 12 }} />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* Main amount + optional ring */}
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget
            text={formatWidgetCompactCurrency(Math.max(0, data.leftToday))}
            maxLines={1}
            style={{ fontSize: 22, fontWeight: '700', color: amountColor as any }}
          />
          {config.showRollover && baselineDailyLimit > 0 && Math.abs(dailyDelta) >= 1 && (
            <TextWidget
              text={
                dailyDelta > 0
                  ? `↑ ${formatWidgetCompactCurrency(dailyDelta)}/d boost`
                  : `↓ ${formatWidgetCompactCurrency(Math.abs(dailyDelta))}/d adjusted`
              }
              maxLines={1}
              style={{ fontSize: 8.5, fontWeight: '600', color: pillText as any, marginTop: 1 }}
            />
          )}
        </FlexWidget>
        {config.showRing && (
          <SvgWidget svg={miniRingSvg} style={{ width: 46, height: 46 }} />
        )}
      </FlexWidget>

      {/* Optional progress bar */}
      {config.showProgressBar && (
        <FlexWidget
          style={{
            width: 'match_parent',
            height: 5,
            backgroundColor: trackColor as any,
            borderRadius: 999,
            flexDirection: 'row',
            marginTop: 6,
          }}
        >
          {barPct > 0 && (
            <FlexWidget
              style={{
                width: Math.max(4, Math.round(((width - 26) * barPct) / 100)),
                height: 5,
                backgroundColor: amountColor as any,
                borderRadius: 999,
              }}
            />
          )}
        </FlexWidget>
      )}

      {/* Single-row stats */}
      {statItems.length > 0 && (
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 6,
            paddingTop: 5,
            borderTopWidth: 1,
            borderTopColor: borderColor as any,
          }}
        >
          {statItems.map((item) => (
            <FlexWidget key={item.key} style={{ flex: 1, flexDirection: 'column', alignItems: 'center' }}>
              <TextWidget text={item.label} maxLines={1} style={{ fontSize: 8, color: mutedText as any }} />
              <TextWidget text={item.value} maxLines={1} style={{ fontSize: 9.5, fontWeight: '700', color: item.color as any }} />
            </FlexWidget>
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
