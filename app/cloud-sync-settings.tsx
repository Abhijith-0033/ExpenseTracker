import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
  Download,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  User as UserIcon,
  LogIn,
  Mail,
  Trash2,
  ChevronDown,
  ChevronUp,
  SearchCheck,
  X,
} from 'lucide-react-native';
import { format, formatDistanceToNow } from 'date-fns';
import { Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { getSupabaseUrl } from '../services/supabase/client';
import {
  clearSyncLogs,
  deleteOrphanedRecords,
  discardOutboxItem,
  forceFullResync,
  getPendingOutboxItems,
  getRecentSyncLogs,
  getSyncStatus,
  OrphanScanReport,
  PendingOutboxItem,
  retryOutboxItem,
  runSyncNow,
  scanOrphanedRecords,
  SyncRunLogRow,
  SyncStatusSnapshot,
} from '../services/sync/SyncEngine';
import { exportData } from '../services/backup';
import { Snackbar } from '../components/Snackbar';
import { LightTokens, Radius, Spacing, TouchTarget, TypeScale } from '../theme/tokens';

const OTP_LENGTH = 8;

export default function CloudSyncSettingsScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const {
    user,
    isOnline,
    isConfigured,
    signOutSafely,
    requestEmailChange,
    verifyEmailOtp,
    deleteAccountPermanently,
  } = useAuth();
  const { refreshData } = useApp();
  const supabaseHost = getSupabaseUrl().replace(/^https?:\/\//, '');

  const [status, setStatus] = useState<SyncStatusSnapshot>({
    isSyncing: false,
    lastSyncedAtMs: 0,
    pendingCount: 0,
    lastError: null,
  });
  const [logs, setLogs] = useState<SyncRunLogRow[]>([]);
  const [queueItems, setQueueItems] = useState<PendingOutboxItem[]>([]);
  const [queueExpanded, setQueueExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  // Orphan cleanup state
  const [orphanReport, setOrphanReport] = useState<OrphanScanReport | null>(null);
  const [scanningOrphans, setScanningOrphans] = useState(false);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);

  // Change Email OTP modal state
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailStep, setEmailStep] = useState<'input' | 'otp'>('input');
  const [emailOtp, setEmailOtp] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Delete Account modal state
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const parseLogErrors = useCallback((errorsJson: string | null): string[] => {
    if (!errorsJson) return [];
    try {
      const parsed = JSON.parse(errorsJson);
      return Array.isArray(parsed) ? parsed.map(String) : [String(parsed)];
    } catch {
      return [errorsJson];
    }
  }, []);

  const loadState = useCallback(async () => {
    const [st, lg, qi] = await Promise.all([
      getSyncStatus(),
      getRecentSyncLogs(12),
      getPendingOutboxItems(50),
    ]);
    let effectiveError = st.lastError;
    if (!effectiveError && lg.length > 0 && lg[0].status !== 'ok') {
      const latestErrors = parseLogErrors(lg[0].errors_json);
      if (latestErrors.length > 0) effectiveError = latestErrors[0];
    }
    setStatus({ ...st, lastError: effectiveError });
    setLogs(lg);
    setQueueItems(qi);
  }, [parseLogErrors]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleSyncNow = async () => {
    if (!isOnline) {
      setSnackMsg('You are offline. Changes will sync when reconnected.');
      return;
    }
    setBusy(true);
    try {
      const next = await runSyncNow();
      setStatus(next);
      await refreshData();
      await loadState();
      setSnackMsg(next.lastError ? `Sync finished with warning: ${next.lastError}` : 'All devices synced');
    } finally {
      setBusy(false);
    }
  };

  const handleForceResync = () => {
    Alert.alert(
      'Force Full Resync',
      'This will re-pull all records from the cloud and merge with your local database. Safe to run anytime.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resync Now',
          onPress: async () => {
            setBusy(true);
            try {
              const next = await forceFullResync();
              setStatus(next);
              await refreshData();
              await loadState();
              setSnackMsg(
                next.lastError
                  ? `Full resync finished with warning: ${next.lastError}`
                  : 'Full resync complete'
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleRetryItem = async (item: PendingOutboxItem) => {
    setBusy(true);
    try {
      const next = await retryOutboxItem(item.table_name, item.row_sync_id);
      setStatus(next);
      await loadState();
      setSnackMsg(next.lastError ? `Retry warning: ${next.lastError}` : `Retried ${item.table_name}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDiscardItem = (item: PendingOutboxItem) => {
    Alert.alert(
      'Discard Queued Change',
      `Remove pending ${item.op} for "${item.table_name}" from the upload queue? The local record stays until the next pull overwrites it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            await discardOutboxItem(item.table_name, item.row_sync_id);
            await loadState();
            setSnackMsg('Removed item from pending queue');
          },
        },
      ]
    );
  };

  const handleClearLogs = async () => {
    await clearSyncLogs();
    setLogs([]);
    setSnackMsg('Sync logs cleared');
  };

  const handleScanOrphans = async () => {
    setScanningOrphans(true);
    try {
      const report = await scanOrphanedRecords();
      setOrphanReport(report);
      if (report.totalLocal === 0 && report.totalRemote === 0) {
        setSnackMsg('No orphaned records found — database is clean.');
      }
    } catch (e: any) {
      setSnackMsg(`Scan failed: ${e?.message || String(e)}`);
    } finally {
      setScanningOrphans(false);
    }
  };

  const handleDeleteOrphans = () => {
    if (!orphanReport) return;
    Alert.alert(
      'Clean Up Orphaned Records',
      `Delete ${orphanReport.totalLocal} local and ${orphanReport.totalRemote} cloud orphaned rows? Their parent records no longer exist.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Orphans',
          style: 'destructive',
          onPress: async () => {
            setCleaningOrphans(true);
            try {
              const res = await deleteOrphanedRecords(orphanReport);
              setOrphanReport(null);
              await refreshData();
              await loadState();
              setSnackMsg(
                res.errors.length > 0
                  ? `Cleaned ${res.deletedLocal} local / ${res.deletedRemote} cloud (${res.errors[0]})`
                  : `Cleaned ${res.deletedLocal} local & ${res.deletedRemote} cloud orphans`
              );
            } finally {
              setCleaningOrphans(false);
            }
          },
        },
      ]
    );
  };

  const handleOpenEmailModal = () => {
    setNewEmail('');
    setEmailOtp('');
    setEmailStep('input');
    setEmailError(null);
    setEmailModalVisible(true);
  };

  const handleSendEmailChangeOtp = async () => {
    setEmailError(null);
    const cleaned = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      return setEmailError('Enter a valid new email address.');
    }
    if (cleaned === user?.email?.toLowerCase()) {
      return setEmailError('New email must be different from your current email.');
    }
    setEmailBusy(true);
    const res = await requestEmailChange(cleaned);
    setEmailBusy(false);
    if (res.error) return setEmailError(res.error);
    setEmailStep('otp');
  };

  const handleVerifyEmailChangeOtp = async () => {
    setEmailError(null);
    if (emailOtp.trim().length < 6) {
      return setEmailError(`Enter the ${OTP_LENGTH}-digit code sent to your new email.`);
    }
    setEmailBusy(true);
    const res = await verifyEmailOtp(newEmail, emailOtp, 'email_change');
    setEmailBusy(false);
    if (res.error) return setEmailError(res.error);
    setEmailModalVisible(false);
    setSnackMsg('Email address updated successfully');
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleteError(null);
    if (deleteConfirmText.trim() !== 'DELETE') {
      return setDeleteError('Type DELETE in all caps to confirm permanent deletion.');
    }
    setDeleteBusy(true);
    const res = await deleteAccountPermanently();
    setDeleteBusy(false);
    if (res.error) {
      setDeleteError(res.error);
      return;
    }
    setDeleteModalVisible(false);
    router.replace('/auth' as any);
  };

  const handleSignOut = async () => {
    const res = await signOutSafely();
    if (!res.signedOut && (res.unsyncedCount ?? 0) > 0) {
      Alert.alert(
        'Unsynced Changes',
        `You have ${res.unsyncedCount} change(s) not yet uploaded to the cloud. Signing out now will wipe local data on this device.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign Out Anyway',
            style: 'destructive',
            onPress: async () => {
              await signOutSafely({ forceWipe: true });
            },
          },
        ]
      );
    }
  };

  const lastSyncLabel =
    status.lastSyncedAtMs > 0
      ? formatDistanceToNow(status.lastSyncedAtMs, { addSuffix: true })
      : 'Never synced';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.md }]}
        >
          <ArrowLeft size={20} color={colors.gray[900]} />
        </Pressable>
        <Text style={[styles.title, { color: colors.gray[900] }]}>Cloud Sync & Account</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Account & Status Card */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View style={[styles.avatarBox, { backgroundColor: isOnline ? '#ECFDF5' : '#FEF2F2' }]}>
                {isOnline ? <Cloud size={20} color="#059669" /> : <CloudOff size={20} color="#DC2626" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.email, { color: colors.gray[900] }]} numberOfLines={1}>
                  {user?.email || 'Not signed in'}
                </Text>
                <Text style={[styles.meta, { color: colors.gray[500] }]}>
                  {isOnline ? 'Online · Auto-sync active' : 'Offline · Saving locally'}
                </Text>
              </View>
            </View>
            {user?.email_confirmed_at && <ShieldCheck size={18} color="#059669" />}
          </View>

          <View style={[styles.statsRow, { backgroundColor: colors.gray[50], borderRadius: radius.md }]}>
            <View style={styles.statCell}>
              <Text style={[styles.statLabel, { color: colors.gray[500] }]}>Last Synced</Text>
              <Text style={[styles.statVal, { color: colors.gray[900] }]}>{lastSyncLabel}</Text>
            </View>
            <View style={styles.statDivider} />
            <Pressable style={styles.statCell} onPress={() => setQueueExpanded((v) => !v)}>
              <Text style={[styles.statLabel, { color: colors.gray[500] }]}>Pending Queue</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[styles.statVal, { color: status.pendingCount > 0 ? '#D97706' : '#059669' }]}>
                  {status.pendingCount === 0 ? 'All synced' : `${status.pendingCount} pending`}
                </Text>
                {queueExpanded ? <ChevronUp size={13} color={colors.gray[500]} /> : <ChevronDown size={13} color={colors.gray[500]} />}
              </View>
            </Pressable>
          </View>

          {queueExpanded && (
            <View style={[styles.queuePanel, { borderColor: colors.gray[200], backgroundColor: colors.gray[50] }]}>
              {queueItems.length === 0 ? (
                <Text style={[styles.meta, { color: colors.gray[500] }]}>Pending upload queue is empty.</Text>
              ) : (
                queueItems.map((item) => (
                  <View key={`${item.table_name}-${item.row_sync_id}`} style={styles.queueItem}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.queueTitle, { color: colors.gray[900] }]}>
                        {`${item.op.toUpperCase()} · ${item.table_name}`}
                      </Text>
                      <Text style={[styles.queueSub, { color: colors.gray[500] }]} numberOfLines={1}>
                        {`${item.row_sync_id.slice(0, 8)}… · ${formatDistanceToNow(item.queued_at_ms, { addSuffix: true })}`}
                      </Text>
                      {item.last_error ? (
                        <Text style={styles.logErrDetail} numberOfLines={2}>{item.last_error}</Text>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable onPress={() => handleRetryItem(item)} style={styles.smallBtn}>
                        <Text style={styles.smallBtnText}>Retry</Text>
                      </Pressable>
                      <Pressable onPress={() => handleDiscardItem(item)} style={[styles.smallBtn, styles.smallBtnDanger]}>
                        <Text style={[styles.smallBtnText, { color: '#DC2626' }]}>Drop</Text>
                      </Pressable>
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {status.lastError && (
            <View style={styles.errBox}>
              <AlertCircle size={15} color="#B91C1C" />
              <Text style={styles.errText}>{status.lastError}</Text>
            </View>
          )}

          <Pressable
            onPress={user ? handleSyncNow : () => router.push('/auth' as any)}
            disabled={busy || status.isSyncing}
            style={[styles.primaryBtn, { backgroundColor: colors.primary[600], borderRadius: radius.md }]}
          >
            {busy || status.isSyncing ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : user ? (
              <>
                <RefreshCw size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Sync Now</Text>
              </>
            ) : (
              <>
                <LogIn size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Sign In to Enable Sync</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Sync Account Details Card */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <View style={styles.detailsHeaderRow}>
            <UserIcon size={16} color={colors.primary[600]} />
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Sync Account Details</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Email</Text>
            <Text style={[styles.detailValue, { color: colors.gray[900] }]} numberOfLines={1}>
              {user?.email || 'Not signed in'}
            </Text>
          </View>
          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Verification</Text>
            <Text style={[styles.detailValue, { color: user?.email_confirmed_at ? '#059669' : '#D97706' }]}>
              {user ? (user.email_confirmed_at ? 'Verified' : 'Pending OTP verification') : '—'}
            </Text>
          </View>
          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Account ID</Text>
            <Text style={[styles.detailValueMono, { color: colors.gray[700] }]} numberOfLines={1}>
              {user?.id ? `${user.id.slice(0, 8)}…${user.id.slice(-4)}` : '—'}
            </Text>
          </View>
          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Joined</Text>
            <Text style={[styles.detailValue, { color: colors.gray[700] }]}>
              {user?.created_at ? format(new Date(user.created_at), 'd MMM yyyy') : '—'}
            </Text>
          </View>
          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Last Sign-In</Text>
            <Text style={[styles.detailValue, { color: colors.gray[700] }]}>
              {user?.last_sign_in_at ? formatDistanceToNow(new Date(user.last_sign_in_at), { addSuffix: true }) : '—'}
            </Text>
          </View>
          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Cloud Server</Text>
            <Text style={[styles.detailValue, { color: isConfigured ? '#059669' : '#DC2626' }]} numberOfLines={1}>
              {isConfigured ? supabaseHost : 'Not configured'}
            </Text>
          </View>
          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Synced Tables</Text>
            <Text style={[styles.detailValue, { color: colors.gray[900] }]}>50 tables</Text>
          </View>
        </View>

        {/* Database Maintenance / Orphan Cleanup */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <Pressable onPress={handleScanOrphans} disabled={scanningOrphans || cleaningOrphans} style={styles.actionRow}>
            {scanningOrphans ? (
              <ActivityIndicator size="small" color={colors.primary[600]} />
            ) : (
              <SearchCheck size={18} color={colors.primary[600]} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.actionTitle, { color: colors.gray[900] }]}>Scan Orphaned Records</Text>
              <Text style={[styles.actionSub, { color: colors.gray[500] }]}>
                Dry-run check for historical rows missing parent records
              </Text>
            </View>
          </Pressable>

          {orphanReport && (orphanReport.totalLocal > 0 || orphanReport.totalRemote > 0) && (
            <View style={styles.orphanBox}>
              <Text style={styles.orphanTitle}>
                {`Found ${orphanReport.totalLocal} local & ${orphanReport.totalRemote} cloud orphaned rows:`}
              </Text>
              {orphanReport.groups.map((g) => (
                <Text key={g.table} style={styles.orphanLine}>
                  {`• ${g.table} (${g.fkCol}): ${g.localIds.length} local, ${g.remoteSyncIds.length} cloud`}
                </Text>
              ))}
              <Pressable
                onPress={handleDeleteOrphans}
                disabled={cleaningOrphans}
                style={[styles.dangerBtn, { marginTop: 8 }]}
              >
                {cleaningOrphans ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Delete Confirmed Orphans</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>

        {/* Actions Card */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <Pressable onPress={handleForceResync} disabled={busy} style={styles.actionRow}>
            <RefreshCw size={18} color={colors.primary[600]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.actionTitle, { color: colors.gray[900] }]}>Force Full Resync</Text>
              <Text style={[styles.actionSub, { color: colors.gray[500] }]}>
                Re-download and reconcile all 50 synced tables
              </Text>
            </View>
          </Pressable>

          {user && (
            <>
              <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
              <Pressable onPress={handleOpenEmailModal} style={styles.actionRow}>
                <Mail size={18} color={colors.primary[600]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: colors.gray[900] }]}>Change Email Address</Text>
                  <Text style={[styles.actionSub, { color: colors.gray[500] }]}>
                    Verify your new email with an 8-digit OTP code
                  </Text>
                </View>
              </Pressable>
            </>
          )}

          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <Pressable onPress={() => exportData()} style={styles.actionRow}>
            <Download size={18} color={colors.success[600]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.actionTitle, { color: colors.gray[900] }]}>Export Safety Backup (JSON)</Text>
              <Text style={[styles.actionSub, { color: colors.gray[500] }]}>
                Save a full local copy before major changes
              </Text>
            </View>
          </Pressable>

          <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
          <Pressable onPress={handleSignOut} style={styles.actionRow}>
            <LogOut size={18} color={colors.danger[500]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.actionTitle, { color: colors.danger[600] }]}>Sign Out</Text>
              <Text style={[styles.actionSub, { color: colors.gray[500] }]}>
                Syncs pending items first, then clears local device data
              </Text>
            </View>
          </Pressable>

          {user && (
            <>
              <View style={[styles.sep, { backgroundColor: colors.gray[100] }]} />
              <Pressable
                onPress={() => {
                  setDeleteConfirmText('');
                  setDeleteError(null);
                  setDeleteModalVisible(true);
                }}
                style={styles.actionRow}
              >
                <Trash2 size={18} color="#B91C1C" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: '#B91C1C' }]}>Delete Account & Cloud Data</Text>
                  <Text style={[styles.actionSub, { color: colors.gray[500] }]}>
                    Permanently deletes your login, all 50 cloud tables, and local data
                  </Text>
                </View>
              </Pressable>
            </>
          )}
        </View>

        {/* Recent Sync Logs */}
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.gray[200], borderRadius: radius.xl }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.gray[900] }]}>Recent Sync Activity</Text>
            {logs.length > 0 && (
              <Pressable onPress={handleClearLogs}>
                <Text style={{ fontSize: 12, fontFamily: Typography.family.bold, color: colors.primary[600] }}>
                  Clear Logs
                </Text>
              </Pressable>
            )}
          </View>
          {logs.length === 0 ? (
            <Text style={[styles.meta, { color: colors.gray[500] }]}>No sync runs recorded yet.</Text>
          ) : (
            logs.map((lg) => {
              const rowErrors = parseLogErrors(lg.errors_json);
              return (
                <View key={lg.id} style={styles.logItem}>
                  <View style={styles.logRow}>
                    {lg.status === 'ok' ? (
                      <CheckCircle2 size={14} color="#059669" />
                    ) : (
                      <AlertCircle size={14} color={lg.status === 'partial' ? '#D97706' : '#DC2626'} />
                    )}
                    <Text style={[styles.logText, { color: colors.gray[700] }]} numberOfLines={1}>
                      {`↑${lg.pushed} ↓${lg.pulled} · ${lg.status.toUpperCase()}`}
                    </Text>
                    <Text style={[styles.logTime, { color: colors.gray[400] }]}>
                      {formatDistanceToNow(lg.started_at_ms, { addSuffix: true })}
                    </Text>
                  </View>
                  {rowErrors.length > 0 && (
                    <Text style={styles.logErrDetail} numberOfLines={3}>
                      {rowErrors.join(' · ')}
                    </Text>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Change Email OTP Modal */}
      <Modal visible={emailModalVisible} transparent animationType="fade" onRequestClose={() => setEmailModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.white }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.gray[900], fontSize: 16 }]}>
                {emailStep === 'input' ? 'Change Email Address' : 'Enter 8-Digit Code'}
              </Text>
              <Pressable onPress={() => setEmailModalVisible(false)}>
                <X size={20} color={colors.gray[500]} />
              </Pressable>
            </View>

            {emailError && (
              <View style={styles.errBox}>
                <AlertCircle size={14} color="#B91C1C" />
                <Text style={styles.errText}>{emailError}</Text>
              </View>
            )}

            {emailStep === 'input' ? (
              <>
                <Text style={[styles.meta, { color: colors.gray[500] }]}>
                  We will send an 8-digit verification code to your new email address.
                </Text>
                <TextInput
                  value={newEmail}
                  onChangeText={setNewEmail}
                  placeholder="new-email@example.com"
                  placeholderTextColor="#64748B"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={styles.modalInput}
                />
                <Pressable
                  onPress={handleSendEmailChangeOtp}
                  disabled={emailBusy}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary[600], borderRadius: radius.md }]}
                >
                  {emailBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Send Verification Code</Text>}
                </Pressable>
              </>
            ) : (
              <>
                <Text style={[styles.meta, { color: colors.gray[500] }]}>
                  {`Enter the code sent to ${newEmail.trim().toLowerCase()}.`}
                </Text>
                <TextInput
                  value={emailOtp}
                  onChangeText={(t) => setEmailOtp(t.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH))}
                  placeholder="00000000"
                  placeholderTextColor="#64748B"
                  keyboardType="number-pad"
                  maxLength={OTP_LENGTH}
                  style={[styles.modalInput, { textAlign: 'center', letterSpacing: 6, fontSize: 20, fontFamily: Typography.family.bold }]}
                />
                <Pressable
                  onPress={handleVerifyEmailChangeOtp}
                  disabled={emailBusy}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary[600], borderRadius: radius.md }]}
                >
                  {emailBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Verify & Update Email</Text>}
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal visible={deleteModalVisible} transparent animationType="fade" onRequestClose={() => setDeleteModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.white }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: LightTokens.danger, fontSize: 16 }]}>Delete Account Permanently</Text>
              <Pressable
                onPress={() => setDeleteModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close Delete Account dialog"
                style={styles.modalCloseBtn}
                hitSlop={8}
              >
                <X size={20} color={colors.gray[500]} />
              </Pressable>
            </View>
            <Text style={[styles.meta, { color: colors.gray[600], lineHeight: 18 }]}>
              This action cannot be undone. It permanently deletes your login, all 50 synced cloud tables, and local device data. Type DELETE below to confirm.
            </Text>
            {deleteError && (
              <View style={styles.errBox}>
                <AlertCircle size={14} color="#B91C1C" />
                <Text style={styles.errText}>{deleteError}</Text>
              </View>
            )}
            <TextInput
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="Type DELETE"
              placeholderTextColor="#64748B"
              autoCapitalize="characters"
              style={styles.modalInput}
            />
            <Pressable onPress={handleConfirmDeleteAccount} disabled={deleteBusy} style={styles.dangerBtn}>
              {deleteBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Permanently Delete Account</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>

      <Snackbar visible={!!snackMsg} message={snackMsg || ''} onDismiss={() => setSnackMsg(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  iconBtn: { width: TouchTarget.compact, height: TouchTarget.compact, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalCloseBtn: { width: TouchTarget.compact, height: TouchTarget.compact, alignItems: 'center', justifyContent: 'center' },
  title: { ...TypeScale.h3 },
  scroll: { padding: Spacing.base, gap: Spacing.md, paddingBottom: 40 },
  card: { padding: Spacing.base, borderWidth: 1, gap: Spacing.md, ...Layout.shadows.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  avatarBox: { width: TouchTarget.compact, height: TouchTarget.compact, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  email: { ...TypeScale.bodyBold },
  meta: { ...TypeScale.caption },
  statsRow: { flexDirection: 'row', padding: Spacing.md, alignItems: 'center' },
  statCell: { flex: 1, gap: Spacing.xs },
  statDivider: { width: 1, height: 28, backgroundColor: LightTokens.border, marginHorizontal: Spacing.md },
  statLabel: { ...TypeScale.overline },
  statVal: { ...TypeScale.bodyBold },
  queuePanel: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  queueItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xs },
  queueTitle: { ...TypeScale.caption },
  queueSub: { ...TypeScale.overline, fontFamily: Typography.family.regular },
  smallBtn: { backgroundColor: LightTokens.surfaceAlt, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minHeight: 36, justifyContent: 'center', borderRadius: Radius.sm },
  smallBtnDanger: { backgroundColor: LightTokens.dangerSoft },
  smallBtnText: { ...TypeScale.caption, color: LightTokens.textPrimary },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: LightTokens.dangerSoft, padding: Spacing.md, borderRadius: Radius.md },
  errText: { flex: 1, ...TypeScale.caption, color: LightTokens.onDangerSoft },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, minHeight: TouchTarget.min, paddingVertical: Spacing.md },
  dangerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, minHeight: TouchTarget.min, paddingVertical: Spacing.md, borderRadius: Radius.md, backgroundColor: LightTokens.danger },
  primaryBtnText: { color: LightTokens.textInverse, ...TypeScale.bodyBold },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: TouchTarget.min, paddingVertical: Spacing.xs },
  actionTitle: { ...TypeScale.bodyBold },
  actionSub: { ...TypeScale.caption, marginTop: 2 },
  sep: { height: 1 },
  sectionTitle: { ...TypeScale.bodyBold },
  detailsHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md, paddingVertical: Spacing.xs },
  detailLabel: { ...TypeScale.caption },
  detailValue: { flex: 1, ...TypeScale.caption, fontFamily: Typography.family.bold, textAlign: 'right' },
  detailValueMono: { flex: 1, ...TypeScale.caption, textAlign: 'right' },
  orphanBox: { backgroundColor: LightTokens.warningSoft, borderColor: LightTokens.warning, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  orphanTitle: { ...TypeScale.caption, fontFamily: Typography.family.bold, color: LightTokens.onWarningSoft },
  orphanLine: { ...TypeScale.caption, color: LightTokens.onWarningSoft },
  logItem: { gap: 2, paddingVertical: Spacing.xs },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  logText: { flex: 1, ...TypeScale.caption },
  logTime: { ...TypeScale.caption },
  logErrDetail: { ...TypeScale.overline, fontFamily: Typography.family.regular, color: LightTokens.onDangerSoft, paddingLeft: Spacing.lg },
  modalBackdrop: { flex: 1, backgroundColor: LightTokens.overlay, justifyContent: 'center', padding: Spacing.base },
  modalCard: { borderRadius: Radius.xl, padding: Spacing.lg, gap: Spacing.md, ...Layout.shadows.lg },
  modalInput: { borderWidth: 1, borderColor: LightTokens.border, borderRadius: Radius.md, paddingHorizontal: Spacing.base, minHeight: TouchTarget.min, fontSize: 14, color: LightTokens.textPrimary, backgroundColor: LightTokens.surfaceAlt },
});
