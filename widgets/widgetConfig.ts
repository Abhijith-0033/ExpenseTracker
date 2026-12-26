import AsyncStorage from '@react-native-async-storage/async-storage';

export type WidgetThemeId = 'obsidian' | 'midnight' | 'light' | 'emerald';
export type WidgetSizePreset = 'compact' | 'standard' | 'wide';

export interface WidgetThemePalette {
  id: WidgetThemeId;
  name: string;
  background: string;
  surface: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  track: string;
  success: string;
  warning: string;
  danger: string;
  pillBg: string;
  pillText: string;
}

export const WIDGET_THEMES: Record<WidgetThemeId, WidgetThemePalette> = {
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Dark',
    background: '#141522',
    surface: '#1F2235',
    border: '#2B2F47',
    textPrimary: '#FFFFFF',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    accent: '#38BDF8',
    accentSoft: '#1E3A5F',
    track: '#2D324D',
    success: '#4ADE80',
    warning: '#FBBF24',
    danger: '#F87171',
    pillBg: '#272B44',
    pillText: '#E2E8F0',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight Blue',
    background: '#0B1220',
    surface: '#131E33',
    border: '#1E3050',
    textPrimary: '#F8FAFC',
    textSecondary: '#BAE6FD',
    textMuted: '#7DD3FC',
    accent: '#60A5FA',
    accentSoft: '#172A4D',
    track: '#1E3152',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#FB7185',
    pillBg: '#1B2C4A',
    pillText: '#E0F2FE',
  },
  light: {
    id: 'light',
    name: 'Clean Light',
    background: '#FFFFFF',
    surface: '#F1F5F9',
    border: '#E2E8F0',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    accent: '#2563EB',
    accentSoft: '#DBEAFE',
    track: '#E2E8F0',
    success: '#16A34A',
    warning: '#D97706',
    danger: '#DC2626',
    pillBg: '#F1F5F9',
    pillText: '#334155',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Mint',
    background: '#062821',
    surface: '#0C3B31',
    border: '#155447',
    textPrimary: '#FFFFFF',
    textSecondary: '#A7F3D0',
    textMuted: '#6EE7B7',
    accent: '#34D399',
    accentSoft: '#0E4E40',
    track: '#145144',
    success: '#4ADE80',
    warning: '#FBBF24',
    danger: '#FCA5A5',
    pillBg: '#114A3E',
    pillText: '#D1FAE5',
  },
};

export const WIDGET_THEME_LIST: WidgetThemePalette[] = [
  WIDGET_THEMES.obsidian,
  WIDGET_THEMES.midnight,
  WIDGET_THEMES.light,
  WIDGET_THEMES.emerald,
];

export type QuickAddActionKey = 'expense' | 'income' | 'transfer' | 'salary_hub';

export type WidgetColorMode = 'auto' | 'fixed';
export type WidgetCenterDisplay = 'percent' | 'amount';
export type WidgetLayoutStyle = 'card' | 'ring_only';

export interface HomeWidgetsConfig {
  safeToSpend: {
    theme: WidgetThemeId;
    size: WidgetSizePreset;
    layoutStyle: WidgetLayoutStyle;
    colorMode: WidgetColorMode;
    centerDisplay: WidgetCenterDisplay;
    showDetails: boolean;
    showRing: boolean;
    showStatusPill: boolean;
    showDaysLeft: boolean;
    showProgressBar: boolean;
    showRollover: boolean;
    showTodayLimit: boolean;
    showSpentToday: boolean;
    showPocketLeft: boolean;
    showAllowedSpend: boolean;
    showTotalSpent: boolean;
    showCycleUsed: boolean;
  };
  quickAdd: {
    theme: WidgetThemeId;
    size: WidgetSizePreset;
    actions: QuickAddActionKey[];
  };
  savingsGoal: {
    theme: WidgetThemeId;
    size: WidgetSizePreset;
    selectedGoalId: number | null; // null = highest priority / nearest deadline active goal
    showRemaining: boolean;
  };
}

