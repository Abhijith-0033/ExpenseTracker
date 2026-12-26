import * as Crypto from 'expo-crypto';

/**
 * Generates an RFC 4122 UUIDv4 string safe across Android, iOS & Web.
 */
export function generateUuidV4(): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      return Crypto.randomUUID().toLowerCase();
    }
  } catch {
    // Fallback below
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generates a deterministic UUIDv5-style identifier from (table, naturalKey)
 * so default/system/singleton rows share identical sync_ids across devices.
 */
export async function deterministicSeedUuid(tableName: string, naturalKey: string): Promise<string> {
  const input = `gastos-v1:${tableName}:${naturalKey.trim().toLowerCase()}`;
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
  const p1 = hash.slice(0, 8);
  const p2 = hash.slice(8, 12);
  const p3 = `5${hash.slice(13, 16)}`;
  const variant = ((parseInt(hash.slice(16, 17), 16) & 0x3) | 0x8).toString(16);
  const p4 = `${variant}${hash.slice(17, 20)}`;
  const p5 = hash.slice(20, 32);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}
