import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Delete } from 'lucide-react-native';
import { Colors, Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import {
  savePin,
  setLockEnabled,
  setTimeoutMinutes,
  setBiometricEnabled,
  isPinSet,
} from '../../services/security/AppLockService';
import * as LocalAuthentication from 'expo-local-authentication';
import { Snackbar } from '../../components/Snackbar';

type SetupStep = 'create' | 'confirm' | 'biometric';

export default function SetupPinScreen() {
  const router = useRouter();
  const { colors, typography, radius, isDark } = useTheme();
  const [step, setStep] = useState<SetupStep>('create');
  const [firstPin, setFirstPin] = useState('');
  const [enteredDigits, setEnteredDigits] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [biometricAvailable, setBiometricAvailableState] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;
  const submittingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  // Check biometric availability when reaching that step
  const checkBiometric = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      setBiometricAvailableState(hasHardware && isEnrolled);
    } catch {
      setBiometricAvailableState(false);
    }
  };

  const triggerShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const handleDigit = async (digit: string) => {
    if (submittingRef.current || submitting) return;
    if (enteredDigits.length >= 4) return;
    const newDigits = [...enteredDigits, digit];
    setEnteredDigits(newDigits);

    if (newDigits.length === 4) {
      const pin = newDigits.join('');

      if (step === 'create') {
        setFirstPin(pin);
        setEnteredDigits([]);
        setErrorMsg('');
        setStep('confirm');
      } else if (step === 'confirm') {
        if (pin === firstPin) {
          submittingRef.current = true;
          setSubmitting(true);
          try {
            const hadPin = await isPinSet();
            await savePin(pin);
            await setLockEnabled(true);
            // Preserve existing timeout when changing an existing PIN
            if (!hadPin) {
              await setTimeoutMinutes(0);
            }
            setEnteredDigits([]);
            setErrorMsg('');
            await checkBiometric();
            setStep('biometric');
          } catch (err) {
            console.error('Failed to save PIN:', err);
            setEnteredDigits([]);
            setErrorMsg('Could not save PIN. Please try again.');
          } finally {
            submittingRef.current = false;
            setSubmitting(false);
          }
        } else {
          triggerShake();
          setEnteredDigits([]);
          setErrorMsg("PINs don't match. Try again.");
          setStep('create');
          setFirstPin('');
        }
      }
    } else {
      setErrorMsg('');
    }
  };

  const handleBackspace = () => {
    if (submittingRef.current || submitting) return;
    setEnteredDigits(prev => prev.slice(0, -1));
    setErrorMsg('');
  };

  const finishBiometricStep = async (enableBiometric: boolean) => {
    if (submittingRef.current || submitting) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await setBiometricEnabled(enableBiometric);
      setSnackbarMessage('App lock enabled');
      setSnackbarVisible(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        router.back();
      }, 800);
    } catch (err) {
      console.error('Failed to save biometric setting:', err);
      setSnackbarMessage('Failed to save biometric setting');
      setSnackbarVisible(true);
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleEnableBiometric = () => finishBiometricStep(true);
  const handleSkipBiometric = () => finishBiometricStep(false);

  const stepTitle = step === 'create' ? 'Create a PIN'
    : step === 'confirm' ? 'Confirm PIN'
    : 'Enable Biometric?';

  const stepSubtitle = step === 'create' ? 'Choose a 4-digit PIN'
    : step === 'confirm' ? 'Re-enter your PIN to confirm'
    : 'Use fingerprint or face unlock for faster access';

  if (step === 'biometric') {
    return (
      <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} disabled={submitting}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>

        <View style={[styles.bioCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
          <Text style={styles.bioIcon}>🔐</Text>
          <Text style={[styles.bioTitle, { color: colors.gray[900], fontSize: typography.size.xl }]}>Enable Biometric Unlock?</Text>
          <Text style={[styles.bioSubtitle, { color: colors.gray[500] }]}>
            Use fingerprint or face unlock for faster access to Gastos.
          </Text>

          {biometricAvailable ? (
            <>
              <TouchableOpacity
                style={[styles.enableBtn, { backgroundColor: colors.primary[600], borderRadius: radius.lg }, submitting && styles.disabledBtn]}
                onPress={handleEnableBiometric}
                disabled={submitting}
              >
                <Text style={[styles.enableBtnText, { color: '#FFFFFF' }]}>Enable</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.skipBtn}
                onPress={handleSkipBiometric}
                disabled={submitting}
              >
                <Text style={[styles.skipBtnText, { color: colors.gray[500] }]}>Skip</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={[styles.noBioText, { color: colors.gray[500] }]}>
                No biometric hardware enrolled on this device. Set up fingerprint or face unlock in phone settings first.
              </Text>
              <TouchableOpacity
                style={[styles.enableBtn, { backgroundColor: colors.primary[600], borderRadius: radius.lg }, submitting && styles.disabledBtn]}
                onPress={handleSkipBiometric}
                disabled={submitting}
              >
                <Text style={[styles.enableBtnText, { color: '#FFFFFF' }]}>Continue</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <Snackbar
          visible={snackbarVisible}
          message={snackbarMessage}
          onDismiss={() => setSnackbarVisible(false)}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} disabled={submitting}>
        <ArrowLeft size={24} color={colors.gray[900]} />
      </TouchableOpacity>

      <View style={styles.brandSection}>
        <Text style={[styles.stepTitle, { color: colors.gray[900], fontSize: typography.size.xxl }]}>{stepTitle}</Text>
        <Text style={[styles.stepSubtitle, { color: colors.gray[500], fontSize: typography.size.sm }]}>{stepSubtitle}</Text>
      </View>

      <Animated.View
        style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}
      >
        {[0, 1, 2, 3].map(i => (
          <View
            key={i}
            style={[
              styles.dot,
              i < enteredDigits.length
                ? { backgroundColor: colors.primary[600] }
                : { borderWidth: 2, borderColor: colors.gray[300], backgroundColor: 'transparent' },
            ]}
          />
        ))}
      </Animated.View>

      {!!errorMsg && <Text style={[styles.errorMsg, { color: isDark ? colors.danger[400] : '#F04438' }]}>{errorMsg}</Text>}

      <View style={styles.numpad}>
        {['1','2','3','4','5','6','7','8','9'].map(digit => (
          <TouchableOpacity
            key={digit}
            style={[styles.numKey, { backgroundColor: colors.white }]}
            onPress={() => handleDigit(digit)}
            disabled={submitting}
          >
            <Text style={[styles.numKeyText, { color: colors.gray[900] }]}>{digit}</Text>
          </TouchableOpacity>
        ))}
        <View style={[styles.numKey, { backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0 }]} />
        <TouchableOpacity
          style={[styles.numKey, { backgroundColor: colors.white }]}
          onPress={() => handleDigit('0')}
          disabled={submitting}
        >
          <Text style={[styles.numKeyText, { color: colors.gray[900] }]}>0</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.numKey, { backgroundColor: colors.white }]}
          onPress={handleBackspace}
          disabled={submitting}
        >
          <Delete size={24} color={colors.gray[700]} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray[50], alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  backBtn: { position: 'absolute', top: 60, left: 20, padding: 8 },
  brandSection: { alignItems: 'center', marginBottom: 48 },
  stepTitle: { fontSize: Typography.size.xxl, fontFamily: Typography.family.bold, color: Colors.gray[900], marginBottom: 8, textAlign: 'center' },
  stepSubtitle: { fontSize: Typography.size.sm, color: Colors.gray[500], fontFamily: Typography.family.regular, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', gap: 20, marginBottom: 16 },
  dot: { width: 16, height: 16, borderRadius: 8 },
  dotEmpty: { borderWidth: 2, borderColor: Colors.gray[300], backgroundColor: 'transparent' },
  dotFilled: { backgroundColor: Colors.primary[600] },
  errorMsg: { fontSize: Typography.size.sm, color: '#F04438', fontFamily: Typography.family.medium, marginBottom: 16, textAlign: 'center' },
  numpad: { flexDirection: 'row', flexWrap: 'wrap', width: 290, marginTop: 32, justifyContent: 'center' },
  numKey: { width: 80, height: 80, justifyContent: 'center', alignItems: 'center', margin: 8, borderRadius: 40, backgroundColor: Colors.white, ...Layout.shadows.sm },
  numKeyText: { fontSize: Typography.size.xxl, fontFamily: Typography.family.bold, color: Colors.gray[900] },
  bioCard: { alignItems: 'center', padding: 32, backgroundColor: Colors.white, borderRadius: Layout.radius.xl, ...Layout.shadows.md, width: '100%' },
  bioIcon: { fontSize: 64, marginBottom: 16 },
  bioTitle: { fontSize: Typography.size.xl, fontFamily: Typography.family.bold, color: Colors.gray[900], marginBottom: 12, textAlign: 'center' },
  bioSubtitle: { fontSize: Typography.size.md, color: Colors.gray[500], textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  enableBtn: { backgroundColor: Colors.primary[600], paddingHorizontal: 40, paddingVertical: 16, borderRadius: Layout.radius.lg, width: '100%', alignItems: 'center', marginBottom: 12 },
  disabledBtn: { opacity: 0.6 },
  enableBtnText: { color: Colors.white, fontSize: Typography.size.md, fontFamily: Typography.family.bold },
  skipBtn: { paddingHorizontal: 40, paddingVertical: 16, width: '100%', alignItems: 'center' },
  skipBtnText: { color: Colors.gray[500], fontSize: Typography.size.md, fontFamily: Typography.family.medium },
  noBioText: { fontSize: Typography.size.sm, color: Colors.gray[500], textAlign: 'center', lineHeight: 20, marginBottom: 24 },
});
