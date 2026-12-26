import AsyncStorage from '@react-native-async-storage/async-storage';
import { BucketType } from '../constants/bucketTypes';
import { getDatabase, initDatabase } from './database';
import { getActiveRuleBucketsContext } from './salary/salaryEngine';

const AUTOSUGGEST_DONE_KEY = '@gastos_bucket_autosuggest_done_v1';
const SUGGESTED_IDS_KEY = '@gastos_bucket_suggested_ids_v1';
const REVIEW_CONFIRMED_KEY = '@gastos_bucket_review_confirmed_v1';

const KEYWORD_BUCKET_RULES: Array<{ bucket: BucketType; keywords: string[] }> = [
  {
    bucket: 'needs',
    keywords: [
      'rent', 'grocer', 'utilit', 'bill', 'transport', 'fuel', 'petrol',
      'medical', 'health', 'insurance', 'electric', 'water', 'gas', 'wifi',
      'broadband', 'internet', 'recharge', 'pharmacy', 'doctor', 'commute',
    ],
  },
  {
    bucket: 'wants',
    keywords: [
      'dining', 'restaurant', 'shopping', 'movie', 'entertain', 'subscription',
      'travel', 'food', 'cafe', 'coffee', 'outing', 'fashion', 'vacation',
    ],
  },
  {
    bucket: 'self_growth',
    keywords: [
      'course', 'education', 'book', 'gym', 'skill', 'tuition', 'fitness',
      'learning', 'personal care', 'grooming', 'salon',
    ],
  },
  {
    bucket: 'investment',
    keywords: ['invest', 'sip', 'mutual', 'stock', 'gold', 'equity', 'mf'],
  },
  {
    bucket: 'savings',
    keywords: ['emergency', 'saving', 'reserve'],
  },
  {
    bucket: 'debt',
    keywords: ['emi', 'loan', 'credit card', 'debt'],
  },
  {
    bucket: 'family',
    keywords: ['family', 'parent', 'home support'],
  },
  {
    bucket: 'giving',
    keywords: ['donation', 'gift', 'charity'],
  },
];

export function matchCategoryNameToBucket(categoryName: string): BucketType | null {
  const lower = (categoryName || '').toLowerCase();
  if (!lower) return null;
  for (const rule of KEYWORD_BUCKET_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.bucket;
    }
  }
  return null;
}

/**
 * One-time startup pass: populates `bucket_type` ONLY on categories where `bucket_type IS NULL`.
 * Never overwrites user choices, and stores suggested category IDs for review banner display.
 */
export async function runOneTimeBucketAutoSuggest(): Promise<number[]> {
  try {
    const alreadyRan = await AsyncStorage.getItem(AUTOSUGGEST_DONE_KEY);
    if (alreadyRan === 'true') {
      return await getSuggestedCategoryIds();
    }

    await initDatabase();
    const db = getDatabase();
    const ruleCtx = await getActiveRuleBucketsContext();
    const allowedSet = new Set(ruleCtx.allowedBuckets);
    const nullRows = await db.getAllAsync<{ id: number; name: string }>(
      'SELECT id, name FROM categories WHERE bucket_type IS NULL'
    );

    const suggestedIds: number[] = [];
    if (nullRows.length > 0 && ruleCtx.hasActiveRule) {
      await db.withTransactionAsync(async () => {
        for (const row of nullRows) {
          const matched = matchCategoryNameToBucket(row.name);
          if (matched && allowedSet.has(matched)) {
            await db.runAsync(
              'UPDATE categories SET bucket_type = ? WHERE id = ? AND bucket_type IS NULL',
              [matched, row.id]
            );
            suggestedIds.push(row.id);
          }
        }
      });
    }

    await AsyncStorage.setItem(SUGGESTED_IDS_KEY, JSON.stringify(suggestedIds));
    await AsyncStorage.setItem(REVIEW_CONFIRMED_KEY, suggestedIds.length > 0 ? 'false' : 'true');
    await AsyncStorage.setItem(AUTOSUGGEST_DONE_KEY, 'true');
    return suggestedIds;
  } catch (error) {
    console.error('runOneTimeBucketAutoSuggest:', error);
    return [];
  }
}

export async function getSuggestedCategoryIds(): Promise<number[]> {
  try {
    const raw = await AsyncStorage.getItem(SUGGESTED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

export async function confirmAllBucketSuggestions(): Promise<void> {
  await AsyncStorage.setItem(REVIEW_CONFIRMED_KEY, 'true');
  await AsyncStorage.setItem(SUGGESTED_IDS_KEY, '[]');
}

export interface BucketReviewBannerState {
  showBanner: boolean;
  suggestedCount: number;
  unassignedCount: number;
  outOfRuleCount: number;
  suggestedIds: number[];
}

export async function getBucketReviewBannerState(): Promise<BucketReviewBannerState> {
  try {
    await initDatabase();
    const db = getDatabase();
    const [cats, ruleCtx] = await Promise.all([
      db.getAllAsync<{ id: number; bucket_type: string | null }>('SELECT id, bucket_type FROM categories'),
      getActiveRuleBucketsContext(),
    ]);

    const allowedSet = new Set<string>(ruleCtx.allowedBuckets);
    let unassignedCount = 0;
    let outOfRuleCount = 0;

    for (const c of cats) {
      if (!c.bucket_type || c.bucket_type === 'unassigned') {
        unassignedCount++;
      } else if (ruleCtx.hasActiveRule && !allowedSet.has(c.bucket_type)) {
        outOfRuleCount++;
      }
    }

    const confirmed = (await AsyncStorage.getItem(REVIEW_CONFIRMED_KEY)) === 'true';
    const suggestedIds = confirmed ? [] : await getSuggestedCategoryIds();

    return {
      showBanner: unassignedCount > 0 || outOfRuleCount > 0 || suggestedIds.length > 0,
      suggestedCount: suggestedIds.length,
      unassignedCount,
      outOfRuleCount,
      suggestedIds,
    };
  } catch (error) {
    console.error('getBucketReviewBannerState:', error);
    return { showBanner: false, suggestedCount: 0, unassignedCount: 0, outOfRuleCount: 0, suggestedIds: [] };
  }
}
