import { BUCKET_TYPES, BucketType } from '../constants/bucketTypes';
import { getDatabase, initDatabase } from './database';

/**
 * Standardized SQL expression deriving effective transaction type even when legacy `type` is NULL.
 */
export const EFFECTIVE_TX_TYPE_SQL =
  "COALESCE(t.type, CASE WHEN t.category = 'Income' THEN 'income' WHEN t.category = 'Transfer' THEN 'transfer' WHEN t.category = 'Debt/Credit' THEN 'debt' ELSE 'expense' END)";

/**
 * Derives effective transaction type in JS cleanly even if `type` is missing or NULL.
 */
export function getEffectiveTxType(tx: {
  type?: string | null;
  category?: string | null;
}): 'income' | 'transfer' | 'debt' | 'expense' {
  if (
    tx.type === 'income' ||
    tx.type === 'transfer' ||
    tx.type === 'debt' ||
    tx.type === 'expense'
  ) {
    return tx.type;
  }
  if (tx.category === 'Income') return 'income';
  if (tx.category === 'Transfer') return 'transfer';
  if (tx.category === 'Debt/Credit') return 'debt';
  return 'expense';
}

export interface BucketTotalsSummary {
  byBucket: Record<BucketType, number>;
  totalExpenses: number;
  unassignedAmount: number;
  unassignedTxCount: number;
}

export interface CategoryBucketRow {
  id: number;
  name: string;
  bucket_type: BucketType | null;
  subcategories: Array<{
    id: number;
    name: string;
    bucket_type: BucketType | null;
  }>;
}

function emptyBucketMap(): Record<BucketType, number> {
  return {
    needs: 0,
    wants: 0,
    self_growth: 0,
    investment: 0,
    savings: 0,
    debt: 0,
    family: 0,
    giving: 0,
    unassigned: 0,
  };
}

export interface BucketResolvableTx {
  category?: string | null;
  subcategory?: string | null;
  bucket_override?: string | null;
}

/**
 * Builds an in-memory category/subcategory bucket resolver matching
 * COALESCE(t.bucket_override, s.bucket_type, c.bucket_type, 'unassigned')
 * without using correlated LEFT JOIN subqueries that fail on older Android SQLite builds.
 */
export function createBucketResolver(
  categoryRows: CategoryBucketRow[]
): (tx: BucketResolvableTx) => BucketType {
  const exactCat = new Map<string, { bucket: BucketType | null; subExact: Map<string, BucketType>; subNorm: Map<string, BucketType> }>();
  const normCat = new Map<string, { bucket: BucketType | null; subExact: Map<string, BucketType>; subNorm: Map<string, BucketType> }>();

  for (const cat of categoryRows) {
    const subExact = new Map<string, BucketType>();
    const subNorm = new Map<string, BucketType>();
    for (const sub of cat.subcategories) {
      if (!sub.bucket_type || !(sub.bucket_type in BUCKET_TYPES)) continue;
      if (!subExact.has(sub.name)) subExact.set(sub.name, sub.bucket_type);
      const normSubKey = sub.name.trim().toLowerCase();
      if (!subNorm.has(normSubKey)) subNorm.set(normSubKey, sub.bucket_type);
    }

    const entry = { bucket: cat.bucket_type, subExact, subNorm };
    if (!exactCat.has(cat.name)) exactCat.set(cat.name, entry);
    const normCatKey = cat.name.trim().toLowerCase();
    if (!normCat.has(normCatKey)) normCat.set(normCatKey, entry);
  }

  return (tx: BucketResolvableTx): BucketType => {
    if (tx.bucket_override != null && tx.bucket_override !== '') {
      return (tx.bucket_override in BUCKET_TYPES ? tx.bucket_override : 'unassigned') as BucketType;
    }

    const catName = tx.category ?? '';
    const matchedCat = exactCat.get(catName) ?? normCat.get(catName.trim().toLowerCase());
    if (!matchedCat) return 'unassigned';

    if (tx.subcategory != null && tx.subcategory !== '') {
      const subBucket =
        matchedCat.subExact.get(tx.subcategory) ??
        matchedCat.subNorm.get(tx.subcategory.trim().toLowerCase());
      if (subBucket && subBucket in BUCKET_TYPES) return subBucket;
    }

    if (matchedCat.bucket && matchedCat.bucket in BUCKET_TYPES) {
      return matchedCat.bucket;
    }
    return 'unassigned';
  };
}

/**
 * Loads categories + subcategories and returns a fast effective-bucket resolver.
 */
export async function loadEffectiveBucketResolver(): Promise<(tx: BucketResolvableTx) => BucketType> {
  const categoryRows = await getCategoryBucketRows();
  return createBucketResolver(categoryRows);
}

/**
 * Aggregates expense totals grouped by effective bucket over [startDateStr, endDateStr] (YYYY-MM-DD).
 */
