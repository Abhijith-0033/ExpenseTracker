import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, StyleSheet, ScrollView } from 'react-native';
import { X } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { BucketType } from '../../constants/bucketTypes';
import { ROUTES } from '../../constants/routes';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { ActiveRuleBucketsContext, getActiveRuleBucketsContext } from '../../services/salary/salaryEngine';
import { BucketPickerGrid } from './BucketPickerGrid';

interface BucketOverrideSheetProps {
  visible: boolean;
  inheritedBucket: BucketType;
  selectedOverride: BucketType | null;
  onSelect: (overrideBucket: BucketType | null) => void;
  onClose: () => void;
}

/**
 * Compact modal bottom sheet allowing a one-off bucket override on a single transaction,
 * restricted to active Salary Rule buckets.
 */
export const BucketOverrideSheet: React.FC<BucketOverrideSheetProps> = ({
  visible,
  inheritedBucket,
  selectedOverride,
  onSelect,
  onClose,
}) => {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const [ruleCtx, setRuleCtx] = useState<ActiveRuleBucketsContext>({
    hasActiveRule: true,
    ruleSetId: null,
    ruleSetName: null,
    allowedBuckets: [],
  });

  useEffect(() => {
    if (!visible) return;
    getActiveRuleBucketsContext().then(setRuleCtx).catch(() => {});
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.white, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }]}
          onPress={() => {}}
        >
          <View style={[styles.handle, { backgroundColor: colors.gray[300] }]} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.gray[900] }]}>Allocation Bucket Override</Text>
              <Text style={[styles.subtitle, { color: colors.gray[500] }]}>
                Optional for this transaction only (defaults to category type)
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: colors.gray[100] },
                pressed && styles.pressed,
              ]}
            >
              <X size={18} color={colors.gray[700]} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
            <BucketPickerGrid
              selectedBucket={selectedOverride}
              allowInherit={true}
              inheritFromBucket={inheritedBucket}
              hasActiveRule={ruleCtx.hasActiveRule}
              allowedBuckets={ruleCtx.allowedBuckets}
              onNavigateToRules={() => {
                onClose();
                router.push(ROUTES.SALARY_RULES as any);
              }}
              onSelect={(picked) => {
                if (picked === null || picked === inheritedBucket) {
                  onSelect(null);
                } else {
                  onSelect(picked);
                }
                onClose();
              }}
            />
            <View style={{ height: 20 }} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    paddingHorizontal: Layout.spacing.lg,
    paddingTop: 12,
    paddingBottom: 24,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: Layout.spacing.md,
  },
  title: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
  },
  subtitle: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.regular,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
});
