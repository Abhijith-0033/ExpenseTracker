import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { getDesignTokens, Radius, Spacing, TouchTarget, TypeScale } from '../../theme/tokens';

export interface DSInputProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  required?: boolean;
}

export const Input: React.FC<DSInputProps> = ({
  label,
  error,
  helperText,
  leftAdornment,
  rightAdornment,
  containerStyle,
  required = false,
  onFocus,
  onBlur,
  style,
  accessibilityLabel,
  ...rest
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? tokens.danger
    : focused
    ? tokens.focusRing
    : tokens.border;

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[TypeScale.label, styles.label, { color: tokens.textPrimary }]}>
        {label}
        {required ? <Text style={{ color: tokens.danger }}> *</Text> : null}
      </Text>

      <View
        style={[
          styles.fieldWrapper,
          {
            backgroundColor: tokens.surface,
            borderColor,
            borderWidth: focused || !!error ? 2 : 1,
          },
        ]}
      >
        {leftAdornment ? <View style={styles.adornment}>{leftAdornment}</View> : null}
        <TextInput
          {...rest}
          accessibilityLabel={accessibilityLabel || label}
          accessibilityHint={error || helperText}
          placeholderTextColor={tokens.textMuted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            TypeScale.bodyLg,
            styles.input,
            { color: tokens.textPrimary },
            style,
          ]}
        />
        {rightAdornment ? <View style={styles.adornment}>{rightAdornment}</View> : null}
      </View>

      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[TypeScale.caption, styles.feedback, { color: tokens.danger }]}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[TypeScale.caption, styles.feedback, { color: tokens.textMuted }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.base,
  },
  label: {
    marginBottom: Spacing.xs,
  },
  fieldWrapper: {
    minHeight: TouchTarget.min,
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
  },
  adornment: {
    marginHorizontal: Spacing.xs,
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.sm,
  },
  feedback: {
    marginTop: Spacing.xs,
  },
});
