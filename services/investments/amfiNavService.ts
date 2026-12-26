import AsyncStorage from '@react-native-async-storage/async-storage';
import { format } from 'date-fns';
import { getDatabase, initDatabase } from '../database';
import { inferAssetClass } from '../../utils/investmentMath';

const AMFI_NAV_URLS = [
  'https://portal.amfiindia.com/spages/NAVAll.txt',
  'https://www.amfiindia.com/spages/NAVAll.txt',
];
const LAST_SYNC_KEY = '@gastos_amfi_last_sync_ts';
const LAST_NAV_DATE_KEY = '@gastos_amfi_nav_date';
const FETCH_TIMEOUT_MS = 20000;

interface AmfiColumnLayout {
  codeIdx: number;
  isinGrowthIdx: number;
  isinReinvestIdx: number;
  nameIdx: number;
  planIdx: number | null;
  optionIdx: number | null;
  navIdx: number;
  dateIdx: number;
}

function cleanOptionalField(value: string | undefined): string | null {
  const v = (value || '').trim();
  if (!v || v === '-' || v.toUpperCase() === 'N/A' || v.toUpperCase() === 'NA') {
    return null;
  }
  return v;
}

function resolveHeaderLayout(headerLine: string): AmfiColumnLayout {
  const cols = headerLine.split(';').map((c) => c.trim().toLowerCase());
  const findCol = (pred: (c: string) => boolean, fallback: number) => {
    const idx = cols.findIndex(pred);
    return idx >= 0 ? idx : fallback;
  };
  const planIdx = cols.findIndex((c) => c === 'plan' || c.includes('plan'));
  const optionIdx = cols.findIndex((c) => c === 'option' || c.includes('option'));

  return {
    codeIdx: findCol((c) => c.includes('scheme code'), 0),
    isinGrowthIdx: findCol((c) => c.includes('growth') || c.includes('payout'), 1),
    isinReinvestIdx: findCol((c) => c.includes('reinvest'), 2),
    nameIdx: findCol((c) => c.includes('scheme name'), 3),
    planIdx: planIdx >= 0 ? planIdx : null,
    optionIdx: optionIdx >= 0 ? optionIdx : null,
    navIdx: findCol((c) => c.includes('net asset value') || c === 'nav', cols.length >= 8 ? 6 : 4),
    dateIdx: findCol((c) => c === 'date' || c.includes('date'), cols.length >= 8 ? 7 : 5),
  };
}

export interface AmfiSchemeRow {
  scheme_code: string;
  isin_growth: string | null;
  isin_reinvest: string | null;
  fund_house: string | null;
  scheme_name: string;
  scheme_category: string | null;
  nav: number;
  nav_date: string;
  fetched_at: number;
}

export interface AmfiSyncStatus {
  lastSyncTs: number | null;
  lastNavDate: string | null;
  cachedCount: number;
}

/**
 * Parses raw AMFI NAVAll.txt payload into structured scheme rows.
 * Supports both the current 8-column feed (with Plan & Option columns) and legacy 6-column feed.
 */
