import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown, Check, Sparkles } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useSubscription } from '../../hooks/useSubscription';

interface PremiumPreviewCardProps {
  title: string;
  subtitle: string;
  highlights: string[];
  previewSlot?: React.ReactNode;
}

/**
 * High-value interactive preview shown to free-tier users on Pro modules (no harsh wall).
 */
export const PremiumPreviewCard: React.FC<PremiumPreviewCardProps> = ({
  title,
  subtitle,
  highlights,
  previewSlot,
}) => {
  const { colors, radius, typography } = useTheme();
  const { hasUsedTrial, startFreeTrial, unlockPremiumPreview } = useSubscription();

  return (
    <View style={styles.wrapper}>
      {previewSlot && <View style={styles.previewSlot}>{previewSlot}</View>}

      <LinearGradient
        colors={['#141522', '#23263B']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroCard, { borderRadius: radius.xl }]}
      >
        <View style={styles.badgeRow}>
          <View style={styles.proPill}>
            <Crown size={13} color="#FCD34D" />
            <Text style={styles.proPillText}>GASTOS PRO</Text>
          </View>
          <Sparkles size={16} color="rgba(255,255,255,0.6)" />
        </View>

        <Text style={[styles.title, { fontSize: typography.size.xl }]}>{title}</Text>
        <Text style={[styles.subtitle, { fontSize: typography.size.sm }]}>{subtitle}</Text>

        <View style={styles.list}>
          {highlights.map((item) => (
            <View key={item} style={styles.bulletRow}>
              <View style={styles.checkCircle}>
                <Check size={12} color="#10B981" />
              </View>
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}
        </View>

        {!hasUsedTrial ? (
          <Pressable
            onPress={startFreeTrial}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.primary[600], borderRadius: radius.md },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryBtnText}>Start 14-Day Free Trial (Offline)</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={unlockPremiumPreview}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.primary[600], borderRadius: radius.md },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryBtnText}>Unlock Full Pro Access</Text>
          </Pressable>
        )}

        {!hasUsedTrial && (
          <Pressable
            onPress={unlockPremiumPreview}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryBtnText}>Already Pro? Activate Preview Now</Text>
          </Pressable>
        )}
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    gap: Layout.spacing.md,
  },
  previewSlot: {
    opacity: 0.94,
  },
  heroCard: {
    padding: Layout.spacing.lg,
    ...Layout.shadows.lg,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  proPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(252, 211, 77, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  proPillText: {
    color: '#FCD34D',
    fontSize: 11,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.6,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: Typography.family.bold,
    marginBottom: 6,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: Typography.family.regular,
    lineHeight: 20,
    marginBottom: Layout.spacing.md,
  },
  list: {
    gap: 8,
    marginBottom: Layout.spacing.lg,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulletText: {
    flex: 1,
    color: 'rgba(255,255,255,0.9)',
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
  },
  primaryBtn: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.md,
  },
  secondaryBtn: {
    marginTop: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.97 }],
  },
});
