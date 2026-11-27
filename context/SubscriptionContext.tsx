import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { differenceInDays } from 'date-fns';

export type SubscriptionTier = 'free' | 'trial' | 'premium';

export interface SubscriptionState {
  tier: SubscriptionTier;
  trialStartedAt: number | null;
  trialDays: number;
  unlockedAt: number | null;
}

export interface SubscriptionContextValue {
  tier: SubscriptionTier;
  isPremium: boolean;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  hasUsedTrial: boolean;
  loading: boolean;
  startFreeTrial: () => Promise<void>;
  unlockPremiumPreview: () => Promise<void>;
  resetToFree: () => Promise<void>;
}

const STORAGE_KEY = '@gastos_subscription_v1';
const DEFAULT_TRIAL_DAYS = 14;

const DEFAULT_STATE: SubscriptionState = {
  tier: 'free',
  trialStartedAt: null,
  trialDays: DEFAULT_TRIAL_DAYS,
  unlockedAt: null,
};

const SubscriptionContext = createContext<SubscriptionContextValue>({
  tier: 'free',
  isPremium: false,
  isTrialActive: false,
  trialDaysRemaining: 0,
  hasUsedTrial: false,
  loading: false,
  startFreeTrial: async () => {},
  unlockPremiumPreview: async () => {},
  resetToFree: async () => {},
});

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<SubscriptionState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadState = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && active) {
          const parsed = JSON.parse(raw);
          setState({ ...DEFAULT_STATE, ...parsed });
        }
      } catch (e) {
        console.warn('Failed to load subscription state:', e);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadState();
    return () => {
      active = false;
    };
  }, []);

  const persistState = useCallback(async (next: SubscriptionState) => {
    setState(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('Failed to persist subscription state:', e);
    }
  }, []);

  const startFreeTrial = useCallback(async () => {
    await persistState({
      ...state,
      tier: 'trial',
      trialStartedAt: state.trialStartedAt ?? Date.now(),
      trialDays: DEFAULT_TRIAL_DAYS,
    });
  }, [persistState, state]);

  const unlockPremiumPreview = useCallback(async () => {
    await persistState({
      ...state,
      tier: 'premium',
      unlockedAt: Date.now(),
    });
  }, [persistState, state]);

  const resetToFree = useCallback(async () => {
    await persistState({
      ...DEFAULT_STATE,
      trialStartedAt: state.trialStartedAt,
    });
  }, [persistState, state]);

  const computed = useMemo(() => {
    let isTrialActive = false;
    let trialDaysRemaining = 0;

    if (state.tier === 'trial' && state.trialStartedAt) {
      const elapsed = Math.max(0, differenceInDays(Date.now(), state.trialStartedAt));
      trialDaysRemaining = Math.max(0, state.trialDays - elapsed);
      isTrialActive = trialDaysRemaining > 0;
    }

    const isPremium = state.tier === 'premium' || isTrialActive;

    return {
      tier: isTrialActive ? ('trial' as const) : state.tier === 'premium' ? ('premium' as const) : ('free' as const),
      isPremium,
      isTrialActive,
      trialDaysRemaining,
      hasUsedTrial: state.trialStartedAt !== null,
      loading,
      startFreeTrial,
      unlockPremiumPreview,
      resetToFree,
    };
  }, [loading, resetToFree, startFreeTrial, state, unlockPremiumPreview]);

  return (
    <SubscriptionContext.Provider value={computed}>
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscriptionContext = () => useContext(SubscriptionContext);
