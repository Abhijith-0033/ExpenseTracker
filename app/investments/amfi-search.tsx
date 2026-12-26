import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Search, RefreshCw, CheckCircle2, CloudOff } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import {
  AmfiSchemeRow,
  AmfiSyncStatus,
  getAmfiSyncStatus,
  searchAmfiSchemes,
  syncAmfiNavFeed,
} from '../../services/investments/amfiNavService';
import { EmptyState } from '../../components/shared/EmptyState';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';

export default function AmfiSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();
  const { colors, radius } = useTheme();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AmfiSchemeRow[]>([]);
  const [status, setStatus] = useState<AmfiSyncStatus>({
    lastSyncTs: null,
    lastNavDate: null,
    cachedCount: 0,
  });
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const loadCacheAndSearch = useCallback(async (q: string) => {
    const [st, rows] = await Promise.all([
      getAmfiSyncStatus(),
      searchAmfiSchemes(q, 50),
    ]);
    setStatus(st);
    setResults(rows);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCacheAndSearch(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, loadCacheAndSearch]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncError(null);
    const res = await syncAmfiNavFeed();
    setSyncing(false);
    if (!res.success && res.error) {
      setSyncError(res.error);
    }
    await loadCacheAndSearch(query);
  };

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
          <Text style={[styles.title, { color: colors.gray[900] }]}>AMFI Mutual Fund Search</Text>
          <Text style={[styles.subtitle, { color: colors.gray[500] }]}>
            {status.cachedCount > 0
              ? `${status.cachedCount.toLocaleString('en-IN')} schemes cached · NAV ${status.lastNavDate || 'Recent'}`
              : 'Offline directory not synced yet'}
          </Text>
        </View>
        <Pressable
          onPress={handleSync}
          disabled={syncing}
          style={({ pressed }) => [
            styles.syncBtn,
            { backgroundColor: colors.primary[600], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          {syncing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <RefreshCw size={16} color="#FFFFFF" />
          )}
          <Text style={styles.syncBtnText}>{syncing ? 'Syncing' : 'Sync NAVs'}</Text>
        </Pressable>
      </View>

      {syncError && (
        <View style={[styles.offlineBanner, { backgroundColor: colors.warning.bg, borderRadius: radius.md }]}>
          <CloudOff size={15} color={colors.warning[700]} />
          <Text style={[styles.offlineText, { color: colors.warning[700] }]}>
            Could not fetch AMFI feed ({syncError}). Showing cached offline list.
          </Text>
        </View>
      )}

      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
        ]}
      >
        <Search size={18} color={colors.gray[400]} />
        <TextInput
          placeholder="Search scheme name, AMFI code, ISIN, AMC..."
          placeholderTextColor={colors.gray[400]}
          value={query}
          onChangeText={setQuery}
          style={[styles.searchInput, { color: colors.gray[900] }]}
          autoCorrect={false}
        />
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.scheme_code}
        contentContainerStyle={styles.listContent}
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        ListEmptyComponent={
          <EmptyState
            icon={<RefreshCw size={26} color={colors.primary[600]} />}
            title={status.cachedCount === 0 ? 'Sync AMFI NAV Directory' : 'No Matching Schemes'}
            description={
              status.cachedCount === 0
                ? 'Download public AMFI NAV data once (~1.5 MB) to enable offline scheme lookup and automatic NAV updates.'
                : 'Try searching with a shorter fund name or AMFI code.'
            }
            actionLabel={status.cachedCount === 0 ? 'Download AMFI NAV Feed' : undefined}
            onAction={status.cachedCount === 0 ? handleSync : undefined}
          />
        }
        ListFooterComponent={<DisclaimerFooter />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              const target = {
                pathname: ROUTES.INVESTMENT_ADD as any,
                params: { schemeCode: item.scheme_code },
              };
              if (params.from === 'add') {
                router.dismissTo(target);
              } else {
                router.replace(target);
              }
            }}
            style={({ pressed }) => [
              styles.rowCard,
              {
                backgroundColor: colors.white,
                borderColor: colors.gray[200],
                borderRadius: radius.lg,
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={[styles.schemeName, { color: colors.gray[900] }]} numberOfLines={2}>
                {item.scheme_name}
              </Text>
              <Text style={[styles.schemeMeta, { color: colors.gray[500] }]} numberOfLines={1}>
                Code {item.scheme_code}
                {item.fund_house ? ` · ${item.fund_house}` : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.navValue, { color: colors.success[600] }]}>
                ₹{item.nav.toFixed(2)}
              </Text>
              <Text style={[styles.navDate, { color: colors.gray[400] }]}>{item.nav_date}</Text>
              <CheckCircle2 size={14} color={colors.primary[500]} style={{ marginTop: 4 }} />
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  title: { fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  subtitle: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  syncBtnText: { color: '#FFFFFF', fontSize: 12, fontFamily: Typography.family.bold },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Layout.spacing.md,
    marginBottom: 8,
    padding: 10,
  },
  offlineText: { flex: 1, fontSize: 12, fontFamily: Typography.family.medium },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: Layout.spacing.md,
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
  },
  listContent: { padding: Layout.spacing.md, gap: 10, paddingBottom: 40 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    ...Layout.shadows.sm,
  },
  schemeName: { fontSize: Typography.size.sm, fontFamily: Typography.family.bold, lineHeight: 19 },
  schemeMeta: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 4 },
  navValue: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    fontVariant: ['tabular-nums'],
  },
  navDate: { fontSize: 10, fontFamily: Typography.family.regular, marginTop: 2 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
