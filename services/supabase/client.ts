import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Public Supabase client defaults (publishable key only — never put service_role in client code).
// Ensures EAS/Gradle release builds always connect even when gitignored .env isn't uploaded.
const DEFAULT_SUPABASE_URL = 'https://jolaropedsdrzxqpmswz.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Xz6k5tHD_Aceg8WsHySFCA_RPhud5cJ';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const getSupabaseUrl = (): string => SUPABASE_URL;

export const isSyncFeatureEnabled = (): boolean => {
  return process.env.EXPO_PUBLIC_SYNC_ENABLED !== 'false';
};

export const isSupabaseConfigured = (): boolean => {
  return (
    isSyncFeatureEnabled() &&
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_URL.includes('YOUR_PROJECT_REF')
  );
};

// Platform-safe auth storage adapter:
// - Web: window.localStorage (guarded for SSR / static export)
// - Native: AsyncStorage (avoids Android SecureStore 2KB limit for JWT sessions)
const storageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (Platform.OS === 'web') {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        return window.localStorage.getItem(key);
      }
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (Platform.OS === 'web') {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.setItem(key, value);
        return;
      }
      await AsyncStorage.setItem(key, value);
    } catch {
      // Ignore storage write errors
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      if (Platform.OS === 'web') {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.removeItem(key);
        return;
      }
      await AsyncStorage.removeItem(key);
    } catch {
      // Ignore storage remove errors
    }
  },
};

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!clientInstance) {
    clientInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: storageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false, // 6-digit OTP flow handled in-app
      },
    });
  }
  return clientInstance;
}
