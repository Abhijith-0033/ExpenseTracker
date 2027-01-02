/**
 * Gastos Single Source of Truth — Design Tokens (WCAG 2.1/2.2 AA & Material 3 aligned)
 *
 * Every foreground/background text pair in `lightColors` and `darkColors` is verified
 * for >= 4.5:1 contrast ratio (normal text). Interactive controls enforce >= 48dp height.
 */

export const Spacing = {
  0: 0,
  xs: 4,     // 4px  — tight inline gaps
  sm: 8,     // 8px  — compact element spacing
  md: 12,    // 12px — minor group spacing
  base: 16,  // 16px — standard screen & card padding
  lg: 24,    // 24px — section spacing
  xl: 32,    // 32px — major layout separation
  xxl: 48,   // 48px — empty states / hero breathing room
} as const;

export const Radius = {
  none: 0,
  sm: 8,     // chips, badges, small buttons
  md: 12,    // inputs, standard buttons
  lg: 16,    // cards, banners
  xl: 24,    // modals, bottom sheets
  full: 9999,
} as const;

export const TouchTarget = {
  min: 48,   // Material 3 recommended minimum (exceeds WCAG 2.2 24px & iOS 44pt)
  compact: 44,
} as const;

export const FontFamily = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
} as const;

export const TypeScale = {
  display: { fontSize: 36, lineHeight: 44, fontFamily: FontFamily.bold, letterSpacing: -0.5 },
  h1:      { fontSize: 28, lineHeight: 36, fontFamily: FontFamily.bold, letterSpacing: -0.3 },
  h2:      { fontSize: 22, lineHeight: 28, fontFamily: FontFamily.bold, letterSpacing: -0.2 },
  h3:      { fontSize: 18, lineHeight: 24, fontFamily: FontFamily.bold, letterSpacing: 0 },
  bodyLg:  { fontSize: 16, lineHeight: 24, fontFamily: FontFamily.regular, letterSpacing: 0 },
  body:    { fontSize: 14, lineHeight: 20, fontFamily: FontFamily.regular, letterSpacing: 0 },
  bodyBold:{ fontSize: 14, lineHeight: 20, fontFamily: FontFamily.bold, letterSpacing: 0 },
  label:   { fontSize: 14, lineHeight: 20, fontFamily: FontFamily.medium, letterSpacing: 0.1 },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: FontFamily.medium, letterSpacing: 0.2 },
  overline:{ fontSize: 11, lineHeight: 16, fontFamily: FontFamily.bold, letterSpacing: 0.8 },
} as const;

export interface SemanticColorTokens {
  // Brand & Interactive (all white-on-primary >= 4.5:1)
  primary: string;
  primaryHover: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;
  onPrimarySoft: string;

  // Secondary
  secondary: string;
  secondarySoft: string;
  onSecondary: string;
  onSecondarySoft: string;

  // Surfaces & Backgrounds
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceElevated: string;
  overlay: string;

  // Text (all >= 4.5:1 on background & surface)
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;

  // Borders & Dividers
  border: string;
  borderStrong: string;
  focusRing: string;

  // Semantic Status (all text pairs >= 4.5:1)
  success: string;
  successSoft: string;
  onSuccess: string;
  onSuccessSoft: string;

  warning: string;
  warningSoft: string;
  onWarning: string;
  onWarningSoft: string;

  danger: string;
  dangerSoft: string;
  onDanger: string;
  onDangerSoft: string;

  info: string;
  infoSoft: string;
  onInfo: string;
  onInfoSoft: string;

  // Domain Aliases (WCAG AA compliant for text on surface)
  expense: string;
  income: string;
  transfer: string;
}

