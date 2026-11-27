import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check, Sparkles } from 'lucide-react-native';
import {
  ASSIGNABLE_BUCKETS,
  BucketType,
  getBucketMeta,
} from '../../constants/bucketTypes';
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
import { BucketIcon } from '../../components/buckets/BucketIcon';
import { SkeletonBox } from '../../components/shared/SkeletonBox';
import { EmptyState } from '../../components/shared/EmptyState';
import { Snackbar } from '../../components/Snackbar';

export default function ReviewCategoryBucketsScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [rows, setRows] = useState<CategoryBucketRow[]>([]);
  const [suggestedIds, setSuggestedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingAll, setSavingAll] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [allRows, sugIds] = await Promise.all([
        getCategoryBucketRows(),
        getSuggestedCategoryIds(),
      ]);
      setRows(allRows);
      setSuggestedIds(sugIds);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const orderedRows = useMemo(() => {
    const sugSet = new Set(suggestedIds);
    return rows
      .filter((r) => sugSet.has(r.id) || !r.bucket_type || r.bucket_type === 'unassigned')
      .sort((a, b) => {
        const aSug = sugSet.has(a.id) ? 0 : 1;
        const bSug = sugSet.has(b.id) ? 0 : 1;
        if (aSug !== bSug) return aSug - bSug;
        return a.name.localeCompare(b.name);
      });
  }, [rows, suggestedIds]);

  const handleAssign = useCallback(
    async (categoryId: number, bucket: BucketType) => {
      await setCategoryBucketType(categoryId, bucket);
      setRows((prev) =>
        prev.map((r) => (r.id === categoryId ? { ...r, bucket_type: bucket } : r))
      );
      await refreshData();
    },
    [refreshData]
  );

  const handleConfirmAll = useCallback(async () => {
    try {
      setSavingAll(true);
      await confirmAllBucketSuggestions();
      await refreshData();
      setSnackMsg('Category types confirmed');
      setTimeout(() => router.back(), 450);
    } finally {
      setSavingAll(false);
    }
  }, [refreshData, router]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.gray[900] }]}>Review Category Types</Text>
          <Text style={[styles.subtitle, { color: colors.gray[500] }]}>
            Tap any pill to assign how spending counts toward salary rules
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.skeletonWrap}>
          <SkeletonBox height={110} />
          <SkeletonBox height={110} />
          <SkeletonBox height={110} />
        </View>
      ) : (
        <FlatList
          data={orderedRows}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          ListEmptyComponent={
            <EmptyState
              icon={<Check size={28} color={colors.success[600]} />}
              title="All Categories Mapped"
              description="Every category already has a clear bucket type for spending & rule tracking."
              actionLabel="Back to Categories"
              onAction={() => router.back()}
            />
          }
          renderItem={({ item }) => {
            const isSuggested = suggestedIds.includes(item.id);
            const activeMeta = getBucketMeta(item.bucket_type);

            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.white,
                    borderColor: colors.gray[200],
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
                    <View style={[styles.activePill, { backgroundColor: `${activeMeta.color}1A` }]}>
                      <BucketIcon bucket={activeMeta.key} size={12} color={activeMeta.color} />
                      <Text style={[styles.activePillText, { color: activeMeta.color }]}>
                        {activeMeta.label}
                      </Text>
                    </View>
                  </View>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScroll}
                >
                  {ASSIGNABLE_BUCKETS.map((bucket) => {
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
      )}

      {orderedRows.length > 0 && (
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
              {savingAll ? 'Confirming...' : 'Confirm All Suggestions'}
            </Text>
          </Pressable>
        </View>
      )}

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm + 4,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  skeletonWrap: { padding: Layout.spacing.md, gap: 12 },
  listContent: { padding: Layout.spacing.md, gap: 12, paddingBottom: 100 },
  card: {
    padding: Layout.spacing.md,
    borderWidth: 1,
    gap: 10,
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
    gap: 6,
  },
  sugPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sugText: { fontSize: 10, fontFamily: Typography.family.bold },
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
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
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
    paddingVertical: 14,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
