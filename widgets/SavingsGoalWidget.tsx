'use no memo';
import React from 'react';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import {
  formatWidgetCompactCurrency,
  HomeWidgetsConfig,
  WIDGET_THEMES,
  WidgetSavingsGoalItem,
} from './widgetConfig';
import { buildProgressBarSvg, buildRingGaugeSvg } from './widgetSvg';

interface SavingsGoalWidgetProps {
  goals: WidgetSavingsGoalItem[];
  config: HomeWidgetsConfig['savingsGoal'];
  width?: number;
  height?: number;
}

export function SavingsGoalWidget({ goals, config, width = 260 }: SavingsGoalWidgetProps) {
  'use no memo';
  const theme = WIDGET_THEMES[config.theme] ?? WIDGET_THEMES.obsidian;
  const isCompact = config.size === 'compact' || width < 185;
  const isWide = config.size === 'wide' || width >= 290;

  const primaryGoal =
    (config.selectedGoalId ? goals.find((g) => g.id === config.selectedGoalId) : undefined) ??
    goals[0];

  if (!primaryGoal) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'gastos://savings-goals' }}
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: theme.background as any,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: theme.border as any,
          padding: 14,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'flex-start',
        }}
      >
        <TextWidget
          text="SAVINGS GOALS"
          style={{ fontSize: 10, fontWeight: '700', color: theme.success as any, letterSpacing: 0.6 }}
        />
        <TextWidget
          text="No active goal yet"
          style={{ fontSize: 16, fontWeight: '700', color: theme.textPrimary as any, marginTop: 4 }}
        />
        <TextWidget
          text="Tap to create a savings goal →"
          style={{ fontSize: 11, color: theme.textMuted as any, marginTop: 4 }}
        />
      </FlexWidget>
    );
  }

  const pct = Math.max(0, Math.min(100, Math.round(primaryGoal.progressPct)));
  const remaining = Math.max(0, primaryGoal.targetAmount - primaryGoal.currentAmount);
  const ringColor = primaryGoal.color || theme.success;

  const ringSize = isCompact ? 56 : isWide ? 72 : 64;
  const ringSvg = buildRingGaugeSvg({
    size: ringSize,
    strokeWidth: isCompact ? 6 : 7,
    progressPct: pct,
    trackColor: theme.track,
    progressColor: ringColor,
    centerText: `${pct}%`,
    centerSubText: isCompact ? undefined : 'DONE',
    textColor: theme.textPrimary,
    subTextColor: theme.textMuted,
  });

  // Compact 2×2 graphical view
  if (isCompact) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'gastos://savings-goals' }}
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: theme.background as any,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: theme.border as any,
          padding: 12,
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <TextWidget
          text={`${primaryGoal.icon || '🎯'} ${primaryGoal.name}`}
          maxLines={1}
          style={{ fontSize: 10, fontWeight: '700', color: theme.textPrimary as any }}
        />

        <SvgWidget svg={ringSvg} style={{ width: ringSize, height: ringSize }} />

        <FlexWidget style={{ flexDirection: 'column', alignItems: 'center' }}>
          <TextWidget
            text={formatWidgetCompactCurrency(primaryGoal.currentAmount)}
            style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary as any }}
          />
          <TextWidget
            text={`of ${formatWidgetCompactCurrency(primaryGoal.targetAmount)}`}
            style={{ fontSize: 9, color: theme.textMuted as any }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Secondary goals shown on wide layout
  const extraGoals = isWide ? goals.filter((g) => g.id !== primaryGoal.id).slice(0, 2) : [];
  const barSvg = buildProgressBarSvg({
    width: isWide ? 165 : 135,
    height: 6,
    progressPct: pct,
    trackColor: theme.track,
    fillColor: ringColor,
  });

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'gastos://savings-goals' }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: theme.background as any,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: theme.border as any,
        padding: 13,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {/* Left: goal ring */}
      <FlexWidget style={{ alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <SvgWidget svg={ringSvg} style={{ width: ringSize, height: ringSize }} />
      </FlexWidget>

      {/* Right: compact details + mini bars */}
      <FlexWidget
        style={{
          flex: 1,
          height: 'match_parent',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent' }}>
          <TextWidget
            text={`${primaryGoal.icon || '🎯'} ${primaryGoal.name}`}
            maxLines={1}
            style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary as any }}
          />
          {goals.length > 1 && (
            <FlexWidget
              style={{
                backgroundColor: theme.pillBg as any,
                borderRadius: 99,
                paddingHorizontal: 6,
                paddingVertical: 2,
                marginLeft: 4,
              }}
            >
              <TextWidget
                text={`${goals.length} goals`}
                style={{ fontSize: 8, fontWeight: '700', color: theme.pillText as any }}
              />
            </FlexWidget>
          )}
        </FlexWidget>

        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={`${formatWidgetCompactCurrency(primaryGoal.currentAmount)} saved`}
            maxLines={1}
            style={{ fontSize: 15, fontWeight: '700', color: theme.textPrimary as any }}
          />
          <TextWidget
            text={
              config.showRemaining
                ? `${formatWidgetCompactCurrency(remaining)} left to ${formatWidgetCompactCurrency(primaryGoal.targetAmount)}`
                : `Target ${formatWidgetCompactCurrency(primaryGoal.targetAmount)}`
            }
            maxLines={1}
            style={{ fontSize: 10, color: theme.textMuted as any }}
          />
        </FlexWidget>

        <SvgWidget svg={barSvg} style={{ width: isWide ? 165 : 135, height: 6 }} />

        {extraGoals.length > 0 && (
          <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
            {extraGoals.map((g) => (
              <TextWidget
                key={g.id}
                text={`${g.icon || '•'} ${g.name.slice(0, 8)} ${Math.round(g.progressPct)}%`}
                maxLines={1}
                style={{ fontSize: 9, fontWeight: '600', color: theme.textSecondary as any }}
              />
            ))}
          </FlexWidget>
        )}
      </FlexWidget>
    </FlexWidget>
  );
}