export const DEFAULT_HOME_WIDGETS_CONFIG: HomeWidgetsConfig = {
  safeToSpend: {
    theme: 'light',
    size: 'standard',
    layoutStyle: 'card',
    colorMode: 'auto',
    centerDisplay: 'percent',
    showDetails: true,
    showRing: true,
    showStatusPill: true,
    showDaysLeft: true,
    showProgressBar: true,
    showRollover: true,
    showTodayLimit: true,
    showSpentToday: true,
    showPocketLeft: true,
    showAllowedSpend: true,
    showTotalSpent: true,
    showCycleUsed: true,
  },
  quickAdd: {
    theme: 'obsidian',
    size: 'standard',
    actions: ['expense', 'income', 'transfer', 'salary_hub'],
  },
  savingsGoal: {
    theme: 'obsidian',
    size: 'standard',
    selectedGoalId: null,
    showRemaining: true,
  },
};

export interface WidgetSafeToSpendSnapshot {
  isSetupComplete: boolean;
  pocketLabel: string;
  leftToday: number;
  dailyLimitToday: number;
  spentToday: number;
  remainingCycle: number;
  plannedTotal: number;
  spentCycle: number;
  daysRemaining: number;
  elapsedDays: number;
  totalDays: number;
  overCycleAmount: number;
  isOverToday: boolean;
  isOverCycle: boolean;
  updatedAt: number;
}

export interface WidgetSavingsGoalItem {
  id: number;
  name: string;
  icon: string;
  color: string;
  currentAmount: number;
  targetAmount: number;
  deadline: string;
  progressPct: number;
}

export interface WidgetDataSnapshot {
  safeToSpend: WidgetSafeToSpendSnapshot;
  savingsGoals: WidgetSavingsGoalItem[];
  updatedAt: number;
}

export const DEFAULT_WIDGET_SNAPSHOT: WidgetDataSnapshot = {
  safeToSpend: {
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
    updatedAt: 0,
  },
  savingsGoals: [],
  updatedAt: 0,
};

const WIDGET_CONFIG_KEY = '@gastos_home_widgets_config_v1';
const WIDGET_SNAPSHOT_KEY = '@gastos_home_widgets_snapshot_v1';

export async function getHomeWidgetsConfig(): Promise<HomeWidgetsConfig> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_CONFIG_KEY);
    if (!raw) return DEFAULT_HOME_WIDGETS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<HomeWidgetsConfig>;
    return {
      safeToSpend: {
        ...DEFAULT_HOME_WIDGETS_CONFIG.safeToSpend,
        ...(parsed.safeToSpend ?? {}),
      },
      quickAdd: {
        ...DEFAULT_HOME_WIDGETS_CONFIG.quickAdd,
        ...(parsed.quickAdd ?? {}),
        actions:
          Array.isArray(parsed.quickAdd?.actions) && parsed.quickAdd.actions.length > 0
            ? parsed.quickAdd.actions
            : DEFAULT_HOME_WIDGETS_CONFIG.quickAdd.actions,
      },
      savingsGoal: {
        ...DEFAULT_HOME_WIDGETS_CONFIG.savingsGoal,
        ...(parsed.savingsGoal ?? {}),
      },
    };
  } catch {
    return DEFAULT_HOME_WIDGETS_CONFIG;
  }
}

export async function saveHomeWidgetsConfig(config: HomeWidgetsConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(WIDGET_CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.warn('saveHomeWidgetsConfig:', e);
  }
}

export async function getCachedWidgetSnapshot(): Promise<WidgetDataSnapshot> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_SNAPSHOT_KEY);
    if (!raw) return DEFAULT_WIDGET_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<WidgetDataSnapshot>;
    return {
      safeToSpend: {
        ...DEFAULT_WIDGET_SNAPSHOT.safeToSpend,
        ...(parsed.safeToSpend ?? {}),
      },
      savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
      updatedAt: parsed.updatedAt ?? 0,
    };
  } catch {
    return DEFAULT_WIDGET_SNAPSHOT;
  }
}

