/**
 * Centralized navigation route constants.
 * Pass IDs only in query params — never serialize full objects or secrets.
 */
export const ROUTES = {
  DASHBOARD: '/(tabs)',
  ADD_TRANSACTION: '/(tabs)/add',
  ADD_INCOME: '/add-income',
  ADD_TRANSFER: '/add-transfer',
  ANALYTICS: '/(tabs)/analytics',
  SETTINGS: '/(tabs)/settings',

  MANAGE_ACCOUNTS: '/manage-accounts',
  ACCOUNT_DETAIL: '/account-detail',
  MANAGE_CATEGORIES: '/manage-categories',
  REVIEW_BUCKETS: '/categories/review-buckets',
  QUICK_GUIDE: '/quick-guide',
  NOTIFICATION_SETTINGS: '/notification-settings',

  SALARY_HUB: '/salary-hub',
  SALARY_SETUP: '/salary-hub/setup',
  SALARY_RULES: '/salary-hub/rules',
  SALARY_HISTORY: '/salary-hub/history',
  SALARY_CYCLE_DETAIL: '/salary-hub/cycle/[id]',

  INVESTMENTS: '/investments',
  INVESTMENT_ADD: '/investments/add',
  INVESTMENT_DETAIL: '/investments/[id]',
  INVESTMENT_TX_ADD: '/investments/transactions/add',
  INVESTMENT_SIP_PLANS: '/investments/sip-plans',
  INVESTMENT_SIP_ADD: '/investments/sip-plans/add',
  INVESTMENT_ANALYTICS: '/investments/analytics',
  INVESTMENT_AMFI_SEARCH: '/investments/amfi-search',
} as const;

export function buildInvestmentDetailParams(id: number | string) {
  return { pathname: ROUTES.INVESTMENT_DETAIL as any, params: { id: String(id) } };
}

export function buildSalaryCycleDetailParams(id: number | string) {
  return { pathname: ROUTES.SALARY_CYCLE_DETAIL as any, params: { id: String(id) } };
}
