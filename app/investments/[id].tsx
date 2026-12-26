import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Plus,
  Minus,
  Coins,
  Gift,
  Pencil,
  Trash2,
  Clock,
  CalendarClock,
  Archive,
} from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  archiveHolding,
  deleteInvestmentTransaction,
  getHoldingDetail,
  InvestmentHolding,
  InvestmentTransactionRow,
  resolvePendingUnits,
  updateManualCurrentPrice,
} from '../../services/investments/investmentEngine';
import { getCachedNavByCode } from '../../services/investments/amfiNavService';
import { formatCurrency } from '../../utils/currency';
import { ConfirmSheet } from '../../components/shared/ConfirmSheet';
import { SkeletonBox } from '../../components/shared/SkeletonBox';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';
import { Snackbar } from '../../components/Snackbar';

export default function InvestmentDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; action?: string }>();
  const holdingId = Number(params.id);
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [holding, setHolding] = useState<InvestmentHolding | null>(null);
  const [txs, setTxs] = useState<InvestmentTransactionRow[]>([]);
  const [xirr, setXirr] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const [priceModal, setPriceModal] = useState(false);
  const [manualPrice, setManualPrice] = useState('');
  const [resolvingTx, setResolvingTx] = useState<InvestmentTransactionRow | null>(null);
  const [resolveNavInput, setResolveNavInput] = useState('');
  const [deleteTargetTx, setDeleteTargetTx] = useState<InvestmentTransactionRow | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!holdingId || isNaN(holdingId)) {
      setLoading(false);
      return;
    }
    try {
      const res = await getHoldingDetail(holdingId);
      setHolding(res.holding);
      setTxs(res.transactions);
      setXirr(res.xirr);
      if (res.holding) {
        setManualPrice(String(res.holding.current_price || ''));
      }
    } catch (e: any) {
      console.error('Failed to load investment detail:', e);
      Alert.alert('Error', e?.message || 'Failed to load holding details.');
    } finally {
      setLoading(false);
    }
  }, [holdingId]);

  useFocusEffect(
    useCallback(() => {
      loadDetail();
    }, [loadDetail])
  );

  const openResolvePending = async (tx: InvestmentTransactionRow) => {
    let defaultNav = holding?.current_price ? String(holding.current_price) : '';
    try {
      if (holding?.symbol_or_code) {
        const cached = await getCachedNavByCode(holding.symbol_or_code);
        if (cached && cached.nav > 0) defaultNav = String(cached.nav);
      }
    } catch (e) {
      console.error('Failed to look up cached NAV:', e);
    }
    setResolveNavInput(defaultNav);
    setResolvingTx(tx);
  };

  const confirmResolvePending = async () => {
    if (!resolvingTx || processing) return;
    const nav = parseFloat(resolveNavInput);
    if (!Number.isFinite(nav) || nav <= 0) {
      Alert.alert('Invalid NAV', 'Enter a positive NAV or unit price.');
      return;
    }
    try {
      setProcessing(true);
      await resolvePendingUnits(resolvingTx.id, nav);
      await refreshData();
      setResolvingTx(null);
      setSnackMsg('Pending units settled');
      await loadDetail();
    } catch (e: any) {
      console.error('Failed to resolve pending units:', e);
      Alert.alert('Error', e?.message || 'Failed to settle pending units.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveManualPrice = async () => {
    if (!holding || processing) return;
    const val = parseFloat(manualPrice);
    if (!Number.isFinite(val) || val < 0) {
      Alert.alert('Invalid Price', 'Please enter a valid non-negative price or NAV.');
      return;
    }
    try {
      setProcessing(true);
      await updateManualCurrentPrice(holding.id, val);
      await refreshData();
      setPriceModal(false);
      setSnackMsg('Price updated');
      await loadDetail();
    } catch (e: any) {
      console.error('Failed to update manual price:', e);
      Alert.alert('Error', e?.message || 'Failed to update price.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmDeleteTx = async () => {
    if (!deleteTargetTx || processing) return;
    const target = deleteTargetTx;
    setDeleteTargetTx(null);
    try {
      setProcessing(true);
      await deleteInvestmentTransaction(target.id);
      await refreshData();
      setSnackMsg('Transaction deleted & balance reversed');
      await loadDetail();
    } catch (e: any) {
      console.error('Failed to delete investment transaction:', e);
      Alert.alert('Error', e?.message || 'Failed to delete transaction.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!holding || processing) return;
    setArchiveConfirm(false);
    try {
      setProcessing(true);
      await archiveHolding(holding.id, true);
      await refreshData();
      router.back();
    } catch (e: any) {
      console.error('Failed to archive holding:', e);
      Alert.alert('Error', e?.message || 'Failed to archive holding.');
    } finally {
      setProcessing(false);
    }
  };

  const pendingList = txs.filter((t) => t.status === 'units_pending');
  const gain = holding?.unrealizedGain ?? 0;
  const gainPositive = gain >= 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.screenTitle, { color: colors.gray[900] }]} numberOfLines={1}>
          {holding?.name || 'Holding Detail'}
        </Text>
        <Pressable
          onPress={() => setArchiveConfirm(true)}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Archive size={18} color={colors.gray[600]} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading || !holding ? (
          <View style={{ gap: 12 }}>
            <SkeletonBox height={180} />
            <SkeletonBox height={80} />
            <SkeletonBox height={120} />
          </View>
        ) : (
          <>
            {/* Holding Hero Card */}
            <LinearGradient
              colors={['#141522', '#23263B']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.heroCard, { borderRadius: radius.xl }]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.typePill}>
                  <Text style={styles.typePillText}>
                    {holding.type.replace('_', ' ').toUpperCase()} · {holding.asset_class.toUpperCase()}
                  </Text>
                </View>
                <Pressable onPress={() => setPriceModal(true)} style={({ pressed }) => [styles.editPriceBtn, pressed && styles.pressed]}>
                  <Pencil size={12} color="#38BDF8" />
                  <Text style={styles.editPriceText}>Update Price</Text>
                </Pressable>
              </View>

              <Text style={styles.heroVal}>{formatCurrency(holding.current_value)}</Text>

              <View style={styles.metricsGrid}>
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>Invested</Text>
                  <Text style={styles.metricValue}>{formatCurrency(holding.invested_amount)}</Text>
                </View>
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>Unrealized P&L</Text>
                  <Text style={[styles.metricValue, { color: gainPositive ? '#34D399' : '#F87171' }]}>
                    {gainPositive ? '+' : ''}
                    {formatCurrency(gain)} ({(holding.unrealizedGainPct ?? 0).toFixed(1)}%)
                  </Text>
                </View>
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>Units / Avg</Text>
                  <Text style={styles.metricValue}>
                    {holding.total_units > 0
                      ? `${holding.total_units.toFixed(3)} @ ₹${holding.avg_buy_price.toFixed(2)}`
                      : holding.interest_rate
                        ? `${holding.interest_rate}% p.a.`
                        : '—'}
                  </Text>
                </View>
                <View style={styles.metricCell}>
                  <Text style={styles.metricLabel}>XIRR</Text>
                  <Text style={styles.metricValue}>{xirr !== null ? `${xirr}%` : 'N/A'}</Text>
                </View>
              </View>
            </LinearGradient>

            {/* Unsettled Units Banner */}
            {pendingList.length > 0 && (
              <View style={[styles.pendingCard, { backgroundColor: colors.warning.bg, borderRadius: radius.lg }]}>
                <Clock size={18} color={colors.warning[700]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.pendingTitle, { color: colors.warning[700] }]}>
                    {pendingList.length} entry awaiting units
                  </Text>
                  <Text style={[styles.pendingSub, { color: colors.warning[700] }]}>
                    Tap Resolve below to assign NAV units cleanly
                  </Text>
                </View>
                <Pressable
                  onPress={() => openResolvePending(pendingList[0])}
                  style={({ pressed }) => [
                    styles.resolveBtn,
                    { backgroundColor: colors.warning[600], borderRadius: radius.md },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.resolveBtnText}>Resolve</Text>
                </Pressable>
              </View>
            )}

            {/* Quick Action Strip */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actionsRow}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: ROUTES.INVESTMENT_TX_ADD as any,
                    params: { investmentId: String(holding.id), mode: 'buy' },
                  })
                }
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.success.bg, borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Plus size={15} color={colors.success[700]} />
                <Text style={[styles.actionBtnText, { color: colors.success[700] }]}>Buy More</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: ROUTES.INVESTMENT_TX_ADD as any,
                    params: { investmentId: String(holding.id), mode: 'sell' },
                  })
                }
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.danger.bg, borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Minus size={15} color={colors.danger[700]} />
                <Text style={[styles.actionBtnText, { color: colors.danger[700] }]}>Sell / Redeem</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: ROUTES.INVESTMENT_TX_ADD as any,
                    params: { investmentId: String(holding.id), mode: 'dividend' },
                  })
                }
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.white, borderColor: colors.gray[200], borderWidth: 1, borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Coins size={15} color={colors.primary[600]} />
                <Text style={[styles.actionBtnText, { color: colors.gray[800] }]}>Div / Int</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: ROUTES.INVESTMENT_TX_ADD as any,
                    params: { investmentId: String(holding.id), mode: 'bonus' },
                  })
                }
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.white, borderColor: colors.gray[200], borderWidth: 1, borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <Gift size={15} color={colors.gray[700]} />
                <Text style={[styles.actionBtnText, { color: colors.gray[800] }]}>Bonus</Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: ROUTES.INVESTMENT_SIP_ADD as any,
                    params: { investmentId: String(holding.id) },
                  })
                }
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: colors.primary[50], borderRadius: radius.md },
                  pressed && styles.pressed,
                ]}
              >
                <CalendarClock size={15} color={colors.primary[600]} />
                <Text style={[styles.actionBtnText, { color: colors.primary[700] }]}>Add SIP</Text>
              </Pressable>
            </ScrollView>

            {/* Transaction Ledger */}
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>
              Transaction Ledger ({txs.length})
            </Text>

            <View style={{ gap: 8 }}>
              {txs.map((tx) => {
                const isBuy = ['buy', 'sip', 'switch_in', 'bonus'].includes(tx.type);
                const isPending = tx.status === 'units_pending';
                return (
                  <View
                    key={tx.id}
                    style={[
                      styles.txCard,
                      {
                        backgroundColor: colors.white,
                        borderColor: colors.gray[200],
                        borderRadius: radius.lg,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[styles.txType, { color: colors.gray[900] }]}>
                          {tx.type.replace('_', ' ').toUpperCase()}
                        </Text>
                        {isPending && (
                          <View style={[styles.pendingTag, { backgroundColor: colors.warning.bg }]}>
                            <Text style={[styles.pendingTagText, { color: colors.warning[700] }]}>
                              Units Pending
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.txDate, { color: colors.gray[500] }]}>
                        {tx.date}
                        {tx.units > 0 ? ` · ${tx.units.toFixed(4)} units @ ₹${tx.price_per_unit.toFixed(2)}` : ''}
                      </Text>
                      {tx.realized_gain !== null && (
                        <Text
                          style={[
                            styles.realizedTxt,
                            { color: tx.realized_gain >= 0 ? colors.success[600] : colors.danger[500] },
                          ]}
                        >
                          Realized P&L: {tx.realized_gain >= 0 ? '+' : ''}
                          {formatCurrency(tx.realized_gain)}
                        </Text>
                      )}
                    </View>

                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Text
                        style={[
                          styles.txAmt,
                          { color: isBuy ? colors.gray[900] : colors.success[600] },
                        ]}
                      >
                        {formatCurrency(tx.amount)}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        {isPending ? (
                          <Pressable onPress={() => openResolvePending(tx)} hitSlop={6}>
                            <Text style={{ fontSize: 12, color: colors.warning[600], fontFamily: Typography.family.bold }}>
                              Settle
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: ROUTES.INVESTMENT_TX_ADD as any,
                                params: {
                                  investmentId: String(holding.id),
                                  editTxId: String(tx.id),
                                  mode: tx.type,
                                },
                              })
                            }
                            hitSlop={6}
                          >
                            <Pencil size={14} color={colors.gray[500]} />
                          </Pressable>
                        )}
                        <Pressable onPress={() => setDeleteTargetTx(tx)} hitSlop={6}>
                          <Trash2 size={14} color={colors.danger[500]} />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <DisclaimerFooter />
      </ScrollView>

      {/* Update Manual Price Modal */}
      <Modal visible={priceModal} transparent animationType="fade" onRequestClose={() => setPriceModal(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setPriceModal(false)}>
          <Pressable style={[styles.modalCard, { backgroundColor: colors.white, borderRadius: radius.xl }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>Update Current Price / NAV</Text>
            <TextInput
              value={manualPrice}
              onChangeText={setManualPrice}
              keyboardType="numeric"
              placeholder="Enter latest NAV or unit value"
              placeholderTextColor={colors.gray[400]}
              style={[styles.modalInput, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
            />
            <Pressable
              onPress={handleSaveManualPrice}
              disabled={processing}
              style={({ pressed }) => [styles.modalBtn, { backgroundColor: colors.primary[600], borderRadius: radius.md, opacity: processing ? 0.6 : 1 }, pressed && styles.pressed]}
            >
              <Text style={styles.modalBtnText}>{processing ? 'Saving...' : 'Save Valuation'}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Resolve Pending Units Modal */}
      <Modal visible={!!resolvingTx} transparent animationType="fade" onRequestClose={() => setResolvingTx(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setResolvingTx(null)}>
          <Pressable style={[styles.modalCard, { backgroundColor: colors.white, borderRadius: radius.xl }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>Resolve Pending SIP Units</Text>
            <Text style={[styles.modalSub, { color: colors.gray[500] }]}>
              Enter the allotment NAV for {formatCurrency(resolvingTx?.amount ?? 0)}
            </Text>
            <TextInput
              value={resolveNavInput}
              onChangeText={setResolveNavInput}
              keyboardType="numeric"
              placeholder="Allotment NAV (₹)"
              placeholderTextColor={colors.gray[400]}
              style={[styles.modalInput, { backgroundColor: colors.gray[50], color: colors.gray[900], borderColor: colors.gray[200] }]}
            />
            <Pressable
              onPress={confirmResolvePending}
              disabled={processing}
              style={({ pressed }) => [styles.modalBtn, { backgroundColor: colors.success[600], borderRadius: radius.md, opacity: processing ? 0.6 : 1 }, pressed && styles.pressed]}
            >
              <Text style={styles.modalBtnText}>{processing ? 'Settling...' : 'Calculate & Settle Units'}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmSheet
        visible={!!deleteTargetTx}
        title="Delete Entry?"
        message="This will remove the investment entry and reverse any linked bank account debit or credit atomically."
        confirmLabel="Delete"
        destructive={true}
        onConfirm={handleConfirmDeleteTx}
        onCancel={() => setDeleteTargetTx(null)}
      />

      <ConfirmSheet
        visible={archiveConfirm}
        title="Archive Holding?"
        message="Archived holdings are hidden from active portfolio totals while keeping transaction history intact."
        confirmLabel="Archive"
        destructive={true}
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveConfirm(false)}
      />

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: Layout.spacing.sm + 4,
  },
  iconBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  screenTitle: { flex: 1, fontSize: Typography.size.lg, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 14, paddingBottom: 40 },
  heroCard: { padding: Layout.spacing.lg, ...Layout.shadows.lg },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  typePill: { backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  typePillText: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontFamily: Typography.family.bold },
  editPriceBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(56,189,248,0.14)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  editPriceText: { color: '#38BDF8', fontSize: 11, fontFamily: Typography.family.bold },
  heroVal: { color: '#FFFFFF', fontSize: 30, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'], marginBottom: 12 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCell: { width: '47%' },
  metricLabel: { color: 'rgba(255,255,255,0.58)', fontSize: 11, fontFamily: Typography.family.medium },
  metricValue: { color: '#FFFFFF', fontSize: 13, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'], marginTop: 2 },
  pendingCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  pendingTitle: { fontSize: 13, fontFamily: Typography.family.bold },
  pendingSub: { fontSize: 11, fontFamily: Typography.family.regular },
  resolveBtn: { paddingHorizontal: 12, paddingVertical: 7 },
  resolveBtnText: { color: '#FFFFFF', fontSize: 12, fontFamily: Typography.family.bold },
  actionsRow: { gap: 8, paddingVertical: 2 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  actionBtnText: { fontSize: 12, fontFamily: Typography.family.bold },
  sectionTitle: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, marginTop: 4 },
  txCard: { flexDirection: 'row', alignItems: 'center', padding: 14, borderWidth: 1, ...Layout.shadows.sm },
  txType: { fontSize: 13, fontFamily: Typography.family.bold },
  pendingTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  pendingTagText: { fontSize: 10, fontFamily: Typography.family.bold },
  txDate: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  realizedTxt: { fontSize: 11, fontFamily: Typography.family.bold, marginTop: 3 },
  txAmt: { fontSize: 14, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  modalCard: { padding: 20, gap: 12, ...Layout.shadows.lg },
  modalTitle: { fontSize: 17, fontFamily: Typography.family.bold },
  modalSub: { fontSize: 12, fontFamily: Typography.family.regular },
  modalInput: { padding: 12, borderRadius: 10, borderWidth: 1, fontSize: 15, fontFamily: Typography.family.bold },
  modalBtn: { paddingVertical: 13, alignItems: 'center' },
  modalBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
