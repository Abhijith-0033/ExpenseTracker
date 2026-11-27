import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Info } from 'lucide-react-native';
import { TRACKING_DISCLAIMER } from '../../constants/disclaimers';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';

/**
 * Mandatory compliance disclaimer rendered cleanly on Investments & Salary Rules screens.
 */
export const DisclaimerFooter: React.FC = () => {
  const { colors, radius } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.gray[100],
          borderColor: colors.gray[200],
          borderRadius: radius.md,
        },
      ]}
    >
      <Info size={14} color={colors.gray[500]} style={styles.icon} />
      <Text style={[styles.text, { color: colors.gray[500] }]}>
        {TRACKING_DISCLAIMER}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm + 2,
    borderWidth: 1,
    marginTop: Layout.spacing.lg,
    marginBottom: Layout.spacing.sm,
  },
  icon: {
    marginTop: 2,
  },
  text: {
    flex: 1,
    fontSize: 11,
    fontFamily: Typography.family.regular,
    lineHeight: 16,
  },
});
