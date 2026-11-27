import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Check, Layers } from 'lucide-react-native';
import {
  ASSIGNABLE_BUCKETS,
  BucketType,
  getBucketMeta,
} from '../../constants/bucketTypes';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { BucketIcon } from './BucketIcon';

interface BucketPickerGridProps {
  selectedBucket: BucketType | null | undefined;
  onSelect: (bucket: BucketType | null) => void;
  allowInherit?: boolean;
  inheritFromBucket?: BucketType | null;
}

/**
 * Clean 2-column Bento grid for picking a category/subcategory Bucket Type.
 */
export const BucketPickerGrid: React.FC<BucketPickerGridProps> = ({
  selectedBucket,
  onSelect,
  allowInherit = false,
  inheritFromBucket = 'unassigned',
}) => {
  const { colors, radius } = useTheme();
  const parentMeta = getBucketMeta(inheritFromBucket);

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
        {ASSIGNABLE_BUCKETS.map((bucket) => {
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
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.97 }],
  },
});
