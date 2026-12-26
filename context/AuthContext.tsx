import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { Session, User } from '@supabase/supabase-js';
import * as Network from 'expo-network';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabase/client';

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAuthLoading: boolean;
  isConfigured: boolean;
  isOnline: boolean;
  mustChangePassword: boolean;
  needsReauth: boolean;
  justLoggedIn: boolean;
  clearJustLoggedIn: () => void;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string) => Promise<{ error?: string; needsOtp?: boolean }>;
  verifyEmailOtp: (email: string, token: string, type?: 'signup' | 'recovery' | 'email_change') => Promise<{ error?: string }>;
  resendSignupOtp: (email: string) => Promise<{ error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string }>;
  requestEmailChange: (newEmail: string) => Promise<{ error?: string }>;
  deleteAccountPermanently: () => Promise<{ error?: string }>;
  signOutSafely: (options?: { forceWipe?: boolean }) => Promise<{
    signedOut: boolean;
    unsyncedCount?: number;
    error?: string;
  }>;
  refreshSessionUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  isAuthLoading: true,
  isConfigured: false,
  isOnline: true,
  mustChangePassword: false,
  needsReauth: false,
  justLoggedIn: false,
  clearJustLoggedIn: () => {},
  signIn: async () => ({ error: 'Auth not initialized' }),
  signUp: async () => ({ error: 'Auth not initialized' }),
  verifyEmailOtp: async () => ({ error: 'Auth not initialized' }),
  resendSignupOtp: async () => ({ error: 'Auth not initialized' }),
  requestPasswordReset: async () => ({ error: 'Auth not initialized' }),
  updatePassword: async () => ({ error: 'Auth not initialized' }),
  requestEmailChange: async () => ({ error: 'Auth not initialized' }),
  deleteAccountPermanently: async () => ({ error: 'Auth not initialized' }),
  signOutSafely: async () => ({ signedOut: false }),
  refreshSessionUser: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const configured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  const clearJustLoggedIn = useCallback(() => {
    setJustLoggedIn(false);
  }, []);

  const user = session?.user ?? null;
  // Security rule: ONLY read must_change_password from server-controlled app_metadata (never user_metadata!)
  const mustChangePassword = Boolean(user?.app_metadata?.must_change_password === true);

  const prevOnlineRef = useRef<boolean>(true);
  const triggerAutoSync = useCallback(() => {
    if (!configured || !user) return;
    import('../services/sync/SyncEngine')
      .then((m) => m.requestThrottledAutoSync(15000))
      .catch(() => {});
  }, [configured, user]);

  // Monitor online status + trigger throttled auto-sync on reconnect
  useEffect(() => {
    let mounted = true;
    const checkNet = async () => {
      try {
        const state = await Network.getNetworkStateAsync();
        if (mounted) {
          const nextOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
          prevOnlineRef.current = nextOnline;
          setIsOnline(nextOnline);
        }
      } catch {
        // Assume online on platforms that don't expose network state
      }
    };
    checkNet();
    const sub = Network.addNetworkStateListener((state) => {
      if (mounted) {
        const nextOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
        const reconnected = !prevOnlineRef.current && nextOnline;
        prevOnlineRef.current = nextOnline;
        setIsOnline(nextOnline);
        if (reconnected) triggerAutoSync();
      }
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [triggerAutoSync]);

  // Foreground (Android AppState) and tab-focus (Web visibilitychange) auto-sync (15s cooldown)
  useEffect(() => {
    if (!user || !configured) return;
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') triggerAutoSync();
    });
    let onVisibility: (() => void) | null = null;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      onVisibility = () => {
        if (document.visibilityState === 'visible') triggerAutoSync();
      };
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      appStateSub.remove();
      if (onVisibility && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [user, configured, triggerAutoSync]);

  // Offline-first session hydration (reads local cached session immediately without blocking on network)
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setIsAuthLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          console.warn('getSession warning:', error.message);
        }
        setSession(data.session ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        setNeedsReauth(false);
        setSession(nextSession ?? null);
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { error: error.message };
    setJustLoggedIn(true);
    setSession(data.session ?? null);
    setNeedsReauth(false);
    return {};
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { error: error.message };
    return { needsOtp: !data.session };
  }, []);

  const verifyEmailOtp = useCallback(
    async (email: string, token: string, type: 'signup' | 'recovery' | 'email_change' = 'signup') => {
      const supabase = getSupabaseClient();
      if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: token.trim(),
        type,
      });
      if (error) return { error: error.message };
      if (data.session) {
        if (type === 'signup') {
          setJustLoggedIn(true);
        }
        setSession(data.session);
        setNeedsReauth(false);
      }
      return {};
    },
    []
  );

  const resendSignupOtp = useCallback(async (email: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
    });
    if (error) return { error: error.message };
    return {};
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
    if (error) return { error: error.message };
    return {};
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };

    // Clear server-controlled app_metadata.must_change_password flag via Edge Function
    try {
      await supabase.functions.invoke('clear-password-flag');
      await supabase.auth.refreshSession();
    } catch (e) {
      console.warn('clear-password-flag invocation warning:', e);
    }
    return {};
  }, []);

  const requestEmailChange = useCallback(async (newEmail: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { error } = await supabase.auth.updateUser({
      email: newEmail.trim().toLowerCase(),
    });
    if (error) return { error: error.message };
    return {};
  }, []);

  const deleteAccountPermanently = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return { error: 'Cloud auth is not configured yet (.env missing).' };
    const { data, error } = await supabase.functions.invoke('delete-account');
    if (error) return { error: error.message || 'Account deletion failed.' };
    if (data && (data as any).error) return { error: String((data as any).error) };

    try {
      const { wipeLocalUserData } = await import('../services/sync/SyncEngine');
      await wipeLocalUserData();
    } catch (e) {
      console.warn('Local wipe after account deletion warning:', e);
    }
    await supabase.auth.signOut().catch(() => {});
    setSession(null);
    setNeedsReauth(false);
    return {};
  }, []);

  const refreshSessionUser = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      const { data } = await supabase.auth.refreshSession();
      if (data.session) setSession(data.session);
    } catch {}
  }, []);

  const signOutSafely = useCallback(async (options?: { forceWipe?: boolean }) => {
    const supabase = getSupabaseClient();
    try {
      const { flushAndCheckOutboxBeforeSignOut, wipeLocalUserData } = await import(
        '../services/sync/SyncEngine'
      );
      const outboxState = await flushAndCheckOutboxBeforeSignOut();
      if (!options?.forceWipe && outboxState.pendingCount > 0) {
        return {
          signedOut: false,
          unsyncedCount: outboxState.pendingCount,
        };
      }
      await wipeLocalUserData();
    } catch (e) {
      console.warn('Pre-signout sync/wipe warning:', e);
    }

    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setSession(null);
    setNeedsReauth(false);
    return { signedOut: true };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAuthLoading,
        isConfigured: configured,
        isOnline,
        mustChangePassword,
        needsReauth,
        justLoggedIn,
        clearJustLoggedIn,
        signIn,
        signUp,
        verifyEmailOtp,
        resendSignupOtp,
        requestPasswordReset,
        updatePassword,
        requestEmailChange,
        deleteAccountPermanently,
        signOutSafely,
        refreshSessionUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