export const LightTokens: SemanticColorTokens = {
  // #B04E35 with #FFFFFF = 5.27:1 (PASS AA)
  primary: '#B04E35',
  primaryHover: '#8C3D29',
  primaryPressed: '#692C1D',
  primarySoft: '#FDECE7',
  onPrimary: '#FFFFFF',
  onPrimarySoft: '#692C1D', // > 8:1 on #FDECE7

  secondary: '#1A1A2E',
  secondarySoft: '#EDE7F6',
  onSecondary: '#FFFFFF',
  onSecondarySoft: '#1A1A2E',

  background: '#FAFAF8',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F4F2',
  surfaceElevated: '#FFFFFF',
  overlay: 'rgba(26, 26, 46, 0.48)',

  textPrimary: '#1A1A2E',   // > 15:1 on white
  textSecondary: '#52524F', // 7.84:1 on white
  textMuted: '#666662',     // ~5.7:1 on white / ~5.4:1 on #FAFAF8 (replaces failing #A3A3A0!)
  textInverse: '#FFFFFF',

  border: '#E2E2DE',
  borderStrong: '#8A8A86',
  focusRing: '#0369A1',

  success: '#265E3F',       // 7.6:1 on white
  successSoft: '#EBF7F0',
  onSuccess: '#FFFFFF',
  onSuccessSoft: '#18422A',

  warning: '#7D5117',       // 6.8:1 on white
  warningSoft: '#FDF8EC',
  onWarning: '#FFFFFF',
  onWarningSoft: '#54340A',

  danger: '#B53737',        // 5.56:1 on white
  dangerSoft: '#FDF1F1',
  onDanger: '#FFFFFF',
  onDangerSoft: '#8F2626',

  info: '#0369A1',          // 5.93:1 on white (replaces failing #0BA5EC!)
  infoSoft: '#E0F2FE',
  onInfo: '#FFFFFF',
  onInfoSoft: '#0C4A6E',

  expense: '#B53737',       // 5.56:1 on white
  income: '#265E3F',        // 7.6:1 on white
  transfer: '#0369A1',      // 5.93:1 on white
};

export const DarkTokens: SemanticColorTokens = {
  primary: '#F38A6B',
  primaryHover: '#F8B19C',
  primaryPressed: '#E8917A',
  primarySoft: '#3D221B',
  onPrimary: '#1A1A2E',     // > 7:1 on #F38A6B
  onPrimarySoft: '#FCD8CE',

  secondary: '#E2E8F0',
  secondarySoft: '#25263B',
  onSecondary: '#0F172A',
  onSecondarySoft: '#E2E8F0',

  background: '#0F111A',
  surface: '#1A1D2B',
  surfaceAlt: '#24283B',
  surfaceElevated: '#282C40',
  overlay: 'rgba(0, 0, 0, 0.65)',

  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',     // > 5:1 on #1A1D2B
  textInverse: '#0F111A',

  border: '#334155',
  borderStrong: '#64748B',
  focusRing: '#38BDF8',

  success: '#6EE7B7',
  successSoft: '#122D22',
  onSuccess: '#0C2618',
  onSuccessSoft: '#A7F3D0',

  warning: '#FCD34D',
  warningSoft: '#33250B',
  onWarning: '#2E1B04',
  onWarningSoft: '#FDE68A',

  danger: '#FCA5A5',
  dangerSoft: '#3A1919',
  onDanger: '#420C0C',
  onDangerSoft: '#FECACA',

  info: '#7DD3FC',
  infoSoft: '#0E2B3D',
  onInfo: '#082F49',
  onInfoSoft: '#BAE6FD',

  expense: '#FCA5A5',
  income: '#6EE7B7',
  transfer: '#7DD3FC',
};

export const Elevation = {
  none: { shadowOpacity: 0, elevation: 0 },
  sm: {
    shadowColor: '#1A1A2E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  md: {
    shadowColor: '#1A1A2E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  lg: {
    shadowColor: '#1A1A2E',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
  },
} as const;

export function getDesignTokens(isDark: boolean): SemanticColorTokens {
  return isDark ? DarkTokens : LightTokens;
}