export async function saveCachedWidgetSnapshot(snapshot: WidgetDataSnapshot): Promise<void> {
  try {
    await AsyncStorage.setItem(WIDGET_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch (e) {
    console.warn('saveCachedWidgetSnapshot:', e);
  }
}

export function formatWidgetCurrency(amount: number): string {
  const rounded = Math.round(amount || 0);
  const abs = Math.abs(rounded);
  const formatted = abs.toLocaleString('en-IN');
  return `${rounded < 0 ? '-' : ''}₹${formatted}`;
}

export function formatWidgetCompactCurrency(amount: number): string {
  const abs = Math.abs(amount || 0);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 10000) return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

export type SpendTone = 'safe' | 'caution' | 'warning' | 'danger';

export interface SpendStatusPalette {
  tone: SpendTone;
  label: string;
  drivenBy: 'today' | 'pace' | 'over';
  gradientStart: string;
  gradientEnd: string;
  border: string;
  accent: string;
  track: string;
  pillBg: string;
  textPrimary: string;
  textMuted: string;
}

/**
 * Dynamic color palette driven by BOTH today's spend % AND overall cycle pace.
 * If spending in the cycle is running noticeably ahead of calendar days elapsed,
 * the status escalates so you get an early warning before running out of pocket money.
 * Uses solid hex colors so both React Native LinearGradient and Android SVG widgets render consistently.
 */
export function getSpendStatusPalette(params: {
  spentToday: number;
  dailyLimitToday: number;
  isOverToday: boolean;
  isOverCycle: boolean;
  spentCycle?: number;
  plannedTotal?: number;
  elapsedDays?: number;
  totalDays?: number;
}): SpendStatusPalette {
  const {
    spentToday,
    dailyLimitToday,
    isOverToday,
    isOverCycle,
    spentCycle = 0,
    plannedTotal = 0,
    elapsedDays = 0,
    totalDays = 0,
  } = params;

  const todayPct =
    dailyLimitToday > 0
      ? Math.round((spentToday / dailyLimitToday) * 100)
      : spentToday > 0
        ? 100
        : 0;

  let paceSeverity: SpendTone = 'safe';
  if (plannedTotal > 0 && totalDays > 0 && elapsedDays > 1) {
    const cycleSpentPct = (spentCycle / plannedTotal) * 100;
    const cycleElapsedPct = (elapsedDays / totalDays) * 100;
    const paceDiff = cycleSpentPct - cycleElapsedPct;
    if (paceDiff >= 25) paceSeverity = 'warning';
    else if (paceDiff >= 15) paceSeverity = 'caution';
  }

  let todaySeverity: SpendTone = 'safe';
  if (todayPct >= 100) todaySeverity = 'danger';
  else if (todayPct >= 80) todaySeverity = 'warning';
  else if (todayPct >= 50) todaySeverity = 'caution';

  const severityRank: Record<SpendTone, number> = {
    safe: 0,
    caution: 1,
    warning: 2,
    danger: 3,
  };

  if (isOverCycle || isOverToday || todaySeverity === 'danger') {
    return {
      tone: 'danger',
      label: 'OVER LIMIT',
      drivenBy: 'over',
      gradientStart: '#7F1D1D',
      gradientEnd: '#B91C1C',
      border: '#F87171',
      accent: '#FCA5A5',
      track: '#5F1515',
      pillBg: '#991B1B',
      textPrimary: '#FFFFFF',
      textMuted: '#FECACA',
    };
  }

  const paceWorse = severityRank[paceSeverity] > severityRank[todaySeverity];
  const effectiveTone = paceWorse ? paceSeverity : todaySeverity;

  if (effectiveTone === 'warning') {
    return {
      tone: 'warning',
      label: paceWorse ? 'FAST PACE' : 'HIGH SPEND',
      drivenBy: paceWorse ? 'pace' : 'today',
      gradientStart: '#7C2D12',
      gradientEnd: '#C2410C',
      border: '#FB923C',
      accent: '#FDBA74',
      track: '#61230E',
      pillBg: '#9A3412',
      textPrimary: '#FFFFFF',
      textMuted: '#FED7AA',
    };
  }

  if (effectiveTone === 'caution') {
    return {
      tone: 'caution',
      label: paceWorse ? 'AHEAD PACE' : 'MODERATE',
      drivenBy: paceWorse ? 'pace' : 'today',
      gradientStart: '#78350F',
      gradientEnd: '#B45309',
      border: '#F59E0B',
      accent: '#FCD34D',
      track: '#5C280C',
      pillBg: '#92400E',
      textPrimary: '#FFFFFF',
      textMuted: '#FDE68A',
    };
  }

  return {
    tone: 'safe',
    label: 'SAFE',
    drivenBy: 'today',
    gradientStart: '#064E3B',
    gradientEnd: '#047857',
    border: '#10B981',
    accent: '#34D399',
    track: '#065F46',
    pillBg: '#065F46',
    textPrimary: '#FFFFFF',
    textMuted: '#A7F3D0',
  };
}
