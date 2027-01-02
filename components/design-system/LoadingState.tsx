import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { getDesignTokens, Spacing, TypeScale } from '../../theme/tokens';

export interface DSLoadingStateProps {
  message?: string;
  inline?: boolean;
}

export const LoadingState: React.FC<DSLoadingStateProps> = ({
  message = 'Loading...',
  inline = false,
}) => {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityState={{ busy: true }}
      style={[
        inline ? styles.inline : styles.fullscreen,
        !inline && { backgroundColor: tokens.background },
      ]}
    >
      <ActivityIndicator size={inline ? 'small' : 'large'} color={tokens.primary} />
      {message ? (
        <Text style={[TypeScale.body, styles.text, { color: tokens.textSecondary }]}>
          {message}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  fullscreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.base,
    gap: Spacing.sm,
  },
  text: {
    textAlign: 'center',
  },
});
