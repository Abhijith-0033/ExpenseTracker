import { BUCKET_TYPES, BucketType } from '../constants/bucketTypes';
import { getDatabase, initDatabase } from './database';

/**
 * Standardized SQL expression deriving effective transaction type even when legacy `type` is NULL.
 */
export const EFFECTIVE_TX_TYPE_SQL =
  "COALESCE(t.type, CASE WHEN t.category = 'Income' THEN 'income' WHEN t.category = 'Transfer' THEN 'transfer' WHEN t.category = 'Debt/Credit' THEN 'debt' ELSE 'expense' END)";

/**
 * Single reusable SQL fragment computing effective transaction bucket:
 * COALESCE(t.bucket_override, s.bucket_type, c.bucket_type, 'unassigned')
 */
export const EFFECTIVE_BUCKET_SQL =
  "COALESCE(t.bucket_override, s.bucket_type, c.bucket_type, 'unassigned')";

export const EFFECTIVE_BUCKET_JOINS_SQL = `
  LEFT JOIN categories c ON LOWER(TRIM(c.name)) = LOWER(TRIM(t.category))
  LEFT JOIN category_subcategories s ON s.category_id = c.id AND LOWER(TRIM(s.name)) = LOWER(TRIM(t.subcategory))
`;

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

    const rows = await db.getAllAsync<{
      effective_bucket: string;
      total: number;
      tx_count: number;
    }>(
      `SELECT ${EFFECTIVE_BUCKET_SQL} as effective_bucket,
              COALESCE(SUM(t.amount), 0) as total,
              COUNT(t.id) as tx_count
       FROM transactions t
       ${EFFECTIVE_BUCKET_JOINS_SQL}
       WHERE t.date >= ? AND t.date <= ?
         AND ${EFFECTIVE_TX_TYPE_SQL} = 'expense'
       GROUP BY ${EFFECTIVE_BUCKET_SQL}`,
      [startDateStr, endDateStr + '\uffff']
    );

    const byBucket = emptyBucketMap();
    let totalExpenses = 0;
    let unassignedAmount = 0;
    let unassignedTxCount = 0;

    for (const row of rows) {
      const key = (row.effective_bucket in BUCKET_TYPES
        ? row.effective_bucket
        : 'unassigned') as BucketType;
      byBucket[key] += row.total || 0;
      totalExpenses += row.total || 0;
      if (key === 'unassigned') {
        unassignedAmount += row.total || 0;
        unassignedTxCount += row.tx_count || 0;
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
