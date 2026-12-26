import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Storage keys — all prefixed with 'telegram_' to avoid collision
export const TELEGRAM_KEYS = {
  APP_USER_ID: 'telegram_app_user_id',
  APP_SECRET: 'telegram_app_secret',
  SERVER_URL: 'telegram_server_url',
  ENABLED: 'telegram_enabled',
  LAST_POLL: 'telegram_last_poll',
  DEFAULT_ACCOUNT_ID: 'telegram_default_account_id',
};

const TIMEOUT_MS = 10000; // 10 seconds

/**
 * Fetch with a timeout.
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Get Telegram server app secret from SecureStore (or build-time env fallback).
 */
export async function getAppSecret(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(TELEGRAM_KEYS.APP_SECRET);
    if (stored && stored.trim().length > 0) {
      return stored.trim();
    }
  } catch (err) {
    console.warn('[Telegram] Failed to read app secret:', err);
  }
  return (process.env.EXPO_PUBLIC_TELEGRAM_SECRET || '').trim();
}

/**
 * Persist (or clear when empty) Telegram server app secret in SecureStore.
 */
export async function setAppSecret(secret: string): Promise<void> {
  const trimmed = secret.trim();
  if (trimmed) {
    await SecureStore.setItemAsync(TELEGRAM_KEYS.APP_SECRET, trimmed);
  } else {
    await SecureStore.deleteItemAsync(TELEGRAM_KEYS.APP_SECRET);
  }
}

/**
 * Clear credentials and halt polling/background tasks when the server returns 401.
 */
async function handleUnauthorized(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([
      TELEGRAM_KEYS.SERVER_URL,
      TELEGRAM_KEYS.ENABLED,
      TELEGRAM_KEYS.LAST_POLL,
      TELEGRAM_KEYS.DEFAULT_ACCOUNT_ID,
    ]);
    await Promise.all([
      SecureStore.deleteItemAsync(TELEGRAM_KEYS.APP_USER_ID),
      SecureStore.deleteItemAsync(TELEGRAM_KEYS.APP_SECRET),
    ]);
    const { stopPolling, unregisterBackgroundTask } = await import('./TelegramPoller');
    stopPolling();
    await unregisterBackgroundTask();
    console.warn('[Telegram] 401 — credentials cleared and polling stopped');
  } catch (err) {
    console.warn('[Telegram] Failed during 401 cleanup:', err);
  }
}

/**
 * Get stored server URL from AsyncStorage.
 */
export async function getServerUrl(): Promise<string | null> {
  return AsyncStorage.getItem(TELEGRAM_KEYS.SERVER_URL);
}

/**
 * Fetch pending transactions from server.
 * Returns null if server is unreachable (graceful offline handling).
 */
export async function fetchPending(
  appUserId: string
): Promise<{ transactions: any[]; commands: any[] } | null> {
  try {
    const [serverUrl, appSecret] = await Promise.all([getServerUrl(), getAppSecret()]);
    if (!serverUrl || !appSecret) return null;

    console.log(`[Telegram] fetchPending → GET ${serverUrl}/api/pending/${appUserId}`);
    const response = await fetchWithTimeout(
      `${serverUrl}/api/pending/${encodeURIComponent(appUserId)}`,
      {
        method: 'GET',
        headers: {
          'X-App-Secret': appSecret,
          'Content-Type': 'application/json',
        },
      }
    );

    console.log(`[Telegram] fetchPending ← status ${response.status}`);

    if (response.status === 401) {
      await handleUnauthorized();
      return null;
    }

    if (!response.ok) return null;

    return await response.json();
  } catch (err) {
    // Network error, timeout, server down — all handled silently
    if ((err as any)?.name !== 'AbortError') {
      console.warn('[Telegram] fetchPending failed:', (err as any)?.message);
    }
    return null;
  }
}

/**
 * Mark a transaction as processed on the server.
 * Retries once on failure.
 */
export async function markProcessed(
  transactionId: string,
  appUserId: string,
  success: boolean,
  errorMessage?: string
): Promise<void> {
  const attempt = async () => {
    const [serverUrl, appSecret] = await Promise.all([getServerUrl(), getAppSecret()]);
    if (!serverUrl || !appSecret) {
      console.warn('[Telegram] markProcessed: missing serverUrl or appSecret');
      return;
    }
    console.log(`[Telegram] markProcessed → POST ${serverUrl}/api/processed/${transactionId}`);
    const response = await fetchWithTimeout(
      `${serverUrl}/api/processed/${encodeURIComponent(transactionId)}`,
      {
        method: 'POST',
        headers: {
          'X-App-Secret': appSecret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          app_user_id: appUserId,
          success,
          error_message: errorMessage,
        }),
      }
    );
    console.log(`[Telegram] markProcessed ← status ${response.status}`);
    if (response.status === 401) {
      await handleUnauthorized();
    }
  };

  try {
    await attempt();
  } catch (err) {
    console.warn('[Telegram] markProcessed first attempt failed:', (err as any)?.message);
    // Retry once after 2 seconds
    await new Promise(resolve => setTimeout(resolve, 2000));
    try {
      await attempt();
    } catch (retryErr) {
      console.warn('[Telegram] markProcessed retry failed:', (retryErr as any)?.message);
    }
  }
}

/**
 * Send app's response to a bot command (/today, /balance, etc.)
 */
export async function sendCommandResponse(
  appUserId: string,
  commandId: number,
  responseText: string
): Promise<void> {
  try {
    const [serverUrl, appSecret] = await Promise.all([getServerUrl(), getAppSecret()]);
    if (!serverUrl || !appSecret) return;

    const response = await fetchWithTimeout(
      `${serverUrl}/api/command-response`,
      {
        method: 'POST',
        headers: {
          'X-App-Secret': appSecret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          app_user_id: appUserId,
          command_id: commandId,
          response_text: responseText,
        }),
      }
    );
    if (response.status === 401) {
      await handleUnauthorized();
    }
  } catch (err) {
    console.warn('[Telegram] sendCommandResponse failed:', err);
  }
}

/**
 * Sync the user's app categories to the server.
 */
export async function syncCategories(appUserId: string, categories: string[]): Promise<void> {
  try {
    const [serverUrl, appSecret] = await Promise.all([getServerUrl(), getAppSecret()]);
    if (!serverUrl || !appSecret) return;

    const response = await fetchWithTimeout(
      `${serverUrl}/api/sync-categories`,
      {
        method: 'POST',
        headers: {
          'X-App-Secret': appSecret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ app_user_id: appUserId, categories }),
      },
      5000
    );
    if (response.status === 401) {
      await handleUnauthorized();
    }
  } catch (err) {
    console.warn('[Telegram] syncCategories failed:', err);
  }
}

/**
 * Check if the server is reachable.
 */
export async function checkServerHealth(serverUrl: string): Promise<boolean> {
  try {
    const response = await fetchWithTimeout(`${serverUrl}/health`, {}, 5000);
    return response.ok;
  } catch {
    return false;
  }
}
