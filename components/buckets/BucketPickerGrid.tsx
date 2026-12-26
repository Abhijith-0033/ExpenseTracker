import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Check, Layers, SlidersHorizontal } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import {
  ASSIGNABLE_BUCKETS,
  BucketType,
  getBucketMeta,
} from '../../constants/bucketTypes';
import { ROUTES } from '../../constants/routes';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { BucketIcon } from './BucketIcon';

interface BucketPickerGridProps {
  selectedBucket: BucketType | null | undefined;
  onSelect: (bucket: BucketType | null) => void;
  allowInherit?: boolean;
  inheritFromBucket?: BucketType | null;
  hasActiveRule?: boolean;
  allowedBuckets?: BucketType[];
  onNavigateToRules?: () => void;
}

/**
 * Clean 2-column Bento grid for picking a category/subcategory Bucket Type,
 * filtered to the user's active Salary Rule buckets when provided.
 */
export const BucketPickerGrid: React.FC<BucketPickerGridProps> = ({
  selectedBucket,
  onSelect,
  allowInherit = false,
  inheritFromBucket = 'unassigned',
  hasActiveRule = true,
  allowedBuckets,
  onNavigateToRules,
}) => {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const parentMeta = getBucketMeta(inheritFromBucket);

  const visibleBuckets = React.useMemo(() => {
    if (!hasActiveRule) return [];
    if (allowedBuckets && allowedBuckets.length > 0) {
      const allowedSet = new Set(allowedBuckets);
      return ASSIGNABLE_BUCKETS.filter((b) => allowedSet.has(b.key));
    }
    return ASSIGNABLE_BUCKETS;
  }, [hasActiveRule, allowedBuckets]);

  if (!hasActiveRule) {
    return (
      <View
        style={[
          styles.emptyRuleCard,
          { backgroundColor: colors.warning.bg, borderColor: colors.warning[200], borderRadius: radius.md },
        ]}
      >
        <Text style={[styles.emptyRuleTitle, { color: colors.warning[800] }]}>
          Select Salary Rules First
        </Text>
        <Text style={[styles.emptyRuleDesc, { color: colors.warning[700] }]}>
          Choose a salary rule (such as 50/30/20 or Pay Yourself First) before mapping category rule buckets.
        </Text>
        <Pressable
          onPress={() => {
            if (onNavigateToRules) onNavigateToRules();
            else router.push(ROUTES.SALARY_RULES as any);
          }}
          style={({ pressed }) => [
            styles.emptyRuleBtn,
            { backgroundColor: colors.primary[600], borderRadius: radius.sm },
            pressed && styles.pressed,
          ]}
        >
          <SlidersHorizontal size={14} color="#FFFFFF" />
          <Text style={styles.emptyRuleBtnText}>Configure Salary Rules</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {allowInherit && (
        <Pressable
          onPress={() => onSelect(null)}
          style={({ pressed }) => [
            styles.inheritCard,
            {
              backgroundColor: selectedBucket == null ? `${parentMeta.color}14` : colors.gray[100],
              borderColor: selectedBucket == null ? parentMeta.color : colors.gray[200],
              borderRadius: radius.md,
            },
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.iconBox, { backgroundColor: `${parentMeta.color}20` }]}>
            <Layers size={16} color={parentMeta.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.tileTitle, { color: colors.gray[900] }]}>
              Same as parent ({parentMeta.label})
            </Text>
            <Text style={[styles.tileDesc, { color: colors.gray[500] }]} numberOfLines={1}>
              Automatically inherits parent category type
            </Text>
          </View>
          {selectedBucket == null && <Check size={16} color={parentMeta.color} />}
        </Pressable>
      )}

      <View style={styles.grid}>
        {visibleBuckets.map((bucket) => {
          const isSelected = selectedBucket === bucket.key;
          return (
            <Pressable
              key={bucket.key}
              onPress={() => onSelect(bucket.key)}
              style={({ pressed }) => [
                styles.tile,
                {
                  backgroundColor: isSelected ? `${bucket.color}15` : colors.gray[50],
                  borderColor: isSelected ? bucket.color : colors.gray[200],
                  borderRadius: radius.md,
                },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.tileHeader}>
                <View style={[styles.iconBox, { backgroundColor: `${bucket.color}22` }]}>
                  <BucketIcon bucket={bucket.key} size={15} color={bucket.color} />
                </View>
                {isSelected && <Check size={14} color={bucket.color} />}
              </View>
              <Text style={[styles.tileTitle, { color: colors.gray[900] }]} numberOfLines={1}>
                {bucket.label}
              </Text>
              <Text style={[styles.tileDesc, { color: colors.gray[500] }]} numberOfLines={2}>
                {bucket.description}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  inheritCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Layout.spacing.sm + 4,
    borderWidth: 1.5,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48.6%',
    padding: 10,
    borderWidth: 1.5,
    gap: 4,
  },
  tileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  iconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: {
    fontSize: 13,
    fontFamily: Typography.family.bold,
  },
  tileDesc: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    lineHeight: 14,
  },
  emptyRuleCard: {
    padding: 14,
    borderWidth: 1,
    gap: 8,
  },
  emptyRuleTitle: {
    fontSize: 13,
    fontFamily: Typography.family.bold,
  },
  emptyRuleDesc: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    lineHeight: 17,
  },
  emptyRuleBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 2,
  },
  emptyRuleBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Typography.family.bold,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.97 }],
  },
});
