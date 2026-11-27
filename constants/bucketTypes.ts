import { Colors, SemanticColors } from './Theme';

export type BucketType =
  | 'needs'
  | 'wants'
  | 'self_growth'
  | 'investment'
  | 'savings'
  | 'debt'
  | 'family'
  | 'giving'
  | 'unassigned';

export type BucketRole = 'spending' | 'goal' | 'neutral';

export interface BucketMeta {
  key: BucketType;
  label: string;
  shortLabel: string;
  description: string;
  icon:
    | 'Home'
    | 'Sparkles'
    | 'GraduationCap'
    | 'TrendingUp'
    | 'PiggyBank'
    | 'CreditCard'
    | 'Users'
    | 'Heart'
    | 'Tag';
  color: string;
  bgTint: string;
  role: BucketRole;
}

export const BUCKET_TYPES: Record<BucketType, BucketMeta> = {
  needs: {
    key: 'needs',
    label: 'Essentials',
    shortLabel: 'Needs',
    description: 'Rent, groceries, bills, transport, health, insurance',
    icon: 'Home',
    color: SemanticColors.transfer,
    bgTint: `${SemanticColors.transfer}1A`,
    role: 'spending',
  },
  wants: {
    key: 'wants',
    label: 'Lifestyle',
    shortLabel: 'Wants',
    description: 'Dining out, shopping, entertainment, subscriptions, travel',
    icon: 'Sparkles',
    color: Colors.warning[500],
    bgTint: Colors.warning.bg,
    role: 'spending',
  },
  self_growth: {
    key: 'self_growth',
    label: 'Self & Growth',
    shortLabel: 'Growth',
    description: 'Courses, books, gym, skills, personal care',
    icon: 'GraduationCap',
    color: Colors.primary[600],
    bgTint: Colors.primary[50],
    role: 'spending',
  },
  investment: {
    key: 'investment',
    label: 'Investing',
    shortLabel: 'Invest',
    description: 'Mutual funds, SIPs, stocks, gold',
    icon: 'TrendingUp',
    color: Colors.success[600],
    bgTint: Colors.success.bg,
    role: 'goal',
  },
  savings: {
    key: 'savings',
    label: 'Savings',
    shortLabel: 'Savings',
    description: 'Savings and emergency fund',
    icon: 'PiggyBank',
    color: Colors.success[500],
    bgTint: Colors.accent.mint,
    role: 'goal',
  },
  debt: {
    key: 'debt',
    label: 'Debt Repayment',
    shortLabel: 'Debt',
    description: 'EMI, loans, credit card dues',
    icon: 'CreditCard',
    color: Colors.danger[500],
    bgTint: Colors.danger.bg,
    role: 'spending',
  },
  family: {
    key: 'family',
    label: 'Family Support',
    shortLabel: 'Family',
    description: 'Money sent home and family obligations',
    icon: 'Users',
    color: Colors.primary[500],
    bgTint: Colors.accent.peach,
    role: 'spending',
  },
  giving: {
    key: 'giving',
    label: 'Gifts & Giving',
    shortLabel: 'Giving',
    description: 'Gifts and donations',
    icon: 'Heart',
    color: Colors.danger[400],
    bgTint: Colors.accent.rose,
    role: 'spending',
  },
  unassigned: {
    key: 'unassigned',
    label: 'Unassigned',
    shortLabel: 'Unmapped',
    description: 'Default when no type is set',
    icon: 'Tag',
    color: Colors.gray[400],
    bgTint: Colors.gray[100],
    role: 'neutral',
  },
};

export const BUCKET_LIST: BucketMeta[] = [
  BUCKET_TYPES.needs,
  BUCKET_TYPES.wants,
  BUCKET_TYPES.self_growth,
  BUCKET_TYPES.investment,
  BUCKET_TYPES.savings,
  BUCKET_TYPES.debt,
  BUCKET_TYPES.family,
  BUCKET_TYPES.giving,
  BUCKET_TYPES.unassigned,
];

export const ASSIGNABLE_BUCKETS: BucketMeta[] = BUCKET_LIST.filter(
  (b) => b.key !== 'unassigned'
);

export function getBucketMeta(key?: string | null): BucketMeta {
  if (key && key in BUCKET_TYPES) {
    return BUCKET_TYPES[key as BucketType];
  }
  return BUCKET_TYPES.unassigned;
}

export function isGoalBucket(bucketType: BucketType): boolean {
  return BUCKET_TYPES[bucketType]?.role === 'goal';
}
