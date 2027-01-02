import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { Elevation, getDesignTokens, Radius, Spacing } from '../../theme/tokens';

export type CardVariant = 'default' | 'elevated' | 'outlined' | 'tinted';

export interface DSCardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  padding?: keyof typeof Spacing;
  style?: StyleProp<ViewStyle>;
}

export const Card: React.FC<DSCardProps> = ({
  children,
  variant = 'default',
  padding = 'base',
  style,
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);

  const variantStyle: ViewStyle = {
    default: {
      backgroundColor: tokens.surface,
      borderWidth: 1,
      borderColor: tokens.border,
      ...Elevation.sm,
    },
    elevated: {
      backgroundColor: tokens.surfaceElevated,
      borderWidth: 0,
      ...Elevation.md,
    },
    outlined: {
      backgroundColor: tokens.surface,
      borderWidth: 1,
      borderColor: tokens.borderStrong,
    },
    tinted: {
      backgroundColor: tokens.surfaceAlt,
      borderWidth: 0,
    },
  }[variant];

  return (
    <View
      style={[
        styles.base,
        { padding: Spacing[padding] },
        variantStyle,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.lg,
  },
});