export async function getBucketTotals(
  startDateStr: string,
  endDateStr: string
): Promise<BucketTotalsSummary> {
  try {
    await initDatabase();
    const db = getDatabase();

    const [resolveBucket, rows] = await Promise.all([
      loadEffectiveBucketResolver(),
      db.getAllAsync<{
        amount: number;
        category: string | null;
        subcategory: string | null;
        type?: string | null;
        bucket_override?: string | null;
      }>(
        `SELECT * FROM transactions WHERE date >= ? AND date <= ?`,
        [startDateStr, endDateStr + '\uffff']
      ),
    ]);

    const byBucket = emptyBucketMap();
    let totalExpenses = 0;
    let unassignedAmount = 0;
    let unassignedTxCount = 0;

    for (const row of rows) {
      if (getEffectiveTxType(row) !== 'expense') continue;
      const key = resolveBucket(row);
      const amt = row.amount || 0;
      byBucket[key] += amt;
      totalExpenses += amt;
      if (key === 'unassigned') {
        unassignedAmount += amt;
        unassignedTxCount += 1;
      }
    }

    return {
      byBucket,
      totalExpenses,
      unassignedAmount,
      unassignedTxCount,
    };
  } catch (error) {
    console.error('getBucketTotals:', error);
    return {
      byBucket: emptyBucketMap(),
      totalExpenses: 0,
      unassignedAmount: 0,
      unassignedTxCount: 0,
    };
  }
}

/**
 * Loads categories alongside subcategories and their configured bucket types.
 */
export async function getCategoryBucketRows(): Promise<CategoryBucketRow[]> {
  try {
    await initDatabase();
    const db = getDatabase();
    const cats = await db.getAllAsync<{
      id: number;
      name: string;
      bucket_type: string | null;
    }>('SELECT id, name, bucket_type FROM categories ORDER BY id ASC');

    const subs = await db.getAllAsync<{
      id: number;
      category_id: number;
      name: string;
      bucket_type: string | null;
    }>('SELECT id, category_id, name, bucket_type FROM category_subcategories ORDER BY id ASC');

    return cats.map((c) => ({
      id: c.id,
      name: c.name,
      bucket_type: (c.bucket_type && c.bucket_type in BUCKET_TYPES
        ? c.bucket_type
        : null) as BucketType | null,
      subcategories: subs
        .filter((s) => s.category_id === c.id)
        .map((s) => ({
          id: s.id,
          name: s.name,
          bucket_type: (s.bucket_type && s.bucket_type in BUCKET_TYPES
            ? s.bucket_type
            : null) as BucketType | null,
        })),
    }));
  } catch (error) {
    console.error('getCategoryBucketRows:', error);
    return [];
  }
}

/**
 * Updates bucket_type on a single category row.
 */
export async function setCategoryBucketType(
  categoryId: number,
  bucketType: BucketType | null
): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    'UPDATE categories SET bucket_type = ? WHERE id = ?',
    [bucketType === 'unassigned' ? null : bucketType, categoryId]
  );
}

/**
 * Updates bucket_type on a subcategory row (NULL = inherit from parent category).
 */
export async function setSubcategoryBucketType(
  subcategoryId: number,
  bucketType: BucketType | null
): Promise<void> {
  await initDatabase();
  const db = getDatabase();
  await db.runAsync(
    'UPDATE category_subcategories SET bucket_type = ? WHERE id = ?',
    [bucketType, subcategoryId]
  );
}

/**
 * Resolves the inherited bucket for a category + optional subcategory selection in Add/Edit Transaction.
 */
export async function getInheritedBucketForCategoryName(
  categoryName: string,
  subcategoryName?: string | null
): Promise<BucketType> {
  if (!categoryName || ['Income', 'Transfer', 'Debt/Credit'].includes(categoryName)) {
    return 'unassigned';
  }
  try {
    await initDatabase();
    const db = getDatabase();
    const cat = await db.getFirstAsync<{ id: number; bucket_type: string | null }>(
      'SELECT id, bucket_type FROM categories WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1',
      [categoryName]
    );
    if (!cat) return 'unassigned';

    if (subcategoryName && subcategoryName.trim()) {
      const sub = await db.getFirstAsync<{ bucket_type: string | null }>(
        'SELECT bucket_type FROM category_subcategories WHERE category_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1',
        [cat.id, subcategoryName]
      );
      if (sub?.bucket_type && sub.bucket_type in BUCKET_TYPES) {
        return sub.bucket_type as BucketType;
      }
    }

    if (cat.bucket_type && cat.bucket_type in BUCKET_TYPES) {
      return cat.bucket_type as BucketType;
    }
    return 'unassigned';
  } catch (error) {
    console.error('getInheritedBucketForCategoryName:', error);
    return 'unassigned';
  }
}
