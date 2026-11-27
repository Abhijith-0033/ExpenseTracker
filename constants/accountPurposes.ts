import { Colors, SemanticColors } from './Theme';

export type AccountPurpose =
  | 'primary_spend'
  | 'general'
  | 'savings'
  | 'emergency'
  | 'goal'
  | 'investment'
  | 'credit_debt';

export interface AccountPurposeMeta {
  key: AccountPurpose;
  label: string;
  shortLabel: string;
  description: string;
  defaultExclude: boolean;
  supportsTarget: boolean;
  icon: 'Wallet' | 'Banknote' | 'PiggyBank' | 'ShieldCheck' | 'Target' | 'TrendingUp' | 'CreditCard';
  color: string;
}

export const ACCOUNT_PURPOSES: Record<AccountPurpose, AccountPurposeMeta> = {
  primary_spend: {
    key: 'primary_spend',
    label: 'Primary Spend',
    shortLabel: 'Spend',
    description: 'Salary & everyday UPI / debit spending accounts',
    defaultExclude: false,
    supportsTarget: false,
    icon: 'Wallet',
    color: Colors.primary[600],
  },
  general: {
    key: 'general',
    label: 'General Cash',
    shortLabel: 'General',
    description: 'Everyday cash wallets and shared accounts',
    defaultExclude: false,
    supportsTarget: false,
    icon: 'Banknote',
    color: SemanticColors.transfer,
  },
  savings: {
    key: 'savings',
    label: 'Savings Account',
    shortLabel: 'Savings',
    description: 'Reserved savings kept separate from daily spend',
    defaultExclude: true,
    supportsTarget: true,
    icon: 'PiggyBank',
    color: Colors.success[600],
  },
  emergency: {
    key: 'emergency',
    label: 'Emergency Fund',
    shortLabel: 'Emergency',
    description: '3–6 month safety cushion for unexpected needs',
    defaultExclude: true,
    supportsTarget: true,
    icon: 'ShieldCheck',
    color: Colors.success[500],
  },
  goal: {
    key: 'goal',
    label: 'Goal Bucket',
    shortLabel: 'Goal',
    description: 'Dedicated account earmarked for a milestone target',
    defaultExclude: true,
    supportsTarget: true,
    icon: 'Target',
    color: Colors.warning[500],
  },
  investment: {
    key: 'investment',
    label: 'Investment / Demat',
    shortLabel: 'Invest',
    description: 'Brokerage cash or investment reserve balance',
    defaultExclude: true,
    supportsTarget: false,
    icon: 'TrendingUp',
    color: Colors.success[700],
  },
  credit_debt: {
    key: 'credit_debt',
    label: 'Credit / Debt',
    shortLabel: 'Credit',
    description: 'Credit cards or loan liability accounts',
    defaultExclude: false,
    supportsTarget: false,
    icon: 'CreditCard',
    color: Colors.danger[500],
  },
};

export const ACCOUNT_PURPOSE_LIST: AccountPurposeMeta[] = [
  ACCOUNT_PURPOSES.primary_spend,
  ACCOUNT_PURPOSES.general,
  ACCOUNT_PURPOSES.savings,
  ACCOUNT_PURPOSES.emergency,
  ACCOUNT_PURPOSES.goal,
  ACCOUNT_PURPOSES.investment,
  ACCOUNT_PURPOSES.credit_debt,
];

export function getAccountPurposeMeta(purpose?: string | null): AccountPurposeMeta {
  if (purpose && purpose in ACCOUNT_PURPOSES) {
    return ACCOUNT_PURPOSES[purpose as AccountPurpose];
  }
  return ACCOUNT_PURPOSES.general;
}
