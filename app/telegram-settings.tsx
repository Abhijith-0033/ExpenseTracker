import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Switch, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { ArrowLeft, Send, CheckCircle, AlertCircle, RefreshCw, LogOut } from 'lucide-react-native';
import { Colors, Typography, Layout } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { getCategories } from '../services/database';
import { getRecentTelegramTransactions } from '../services/transactionQueries';
import {
  TELEGRAM_KEYS,
  checkServerHealth,
  syncCategories,
  setAppSecret,
} from '../telegram/TelegramService';
import {
  startPolling,
  stopPolling,
  registerBackgroundTask,
  unregisterBackgroundTask,
} from '../telegram/TelegramPoller';

const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2']);

function validateServerUrl(rawInput: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  let formatted = rawInput.trim();
  if (!formatted) {
    return { valid: false, error: 'Please enter your Telegram server URL.' };
  }
  if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
    formatted = 'https://' + formatted;
  }
  formatted = formatted.replace(/\/+$/, '');

  let parsed: URL;
  try {
    parsed = new URL(formatted);
  } catch {
    return { valid: false, error: 'Please enter a valid server URL.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'http:' && !LOCAL_HTTP_HOSTS.has(host)) {
    return {
      valid: false,
      error: 'Remote servers must use HTTPS (http:// is only allowed for localhost, 127.0.0.1, or 10.0.2.2).',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Server URL must use https://.' };
  }

  return { valid: true, normalized: formatted };
}

export default function TelegramSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, radius, isDark } = useTheme();

  const [isLinked, setIsLinked] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [connectionCode, setConnectionCode] = useState('');
  const [appSecretInput, setAppSecretInput] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');

  const [isEnabled, setIsEnabled] = useState(true);
  const [lastPoll, setLastPoll] = useState<string | null>(null);
  const [storedUserId, setStoredUserId] = useState<string | null>(null);
  const [storedServerUrl, setStoredServerUrl] = useState<string | null>(null);

  const [recentTelegramTx, setRecentTelegramTx] = useState<any[]>([]);

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'success' | 'fail'>('idle');

  useEffect(() => {
    loadState();
  }, []);

  const loadState = async () => {
    try {
      const [userId, sUrl, enabled, last] = await Promise.all([
        SecureStore.getItemAsync(TELEGRAM_KEYS.APP_USER_ID),
        AsyncStorage.getItem(TELEGRAM_KEYS.SERVER_URL),
        AsyncStorage.getItem(TELEGRAM_KEYS.ENABLED),
        AsyncStorage.getItem(TELEGRAM_KEYS.LAST_POLL),
      ]);

      const linked = !!userId;
      setIsLinked(linked);
      setStoredUserId(userId);
      setStoredServerUrl(sUrl);
      setIsEnabled(enabled !== 'false');
      setLastPoll(last);

      if (linked) {
        const txs = await getRecentTelegramTransactions(5);
        setRecentTelegramTx(txs || []);
      }
    } catch (err) {
      console.error('[TelegramSettings] Failed to load state:', err);
    }
  };

  const handleConnect = async () => {
    const urlCheck = validateServerUrl(serverUrl);
    if (!urlCheck.valid || !urlCheck.normalized) {
      setConnectError(urlCheck.error || 'Invalid server URL.');
      return;
    }
    if (!connectionCode.trim()) {
      setConnectError('Please enter your unique connection code.');
      return;
    }

    const formattedUrl = urlCheck.normalized;
    setIsConnecting(true);
    setConnectError('');

    try {
      // Step 1: Health check
      const healthy = await checkServerHealth(formattedUrl);
      if (!healthy) {
        setConnectError('Could not connect to the server. Please check the URL and make sure the server is online.');
        return;
      }

      // Step 2: Save to storage (including optional App Secret in SecureStore)
      await AsyncStorage.multiSet([
        [TELEGRAM_KEYS.SERVER_URL, formattedUrl],
        [TELEGRAM_KEYS.ENABLED, 'true'],
      ]);
      await SecureStore.setItemAsync(TELEGRAM_KEYS.APP_USER_ID, connectionCode.trim());
      if (appSecretInput.trim()) {
        await setAppSecret(appSecretInput.trim());
      }

      // Step 3: Sync category list to server for custom mapping
      const cats = await getCategories();
      await syncCategories(connectionCode.trim(), cats.map(c => c.name));

      // Step 4: Start foreground polling and register background task
      await startPolling();
      await registerBackgroundTask();

      setIsLinked(true);
      setStoredUserId(connectionCode.trim());
      setStoredServerUrl(formattedUrl);
      setIsEnabled(true);
      setLastPoll(new Date().toISOString());

      Alert.alert('Connected!', 'Your app is now linked to your Telegram Bot.');
      loadState();
    } catch (err) {
      setConnectError('An error occurred during connection: ' + (err as Error).message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    Alert.alert(
      'Disconnect Bot',
      'Are you sure you want to disconnect the Telegram bot? The bot will no longer be able to add transactions to this app.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            stopPolling();
            await unregisterBackgroundTask();
            await AsyncStorage.multiRemove([
              TELEGRAM_KEYS.SERVER_URL,
              TELEGRAM_KEYS.ENABLED,
              TELEGRAM_KEYS.LAST_POLL,
              TELEGRAM_KEYS.DEFAULT_ACCOUNT_ID,
            ]);
            await SecureStore.deleteItemAsync(TELEGRAM_KEYS.APP_USER_ID);
            await setAppSecret('');
            setIsLinked(false);
            setStoredUserId(null);
            setStoredServerUrl(null);
            setAppSecretInput('');
            setRecentTelegramTx([]);
            Alert.alert('Disconnected', 'Telegram Bot has been disconnected.');
          },
        },
      ]
    );
  };

  const handleToggle = async (value: boolean) => {
    setIsEnabled(value);
    await AsyncStorage.setItem(TELEGRAM_KEYS.ENABLED, value ? 'true' : 'false');
    if (value) {
      await startPolling();
      await registerBackgroundTask();
    } else {
      stopPolling();
    }
  };

  const handleTestConnection = async () => {
    if (!storedServerUrl) return;
    setIsTesting(true);
    setTestResult('idle');
    try {
      const healthy = await checkServerHealth(storedServerUrl);
      if (healthy) {
        setTestResult('success');
        const cats = await getCategories();
        if (storedUserId) {
          await syncCategories(storedUserId, cats.map(c => c.name));
        }
      } else {
        setTestResult('fail');
      }
    } catch {
      setTestResult('fail');
    } finally {
      setIsTesting(false);
    }
  };

  const formatLastPollTime = (isoString: string | null) => {
    if (!isoString) return 'Never';
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + date.toLocaleDateString([], { day: 'numeric', month: 'short' });
    } catch {
      return isoString;
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top || 40, backgroundColor: colors.gray[50] }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.white, borderBottomColor: colors.gray[200] }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <ArrowLeft size={24} color={colors.gray[900]} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>Telegram Bot</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {!isLinked ? (
          /* UNLINKED SETUP FLOW */
          <View>
            <View style={styles.promoContainer}>
              <View style={[styles.promoIconContainer, { backgroundColor: 'rgba(0, 136, 204, 0.14)' }]}>
                <Send size={40} color="#0088CC" />
              </View>
              <Text style={[styles.promoTitle, { color: colors.gray[900] }]}>Quick Expense Input</Text>
              <Text style={[styles.promoDescription, { color: colors.gray[600] }]}>
                Link a Telegram Bot to instantly message your transactions e.g. &quot;food 150 lunch&quot; and have them added automatically!
              </Text>
            </View>

            <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Setup Instructions</Text>
              <View style={styles.instructionRow}>
                <Text style={[styles.instructionNumber, { backgroundColor: isDark ? `${colors.primary[500]}22` : Colors.primary[50], color: colors.primary[600] }]}>1</Text>
                <Text style={[styles.instructionText, { color: colors.gray[700] }]}>
                  Find or create your bot on Telegram (see BotFather).
                </Text>
              </View>
              <View style={styles.instructionRow}>
                <Text style={[styles.instructionNumber, { backgroundColor: isDark ? `${colors.primary[500]}22` : Colors.primary[50], color: colors.primary[600] }]}>2</Text>
                <Text style={[styles.instructionText, { color: colors.gray[700] }]}>
                  Send <Text style={{ fontWeight: 'bold' }}>/start</Text> to the bot to obtain your unique connection code.
                </Text>
              </View>
              <View style={styles.instructionRow}>
                <Text style={[styles.instructionNumber, { backgroundColor: isDark ? `${colors.primary[500]}22` : Colors.primary[50], color: colors.primary[600] }]}>3</Text>
                <Text style={[styles.instructionText, { color: colors.gray[700] }]}>
                  Enter the server URL and connection code below to link the app.
                </Text>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Connection Details</Text>

              <Text style={[styles.inputLabel, { color: colors.gray[700] }]}>Telegram Server URL</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md, color: colors.gray[900] }]}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="https://your-bot-server.railway.app"
                placeholderTextColor={colors.gray[400]}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={[styles.inputLabel, { color: colors.gray[700] }]}>Connection Code</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md, color: colors.gray[900] }]}
                value={connectionCode}
                onChangeText={setConnectionCode}
                placeholder="Paste code from Bot"
                placeholderTextColor={colors.gray[400]}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={[styles.inputLabel, { color: colors.gray[700] }]}>App Secret (Optional)</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.gray[50], borderColor: colors.gray[200], borderRadius: radius.md, color: colors.gray[900] }]}
                value={appSecretInput}
                onChangeText={setAppSecretInput}
                placeholder="Server APP_SECRET_KEY"
                placeholderTextColor={colors.gray[400]}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />

              {connectError ? (
                <View style={[styles.errorContainer, { backgroundColor: isDark ? `${colors.danger[500]}22` : Colors.danger[50] }]}>
                  <AlertCircle size={16} color={isDark ? colors.danger[400] : Colors.danger[600]} style={{ marginRight: 8 }} />
                  <Text style={[styles.errorText, { color: isDark ? colors.danger[400] : Colors.danger[700] }]}>{connectError}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: colors.primary[600], borderRadius: radius.md }, isConnecting && styles.disabledButton]}
                onPress={handleConnect}
                disabled={isConnecting}
              >
                {isConnecting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Connect Bot</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* LINKED STATUS FLOW */
          <View>
            {/* Connection Status Card */}
            <View style={[styles.statusCard, { backgroundColor: colors.white, borderLeftColor: colors.primary[500], borderRadius: radius.lg }]}>
              <View style={styles.statusHeader}>
                <View style={[styles.statusIndicator, { backgroundColor: isEnabled ? colors.success[500] : colors.warning[500] }]} />
                <Text style={[styles.statusText, { color: colors.gray[900] }]}>
                  {isEnabled ? 'Bot Connected & Active' : 'Bot Connected (Paused)'}
                </Text>
              </View>

              <View style={styles.statusRow}>
                <Text style={[styles.statusLabel, { color: colors.gray[500] }]}>Server:</Text>
                <Text style={[styles.statusValue, { color: colors.gray[900] }]} numberOfLines={1} ellipsizeMode="tail">
                  {storedServerUrl}
                </Text>
              </View>

              <View style={styles.statusRow}>
                <Text style={[styles.statusLabel, { color: colors.gray[500] }]}>User ID:</Text>
                <Text style={[styles.statusValue, { color: colors.gray[900] }]} numberOfLines={1}>
                  {storedUserId ? `${storedUserId.substring(0, 8)}...` : 'N/A'}
                </Text>
              </View>

              <View style={styles.statusRow}>
                <Text style={[styles.statusLabel, { color: colors.gray[500] }]}>Last Sync:</Text>
                <Text style={[styles.statusValue, { color: colors.gray[900] }]}>{formatLastPollTime(lastPoll)}</Text>
              </View>
            </View>

            {/* General Toggles and Selectors */}
            <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.toggleTitle, { color: colors.gray[900] }]}>Enable Bot Processing</Text>
                  <Text style={[styles.toggleSubtitle, { color: colors.gray[500] }]}>Turn off to temporarily stop polling expenses</Text>
                </View>
                <Switch
                  value={isEnabled}
                  onValueChange={handleToggle}
                  trackColor={{ true: colors.primary[500], false: colors.gray[200] }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            {/* Test Connection Button */}
            <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Troubleshooting</Text>

              <TouchableOpacity
                style={[styles.outlineButton, { borderColor: colors.primary[600], borderRadius: radius.md }]}
                onPress={handleTestConnection}
                disabled={isTesting}
              >
                {isTesting ? (
                  <ActivityIndicator color={colors.primary[600]} />
                ) : (
                  <View style={styles.outlineButtonContent}>
                    <RefreshCw size={18} color={colors.primary[600]} style={{ marginRight: 8 }} />
                    <Text style={[styles.outlineButtonText, { color: colors.primary[600] }]}>Test Connection</Text>
                  </View>
                )}
              </TouchableOpacity>

              {testResult === 'success' && (
                <View style={[styles.testResultContainer, { backgroundColor: isDark ? `${colors.success[500]}22` : Colors.success[50] }]}>
                  <CheckCircle size={16} color={isDark ? colors.success[400] : Colors.success[700]} style={{ marginRight: 8 }} />
                  <Text style={[styles.successResultText, { color: isDark ? colors.success[400] : Colors.success[700] }]}>Connection active. Categories synced successfully!</Text>
                </View>
              )}

              {testResult === 'fail' && (
                <View style={[styles.testResultContainer, { backgroundColor: isDark ? `${colors.danger[500]}22` : Colors.danger[50] }]}>
                  <AlertCircle size={16} color={isDark ? colors.danger[400] : Colors.danger[700]} style={{ marginRight: 8 }} />
                  <Text style={[styles.failResultText, { color: isDark ? colors.danger[400] : Colors.danger[700] }]}>Connection failed. Check server status.</Text>
                </View>
              )}
            </View>

            {/* Recent Additions */}
            <View style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.lg }]}>
              <Text style={[styles.cardTitle, { color: colors.gray[900] }]}>Recent Telegram Transactions</Text>
              {recentTelegramTx.length === 0 ? (
                <Text style={[styles.emptyListText, { color: colors.gray[400] }]}>No transactions added via Telegram yet.</Text>
              ) : (
                recentTelegramTx.map((tx, idx) => (
                  <View key={idx} style={[styles.txItem, { borderBottomColor: colors.gray[100] }, idx === recentTelegramTx.length - 1 && { borderBottomWidth: 0 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.txCategory, { color: colors.gray[900] }]}>{tx.category}</Text>
                      <Text style={[styles.txDesc, { color: colors.gray[500] }]} numberOfLines={1}>{tx.description}</Text>
                      <Text style={[styles.txDate, { color: colors.gray[400] }]}>
                        {new Date(tx.date).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, { color: isDark ? colors.danger[400] : Colors.danger[600] }]}>
                      ₹{tx.amount.toLocaleString('en-IN')}
                    </Text>
                  </View>
                ))
              )}
            </View>

            {/* Disconnect Button */}
            <TouchableOpacity style={[styles.disconnectButton, { backgroundColor: isDark ? `${colors.danger[500]}22` : Colors.danger[50], borderRadius: radius.md }]} onPress={handleDisconnect}>
              <LogOut size={18} color={isDark ? colors.danger[400] : Colors.danger[600]} style={{ marginRight: 8 }} />
              <Text style={[styles.disconnectButtonText, { color: isDark ? colors.danger[400] : Colors.danger[600] }]}>Disconnect Telegram Bot</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray[50],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[200],
    backgroundColor: Colors.white,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  promoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  promoIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  promoTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    marginBottom: 8,
  },
  promoDescription: {
    fontSize: Typography.size.sm,
    color: Colors.gray[600],
    textAlign: 'center',
    lineHeight: 20,
    fontFamily: Typography.family.regular,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginBottom: 16,
    ...Layout.shadows.sm,
  },
  cardTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    marginBottom: 12,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  instructionNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primary[50],
    color: Colors.primary[600],
    textAlign: 'center',
    lineHeight: 24,
    fontFamily: Typography.family.bold,
    marginRight: 12,
    overflow: 'hidden',
  },
  instructionText: {
    flex: 1,
    fontSize: Typography.size.sm,
    color: Colors.gray[700],
    lineHeight: 20,
    fontFamily: Typography.family.regular,
  },
  inputLabel: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    color: Colors.gray[700],
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.gray[50],
    borderWidth: 1,
    borderColor: Colors.gray[200],
    borderRadius: Layout.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: Typography.size.md,
    fontFamily: Typography.family.regular,
    color: Colors.gray[900],
    marginBottom: 16,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.danger[50],
    padding: 12,
    borderRadius: Layout.radius.md,
    marginBottom: 16,
  },
  errorText: {
    flex: 1,
    color: Colors.danger[700],
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  primaryButton: {
    backgroundColor: Colors.primary[600],
    borderRadius: Layout.radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    backgroundColor: Colors.primary[300],
  },
  primaryButtonText: {
    color: Colors.white,
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  statusCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary[500],
    ...Layout.shadows.sm,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  statusRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  statusLabel: {
    width: 80,
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[500],
  },
  statusValue: {
    flex: 1,
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    color: Colors.gray[700],
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  toggleSubtitle: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginTop: 2,
    fontFamily: Typography.family.regular,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: Colors.primary[600],
    borderRadius: Layout.radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  outlineButtonText: {
    color: Colors.primary[600],
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  testResultContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: Layout.radius.md,
    marginTop: 12,
  },
  successResult: {
    backgroundColor: Colors.success[50],
  },
  successResultText: {
    flex: 1,
    color: Colors.success[700],
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  failResult: {
    backgroundColor: Colors.danger[50],
  },
  failResultText: {
    flex: 1,
    color: Colors.danger[700],
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  emptyListText: {
    fontSize: Typography.size.sm,
    color: Colors.gray[400],
    textAlign: 'center',
    paddingVertical: 12,
    fontFamily: Typography.family.regular,
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  txCategory: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  txDesc: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginTop: 2,
    fontFamily: Typography.family.regular,
  },
  txDate: {
    fontSize: Typography.size.xs,
    color: Colors.gray[400],
    marginTop: 2,
    fontFamily: Typography.family.regular,
  },
  txAmount: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    color: Colors.danger[600],
  },
  disconnectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.danger[50],
    borderRadius: Layout.radius.md,
    paddingVertical: 12,
    marginTop: 8,
    marginBottom: 24,
  },
  disconnectButtonText: {
    color: Colors.danger[600],
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
});
