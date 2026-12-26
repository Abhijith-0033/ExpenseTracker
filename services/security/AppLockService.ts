import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

// Platform-safe SecureStore facade (web has no native SecureStore)
const SecureStore = {
  getItemAsync: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-secure-store') as typeof import('expo-secure-store');
    return mod.getItemAsync(key);
  },
  setItemAsync: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') return;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-secure-store') as typeof import('expo-secure-store');
    await mod.setItemAsync(key, value);
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') return;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-secure-store') as typeof import('expo-secure-store');
    await mod.deleteItemAsync(key);
  },
};

const getSecureStore = () => (Platform.OS === 'web' ? null : SecureStore);

// SecureStore keys — sensitive lock settings and credentials
export const LOCK_KEYS = {
  ENABLED:         'applock_enabled',          // 'true' | 'false'
  BIOMETRIC:       'applock_biometric',        // 'true' | 'false'
  TIMEOUT_MINUTES: 'applock_timeout_minutes',  // '0' | '1' | '5' | '15' | '60'
  LAST_UNLOCK:     'applock_last_unlock_ts',   // timestamp string
  BACKGROUNDED_AT: 'applock_backgrounded_at',  // timestamp string
};

const PIN_HASH_KEY = 'applock_pin_hash';
const FAILED_ATTEMPTS_KEY = 'applock_failed_attempts';
const LOCKOUT_UNTIL_KEY = 'applock_lockout_until';
const LOCKOUT_STREAK_KEY = 'applock_lockout_streak';

export const PIN_STRETCH_ROUNDS = 1000;
const SALT_BYTES = 16;
const V2_PREFIX = 'v2:';

export interface LockoutState {
  attempts: number;
  lockoutUntil: number;
  lockoutRemainingSeconds: number;
  isLockedOut: boolean;
}

/**
 * Constant-time string comparison to avoid timing side-channels.
 */
