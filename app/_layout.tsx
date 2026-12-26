import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Stack, useRouter, useRootNavigationState } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LockScreen from './security/lock-screen';
import { isLockEnabled, shouldLockAfterBackground, recordBackground } from '../services/security/AppLockService';
import 'react-native-reanimated';
import '../src/scheduled/ScheduledExpenseEngine';
import { useColorScheme, View, AppState, AppStateStatus, LogBox } from 'react-native';
import { AppProvider, useApp } from '../context/AppContext';
import { AuthProvider, useAuth } from '../context/AuthContext';
import AuthScreen from './auth';
import ChangePasswordScreen from './change-password';
import { ThemeProvider as CustomThemeProvider, useTheme } from '../context/ThemeContext';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from 'react-error-boundary';
import { RootErrorFallback } from '../components/ErrorBoundary';
import { Colors } from '../constants/Theme';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { initDatabase } from '../services/database';
import { initNotifications } from '../services/notifications';
import { initializeNotificationManager } from '../services/notifications/NotificationManager';
import * as Notifications from 'expo-notifications';
import { runAutoPay } from '../services/emitracker/AutoPayEngine';
import { startPolling, stopPolling, registerBackgroundTask, setRefreshCallback } from '../telegram/TelegramPoller';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OnboardingTour } from '../components/OnboardingTour';
import { InstallAppPrompt } from '../components/web/InstallAppPrompt';
import { getUserDisplayName } from '../services/onboardingState';
import FloatingCoffeeButton from '../src/support/FloatingCoffeeButton';
import { format } from 'date-fns';

