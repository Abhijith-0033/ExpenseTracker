import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react-native';
import { Layout, Typography } from '../../constants/Theme';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = '@gastos_pwa_install_dismissed_at';
const DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

type PromptMode = 'native' | 'ios' | 'manual';

export function InstallAppPrompt() {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<PromptMode>('manual');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    // 1. Never show if already running as an installed standalone PWA
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any)?.standalone === true;
    if (isStandalone) return;

    // 2. Respect recent dismissal (24h cooldown)
    try {
      const dismissedRaw = window.localStorage.getItem(DISMISS_KEY);
      if (dismissedRaw) {
        const dismissedAt = parseInt(dismissedRaw, 10);
        if (Number.isFinite(dismissedAt) && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS) {
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    const ua = window.navigator.userAgent || '';
    const isIOS = /iphone|ipad|ipod/i.test(ua) && !(window as any).MSStream;

    // Pick up event if it fired before React hydrated (captured in +html.tsx)
    const earlyEvent = (window as any).__gastosDeferredPrompt as BeforeInstallPromptEvent | null;
    if (earlyEvent) {
      setDeferredPrompt(earlyEvent);
      setMode('native');
    } else if (isIOS) {
      setMode('ios');
    } else {
      setMode('manual');
    }

    const showTimer = setTimeout(() => {
      setVisible(true);
    }, 600);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      (window as any).__gastosDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
      setMode('native');
      setVisible(true);
    };

    const handleAppInstalled = () => {
      (window as any).__gastosDeferredPrompt = null;
      setDeferredPrompt(null);
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      clearTimeout(showTimer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
      } catch {}
    }
  }, []);

  const handleInstall = useCallback(async () => {
    const promptEvent =
      deferredPrompt ||
      (typeof window !== 'undefined'
        ? ((window as any).__gastosDeferredPrompt as BeforeInstallPromptEvent | null)
        : null);

    if (!promptEvent) {
      handleDismiss();
      return;
    }

    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      (window as any).__gastosDeferredPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setVisible(false);
      } else {
        handleDismiss();
      }
    } catch {
      handleDismiss();
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt, handleDismiss]);

  if (Platform.OS !== 'web' || !visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleDismiss}>
      <Pressable style={styles.backdrop} onPress={handleDismiss}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.headerRow}>
            <View style={styles.iconBadge}>
              <Smartphone size={22} color="#38BDF8" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Install Gastos App</Text>
              <Text style={styles.subtitle}>Use offline & launch right from your home screen</Text>
            </View>
            <Pressable onPress={handleDismiss} hitSlop={10} style={styles.closeBtn}>
              <X size={18} color="#94A3B8" />
            </Pressable>
          </View>

          {mode === 'native' && (
            <Text style={styles.bodyText}>
              Install Gastos for instant full-screen access, faster loading, and reliable offline tracking synced with all your devices.
            </Text>
          )}

          {mode === 'ios' && (
            <View style={styles.stepsBox}>
              <View style={styles.stepRow}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>1</Text>
                </View>
                <Share size={15} color="#38BDF8" />
                <Text style={styles.stepText}>Tap the Share button in Safari</Text>
              </View>
              <View style={styles.stepRow}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>2</Text>
                </View>
                <PlusSquare size={15} color="#38BDF8" />
                <Text style={styles.stepText}>Scroll and tap &quot;Add to Home Screen&quot;</Text>
              </View>
              <View style={styles.stepRow}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>3</Text>
                </View>
                <Download size={15} color="#4ADE80" />
                <Text style={styles.stepText}>Tap &quot;Add&quot; — free, full-screen app!</Text>
              </View>
            </View>
          )}

          {mode === 'manual' && (
            <Text style={styles.bodyText}>
              Open your browser menu (⋮ or address bar install icon) and select &quot;Install Gastos&quot; or &quot;Add to Home screen&quot; for instant offline access.
            </Text>
          )}

          <View style={styles.actionsRow}>
            <Pressable onPress={handleDismiss} style={({ pressed }) => [styles.laterBtn, pressed && styles.pressed]}>
              <Text style={styles.laterText}>Not now</Text>
            </Pressable>
            <Pressable
              onPress={mode === 'native' ? handleInstall : handleDismiss}
              disabled={installing}
              style={({ pressed }) => [styles.installBtn, pressed && styles.pressed]}
            >
              <Download size={16} color="#FFFFFF" />
              <Text style={styles.installText}>
                {mode === 'native'
                  ? installing
                    ? 'Installing…'
                    : 'Install App'
                  : 'Got it'}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#141522',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#2B2F47',
    padding: 20,
    gap: 16,
    ...Layout.shadows.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 17,
    fontFamily: Typography.family.bold,
  },
  subtitle: {
    color: '#64748B',
    fontSize: 12,
    fontFamily: Typography.family.regular,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontFamily: Typography.family.regular,
    lineHeight: 20,
  },
  stepsBox: {
    backgroundColor: '#1F2235',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2B2F47',
    padding: 12,
    gap: 12,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepNum: {
    width: 20,
    height: 20,
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    color: '#38BDF8',
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  stepText: {
    flex: 1,
    color: '#E2E8F0',
    fontSize: 13,
    fontFamily: Typography.family.medium,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  laterBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#1F2235',
    borderWidth: 1,
    borderColor: '#2B2F47',
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontFamily: Typography.family.bold,
  },
  installBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  installText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Typography.family.bold,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
});