export function parseAmfiNavText(rawText: string, fetchedAt: number = Date.now()): AmfiSchemeRow[] {
  const lines = rawText.split(/\r?\n/);
  const rows: AmfiSchemeRow[] = [];
  let currentCategory: string | null = null;
  let currentFundHouse: string | null = null;
  let layout: AmfiColumnLayout | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('Scheme Code;') || line.toLowerCase().startsWith('scheme code;')) {
      layout = resolveHeaderLayout(line);
      continue;
    }

    if (!line.includes(';')) {
      if (
        line.startsWith('Open Ended Schemes') ||
        line.startsWith('Close Ended Schemes') ||
        line.startsWith('Interval Fund')
      ) {
        currentCategory = line;
      } else {
        currentFundHouse = line;
      }
      continue;
    }

    const parts = line.split(';');
    if (parts.length < 6) continue;

    const activeLayout: AmfiColumnLayout = layout ?? (
      parts.length >= 8
        ? {
            codeIdx: 0,
            isinGrowthIdx: 1,
            isinReinvestIdx: 2,
            nameIdx: 3,
            planIdx: 4,
            optionIdx: 5,
            navIdx: 6,
            dateIdx: 7,
          }
        : {
            codeIdx: 0,
            isinGrowthIdx: 1,
            isinReinvestIdx: 2,
            nameIdx: 3,
            planIdx: null,
            optionIdx: null,
            navIdx: 4,
            dateIdx: 5,
          }
    );

    const schemeCode = (parts[activeLayout.codeIdx] || '').trim();
    const isinGrowth = cleanOptionalField(parts[activeLayout.isinGrowthIdx]);
    const isinReinvest = cleanOptionalField(parts[activeLayout.isinReinvestIdx]);
    const baseName = (parts[activeLayout.nameIdx] || '').trim();
    const plan = activeLayout.planIdx !== null ? cleanOptionalField(parts[activeLayout.planIdx]) : null;
    const option = activeLayout.optionIdx !== null ? cleanOptionalField(parts[activeLayout.optionIdx]) : null;
    const navStr = (parts[activeLayout.navIdx] || '').trim();
    const navDate = (parts[activeLayout.dateIdx] || '').trim();

    const nameParts = [baseName];
    if (plan && !baseName.toLowerCase().includes(plan.toLowerCase())) {
      nameParts.push(plan);
    }
    if (option && !baseName.toLowerCase().includes(option.toLowerCase())) {
      nameParts.push(option);
    }
    const schemeName = nameParts.filter(Boolean).join(' - ');

    const nav = parseFloat(navStr);
    if (!schemeCode || !schemeName || isNaN(nav) || nav <= 0) continue;

    rows.push({
      scheme_code: schemeCode,
      isin_growth: isinGrowth,
      isin_reinvest: isinReinvest,
      fund_house: currentFundHouse,
      scheme_name: schemeName,
      scheme_category: currentCategory,
      nav,
      nav_date: navDate,
      fetched_at: fetchedAt,
    });
  }

  return rows;
}

async function fetchAmfiRawText(signal: AbortSignal): Promise<string> {
  let lastErr: Error | null = null;
  for (const url of AMFI_NAV_URLS) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        lastErr = new Error(`HTTP ${response.status}`);
        continue;
      }
      const text = await response.text();
      if (text && text.includes(';')) {
        return text;
      }
      lastErr = new Error('Empty AMFI payload');
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr ?? new Error('Unable to download AMFI feed');
}

/**
 * Downloads AMFI NAV feed (20s timeout), caches into SQLite batches, and updates linked mutual funds.
 */