export const timingSafeEqual = (a: string, b: string): boolean => {
  const lenA = a.length;
  const lenB = b.length;
  const maxLen = Math.max(lenA, lenB);
  let diff = lenA ^ lenB;
  for (let i = 0; i < maxLen; i++) {
    const charA = i < lenA ? a.charCodeAt(i) : 0;
    const charB = i < lenB ? b.charCodeAt(i) : 0;
    diff |= charA ^ charB;
  }
  return diff === 0;
};

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const stretchPinDigest = async (
  pin: string,
  saltHex: string,
  rounds: number = PIN_STRETCH_ROUNDS
): Promise<string> => {
  let current = `${saltHex}:${pin}`;
  for (let i = 0; i < rounds; i++) {
    current = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${current}:${saltHex}`
    );
  }
  return current;
};

/**
 * Read a lock flag from SecureStore, migrating once from AsyncStorage if present.
 */
async function getSecureFlagWithMigration(key: string): Promise<string | null> {
  const SecureStore = getSecureStore();
  if (!SecureStore) return null;
  const secureVal = await SecureStore.getItemAsync(key);
  if (secureVal !== null) {
    return secureVal;
  }
  const legacyVal = await AsyncStorage.getItem(key);
  if (legacyVal !== null) {
    await SecureStore.setItemAsync(key, legacyVal);
    await AsyncStorage.removeItem(key);
  }
  return legacyVal;
}

export const hashPin = async (pin: string): Promise<string> => {
  const saltBytes = await Crypto.getRandomBytesAsync(SALT_BYTES);
  const saltHex = bytesToHex(saltBytes);
  const digest = await stretchPinDigest(pin, saltHex, PIN_STRETCH_ROUNDS);
  return `${V2_PREFIX}${saltHex}:${digest}`;
};

export const savePin = async (pin: string): Promise<void> => {
  const hash = await hashPin(pin);
  await SecureStore.setItemAsync(PIN_HASH_KEY, hash);
};

export const verifyPin = async (enteredPin: string): Promise<boolean> => {
  if (!enteredPin) return false;

  const storedHash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  if (!storedHash) return false;

  if (storedHash.startsWith(V2_PREFIX)) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedDigest] = parts;
    if (!saltHex || !expectedDigest) return false;

    const actualDigest = await stretchPinDigest(enteredPin, saltHex, PIN_STRETCH_ROUNDS);
    return timingSafeEqual(actualDigest, expectedDigest);
  }

  // Legacy unsalted SHA-256 verification with transparent upgrade to v2
  const legacyHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    enteredPin
  );
  const matched = timingSafeEqual(legacyHash, storedHash);
  if (matched) {
    try {
      await savePin(enteredPin);
    } catch (err) {
      console.warn('Failed to upgrade legacy PIN hash:', err);
    }
  }
  return matched;
};

export const resetFailedAttempts = async (): Promise<void> => {
  await Promise.all([
    SecureStore.deleteItemAsync(FAILED_ATTEMPTS_KEY),
    SecureStore.deleteItemAsync(LOCKOUT_UNTIL_KEY),
    SecureStore.deleteItemAsync(LOCKOUT_STREAK_KEY),
  ]);
};

export const getLockoutState = async (): Promise<LockoutState> => {
  const [attemptsRaw, untilRaw] = await Promise.all([
    SecureStore.getItemAsync(FAILED_ATTEMPTS_KEY),
    SecureStore.getItemAsync(LOCKOUT_UNTIL_KEY),
  ]);

  const parsedAttempts = attemptsRaw !== null ? parseInt(attemptsRaw, 10) : 0;
  const attempts = Number.isFinite(parsedAttempts) && parsedAttempts >= 0 ? parsedAttempts : 0;

  const parsedUntil = untilRaw !== null ? parseInt(untilRaw, 10) : 0;
  const lockoutUntil = Number.isFinite(parsedUntil) && parsedUntil > 0 ? parsedUntil : 0;

  const now = Date.now();
  if (lockoutUntil > now) {
    return {
      attempts,
      lockoutUntil,
      lockoutRemainingSeconds: Math.ceil((lockoutUntil - now) / 1000),
      isLockedOut: true,
    };
  }

  // Lockout expired — reset attempt counter while preserving streak until unlock
  if (lockoutUntil > 0) {
    await Promise.all([
      SecureStore.deleteItemAsync(FAILED_ATTEMPTS_KEY),
      SecureStore.deleteItemAsync(LOCKOUT_UNTIL_KEY),
    ]);
    return {
      attempts: 0,
      lockoutUntil: 0,
      lockoutRemainingSeconds: 0,
      isLockedOut: false,
    };
  }

  return {
    attempts,
    lockoutUntil: 0,
    lockoutRemainingSeconds: 0,
    isLockedOut: false,
  };
};

export const recordFailedAttempt = async (
  maxAttempts: number = 5,
  baseSeconds: number = 30
): Promise<LockoutState> => {
  const current = await getLockoutState();
  if (current.isLockedOut) {
    return current;
  }

  const streakRaw = await SecureStore.getItemAsync(LOCKOUT_STREAK_KEY);
  const parsedStreak = streakRaw !== null ? parseInt(streakRaw, 10) : 0;
  const streak = Number.isFinite(parsedStreak) && parsedStreak >= 0 ? parsedStreak : 0;

  const newAttempts = current.attempts + 1;
  if (newAttempts >= maxAttempts) {
    const newStreak = streak + 1;
    const multiplier = Math.min(Math.pow(2, newStreak - 1), 16);
    const lockoutSeconds = baseSeconds * multiplier;
    const lockoutUntil = Date.now() + lockoutSeconds * 1000;

    await Promise.all([
      SecureStore.setItemAsync(FAILED_ATTEMPTS_KEY, String(newAttempts)),
      SecureStore.setItemAsync(LOCKOUT_UNTIL_KEY, String(lockoutUntil)),
      SecureStore.setItemAsync(LOCKOUT_STREAK_KEY, String(newStreak)),
    ]);

    return {
      attempts: newAttempts,
      lockoutUntil,
      lockoutRemainingSeconds: lockoutSeconds,
      isLockedOut: true,
    };
  }

  await SecureStore.setItemAsync(FAILED_ATTEMPTS_KEY, String(newAttempts));
  return {
    attempts: newAttempts,
    lockoutUntil: 0,
    lockoutRemainingSeconds: 0,
    isLockedOut: false,
  };
};

export const clearPin = async (): Promise<void> => {
  await Promise.all([
    SecureStore.deleteItemAsync(PIN_HASH_KEY),
    resetFailedAttempts(),
  ]);
};

export const isLockEnabled = async (): Promise<boolean> => {
  if (Platform.OS === 'web') return false;
  const [val, pinHash] = await Promise.all([
    getSecureFlagWithMigration(LOCK_KEYS.ENABLED),
    SecureStore.getItemAsync(PIN_HASH_KEY),
  ]);
  return val === 'true' && !!pinHash;
};

export const setLockEnabled = async (enabled: boolean): Promise<void> => {
  await SecureStore.setItemAsync(LOCK_KEYS.ENABLED, enabled ? 'true' : 'false');
  await AsyncStorage.removeItem(LOCK_KEYS.ENABLED);
};

export const isBiometricEnabled = async (): Promise<boolean> => {
  const val = await getSecureFlagWithMigration(LOCK_KEYS.BIOMETRIC);
  return val === 'true';
};

export const setBiometricEnabled = async (enabled: boolean): Promise<void> => {
  await SecureStore.setItemAsync(LOCK_KEYS.BIOMETRIC, enabled ? 'true' : 'false');
  await AsyncStorage.removeItem(LOCK_KEYS.BIOMETRIC);
};

export const getTimeoutMinutes = async (): Promise<number> => {
  const val = await getSecureFlagWithMigration(LOCK_KEYS.TIMEOUT_MINUTES);
  if (val === null) return 0;
  const parsed = parseInt(val, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

export const setTimeoutMinutes = async (minutes: number): Promise<void> => {
  const safeMinutes = Number.isFinite(minutes) && minutes >= 0 ? Math.floor(minutes) : 0;
  await SecureStore.setItemAsync(LOCK_KEYS.TIMEOUT_MINUTES, String(safeMinutes));
  await AsyncStorage.removeItem(LOCK_KEYS.TIMEOUT_MINUTES);
};

export const recordUnlock = async (): Promise<void> => {
  await SecureStore.setItemAsync(LOCK_KEYS.LAST_UNLOCK, String(Date.now()));
  await AsyncStorage.removeItem(LOCK_KEYS.LAST_UNLOCK);
};

export const recordBackground = async (ts?: number): Promise<void> => {
  const timestamp = typeof ts === 'number' && Number.isFinite(ts) ? ts : Date.now();
  await SecureStore.setItemAsync(LOCK_KEYS.BACKGROUNDED_AT, String(timestamp));
  await AsyncStorage.removeItem(LOCK_KEYS.BACKGROUNDED_AT);
};

export const shouldLockAfterBackground = async (
  fallbackBgAtMs?: number | null
): Promise<boolean> => {
  const enabled = await isLockEnabled();
  if (!enabled) return false;

  const timeoutMinutes = await getTimeoutMinutes();
  if (timeoutMinutes === 0) return true; // Always lock

  const bgAtRaw = await getSecureFlagWithMigration(LOCK_KEYS.BACKGROUNDED_AT);
  let bgAt = bgAtRaw !== null ? parseInt(bgAtRaw, 10) : NaN;
  if (!Number.isFinite(bgAt) && typeof fallbackBgAtMs === 'number' && Number.isFinite(fallbackBgAtMs)) {
    bgAt = fallbackBgAtMs;
  }

  // Fail closed when background timestamp is missing/corrupt or clock rolled back
  if (!Number.isFinite(bgAt)) return true;
  const elapsedMs = Date.now() - bgAt;
  if (elapsedMs < 0) return true;

  const elapsedMinutes = elapsedMs / 1000 / 60;
  return elapsedMinutes >= timeoutMinutes;
};

export const isPinSet = async (): Promise<boolean> => {
  const hash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  return !!hash;
};
