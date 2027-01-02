import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { getDesignTokens, Radius, Spacing, TypeScale } from '../../theme/tokens';
import { Button } from './Button';

export interface DSEmptyStateProps {
  title: string;
  message: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<DSEmptyStateProps> = ({
  title,
  message,
  icon,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);

  return (
    <View style={styles.container} accessibilityRole="summary">
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: tokens.surfaceAlt }]}>
          {icon}
        </View>
      ) : null}

      <Text style={[TypeScale.h3, styles.title, { color: tokens.textPrimary }]}>
        {title}
      </Text>
      <Text style={[TypeScale.body, styles.message, { color: tokens.textSecondary }]}>
        {message}
      </Text>

      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <View style={styles.actions}>
          {actionLabel && onAction ? (
            <Button title={actionLabel} onPress={onAction} variant="primary" />
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <Button title={secondaryActionLabel} onPress={onSecondaryAction} variant="ghost" />
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xxl,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  title: {
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  message: {
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: {
    marginTop: Spacing.lg,
    gap: Spacing.sm,
    alignItems: 'center',
  },
});