export async function syncAmfiNavFeed(): Promise<{
  success: boolean;
  count: number;
  navDate: string | null;
  updatedHoldings: number;
  error?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const text = await fetchAmfiRawText(controller.signal);
    const now = Date.now();
    const parsed = parseAmfiNavText(text, now);
    if (parsed.length === 0) {
      throw new Error('Empty or invalid AMFI feed response');
    }

    await initDatabase();
    const db = getDatabase();

    // Multi-row batch inserts inside chunked transactions (50 rows x 9 params = 450 <= SQLite 999 limit)
    const txChunkSize = 500;
    const stmtBatchSize = 50;
    for (let i = 0; i < parsed.length; i += txChunkSize) {
      const slice = parsed.slice(i, i + txChunkSize);
      await db.withTransactionAsync(async () => {
        for (let j = 0; j < slice.length; j += stmtBatchSize) {
          const batch = slice.slice(j, j + stmtBatchSize);
          const placeholders = batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
          const params: Array<string | number | null> = [];
          for (const r of batch) {
            params.push(
              r.scheme_code,
              r.isin_growth,
              r.isin_reinvest,
              r.fund_house,
              r.scheme_name,
              r.scheme_category,
              r.nav,
              r.nav_date,
              r.fetched_at
            );
          }
          await db.runAsync(
            `INSERT OR REPLACE INTO amfi_nav_cache
             (scheme_code, isin_growth, isin_reinvest, fund_house, scheme_name, scheme_category, nav, nav_date, fetched_at)
             VALUES ${placeholders}`,
            params
          );
        }
      });
    }

    const sampleNavDate = parsed[0]?.nav_date || format(now, 'dd-MMM-yyyy');
    await AsyncStorage.setItem(LAST_SYNC_KEY, String(now));
    await AsyncStorage.setItem(LAST_NAV_DATE_KEY, sampleNavDate);

    const updatedHoldings = await refreshHoldingsFromNavCache();

    return {
      success: true,
      count: parsed.length,
      navDate: sampleNavDate,
      updatedHoldings,
    };
  } catch (error: any) {
    console.warn('AMFI NAV sync skipped/offline:', error?.message || error);
    return {
      success: false,
      count: 0,
      navDate: await AsyncStorage.getItem(LAST_NAV_DATE_KEY),
      updatedHoldings: 0,
      error: error?.name === 'AbortError' ? 'Network timeout (offline mode)' : (error?.message || 'Offline'),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Updates current_price and current_value of mutual fund holdings matching cached AMFI scheme_code.
 */
export async function refreshHoldingsFromNavCache(): Promise<number> {
  await initDatabase();
  const db = getDatabase();
  const mfs = await db.getAllAsync<{
    id: number;
    symbol_or_code: string | null;
    total_units: number;
    scheme_category: string | null;
    type: string;
  }>(
    `SELECT id, symbol_or_code, total_units, scheme_category, type
     FROM investments
     WHERE type = 'mutual_fund' AND symbol_or_code IS NOT NULL AND is_archived = 0`
  );

  let updatedCount = 0;
  const now = Date.now();

  await db.withTransactionAsync(async () => {
    for (const mf of mfs) {
      if (!mf.symbol_or_code) continue;
      const cached = await db.getFirstAsync<{ nav: number; nav_date: string; scheme_category: string | null }>(
        'SELECT nav, nav_date, scheme_category FROM amfi_nav_cache WHERE scheme_code = ? LIMIT 1',
        [mf.symbol_or_code]
      );
      if (!cached) continue;

      const nextVal = Math.round(mf.total_units * cached.nav * 100) / 100;
      const nextAssetClass = inferAssetClass(mf.type, cached.scheme_category || mf.scheme_category);
      await db.runAsync(
        `UPDATE investments
         SET current_price = ?, current_value = ?, last_nav_date = ?, scheme_category = COALESCE(scheme_category, ?), asset_class = ?, updated_at = ?
         WHERE id = ?`,
        [cached.nav, nextVal, cached.nav_date, cached.scheme_category, nextAssetClass, now, mf.id]
      );
      updatedCount++;
    }
  });

  return updatedCount;
}

export async function searchAmfiSchemes(query: string, limit: number = 40): Promise<AmfiSchemeRow[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    const q = (query || '').trim();
    if (!q) {
      return await db.getAllAsync<AmfiSchemeRow>(
        'SELECT * FROM amfi_nav_cache ORDER BY scheme_name ASC LIMIT ?',
        [limit]
      );
    }
    const tokens = q.split(/\s+/).filter(Boolean).slice(0, 6);
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    for (const tok of tokens) {
      const pat = `%${tok}%`;
      clauses.push(
        '(scheme_name LIKE ? OR scheme_code LIKE ? OR fund_house LIKE ? OR isin_growth LIKE ? OR isin_reinvest LIKE ?)'
      );
      params.push(pat, pat, pat, pat, pat);
    }
    params.push(q, limit);
    return await db.getAllAsync<AmfiSchemeRow>(
      `SELECT * FROM amfi_nav_cache
       WHERE ${clauses.join(' AND ')}
       ORDER BY (scheme_code = ?) DESC, scheme_name ASC
       LIMIT ?`,
      params
    );
  } catch (error) {
    console.error('searchAmfiSchemes:', error);
    return [];
  }
}

export async function getCachedNavByCode(schemeCode: string): Promise<AmfiSchemeRow | null> {
  try {
    await initDatabase();
    const db = getDatabase();
    const row = await db.getFirstAsync<AmfiSchemeRow>(
      'SELECT * FROM amfi_nav_cache WHERE scheme_code = ? LIMIT 1',
      [schemeCode]
    );
    return row ?? null;
  } catch (error) {
    console.error('getCachedNavByCode:', error);
    return null;
  }
}

export async function getAmfiSyncStatus(): Promise<AmfiSyncStatus> {
  try {
    await initDatabase();
    const db = getDatabase();
    const [tsStr, navDate, countRow] = await Promise.all([
      AsyncStorage.getItem(LAST_SYNC_KEY),
      AsyncStorage.getItem(LAST_NAV_DATE_KEY),
      db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM amfi_nav_cache'),
    ]);

    return {
      lastSyncTs: tsStr ? parseInt(tsStr, 10) : null,
      lastNavDate: navDate || null,
      cachedCount: countRow?.cnt ?? 0,
    };
  } catch {
    return { lastSyncTs: null, lastNavDate: null, cachedCount: 0 };
  }
}

export async function isAmfiCacheStale(maxAgeHours: number = 24): Promise<boolean> {
  const { lastSyncTs, cachedCount } = await getAmfiSyncStatus();
  if (cachedCount === 0 || !lastSyncTs) return false; // Never auto-spam on fresh offline install without user intent
  return Date.now() - lastSyncTs > maxAgeHours * 3600 * 1000;
}
