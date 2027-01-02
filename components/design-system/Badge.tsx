import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { getDesignTokens, Radius, Spacing, TypeScale } from '../../theme/tokens';

export type BadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface DSBadgeProps {
  label: string;
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const Badge: React.FC<DSBadgeProps> = ({
  label,
  variant = 'neutral',
  icon,
  style,
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);

  const palette = {
    neutral: { bg: tokens.surfaceAlt, fg: tokens.textSecondary },
    primary: { bg: tokens.primarySoft, fg: tokens.onPrimarySoft },
    success: { bg: tokens.successSoft, fg: tokens.onSuccessSoft },
    warning: { bg: tokens.warningSoft, fg: tokens.onWarningSoft },
    danger: { bg: tokens.dangerSoft, fg: tokens.onDangerSoft },
    info: { bg: tokens.infoSoft, fg: tokens.onInfoSoft },
  }[variant];

  return (
    <View
      accessibilityRole="text"
      style={[
        styles.badge,
        { backgroundColor: palette.bg },
        style,
      ]}
    >
      {icon}
      <Text style={[TypeScale.caption, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
  },
});
