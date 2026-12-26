import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
  StatusBar
} from 'react-native';
import { useRouter } from 'expo-router';
import { Delete, Fingerprint } from 'lucide-react-native';
import { Typography, Layout } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import {
  verifyPin,
  isBiometricEnabled,
  recordUnlock,
  getLockoutState,
  recordFailedAttempt,
  resetFailedAttempts,
} from '../../services/security/AppLockService';
import * as LocalAuthentication from 'expo-local-authentication';

interface LockScreenProps {
  onUnlock?: () => void;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

export default function LockScreen({ onUnlock }: LockScreenProps) {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [enteredDigits, setEnteredDigits] = useState<string[]>([]); // max 4
  const [, setAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  const verifyingRef = useRef(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  const triggerShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  };

  const completeUnlock = useCallback(async () => {
    await resetFailedAttempts();
    await recordUnlock();
    if (onUnlock) {
      onUnlock();
    } else {
      router.replace('/(tabs)' as any);
    }
  }, [onUnlock, router]);

  const triggerBiometric = useCallback(async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Gastos',
        cancelLabel: 'Use PIN instead',
        disableDeviceFallback: false,
      });
      if (result.success) {
        await completeUnlock();
      }
      // If cancelled or error: do nothing — PIN entry remains visible
    } catch (_) {
      // Fail silently
    }
  }, [completeUnlock]);

  // Load persisted lockout state + check biometric on mount
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const [lockoutState, bioEnabled, hasHardware, isEnrolled] = await Promise.all([
          getLockoutState(),
          isBiometricEnabled(),
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ]);

        if (cancelled) return;

        setAttempts(lockoutState.attempts);
        if (lockoutState.isLockedOut) {
          setLockoutUntil(lockoutState.lockoutUntil);
          setLockoutRemaining(lockoutState.lockoutRemainingSeconds);
          setErrorMsg(`Too many attempts. Try again in ${lockoutState.lockoutRemainingSeconds}s.`);
        }

        if (bioEnabled && hasHardware && isEnrolled) {
          setBiometricAvailable(true);
          triggerBiometric();
        }
      } catch (err) {
        console.warn('LockScreen init failed:', err);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [triggerBiometric]);

  // Lockout countdown timer driven by persisted lockoutUntil timestamp
  useEffect(() => {
    if (!lockoutUntil || lockoutUntil <= Date.now()) {
      setLockoutRemaining(0);
      return;
    }

    const syncCountdown = () => {
      const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockoutRemaining(0);
        setLockoutUntil(0);
        setAttempts(0);
        setErrorMsg('');
        return false;
      }
      setLockoutRemaining(remaining);
      return true;
    };

    syncCountdown();
    const timer = setInterval(() => {
      if (!syncCountdown()) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [lockoutUntil]);

  const handleDigit = async (digit: string) => {
    if (verifyingRef.current) return;
    if (lockoutRemaining > 0 || (lockoutUntil > 0 && lockoutUntil > Date.now())) return;
    if (enteredDigits.length >= 4) return;

    const newDigits = [...enteredDigits, digit];
    setEnteredDigits(newDigits);

    if (newDigits.length === 4) {
      verifyingRef.current = true;
      try {
        const pin = newDigits.join('');
        const isCorrect = await verifyPin(pin);

        if (isCorrect) {
          setEnteredDigits([]);
          await completeUnlock();
        } else {
          const lockoutState = await recordFailedAttempt(MAX_ATTEMPTS, LOCKOUT_SECONDS);
          setAttempts(lockoutState.attempts);
          triggerShake();
          setEnteredDigits([]);

          if (lockoutState.isLockedOut) {
            setLockoutUntil(lockoutState.lockoutUntil);
            setLockoutRemaining(lockoutState.lockoutRemainingSeconds);
            setErrorMsg(`Too many attempts. Try again in ${lockoutState.lockoutRemainingSeconds} seconds.`);
          } else {
            const remainingAttempts = Math.max(0, MAX_ATTEMPTS - lockoutState.attempts);
            setErrorMsg(
              `Incorrect PIN. ${remainingAttempts} attempt${remainingAttempts !== 1 ? 's' : ''} remaining.`
            );
          }
        }
      } catch (err) {
        console.error('PIN verification failed:', err);
        setEnteredDigits([]);
        setErrorMsg('Unable to verify PIN. Please try again.');
      } finally {
        verifyingRef.current = false;
      }
    } else {
      setErrorMsg('');
    }
  };

  const handleBackspace = () => {
    if (verifyingRef.current) return;
    if (lockoutRemaining > 0 || (lockoutUntil > 0 && lockoutUntil > Date.now())) return;
    setEnteredDigits(prev => prev.slice(0, -1));
    setErrorMsg('');
  };

  const filledCount = enteredDigits.length;

  return (
    <View style={[styles.container, { backgroundColor: colors.gray[50] }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />

      {/* App branding */}
      <View style={styles.brandSection}>
        <View style={[styles.logoBox, { backgroundColor: colors.primary[600] }]}>
          <Text style={styles.logoText}>G</Text>
        </View>
        <Text style={[styles.appName, { color: colors.gray[900] }]}>Gastos</Text>
        <Text style={[styles.subtitle, { color: colors.gray[500] }]}>
          {lockoutRemaining > 0
            ? `Try again in ${lockoutRemaining}s`
            : 'Enter your PIN to continue'}
        </Text>
      </View>

      {/* PIN Dots */}
      <Animated.View
        style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}
      >
        {[0, 1, 2, 3].map(i => (
          <View
            key={i}
            style={[
              styles.dot,
              i < filledCount
                ? { backgroundColor: colors.primary[600] }
                : [styles.dotEmpty, { borderColor: colors.gray[300] }],
            ]}
          />
        ))}
      </Animated.View>

      {/* Error message */}
      {!!errorMsg && (
        <Text style={[styles.errorMsg, { color: colors.danger[500] }]}>{errorMsg}</Text>
      )}

      {/* Number Pad */}
      <View style={styles.numpad}>
        {['1','2','3','4','5','6','7','8','9'].map(digit => (
          <TouchableOpacity
            key={digit}
            style={[styles.numKey, { backgroundColor: colors.white }]}
            onPress={() => handleDigit(digit)}
            disabled={lockoutRemaining > 0}
          >
            <Text style={[styles.numKeyText, { color: colors.gray[900] }]}>{digit}</Text>
          </TouchableOpacity>
        ))}

        {/* Bottom row: [biometric] [0] [backspace] */}
        {biometricAvailable ? (
          <TouchableOpacity style={[styles.numKey, { backgroundColor: colors.white }]} onPress={triggerBiometric}>
            <Fingerprint size={26} color={colors.primary[600]} />
          </TouchableOpacity>
        ) : (
          <View style={styles.numKey} />
        )}

        <TouchableOpacity
          style={[styles.numKey, { backgroundColor: colors.white }]}
          onPress={() => handleDigit('0')}
          disabled={lockoutRemaining > 0}
        >
          <Text style={[styles.numKeyText, { color: colors.gray[900] }]}>0</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.numKey, { backgroundColor: colors.white }]}
          onPress={handleBackspace}
          disabled={lockoutRemaining > 0}
        >
          <Delete size={24} color={colors.gray[700]} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 48,
  },
  logoBox: {
    width: 80,
    height: 80,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    ...Layout.shadows.lg,
  },
  logoText: {
    fontSize: 40,
    fontFamily: Typography.family.bold,
    color: '#FFFFFF',
  },
  appName: {
    fontSize: Typography.size.xxl,
    fontFamily: Typography.family.bold,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 16,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  dotEmpty: {
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  errorMsg: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    marginBottom: 16,
    textAlign: 'center',
  },
  numpad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 290,
    marginTop: 32,
    justifyContent: 'center',
  },
  numKey: {
    width: 80,
    height: 80,
    justifyContent: 'center',
    alignItems: 'center',
    margin: 8,
    borderRadius: 40,
    ...Layout.shadows.sm,
  },
  numKeyText: {
    fontSize: Typography.size.xxl,
    fontFamily: Typography.family.bold,
  },
});
