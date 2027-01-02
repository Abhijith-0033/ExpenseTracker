import React from 'react';
import { View, Text, StyleSheet, Pressable, ViewStyle, StyleProp } from 'react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Consistent empty state card with icon, explanation, and primary CTA button.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  style,
}) => {
  const { colors, typography, radius } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.white,
          borderColor: colors.gray[200],
          borderRadius: radius.xl,
        },
        style,
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: colors.primary[50] }]}>{icon}</View>
      <Text
        style={[
          styles.title,
          { color: colors.gray[900], fontSize: typography.size.lg },
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          styles.description,
          { color: colors.gray[500], fontSize: typography.size.sm },
        ]}
      >
        {description}
      </Text>
      {actionLabel && onAction && (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.primary[600], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Layout.spacing.xl,
    borderWidth: 1,
    ...Layout.shadows.sm,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Layout.spacing.md,
  },
  title: {
    fontFamily: Typography.family.bold,
    textAlign: 'center',
    marginBottom: Layout.spacing.xs,
  },
  description: {
    fontFamily: Typography.family.regular,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Layout.spacing.md,
  },
  button: {
    paddingHorizontal: Layout.spacing.lg,
    paddingVertical: Layout.spacing.sm + 4,
    marginTop: Layout.spacing.xs,
  },
  buttonText: {
    color: '#FFFFFF',
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.sm,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.97 }],
  },
});
