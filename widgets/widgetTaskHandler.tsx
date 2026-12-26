'use no memo';
import React from 'react';
import { Platform } from 'react-native';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { SafeToSpendWidget } from './SafeToSpendWidget';
import { QuickAddBarWidget } from './QuickAddBarWidget';
import { SavingsGoalWidget } from './SavingsGoalWidget';
import {
  getCachedWidgetSnapshot,
  getHomeWidgetsConfig,
  saveCachedWidgetSnapshot,
  WidgetDataSnapshot,
} from './widgetConfig';

export const ANDROID_WIDGET_NAMES = {
  SAFE_TO_SPEND: 'SafeToSpendWidget',
  QUICK_ADD: 'QuickAddBarWidget',
  SAVINGS_GOAL: 'SavingsGoalWidget',
} as const;

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetInfo, widgetAction, clickAction, renderWidget } = props;

  if (widgetAction === 'WIDGET_DELETED') {
    return;
  }

  if (widgetAction === 'WIDGET_CLICK') {
    if (clickAction === 'REFRESH_WIDGET') {
      await syncAndRefreshHomeWidgets();
    }
    return;
  }

  try {
    const [config, snapshot] = await Promise.all([
      getHomeWidgetsConfig(),
      getCachedWidgetSnapshot(),
    ]);

    switch (widgetInfo.widgetName) {
      case ANDROID_WIDGET_NAMES.SAFE_TO_SPEND:
        renderWidget(
          <SafeToSpendWidget
            data={snapshot.safeToSpend}
            config={config.safeToSpend}
            width={widgetInfo.width}
            height={widgetInfo.height}
          />
        );
        break;

      case ANDROID_WIDGET_NAMES.QUICK_ADD:
        renderWidget(
          <QuickAddBarWidget
            config={config.quickAdd}
            width={widgetInfo.width}
            height={widgetInfo.height}
          />
        );
        break;

      case ANDROID_WIDGET_NAMES.SAVINGS_GOAL:
        renderWidget(
          <SavingsGoalWidget
            goals={snapshot.savingsGoals}
            config={config.savingsGoal}
            width={widgetInfo.width}
            height={widgetInfo.height}
          />
        );
        break;
    }
  } catch (e) {
    console.warn('widgetTaskHandler error:', e);
  }
}

/**
 * Recomputes live Safe-to-Spend & Savings Goals snapshot from SQLite,
 * saves it to AsyncStorage, and asks Android to redraw all pinned widgets.
 */
export async function syncAndRefreshHomeWidgets(): Promise<WidgetDataSnapshot | null> {
  try {
    const [{ getCurrentCycleSnapshot }, { getGoals }] = await Promise.all([
      import('../services/salary/salaryEngine'),
      import('../services/savingsGoals'),
    ]);

    const [salarySnap, goals] = await Promise.all([
      getCurrentCycleSnapshot().catch(() => null),
      getGoals().catch(() => []),
    ]);

    const now = Date.now();
    const da = salarySnap?.dailyAllowance;
    const snapshot: WidgetDataSnapshot = {
      safeToSpend:
        salarySnap?.profile?.is_setup_complete && da
          ? {
              isSetupComplete: true,
              pocketLabel: da.bucketLabels.length > 0 ? da.bucketLabels.join(' + ') : 'Lifestyle',
              leftToday: da.leftToday,
              dailyLimitToday: da.dailyLimitToday,
              spentToday: da.spentToday,
              remainingCycle: da.remainingCycle,
              plannedTotal: da.plannedTotal,
              spentCycle: da.spentCycle,
              daysRemaining: salarySnap.cycleRange.daysRemaining,
              elapsedDays: salarySnap.cycleRange.elapsedDays,
              totalDays: salarySnap.cycleRange.totalDays,
              overCycleAmount: da.overCycleAmount,
              isOverToday: da.isOverToday,
              isOverCycle: da.isOverCycle,
              updatedAt: now,
            }
          : {
              isSetupComplete: false,
              pocketLabel: 'Lifestyle',
              leftToday: 0,
              dailyLimitToday: 0,
              spentToday: 0,
              remainingCycle: 0,
              plannedTotal: 0,
              spentCycle: 0,
              daysRemaining: 0,
              elapsedDays: 0,
              totalDays: 0,
              overCycleAmount: 0,
              isOverToday: false,
              isOverCycle: false,
              updatedAt: now,
            },
      savingsGoals: goals.map((g) => ({
        id: g.id,
        name: g.name,
        icon: g.icon || '🎯',
        color: g.color || '#34D399',
        currentAmount: g.current_amount || 0,
        targetAmount: g.target_amount || 0,
        deadline: g.deadline || '',
        progressPct:
          g.target_amount > 0
            ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100))
            : 0,
      })),
      updatedAt: now,
    };

    await saveCachedWidgetSnapshot(snapshot);
    await pushWidgetUpdatesFromCache(snapshot);
    return snapshot;
  } catch (e) {
    console.warn('syncAndRefreshHomeWidgets:', e);
    return null;
  }
}

/**
 * Redraws all pinned Android home-screen widgets using the latest config + snapshot.
 * Safely no-ops on iOS, web, or Expo Go where the native module is absent.
 */
export async function pushWidgetUpdatesFromCache(snapshotOverride?: WidgetDataSnapshot): Promise<void> {
  if (Platform.OS !== 'android') return;

  try {
    const [{ requestWidgetUpdate }, config, snapshot] = await Promise.all([
      import('react-native-android-widget'),
      getHomeWidgetsConfig(),
      snapshotOverride ? Promise.resolve(snapshotOverride) : getCachedWidgetSnapshot(),
    ]);

    if (typeof requestWidgetUpdate !== 'function') return;

    await Promise.allSettled([
      requestWidgetUpdate({
        widgetName: ANDROID_WIDGET_NAMES.SAFE_TO_SPEND,
        renderWidget: (info) => (
          <SafeToSpendWidget
            data={snapshot.safeToSpend}
            config={config.safeToSpend}
            width={info.width}
            height={info.height}
          />
        ),
        widgetNotFound: () => {},
      }),
      requestWidgetUpdate({
        widgetName: ANDROID_WIDGET_NAMES.QUICK_ADD,
        renderWidget: (info) => (
          <QuickAddBarWidget
            config={config.quickAdd}
            width={info.width}
            height={info.height}
          />
        ),
        widgetNotFound: () => {},
      }),
      requestWidgetUpdate({
        widgetName: ANDROID_WIDGET_NAMES.SAVINGS_GOAL,
        renderWidget: (info) => (
          <SavingsGoalWidget
            goals={snapshot.savingsGoals}
            config={config.savingsGoal}
            width={info.width}
            height={info.height}
          />
        ),
        widgetNotFound: () => {},
      }),
    ]);
  } catch {
    // Gracefully ignored in Expo Go / environments without native widget module
  }
}
