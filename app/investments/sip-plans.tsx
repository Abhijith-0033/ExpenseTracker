import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Plus, CalendarClock, Play, Trash2 } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';
import { ROUTES } from '../../constants/routes';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import {
  deleteSipPlan,
  executeSipInstallment,
  getSipPlans,
  SipPlan,
  toggleSipActive,
} from '../../services/investments/sipEngine';
import { formatCurrency } from '../../utils/currency';
import { EmptyState } from '../../components/shared/EmptyState';
import { ConfirmSheet } from '../../components/shared/ConfirmSheet';
import { DisclaimerFooter } from '../../components/shared/DisclaimerFooter';
import { Snackbar } from '../../components/Snackbar';

export default function SipPlansScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { refreshData } = useApp();

  const [sips, setSips] = useState<SipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SipPlan | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadSips = useCallback(async () => {
    try {
      const list = await getSipPlans(false);
      setSips(list);
    } catch (e: any) {
      console.error('Failed to load SIP plans:', e);
      Alert.alert('Error', e?.message || 'Failed to load SIP schedules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSips();
    }, [loadSips])
  );

  const monthlyTotal = sips
    .filter((s) => s.is_active === 1)
    .reduce((sum, s) => {
      if (s.frequency === 'weekly') return sum + s.amount * 4;
      if (s.frequency === 'quarterly') return sum + s.amount / 3;
      return sum + s.amount;
    }, 0);

  const handleToggle = async (sip: SipPlan, active: boolean) => {
    if (processingId !== null) return;
    try {
      setProcessingId(sip.id);
      await toggleSipActive(sip.id, active);
      await loadSips();
    } catch (e: any) {
      console.error('Failed to toggle SIP status:', e);
      Alert.alert('Error', e?.message || 'Failed to update SIP status.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRunNow = async (sip: SipPlan) => {
    if (processingId !== null) return;
    try {
      setProcessingId(sip.id);
      const res = await executeSipInstallment(sip.id, { useCachedNavIfAvailable: true });
      await refreshData();
      setSnackMsg(
        res.status === 'settled'
          ? `SIP logged (${formatCurrency(res.amount)})`
          : `SIP logged (Units Pending)`
      );
      await loadSips();
    } catch (e: any) {
      Alert.alert('Error', e?.message === 'INSUFFICIENT_BALANCE' ? 'Bank account balance too low.' : e?.message || 'Failed to log SIP');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || processingId !== null) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    try {
      setProcessingId(targetId);
      await deleteSipPlan(targetId);
      setSnackMsg('SIP plan deleted');
      await loadSips();
    } catch (e: any) {
      console.error('Failed to delete SIP plan:', e);
      Alert.alert('Error', e?.message || 'Failed to delete SIP plan.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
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
        <Text style={[styles.title, { color: colors.gray[900] }]}>SIP Schedules</Text>
        <Pressable
          onPress={() => router.push(ROUTES.INVESTMENT_SIP_ADD as any)}
          style={({ pressed }) => [
            styles.addBtn,
            { backgroundColor: colors.primary[600], borderRadius: radius.md },
            pressed && styles.pressed,
          ]}
        >
          <Plus size={20} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={['#141522', '#23263B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { borderRadius: radius.xl }]}
        >
          <Text style={styles.heroLabel}>MONTHLY SIP COMMITMENT</Text>
          <Text style={styles.heroVal}>{formatCurrency(Math.round(monthlyTotal))}</Text>
          <Text style={styles.heroSub}>
            {sips.filter((s) => s.is_active === 1).length} active plan(s)
          </Text>
        </LinearGradient>

        {loading && sips.length === 0 ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={colors.primary[600]} />
          </View>
        ) : sips.length === 0 ? (
          <EmptyState
            icon={<CalendarClock size={26} color={colors.primary[600]} />}
            title="No SIP Schedules Yet"
            description="Automate Mutual Fund SIP reminders, annual step-ups, and 1-tap offline debit logging."
            actionLabel="+ Create SIP Plan"
            onAction={() => router.push(ROUTES.INVESTMENT_SIP_ADD as any)}
          />
        ) : (
          <View style={{ gap: 10 }}>
            {sips.map((sip) => (
              <View
                key={sip.id}
                style={[
                  styles.card,
                  { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.lg },
                ]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sipTitle, { color: colors.gray[900] }]}>
                      {sip.investment_name || `Holding #${sip.investment_id}`}
                    </Text>
                    <Text style={[styles.sipMeta, { color: colors.gray[500] }]}>
                      Next: {sip.next_due_date} · {sip.frequency.toUpperCase()}
                      {sip.account_name ? ` · ${sip.account_name}` : ''}
                    </Text>
                  </View>
                  <Switch
                    value={sip.is_active === 1}
                    onValueChange={(v) => handleToggle(sip, v)}
                    disabled={processingId !== null}
                    trackColor={{ false: colors.gray[300], true: colors.primary[200] }}
                    thumbColor={sip.is_active === 1 ? colors.primary[600] : colors.gray[100]}
                  />
                </View>

                <View style={styles.cardBottom}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.amountVal, { color: colors.gray[900] }]}>
                      {formatCurrency(sip.amount)}
                    </Text>
                    {sip.step_up_percent > 0 && (
                      <View style={[styles.stepPill, { backgroundColor: colors.success.bg }]}>
                        <Text style={[styles.stepText, { color: colors.success[700] }]}>
                          +{sip.step_up_percent}%/yr
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable
                      onPress={() => handleRunNow(sip)}
                      disabled={processingId !== null}
                      style={({ pressed }) => [
                        styles.runBtn,
                        { backgroundColor: colors.primary[50], borderRadius: radius.md, opacity: processingId === sip.id ? 0.6 : 1 },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Play size={12} color={colors.primary[600]} />
                      <Text style={[styles.runBtnText, { color: colors.primary[700] }]}>
                        {processingId === sip.id ? 'Logging...' : 'Log Now'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setDeleteTarget(sip)}
                      disabled={processingId !== null}
                      hitSlop={8}
                    >
                      <Trash2 size={16} color={colors.danger[500]} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        <DisclaimerFooter />
      </ScrollView>

      <ConfirmSheet
        visible={!!deleteTarget}
        title="Delete SIP Plan?"
        message="Past SIP transactions remain in your portfolio; future scheduled reminders will stop."
        confirmLabel="Delete"
        destructive={true}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Layout.spacing.md, paddingVertical: Layout.spacing.sm + 4 },
  iconBtn: { width: 40, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  addBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold },
  scrollContent: { padding: Layout.spacing.md, gap: 14, paddingBottom: 40 },
  hero: { padding: Layout.spacing.lg, ...Layout.shadows.lg },
  heroLabel: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontFamily: Typography.family.bold, letterSpacing: 0.7 },
  heroVal: { color: '#FFFFFF', fontSize: 30, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'], marginVertical: 4 },
  heroSub: { color: 'rgba(255,255,255,0.72)', fontSize: 12, fontFamily: Typography.family.medium },
  card: { padding: 14, borderWidth: 1, gap: 10, ...Layout.shadows.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sipTitle: { fontSize: 14, fontFamily: Typography.family.bold },
  sipMeta: { fontSize: 11, fontFamily: Typography.family.regular, marginTop: 2 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountVal: { fontSize: 16, fontFamily: Typography.family.bold, fontVariant: ['tabular-nums'] },
  stepPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  stepText: { fontSize: 10, fontFamily: Typography.family.bold },
  runBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6 },
  runBtnText: { fontSize: 12, fontFamily: Typography.family.bold },
  pressed: { opacity: 0.92, transform: [{ scale: 0.97 }] },
});