// Ignore non-fatal library deprecation / Expo Go environment warnings
LogBox.ignoreLogs([
  'expo-background-fetch: This library is deprecated',
  '`Background Fetch` functionality is not available in Expo Go',
  'expo-notifications: Android Push notifications',
  '`expo-notifications` functionality is not fully supported in Expo Go',
  'setLayoutAnimationEnabledExperimental is currently a no-op in the New Architecture',
  '[expo-av]: Expo AV has been deprecated',
  'Due to changes in Androids permission requirements, Expo Go can no longer provide full access to the media library',
]);

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function TelegramRefreshSync() {
  const { refreshData } = useApp();
  const { session, isOnline } = useAuth();
  useEffect(() => {
    setRefreshCallback(refreshData);
  }, [refreshData]);

  useEffect(() => {
    if (!session) return;
    let mounted = true;
    import('../services/sync/SyncEngine')
      .then(({ setSyncRefreshCallback, runSyncNow }) => {
        if (!mounted) return;
        setSyncRefreshCallback(refreshData);
        if (isOnline) {
          runSyncNow().catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [session, isOnline, refreshData]);
  return null;
}

function LoginSuccessOverlay({ onDone }: { onDone: () => void }) {
  const LottieView = require('lottie-react-native').default;
  const { Text } = require('react-native');

  useEffect(() => {
    const timer = setTimeout(onDone, 2200);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#141522',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <LottieView
        source={require('../assets/animations/login-success.lottie')}
        autoPlay
        loop={false}
        onAnimationFinish={onDone}
        style={{ width: 220, height: 220 }}
      />
      <Text
        style={{
          color: '#FFFFFF',
          fontSize: 22,
          fontFamily: 'DMSans_700Bold',
          marginTop: 8,
        }}
      >
        Welcome to Gastos!
      </Text>
      <Text
        style={{
          color: 'rgba(255,255,255,0.68)',
          fontSize: 13,
          fontFamily: 'DMSans_400Regular',
          marginTop: 6,
          textAlign: 'center',
        }}
      >
        Signed in successfully. Syncing your data…
      </Text>
    </View>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, isAuthLoading, isConfigured, mustChangePassword, justLoggedIn, clearJustLoggedIn } = useAuth();
  // When Supabase env vars aren't configured yet, keep app usable locally so dev/builds never lock out
  if (!isConfigured) return <>{children}</>;
  if (isAuthLoading) return null;
  if (!session) {
    return (
      <CustomThemeProvider>
        <AuthScreen />
      </CustomThemeProvider>
    );
  }
  if (justLoggedIn) {
    return (
      <CustomThemeProvider>
        <LoginSuccessOverlay onDone={clearJustLoggedIn} />
      </CustomThemeProvider>
    );
  }
  if (mustChangePassword) {
    return (
      <CustomThemeProvider>
        <ChangePasswordScreen />
      </CustomThemeProvider>
    );
  }
  return <>{children}</>;
}

function ThemedLockView({ onUnlock }: { onUnlock: () => Promise<void> }) {
  const { colors, isDark } = useTheme();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.gray[50] }}>
      <ExpoStatusBar style={isDark ? 'light' : 'dark'} translucent backgroundColor="transparent" />
      <LockScreen onUnlock={onUnlock} />
    </GestureHandlerRootView>
  );
}

function ThemedRootShell({ children }: { children: React.ReactNode }) {
  const { colors, isDark } = useTheme();
  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: colors.gray[50] }}>
      <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <View style={{ flex: 1, backgroundColor: colors.gray[50] }}>
          <ExpoStatusBar style={isDark ? 'light' : 'dark'} translucent backgroundColor="transparent" />
          {children}
        </View>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const _colorScheme = useColorScheme();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const isNavReady = Boolean(rootNavigationState?.key);

  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  const [isLocked, setIsLocked] = useState(false);
  const [lockChecked, setLockChecked] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showUserName, setShowUserName] = useState(false);
  const appStateRef = useRef<AppStateStatus>('active');
  const backgroundedAtRef = useRef<number | null>(null);
  const handledNotifKeysRef = useRef<Set<string>>(new Set());
  const pendingNotifNavRef = useRef<(() => void) | null>(null);

  const readyToRender = lockChecked && (fontsLoaded || Boolean(fontError));

  // Check lock on mount (always resolves lockChecked even if SecureStore fails on cold start)
  useEffect(() => {
    let cancelled = false;
    const checkLock = async () => {
      try {
        const enabled = await isLockEnabled();
        if (!cancelled && enabled) {
          setIsLocked(true);
        }
      } catch (e) {
        console.warn('Failed to check app lock state:', e);
      } finally {
        if (!cancelled) {
          setLockChecked(true);
        }
      }

      try {
        const complete = await AsyncStorage.getItem('onboarding_complete_v1');
        if (complete !== 'true') {
          if (!cancelled) setShowOnboarding(true);
        } else {
          // Onboarding already done — check if user has entered their name
          const existingName = await getUserDisplayName();
          if (!cancelled && !existingName) {
            setShowUserName(true);
          }
        }
      } catch (e) {
        console.warn('Failed to check onboarding:', e);
      }
    };
    checkLock();
    return () => { cancelled = true; };
  }, []);

  // Safety backstop: never stay stuck behind splash/null if lock/fonts take too long on cold start
  useEffect(() => {
    const timer = setTimeout(() => {
      setLockChecked(true);
      SplashScreen.hideAsync().catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  // Navigate to user-name screen if needed
  useEffect(() => {
    if (showUserName && readyToRender && isNavReady && !isLocked) {
      router.push('/user-name' as any);
      setShowUserName(false); // prevent re-navigation
    }
  }, [showUserName, readyToRender, isNavReady, isLocked, router]);

  // AppState listener
  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (prev === 'active' && (nextState === 'background' || nextState === 'inactive')) {
        const now = Date.now();
        backgroundedAtRef.current = now;
        await recordBackground(now);
      }

      if (nextState === 'active' && (prev === 'background' || prev === 'inactive')) {
        const shouldLock = await shouldLockAfterBackground(backgroundedAtRef.current);
        backgroundedAtRef.current = null;
        if (shouldLock) {
          setIsLocked(true);
        }
        
        try {
          const { checkAndProcessScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
          await checkAndProcessScheduled();
          const { checkDueSips } = await import('../services/investments/sipEngine');
          await checkDueSips();
          const { scheduleDailySpendNotification } = await import('../services/notifications/NotificationManager');
          await scheduleDailySpendNotification();
          const { syncAndRefreshHomeWidgets } = await import('../widgets/widgetTaskHandler');
          await syncAndRefreshHomeWidgets();
        } catch (e) {
          console.warn('Failed to process scheduled tasks on foreground:', e);
        }
      }
    });
    return () => appStateSub.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let schedInterval: ReturnType<typeof setInterval> | null = null;

    async function prepare() {
      // 1. Critical Database Initialization
      try {
        await initDatabase();
        const { runOneTimeBucketAutoSuggest } = await import('../services/bucketAutoSuggest');
        await runOneTimeBucketAutoSuggest();
      } catch (e) {
        console.error('Critical Database initialization error:', e);
      }

      if (cancelled) return;

      // 2. Non-Critical Service Initializations
      try {
        await initNotifications();
        await initializeNotificationManager();
        // Run AutoPay for EMI payments
        await runAutoPay();

        if (cancelled) return;

        // Start Telegram polling (silently fails if not linked)
        startPolling();
        // Register background task (silently fails if package not installed)
        registerBackgroundTask();

        // Register and run scheduled expense check immediately
        try {
          const { registerScheduledExpenseTask, registerBackgroundNotificationTask, checkAndProcessScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
          await registerScheduledExpenseTask();
          await registerBackgroundNotificationTask();
          await checkAndProcessScheduled();
          
          // Foreground polling for scheduled expenses
          if (!cancelled) {
            schedInterval = setInterval(async () => {
              if (appStateRef.current === 'active') {
                try {
                  await checkAndProcessScheduled();
                } catch {}
              }
            }, 60000);
          }
        } catch (e) {
          console.warn('Failed to register scheduled expense task:', e);
        }

        if (cancelled) return;

        // Check and fire growth notifications (payday/month-end only)
        try {
          const { checkAndFireGrowthNotifications } = await import('../services/notifications/GrowthNotifications');
          await checkAndFireGrowthNotifications();
          const { checkDueSips } = await import('../services/investments/sipEngine');
          await checkDueSips();
          const { syncAndRefreshHomeWidgets } = await import('../widgets/widgetTaskHandler');
          await syncAndRefreshHomeWidgets();
        } catch (e) {
          console.warn('Failed to setup growth/sip notifications:', e);
        }
      } catch (e) {
        console.warn('Error initializing non-critical app services:', e);
      }
    }

    prepare();

    return () => {
      cancelled = true;
      if (schedInterval) {
        clearInterval(schedInterval);
        schedInterval = null;
      }
      stopPolling();
    };
  }, []);

  // ── Splash screen hide (wait until both lock check & fonts are ready) ───
  useEffect(() => {
    if (readyToRender) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [readyToRender]);

  // ── Notification response handler ─────────────────────────────────────────
  // Background actions (approve/reject/snooze) run immediately even on cold start.
  // Navigation actions are queued until the Stack navigator is mounted & unlocked
  // so cold-starting from a notification tap never freezes on the splash screen.
  const routerRef = useRef(router);
  const canNavigateRef = useRef(false);
  useEffect(() => { routerRef.current = router; }, [router]);
  useEffect(() => {
    canNavigateRef.current = readyToRender && isNavReady && !isLocked;
  }, [readyToRender, isNavReady, isLocked]);

  const navigateFromNotification = useCallback((navFn: () => void) => {
    if (canNavigateRef.current) {
      setTimeout(() => {
        try {
          navFn();
        } catch (e) {
          console.warn('Notification navigation failed:', e);
        }
      }, 0);
    } else {
      pendingNotifNavRef.current = navFn;
    }
  }, []);

  // Flush any queued cold-start notification navigation once navigator is ready & unlocked
  useEffect(() => {
    if (readyToRender && isNavReady && !isLocked && pendingNotifNavRef.current) {
      const fn = pendingNotifNavRef.current;
      pendingNotifNavRef.current = null;
      const timer = setTimeout(() => {
        try {
          fn();
        } catch (e) {
          console.warn('Queued notification navigation failed:', e);
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [readyToRender, isNavReady, isLocked]);

  const handleNotificationResponse = useCallback(async (response: Notifications.NotificationResponse) => {
    const notifId = response.notification.request.identifier || '';
    const actionId = response.actionIdentifier || '';
    const dedupeKey = `${notifId}:${actionId}`;
    if (handledNotifKeysRef.current.has(dedupeKey)) {
      return;
    }
    handledNotifKeysRef.current.add(dedupeKey);

    const data = (response.notification.request.content.data || {}) as any;

    // Handle quick-add inline reply (Android)
    if (actionId === 'QUICK_ADD') {
      const userText = response.userText || '';
      const match = userText.match(/^(\d+\.?\d*)\s*(.*)?$/);
      if (match) {
        const amount = match[1];
        const categoryHint = (match[2] || '').trim();
        navigateFromNotification(() => {
          routerRef.current.push({
            pathname: '/(tabs)/add',
            params: { prefill_amount: amount, prefill_description: categoryHint },
          });
        });
      } else {
        navigateFromNotification(() => routerRef.current.push('/(tabs)/add'));
      }
      return;
    }

    // ── Scheduled expense approve/reject/edit (no app-open required) ─────────
    if (actionId.startsWith('SCHED_APPROVE') || actionId === 'SCHED_APPROVE') {
      const logId = data.logId || null;
      const schedId = data.schedId;
      const dateISO = data.scheduledDate || format(new Date(), 'yyyy-MM-dd');
      try {
        const { approveScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
        await approveScheduled(logId, schedId, dateISO);
      } catch (e) {
        console.error('Approve scheduled failed:', e);
      }
      return;
    }

    if (actionId.startsWith('SCHED_REJECT') || actionId === 'SCHED_REJECT') {
      const logId = data.logId || null;
      const schedId = data.schedId;
      const dateISO = data.scheduledDate || format(new Date(), 'yyyy-MM-dd');
      try {
        const { rejectScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
        await rejectScheduled(logId, schedId, dateISO);
      } catch (e) {
        console.error('Reject scheduled failed:', e);
      }
      return;
    }

    if (actionId.startsWith('SCHED_EDIT') || actionId === 'SCHED_EDIT') {
      const schedId = data.schedId;
      const logId = data.logId || null;
      if (schedId) {
        navigateFromNotification(() => routerRef.current.push(`/scheduled-expenses/add?id=${schedId}` as any));
      } else if (logId) {
        navigateFromNotification(() => {
          routerRef.current.push({
            pathname: '/(tabs)/add',
            params: { sched_log_id: String(logId) },
          });
        });
      }
      return;
    }

    switch (actionId) {
      case 'MARK_PAID':
        navigateFromNotification(() => {
          routerRef.current.push({
            pathname: '/(tabs)/add',
            params: {
              prefill_amount: data.itemAmount ? String(data.itemAmount) : '',
              prefill_category: data.itemCategory ? String(data.itemCategory) : 'Other',
              prefill_description: data.itemName ? String(data.itemName) : '',
              prefill_account_id: data.itemAccountId ? String(data.itemAccountId) : '',
              from_notification: 'mark_paid',
              item_id: data.itemId ? String(data.itemId) : '',
              item_type: data.itemType ? String(data.itemType) : '',
            },
          });
        });
        break;

      case 'REMIND_LATER':
      case 'SNOOZE_1H':
        try {
          const { scheduleSnoozeNotification } = await import('../services/paymentNotifications');
          await scheduleSnoozeNotification(
            data,
            response.notification.request.content.title || '',
            response.notification.request.content.body || ''
          );
        } catch (e) {
          console.error('Failed to snooze notification', e);
        }
        break;

      case 'ADD_EXPENSE':
        navigateFromNotification(() => routerRef.current.push('/(tabs)/add'));
        break;

      case 'ADD_INCOME':
        navigateFromNotification(() => routerRef.current.push('/add-income'));
        break;

      case 'VIEW_TODAY':
        navigateFromNotification(() => routerRef.current.push('/(tabs)/calendar'));
        break;

      case 'FULL_REPORT':
        navigateFromNotification(() => routerRef.current.push('/(tabs)/analytics'));
        break;

      case 'ADD_MISSING':
        navigateFromNotification(() => routerRef.current.push('/(tabs)/add'));
        break;

      case 'SIP_APPROVE_FETCH':
        if (data?.investmentId) {
          try {
            const { executeSipInstallment } = await import('../services/investments/sipEngine');
            if (data?.sipId) {
              await executeSipInstallment(Number(data.sipId), { useCachedNavIfAvailable: true });
            }
          } catch {}
          navigateFromNotification(() => {
            routerRef.current.push({
              pathname: '/investments/[id]',
              params: { id: String(data.investmentId) },
            } as any);
          });
        }
        break;

      case 'SIP_APPROVE_OFFLINE':
        if (data?.sipId) {
          try {
            const { executeSipInstallment } = await import('../services/investments/sipEngine');
            await executeSipInstallment(Number(data.sipId), { forcePending: true });
          } catch {}
        }
        break;

      case 'SIP_SKIP':
        if (data?.sipId) {
          try {
            const { skipSipCycle } = await import('../services/investments/sipEngine');
            await skipSipCycle(Number(data.sipId));
          } catch {}
        }
        break;

      case 'SALARY_OPEN_WIZARD':
      case 'SALARY_OPEN_SWEEP':
        navigateFromNotification(() => routerRef.current.push('/salary-hub' as any));
        break;

      default:
        if (data?.type === 'sched_trigger') {
          try {
            const { checkAndProcessScheduled } = await import('../src/scheduled/ScheduledExpenseEngine');
            await checkAndProcessScheduled();
          } catch {}
          navigateFromNotification(() => routerRef.current.push('/scheduled-expenses'));
          break;
        }
        if (typeof data?.screen === 'string' && data.screen.startsWith('/')) {
          const targetScreen = data.screen;
          navigateFromNotification(() => {
            // @ts-ignore
            routerRef.current.push(targetScreen);
          });
        }
    }
  }, [navigateFromNotification]);

  // Register notification response listener EARLY — no font dependency.
  // Background actions execute right away; navigation is safely queued until mounted.
  useEffect(() => {
    const notifSub = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);
    // Process any response that opened the app from killed/suspended state
    Notifications.getLastNotificationResponseAsync().then(response => {
      if (response) {
        handleNotificationResponse(response);
      }
    }).catch(() => {});

    return () => {
      notifSub.remove();
    };
  }, [handleNotificationResponse]);

  if (!readyToRender) {
    return null;
  }

  if (isLocked) {
    return (
      <CustomThemeProvider>
        <ThemedLockView
          onUnlock={async () => {
            const { recordUnlock } = await import('../services/security/AppLockService');
            await recordUnlock();
            setIsLocked(false);
          }}
        />
      </CustomThemeProvider>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <InstallAppPrompt />
          <AuthGate>
            <AppProvider>
              <TelegramRefreshSync />
              <CustomThemeProvider>
                <ThemedRootShell>
                  <ErrorBoundary
                    FallbackComponent={RootErrorFallback}
                    onReset={() => {
                      router.replace('/');
                    }}
                  >
                      <Stack screenOptions={{ headerShown: false, animation: 'none', gestureEnabled: true }}>
                        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                        <Stack.Screen name="auth" options={{ headerShown: false }} />
                        <Stack.Screen name="change-password" options={{ headerShown: false }} />
                        <Stack.Screen name="cloud-sync-settings" options={{ headerShown: false }} />
                    <Stack.Screen name="theme-settings" options={{ headerShown: false }} />
                    <Stack.Screen name="widget-settings" options={{ headerShown: false }} />
                    <Stack.Screen name="budgets" options={{ headerShown: false }} />
                    <Stack.Screen name="add-transfer" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="add-income" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="edit-transaction" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="transaction-detail" options={{ headerShown: false }} />
                  <Stack.Screen name="manage-categories" options={{ headerShown: false }} />
                  <Stack.Screen name="manage-income-sources" options={{ headerShown: false }} />
                  <Stack.Screen name="data-cleanup" options={{ headerShown: false }} />
                  <Stack.Screen name="savings-goals" options={{ headerShown: false }} />
                  <Stack.Screen name="cash-flow" options={{ headerShown: false }} />
                  <Stack.Screen name="financial-report" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/index" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/daily" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/weekly" options={{ headerShown: false }} />
                  <Stack.Screen name="reports/monthly" options={{ headerShown: false }} />
                  <Stack.Screen name="account-detail" options={{ headerShown: false }} />
                  <Stack.Screen name="category-detail" options={{ headerShown: false }} />
                  <Stack.Screen name="income-breakdown" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-calculator" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/index" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/add" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="debt-tracker/edit/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="debts/index" options={{ headerShown: false }} />
                  <Stack.Screen name="debts/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="emi-tracker/index" options={{ headerShown: false }} />
                  <Stack.Screen name="emi-tracker/add" options={{ headerShown: false }} />
                  <Stack.Screen name="emi-tracker/detail" options={{ headerShown: false }} />
                  <Stack.Screen name="books/index" options={{ headerShown: false }} />
                  <Stack.Screen name="books/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/index" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/manage-group" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/group-details" options={{ headerShown: false }} />
                  <Stack.Screen name="bill-splitter/add-group-expense" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/index" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/add" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="chit-funds/edit/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="notification-settings/index" options={{ headerShown: false }} />
                  <Stack.Screen name="manage-accounts" options={{ headerShown: false }} />
                  <Stack.Screen name="telegram-settings" options={{ headerShown: false }} />
                  <Stack.Screen name="security/lock-screen" options={{ headerShown: false }} />
                  <Stack.Screen name="security/app-lock-settings" options={{ headerShown: false }} />
                  <Stack.Screen name="security/setup-pin" options={{ headerShown: false }} />
                  <Stack.Screen name="tax-planner/index" options={{ headerShown: false }} />
                  <Stack.Screen name="tax-planner/add-deduction" options={{ headerShown: false }} />
                  <Stack.Screen name="future-calendar/index" options={{ headerShown: false }} />
                  <Stack.Screen name="sinking-funds/index" options={{ headerShown: false }} />
                  <Stack.Screen name="sinking-funds/add" options={{ headerShown: false }} />
                  <Stack.Screen name="scheduled-expenses/index" options={{ headerShown: false }} />
                  <Stack.Screen name="scheduled-expenses/add" options={{ headerShown: false }} />
                  <Stack.Screen name="scheduled-expenses/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="upcoming-bills/index" options={{ headerShown: false }} />
                  <Stack.Screen name="upcoming-bills/add" options={{ headerShown: false }} />
                  <Stack.Screen name="quick-guide" options={{ headerShown: false }} />
                  <Stack.Screen name="categories/review-buckets" options={{ headerShown: false }} />
                  <Stack.Screen name="salary-hub/index" options={{ headerShown: false }} />
                  <Stack.Screen name="salary-hub/setup" options={{ headerShown: false }} />
                  <Stack.Screen name="salary-hub/rules" options={{ headerShown: false }} />
                  <Stack.Screen name="salary-hub/history" options={{ headerShown: false }} />
                  <Stack.Screen name="salary-hub/cycle/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/index" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/add" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/[id]" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/transactions/add" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/sip-plans" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/sip-plans/add" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/analytics" options={{ headerShown: false }} />
                  <Stack.Screen name="investments/amfi-search" options={{ headerShown: false }} />
                  <Stack.Screen name="user-name" options={{ headerShown: false }} />
                  <Stack.Screen name="certificate" options={{ headerShown: false }} />
                  <Stack.Screen name="support/coffee" options={{ headerShown: false }} />
                  <Stack.Screen name="coffee" options={{ headerShown: false }} />
                  <Stack.Screen name="+not-found" />
                </Stack>
                <OnboardingTour 
                  visible={showOnboarding} 
                  onClose={async () => {
                    setShowOnboarding(false);
                    // After tour completes, check if user needs to enter name
                    try {
                      const existingName = await getUserDisplayName();
                      if (!existingName) {
                        setShowUserName(true);
                      }
                    } catch (e) {
                      console.warn('Failed to check user name after onboarding:', e);
                    }
                  }} 
                />
                    <FloatingCoffeeButton forceHide={showOnboarding} />
                  </ErrorBoundary>
                </ThemedRootShell>
              </CustomThemeProvider>
            </AppProvider>
          </AuthGate>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
