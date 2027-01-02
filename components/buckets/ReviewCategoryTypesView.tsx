import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ScrollView } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Check, Sparkles, SlidersHorizontal, AlertCircle } from 'lucide-react-native';
import {
  ASSIGNABLE_BUCKETS,
  BucketType,
  getBucketMeta,
} from '../../constants/bucketTypes';
import { ROUTES } from '../../constants/routes';
import { Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  CategoryBucketRow,
  getCategoryBucketRows,
  setCategoryBucketType,
} from '../../services/bucketQueries';
import {
  confirmAllBucketSuggestions,
  getSuggestedCategoryIds,
} from '../../services/bucketAutoSuggest';
import {
  ActiveRuleBucketsContext,
  getActiveRuleBucketsContext,
} from '../../services/salary/salaryEngine';
import { BucketIcon } from './BucketIcon';
import { SkeletonBox } from '../shared/SkeletonBox';
import { EmptyState } from '../shared/EmptyState';
import { Snackbar } from '../Snackbar';

interface ReviewCategoryTypesViewProps {
  onConfirmComplete?: () => void;
  onStatusChange?: () => void;
}

type FilterMode = 'needs_review' | 'all';

/**
 * Shared Category-to-Salary-Rule mapping view.
 * Enforces selecting an active Salary Rule first and filters choices strictly to
 * the buckets configured in that active rule set.
 */
