import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Switch, Alert, Modal, TextInput, ActivityIndicator
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { ArrowLeft, Lock, Fingerprint, Clock, Key, Trash2 } from 'lucide-react-native';
import { Colors, Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import {
  isLockEnabled, setLockEnabled, isBiometricEnabled, setBiometricEnabled,
  getTimeoutMinutes, setTimeoutMinutes, clearPin, isPinSet,
  verifyPin, getLockoutState, recordFailedAttempt, resetFailedAttempts
} from '../../services/security/AppLockService';
import * as LocalAuthentication from 'expo-local-authentication';
import { Snackbar } from '../../components/Snackbar';

const TIMEOUT_OPTIONS = [
  { label: 'Immediately', val: 0 },
  { label: 'After 1 minute', val: 1 },
  { label: 'After 5 minutes', val: 5 },
  { label: 'After 15 minutes', val: 15 },
  { label: 'After 1 hour', val: 60 },
];

type PendingAction = 'disable' | 'change' | 'remove' | null;

export default function AppLockSettingsScreen() {
  const router = useRouter();
  const { colors, typography, radius, isDark } = useTheme();
  const [lockEnabled, setLockEnabledState] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [timeoutMinutes, setTimeoutMinutesState] = useState(0);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [showTimerPicker, setShowTimerPicker] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');

  // Identity verification modal state
  const [verifyModalVisible, setVerifyModalVisible] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const verifyingRef = useRef(false);

  const showNotice = useCallback((message: string) => {
    setSnackbarMessage(message);
    setSnackbarVisible(true);
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const [enabled, bio, timeout, pinSet, hasHardware, isEnrolled] = await Promise.all([
        isLockEnabled(),
        isBiometricEnabled(),
        getTimeoutMinutes(),
        isPinSet(),
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      setLockEnabledState(enabled);
      setBiometricEnabledState(bio);
      setTimeoutMinutesState(timeout);
      setPinConfigured(pinSet);
      setBiometricAvailable(hasHardware && isEnrolled);
    } catch (err) {
      console.error('Failed to load App Lock settings:', err);
      showNotice('Failed to load security settings');
    }
  }, [showNotice]);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
    }, [loadSettings])
  );

  const executeVerifiedAction = useCallback(async (action: PendingAction) => {
    try {
      if (action === 'disable') {
        await setLockEnabled(false);
        await clearPin();
        setLockEnabledState(false);
        setPinConfigured(false);
        showNotice('App lock disabled');
      } else if (action === 'remove') {
        await setLockEnabled(false);
        await clearPin();
        setLockEnabledState(false);
        setPinConfigured(false);
        showNotice('App lock removed');
      } else if (action === 'change') {
        router.push('/security/setup-pin' as any);
      }
    } catch (err) {
      console.error('Security action failed:', err);
      showNotice('Failed to update app lock settings');
    }
  }, [router, showNotice]);

  const requestVerification = useCallback(async (action: PendingAction) => {
    if (!action) return;
    try {
      if (biometricEnabled && biometricAvailable) {
        const bioResult = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Verify your identity',
          cancelLabel: 'Use PIN instead',
          disableDeviceFallback: false,
        });
        if (bioResult.success) {
          await resetFailedAttempts();
          await executeVerifiedAction(action);
          return;
        }
      }

      const lockout = await getLockoutState();
      setVerifyPinInput('');
      setVerifyError(
        lockout.isLockedOut
          ? `Too many attempts. Try again in ${lockout.lockoutRemainingSeconds}s.`
          : ''
      );
      setPendingAction(action);
      setVerifyModalVisible(true);
    } catch (err) {
      console.error('Identity verification error:', err);
      setVerifyPinInput('');
      setVerifyError('');
      setPendingAction(action);
      setVerifyModalVisible(true);
    }
  }, [biometricAvailable, biometricEnabled, executeVerifiedAction]);

  const handleVerifyPinSubmit = async () => {
    if (verifyingRef.current) return;
    if (verifyPinInput.length !== 4) {
      setVerifyError('Enter your 4-digit PIN.');
      return;
    }

    verifyingRef.current = true;
    setIsVerifying(true);
    try {
      const lockout = await getLockoutState();
      if (lockout.isLockedOut) {
        setVerifyError(`Too many attempts. Try again in ${lockout.lockoutRemainingSeconds}s.`);
        setVerifyPinInput('');
        return;
      }

      const ok = await verifyPin(verifyPinInput);
      if (ok) {
        await resetFailedAttempts();
        const actionToRun = pendingAction;
        setVerifyModalVisible(false);
        setPendingAction(null);
        setVerifyPinInput('');
        setVerifyError('');
        await executeVerifiedAction(actionToRun);
      } else {
        const nextLockout = await recordFailedAttempt(5, 30);
        setVerifyPinInput('');
        if (nextLockout.isLockedOut) {
          setVerifyError(`Too many attempts. Try again in ${nextLockout.lockoutRemainingSeconds}s.`);
        } else {
          setVerifyError(`Incorrect PIN. ${Math.max(0, 5 - nextLockout.attempts)} attempts remaining.`);
        }
      }
    } catch (err) {
      console.error('PIN verification failed:', err);
      setVerifyError('Verification failed. Please try again.');
    } finally {
      verifyingRef.current = false;
      setIsVerifying(false);
    }
  };

  const handleCancelVerifyModal = () => {
    if (isVerifying) return;
    setVerifyModalVisible(false);
    setPendingAction(null);
    setVerifyPinInput('');
    setVerifyError('');
  };

  const handleToggleLock = async (value: boolean) => {
    try {
      if (!value) {
        Alert.alert(
          'Disable App Lock',
          'Anyone with access to your phone will be able to view your financial data.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Disable',
              style: 'destructive',
              onPress: () => {
                void requestVerification('disable');
              },
            },
          ]
        );
      } else {
        router.push('/security/setup-pin' as any);
      }
    } catch (err) {
      console.error('Toggle lock failed:', err);
      showNotice('Failed to update app lock');
    }
  };

  const handleToggleBiometric = async (value: boolean) => {
    try {
      await setBiometricEnabled(value);
      setBiometricEnabledState(value);
    } catch (err) {
      console.error('Toggle biometric failed:', err);
      showNotice('Failed to update biometric setting');
    }
  };

  const handleSelectTimeout = async (minutes: number) => {
    try {
      await setTimeoutMinutes(minutes);
      setTimeoutMinutesState(minutes);
      setShowTimerPicker(false);
    } catch (err) {
      console.error('Update timeout failed:', err);
      showNotice('Failed to update auto-lock timer');
    }
  };

  const handleChangePIN = () => {
    void requestVerification('change');
  };

  const handleRemovePIN = () => {
    Alert.alert(
      'Remove PIN',
      'This will disable app lock entirely.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void requestVerification('remove');
          },
        },
      ]
    );
  };

  const currentTimeoutLabel = TIMEOUT_OPTIONS.find(o => o.val === timeoutMinutes)?.label || 'Immediately';
  const rowIconBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(16,24,40,0.08)';

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <View style={[styles.header, { backgroundColor: colors.white }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900], fontSize: typography.size.xl }]}>App Lock</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {!pinConfigured ? (
          // Setup card
          <View style={[styles.setupCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
            <View style={[styles.setupIconBox, { backgroundColor: isDark ? `${colors.primary[500]}22` : colors.primary[50] }]}>
              <Lock size={48} color={colors.primary[600]} />
            </View>
            <Text style={[styles.setupTitle, { color: colors.gray[900] }]}>Secure Your Finances</Text>
            <Text style={[styles.setupSubtitle, { color: colors.gray[500] }]}>
              Set a PIN to protect your account balances, loan details, and transaction history.
            </Text>
            <TouchableOpacity
              style={[styles.setupBtn, { backgroundColor: colors.primary[600], borderRadius: radius.lg }]}
              onPress={() => router.push('/security/setup-pin' as any)}
            >
              <Text style={[styles.setupBtnText, { color: '#FFFFFF' }]}>Set Up PIN</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Master Toggle */}
            <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
              <View style={[styles.row, { borderBottomColor: colors.gray[100] }]}>
                <View style={[styles.rowIcon, { backgroundColor: rowIconBg }]}>
                  <Lock size={20} color={colors.gray[900]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowText, { color: colors.gray[900] }]}>App Lock</Text>
                  <Text style={[styles.rowSubtext, { color: colors.gray[500] }]}>Require PIN to open app</Text>
                </View>
                <Switch
                  value={lockEnabled}
                  onValueChange={handleToggleLock}
                  trackColor={{ true: colors.primary[500], false: colors.gray[200] }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            {lockEnabled && (
              <>
                {/* Biometric */}
                <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                  <View style={[styles.row, { borderBottomWidth: 0 }]}>
                    <View style={[styles.rowIcon, { backgroundColor: rowIconBg }]}>
                      <Fingerprint size={20} color={colors.gray[900]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowText, { color: colors.gray[900] }]}>Biometric Unlock</Text>
                      <Text style={[styles.rowSubtext, { color: colors.gray[500] }]}>
                        {biometricAvailable
                          ? 'Use fingerprint or face unlock'
                          : 'Set up fingerprint/face in phone settings first'}
                      </Text>
                    </View>
                    <Switch
                      value={biometricEnabled}
                      onValueChange={handleToggleBiometric}
                      disabled={!biometricAvailable}
                      trackColor={{ true: colors.primary[500], false: colors.gray[200] }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>

                {/* Auto-Lock Timer */}
                <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                  <TouchableOpacity style={[styles.row, { borderBottomColor: colors.gray[100] }]} onPress={() => setShowTimerPicker(!showTimerPicker)}>
                    <View style={[styles.rowIcon, { backgroundColor: rowIconBg }]}>
                      <Clock size={20} color={colors.gray[900]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowText, { color: colors.gray[900] }]}>Auto-Lock Timer</Text>
                      <Text style={[styles.rowSubtext, { color: colors.gray[500] }]}>{currentTimeoutLabel}</Text>
                    </View>
                  </TouchableOpacity>

                  {showTimerPicker && (
                    <View style={styles.timerOptions}>
                      {TIMEOUT_OPTIONS.map(opt => (
                        <TouchableOpacity
                          key={opt.val}
                          style={[
                            styles.timerOption,
                            { borderRadius: radius.md },
                            opt.val === timeoutMinutes && {
                              backgroundColor: isDark ? `${colors.primary[500]}28` : colors.primary[100],
                            },
                          ]}
                          onPress={() => handleSelectTimeout(opt.val)}
                        >
                          <Text style={[
                            styles.timerOptionText,
                            { color: colors.gray[700] },
                            opt.val === timeoutMinutes && {
                              color: isDark ? colors.primary[300] : colors.primary[600],
                              fontFamily: Typography.family.bold,
                            },
                          ]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                {/* Change PIN */}
                <View style={[styles.section, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
                  <TouchableOpacity style={[styles.row, { borderBottomColor: colors.gray[100] }]} onPress={handleChangePIN}>
                    <View style={[styles.rowIcon, { backgroundColor: rowIconBg }]}>
                      <Key size={20} color={colors.gray[900]} />
                    </View>
                    <Text style={[styles.rowText, { color: colors.gray[900] }]}>Change PIN</Text>
                  </TouchableOpacity>

                  {/* Remove PIN */}
                  <TouchableOpacity style={[styles.row, { borderBottomWidth: 0 }]} onPress={handleRemovePIN}>
                    <View style={[styles.rowIcon, { backgroundColor: isDark ? 'rgba(212, 77, 77, 0.18)' : colors.danger[50] }]}>
                      <Trash2 size={20} color={isDark ? colors.danger[400] : colors.danger[600]} />
                    </View>
                    <Text style={[styles.rowText, { color: isDark ? colors.danger[400] : colors.danger[600] }]}>Remove PIN</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      <Modal
        visible={verifyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCancelVerifyModal}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
            <Text style={[styles.modalTitle, { color: colors.gray[900] }]}>Enter Current PIN</Text>
            <Text style={[styles.modalSubtitle, { color: colors.gray[500] }]}>Verify your PIN to continue.</Text>
            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.gray[50],
                  borderColor: colors.gray[200],
                  color: colors.gray[900],
                  borderRadius: radius.md,
                },
              ]}
              value={verifyPinInput}
              onChangeText={(text) => {
                setVerifyPinInput(text.replace(/[^0-9]/g, '').slice(0, 4));
                if (verifyError) setVerifyError('');
              }}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              placeholder="••••"
              placeholderTextColor={colors.gray[400]}
              autoFocus
            />
            {!!verifyError && <Text style={[styles.modalError, { color: isDark ? colors.danger[400] : colors.danger[600] }]}>{verifyError}</Text>}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { backgroundColor: colors.gray[100], borderRadius: radius.md }]}
                onPress={handleCancelVerifyModal}
                disabled={isVerifying}
              >
                <Text style={[styles.modalCancelText, { color: colors.gray[700] }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  { backgroundColor: colors.primary[600], borderRadius: radius.md },
                  isVerifying && styles.modalConfirmDisabled,
                ]}
                onPress={handleVerifyPinSubmit}
                disabled={isVerifying}
              >
                {isVerifying ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={[styles.modalConfirmText, { color: '#FFFFFF' }]}>Verify</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Snackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        onDismiss={() => setSnackbarVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray[50] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 20, backgroundColor: Colors.white },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900] },
  scrollView: { flex: 1, paddingHorizontal: 16, paddingTop: 24 },
  section: { backgroundColor: Colors.white, borderRadius: Layout.radius.lg, marginBottom: 16, overflow: 'hidden', ...Layout.shadows.sm },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: Colors.gray[100] },
  rowIcon: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  rowText: { fontSize: Typography.size.md, fontFamily: Typography.family.medium, color: Colors.gray[900], flex: 1 },
  rowSubtext: { fontSize: Typography.size.sm, color: Colors.gray[500], marginTop: 2 },
  timerOptions: { paddingHorizontal: 16, paddingBottom: 12 },
  timerOption: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: Layout.radius.md, marginBottom: 4 },
  timerOptionSelected: { backgroundColor: Colors.primary[100] },
  timerOptionText: { fontSize: Typography.size.md, color: Colors.gray[700], fontFamily: Typography.family.medium },
  timerOptionTextSelected: { color: Colors.primary[600], fontFamily: Typography.family.bold },
  setupCard: { alignItems: 'center', backgroundColor: Colors.white, borderRadius: Layout.radius.xl, padding: 32, marginTop: 24, ...Layout.shadows.md },
  setupIconBox: { width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.primary[50], justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  setupTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900], marginBottom: 12, textAlign: 'center' },
  setupSubtitle: { fontSize: Typography.size.md, color: Colors.gray[500], textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  setupBtn: { backgroundColor: Colors.primary[600], paddingHorizontal: 40, paddingVertical: 16, borderRadius: Layout.radius.lg, width: '100%', alignItems: 'center' },
  setupBtnText: { color: Colors.white, fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 340, backgroundColor: Colors.white, borderRadius: Layout.radius.xl, padding: 24, ...Layout.shadows.lg },
  modalTitle: { fontSize: Typography.size.lg, fontFamily: Typography.family.bold, color: Colors.gray[900], textAlign: 'center', marginBottom: 6 },
  modalSubtitle: { fontSize: Typography.size.sm, fontFamily: Typography.family.regular, color: Colors.gray[500], textAlign: 'center', marginBottom: 16 },
  modalInput: { backgroundColor: Colors.gray[50], borderWidth: 1, borderColor: Colors.gray[200], borderRadius: Layout.radius.md, paddingVertical: 12, paddingHorizontal: 16, fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900], textAlign: 'center', letterSpacing: 12, marginBottom: 12 },
  modalError: { fontSize: Typography.size.xs, fontFamily: Typography.family.medium, color: Colors.danger[600], textAlign: 'center', marginBottom: 12 },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  modalCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: Layout.radius.md, backgroundColor: Colors.gray[100], alignItems: 'center' },
  modalCancelText: { fontSize: Typography.size.md, fontFamily: Typography.family.medium, color: Colors.gray[700] },
  modalConfirmBtn: { flex: 1, paddingVertical: 12, borderRadius: Layout.radius.md, backgroundColor: Colors.primary[600], alignItems: 'center' },
  modalConfirmDisabled: { opacity: 0.7 },
  modalConfirmText: { fontSize: Typography.size.md, fontFamily: Typography.family.bold, color: Colors.white },
});
