import React from 'react';
import {
  Pressable,
  Text,
  ActivityIndicator,
  StyleSheet,
  View,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { getDesignTokens, Radius, Spacing, TouchTarget, TypeScale } from '../../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface DSButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const Button: React.FC<DSButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  accessibilityLabel,
  accessibilityHint,
  style,
  textStyle,
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);
  const isDisabled = disabled || loading;

  const palette = {
    primary: { bg: tokens.primary, fg: tokens.onPrimary, border: tokens.primary },
    secondary: { bg: tokens.secondarySoft, fg: tokens.onSecondarySoft, border: 'transparent' },
    outline: { bg: 'transparent', fg: tokens.primary, border: tokens.primary },
    ghost: { bg: 'transparent', fg: tokens.textPrimary, border: 'transparent' },
    destructive: { bg: tokens.danger, fg: tokens.onDanger, border: tokens.danger },
  }[variant];

  const minHeight = size === 'sm' ? TouchTarget.compact : size === 'lg' ? 56 : TouchTarget.min;
  const paddingHorizontal = size === 'sm' ? Spacing.md : size === 'lg' ? Spacing.lg : Spacing.base;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight,
          paddingHorizontal,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: variant === 'outline' ? 1.5 : 0,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        <View style={styles.content}>
          {leftIcon}
          <Text
            style={[
              TypeScale.bodyBold,
              { color: palette.fg, fontSize: size === 'sm' ? 13 : size === 'lg' ? 16 : 14 },
              textStyle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {rightIcon}
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
});