export const ReviewCategoryTypesView: React.FC<ReviewCategoryTypesViewProps> = ({
  onConfirmComplete,
  onStatusChange,
}) => {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [rows, setRows] = useState<CategoryBucketRow[]>([]);
  const [suggestedIds, setSuggestedIds] = useState<number[]>([]);
  const [ruleCtx, setRuleCtx] = useState<ActiveRuleBucketsContext>({
    hasActiveRule: false,
    ruleSetId: null,
    ruleSetName: null,
    allowedBuckets: [],
  });
  const [filterMode, setFilterMode] = useState<FilterMode>('needs_review');
  const [loading, setLoading] = useState(true);
  const [savingAll, setSavingAll] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [allRows, sugIds, ctx] = await Promise.all([
        getCategoryBucketRows(),
        getSuggestedCategoryIds(),
        getActiveRuleBucketsContext(),
      ]);
      setRows(allRows);
      setSuggestedIds(sugIds);
      setRuleCtx(ctx);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const allowedBucketMetas = useMemo(() => {
    if (!ruleCtx.hasActiveRule) return [];
    const allowedSet = new Set(ruleCtx.allowedBuckets);
    return ASSIGNABLE_BUCKETS.filter((b) => allowedSet.has(b.key));
  }, [ruleCtx]);

  const allowedSet = useMemo(() => new Set(ruleCtx.allowedBuckets), [ruleCtx.allowedBuckets]);

  const needsReviewRows = useMemo(() => {
    const sugSet = new Set(suggestedIds);
    return rows
      .filter((r) => {
        const isUnmapped = !r.bucket_type || r.bucket_type === 'unassigned';
        const isOutOfRule = ruleCtx.hasActiveRule && r.bucket_type && !allowedSet.has(r.bucket_type);
        return sugSet.has(r.id) || isUnmapped || isOutOfRule;
      })
      .sort((a, b) => {
        const aSug = sugSet.has(a.id) ? 0 : 1;
        const bSug = sugSet.has(b.id) ? 0 : 1;
        if (aSug !== bSug) return aSug - bSug;
        return a.name.localeCompare(b.name);
      });
  }, [rows, suggestedIds, ruleCtx.hasActiveRule, allowedSet]);

  const displayedRows = useMemo(() => {
    if (filterMode === 'all') {
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    }
    return needsReviewRows;
  }, [filterMode, rows, needsReviewRows]);

  const handleAssign = useCallback(
    async (categoryId: number, bucket: BucketType) => {
      await setCategoryBucketType(categoryId, bucket);
      setRows((prev) =>
        prev.map((r) => (r.id === categoryId ? { ...r, bucket_type: bucket } : r))
      );
      await refreshData();
      onStatusChange?.();
    },
    [refreshData, onStatusChange]
  );

  const handleConfirmAll = useCallback(async () => {
    try {
      setSavingAll(true);
      await confirmAllBucketSuggestions();
      setSuggestedIds([]);
      await refreshData();
      onStatusChange?.();
      setSnackMsg('Category types confirmed');
      if (onConfirmComplete) {
        setTimeout(onConfirmComplete, 450);
      }
    } finally {
      setSavingAll(false);
    }
  }, [refreshData, onStatusChange, onConfirmComplete]);

  if (loading) {
    return (
      <View style={styles.skeletonWrap}>
        <SkeletonBox height={110} />
        <SkeletonBox height={110} />
        <SkeletonBox height={110} />
      </View>
    );
  }

  if (!ruleCtx.hasActiveRule) {
    return (
      <View style={styles.emptyRuleWrap}>
        <EmptyState
          icon={<SlidersHorizontal size={28} color={colors.primary[600]} />}
          title="Select a Salary Rule First"
          description="Before mapping categories, configure your Salary Rule (e.g. 50/30/20 or Pay Yourself First) in Salary Hub so we know which rule buckets to show."
          actionLabel="Choose Salary Rules"
          onAction={() => router.push(ROUTES.SALARY_RULES as any)}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Active Rule Summary Banner */}
      <View
        style={[
          styles.ruleBanner,
          { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.ruleBannerTitle, { color: colors.gray[900] }]}>
            Active Rule: {ruleCtx.ruleSetName}
          </Text>
          <Text style={[styles.ruleBannerSub, { color: colors.gray[500] }]} numberOfLines={2}>
            Available buckets: {allowedBucketMetas.map((b) => b.label).join(' · ')}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push(ROUTES.SALARY_RULES as any)}
          style={({ pressed }) => [
            styles.changeRuleBtn,
            { backgroundColor: colors.primary[50], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <SlidersHorizontal size={13} color={colors.primary[600]} />
          <Text style={[styles.changeRuleText, { color: colors.primary[700] }]}>Edit Rules</Text>
        </Pressable>
      </View>

      {/* Filter Bar */}
      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setFilterMode('needs_review')}
          style={({ pressed }) => [
            styles.filterChip,
            {
              backgroundColor: filterMode === 'needs_review' ? colors.primary[600] : colors.white,
              borderColor: filterMode === 'needs_review' ? colors.primary[600] : colors.gray[200],
              borderRadius: radius.full,
            },
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              { color: filterMode === 'needs_review' ? '#FFFFFF' : colors.gray[700] },
            ]}
          >
            Needs Mapping ({needsReviewRows.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setFilterMode('all')}
          style={({ pressed }) => [
            styles.filterChip,
            {
              backgroundColor: filterMode === 'all' ? colors.primary[600] : colors.white,
              borderColor: filterMode === 'all' ? colors.primary[600] : colors.gray[200],
              borderRadius: radius.full,
            },
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              { color: filterMode === 'all' ? '#FFFFFF' : colors.gray[700] },
            ]}
          >
            All Categories ({rows.length})
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={displayedRows}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={true}
        ListEmptyComponent={
          <EmptyState
            icon={<Check size={28} color={colors.success[600]} />}
            title="All Categories Mapped"
            description="Every category is mapped cleanly to your active Salary Rule buckets."
            actionLabel="View All Categories"
            onAction={() => setFilterMode('all')}
          />
        }
        renderItem={({ item }) => {
          const isSuggested = suggestedIds.includes(item.id);
          const activeMeta = getBucketMeta(item.bucket_type);
          const isOutOfRule =
            Boolean(item.bucket_type && item.bucket_type !== 'unassigned' && !allowedSet.has(item.bucket_type));

          return (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.white,
                  borderColor: isOutOfRule ? colors.warning[300] : colors.gray[200],
                  borderRadius: radius.lg,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.catName, { color: colors.gray[900] }]}>{item.name}</Text>
                <View style={styles.badgesRow}>
                  {isSuggested && (
                    <View style={[styles.sugPill, { backgroundColor: colors.primary[50] }]}>
                      <Sparkles size={11} color={colors.primary[600]} />
                      <Text style={[styles.sugText, { color: colors.primary[600] }]}>Suggested</Text>
                    </View>
                  )}
                  {isOutOfRule && (
                    <View style={[styles.sugPill, { backgroundColor: colors.warning.bg }]}>
                      <AlertCircle size={11} color={colors.warning[700]} />
                      <Text style={[styles.sugText, { color: colors.warning[700] }]}>
                        Not in rule ({activeMeta.label})
                      </Text>
                    </View>
                  )}
                  {!isOutOfRule && (
                    <View style={[styles.activePill, { backgroundColor: `${activeMeta.color}1A` }]}>
                      <BucketIcon bucket={activeMeta.key} size={12} color={activeMeta.color} />
                      <Text style={[styles.activePillText, { color: activeMeta.color }]}>
                        {activeMeta.label}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsScroll}
              >
                {allowedBucketMetas.map((bucket) => {
                  const selected = item.bucket_type === bucket.key;
                  return (
                    <Pressable
                      key={bucket.key}
                      onPress={() => handleAssign(item.id, bucket.key)}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: selected ? bucket.color : colors.gray[100],
                          borderColor: selected ? bucket.color : colors.gray[200],
                          borderRadius: radius.full,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <BucketIcon
                        bucket={bucket.key}
                        size={13}
                        color={selected ? '#FFFFFF' : bucket.color}
                      />
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? '#FFFFFF' : colors.gray[700] },
                        ]}
                      >
                        {bucket.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          );
        }}
      />

      {suggestedIds.length > 0 && needsReviewRows.length > 0 && (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.white, borderTopColor: colors.gray[200] },
          ]}
        >
          <Pressable
            onPress={handleConfirmAll}
            disabled={savingAll}
            style={({ pressed }) => [
              styles.confirmBtn,
              { backgroundColor: colors.primary[600], borderRadius: radius.md },
              pressed && styles.pressed,
            ]}
          >
            <Check size={18} color="#FFFFFF" />
            <Text style={styles.confirmBtnText}>
              {savingAll ? 'Confirming...' : 'Confirm Suggested Types'}
            </Text>
          </Pressable>
        </View>
      )}

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  skeletonWrap: { padding: Layout.spacing.md, gap: 12 },
  emptyRuleWrap: { flex: 1, justifyContent: 'center', padding: Layout.spacing.md },
  ruleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: Layout.spacing.md,
    marginTop: Layout.spacing.sm,
    padding: 12,
    borderWidth: 1,
  },
  ruleBannerTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  ruleBannerSub: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  changeRuleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  changeRuleText: { fontSize: 11, fontFamily: Typography.family.bold },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: Layout.spacing.md,
    paddingTop: Layout.spacing.sm,
    paddingBottom: 4,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12, fontFamily: Typography.family.bold },
  listContent: { padding: Layout.spacing.md, gap: 12, paddingBottom: 100 },
  card: {
    padding: Layout.spacing.md,
    borderWidth: 1,
    gap: 12,
    ...Layout.shadows.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catName: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    flex: 1,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  sugPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sugText: { fontSize: 11, fontFamily: Typography.family.bold },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  activePillText: { fontSize: 11, fontFamily: Typography.family.bold },
  chipsScroll: { gap: 8, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontFamily: Typography.family.medium },
  footer: {
    padding: Layout.spacing.md,
    borderTopWidth: 1,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
