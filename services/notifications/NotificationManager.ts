import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getDatabase } from '../database';
import { format, setHours, setMinutes, subDays, startOfDay, differenceInCalendarDays } from 'date-fns';
import { parseDate } from '../../utils/dateUtils';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// NOTIFICATION ID SYSTEM
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const NOTIFICATION_IDS = {
  DAILY_SPEND_ALERT: 'daily_spend_alert',
  DAILY_EXPENSE_REMINDER: 'daily_expense_reminder',
  DAILY_EXPENSE_REPORT: 'daily_expense_report',
  BILL_PREFIX: 'bill_',
  RECURRING_PREFIX: 'recur_',
  DEBT_OVERDUE_PREFIX: 'debt_overdue_',
  DEBT_DUE_SOON_PREFIX: 'debt_due_',
  DEBT_PAYMENT_REMINDER_PREFIX: 'debt_pay_',
  CHIT_MONTHLY_PREFIX: 'chit_monthly_',
  CHIT_WINNING_PREFIX: 'chit_win_',
  SAVINGS_GOAL_PREFIX: 'goal_',
  BUDGET_ALERT_PREFIX: 'budget_',
  EMI_PREFIX: 'emi_',
  EMI_AUTOPAY_PREFIX: 'emi_autopay_',
  SCHED_AUTO_CREATED_PREFIX: 'sched_created_',
  SCHED_PENDING_PREFIX: 'sched_pending_',
  SCHED_APPROVED_PREFIX: 'sched_approved_',
  SCHED_REJECTED_PREFIX: 'sched_rejected_',
  SCHED_TRIGGER_PREFIX: 'sched_trigger_',
  UPCOMING_BILL_PREFIX: 'ubill_',
  SALARY_CREDITED_PREFIX: 'salary_credited_',
  SALARY_PENDING_PREFIX: 'salary_pending_',
  SALARY_SWEEP_PREFIX: 'salary_sweep_',
  SIP_DUE_PREFIX: 'sip_due_',
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SETTINGS KEYS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const SETTINGS_KEYS = {
  NOTIF_MASTER_ENABLED: 'notif_master_enabled',
  NOTIF_DAILY_SPEND: 'notif_daily_spend',
  NOTIF_DAILY_SPEND_TIME: 'notif_daily_spend_time',
  NOTIF_DAILY_REMINDER: 'notif_daily_reminder',
  NOTIF_DAILY_REPORT: 'notif_daily_report',
  NOTIF_DAILY_REMINDER_TIME: 'notif_daily_reminder_time',
  NOTIF_DAILY_REPORT_TIME: 'notif_daily_report_time',
  NOTIF_UPCOMING_BILLS: 'notif_upcoming_bills',
  NOTIF_RECURRING: 'notif_recurring',
  NOTIF_DEBT_OVERDUE: 'notif_debt_overdue',
  NOTIF_DEBT_REMINDERS: 'notif_debt_reminders',
  NOTIF_CHIT_MONTHLY: 'notif_chit_monthly',
  NOTIF_CHIT_WINNING: 'notif_chit_winning',
  NOTIF_SAVINGS_GOALS: 'notif_savings_goals',
  NOTIF_BUDGET_ALERTS: 'notif_budget_alerts',
  NOTIF_EMI_REMINDERS: 'notif_emi_reminders',
  NOTIF_EMI_AUTOPAY: 'notif_emi_autopay',
  NOTIF_TELEGRAM: 'notif_telegram',
  NOTIF_SCHED_AUTO_CONFIRM: 'notif_sched_auto_confirm',
  NOTIF_SCHED_APPROVAL: 'notif_sched_approval',
  NOTIF_SALARY_ALERTS: 'notif_salary_alerts',
  NOTIF_SIP_REMINDERS: 'notif_sip_reminders',
  NOTIF_UPCOMING_BILLS_TIME: 'notif_upcoming_bills_time',
  NOTIF_RECURRING_TIME: 'notif_recurring_time',
  NOTIF_DEBT_REMINDERS_TIME: 'notif_debt_reminders_time',
  NOTIF_CHIT_MONTHLY_TIME: 'notif_chit_monthly_time',
  NOTIF_EMI_REMINDERS_TIME: 'notif_emi_reminders_time',
  NOTIF_DEBT_OVERDUE_TIME: 'notif_debt_overdue_time',
  NOTIF_GROWTH_ENABLED: 'growth_notif_enabled',
};

export const getSettingEnabled = async (key: string, defaultValue = true): Promise<boolean> => {
  const value = await AsyncStorage.getItem(key);
  if (value === null) return defaultValue;
  return value === 'true';
};


// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PERMISSION HELPER
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const checkAndRequestPermission = async (): Promise<boolean> => {
  try {
    const settings = await Notifications.getPermissionsAsync();
    let granted = settings.granted;

    if (!granted) {
      const { status } = await Notifications.requestPermissionsAsync();
      granted = status === 'granted';
    }

    return granted;
  } catch (error) {
    console.warn('Permission check failed:', error);
    return false;
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// CANCEL HELPER
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const cancelByPrefix = async (prefix: string): Promise<void> => {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notification of scheduled) {
      if (notification.identifier.startsWith(prefix)) {
        await Notifications.cancelScheduledNotificationAsync(notification.identifier);
      }
    }
  } catch (error) {
    console.error(`Error cancelling notifications with prefix ${prefix}:`, error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// NOTIFICATION CHANNELS SETUP
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const setupNotificationChannels = async (): Promise<void> => {
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('expense-reminders', {
        name: 'Expense Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2563eb',
      });

      await Notifications.setNotificationChannelAsync('payment-reminders', {
        name: 'Payment Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#E91E63',
      });

      await Notifications.setNotificationChannelAsync('daily-reports', {
        name: 'Daily Reports',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250],
        lightColor: '#2563eb',
      });

      await Notifications.setNotificationChannelAsync('debt-alerts', {
        name: 'Debt Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#F44336',
      });

      await Notifications.setNotificationChannelAsync('chit-funds', {
        name: 'Chit Funds',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4CAF50',
      });

      await Notifications.setNotificationChannelAsync('savings-goals', {
        name: 'Savings Goals',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250],
        lightColor: '#FF9800',
      });

      await Notifications.setNotificationChannelAsync('budget-alerts', {
        name: 'Budget Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF5722',
      });

      await Notifications.setNotificationChannelAsync('emi-reminders', {
        name: 'EMI Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#9C27B0',
      });

      await Notifications.setNotificationChannelAsync('emi-autopay', {
        name: 'EMI AutoPay',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#673AB7',
      });

      await Notifications.setNotificationChannelAsync('telegram-alerts', {
        name: 'Telegram Bot Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0088CC',
      });

      await Notifications.setNotificationChannelAsync('scheduled-expenses', {
        name: 'Scheduled Expenses',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#6366F1',
      });

      await Notifications.setNotificationChannelAsync('growth-nudges', {
        name: 'App & Feature Tips',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 200],
        lightColor: '#6366F1',
      });
    } catch (error) {
      console.warn('Failed to setup notification channels:', error);
    }
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// NOTIFICATION CATEGORIES SETUP
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const setupNotificationCategories = async (): Promise<void> => {
  try {
    // Daily Reminder Actions
    await Notifications.setNotificationCategoryAsync('DAILY_REMINDER_ACTIONS', [
      { identifier: 'ADD_EXPENSE', buttonTitle: '➕ Add Expense', options: { opensAppToForeground: true } },
      { identifier: 'ADD_INCOME', buttonTitle: '💰 Add Income', options: { opensAppToForeground: true } },
      { identifier: 'OPEN_APP', buttonTitle: '📊 Open App', options: { opensAppToForeground: true } },
    ]);

    // Daily Report Actions
    await Notifications.setNotificationCategoryAsync('DAILY_REPORT_ACTIONS', [
      { identifier: 'ADD_MORE', buttonTitle: '➕ Add More', options: { opensAppToForeground: true } },
      { identifier: 'FULL_REPORT', buttonTitle: '📋 Full Report', options: { opensAppToForeground: true } },
      { identifier: 'VIEW_TODAY', buttonTitle: '📅 View Today', options: { opensAppToForeground: true } },
    ]);

    // Debt Payment Actions
    await Notifications.setNotificationCategoryAsync('DEBT_PAYMENT_ACTIONS', [
      { identifier: 'RECORD_PAYMENT', buttonTitle: '💳 Record Payment', options: { opensAppToForeground: true } },
      { identifier: 'REMIND_TOMORROW', buttonTitle: '⏰ Remind Tomorrow', options: { opensAppToForeground: false } },
    ]);

    // Debt Lender Actions
    await Notifications.setNotificationCategoryAsync('DEBT_LENDER_ACTIONS', [
      { identifier: 'SEND_REMINDER', buttonTitle: '📞 Send Reminder', options: { opensAppToForeground: true } },
      { identifier: 'MARK_PAID', buttonTitle: '✅ Mark as Paid', options: { opensAppToForeground: true } },
    ]);

    // Chit Fund Actions
    await Notifications.setNotificationCategoryAsync('CHIT_PAYMENT_ACTIONS', [
      { identifier: 'RECORD_PAYMENT', buttonTitle: '✅ Mark as Paid', options: { opensAppToForeground: true } },
      { identifier: 'REMIND_EVENING', buttonTitle: '⏰ Remind at 7 PM', options: { opensAppToForeground: false } },
    ]);

    // Goal Actions
    await Notifications.setNotificationCategoryAsync('GOAL_ACTIONS', [
      { identifier: 'VIEW_GOAL', buttonTitle: '📊 View Goal', options: { opensAppToForeground: true } },
    ]);

    // Budget Actions
    await Notifications.setNotificationCategoryAsync('BUDGET_ACTIONS', [
      { identifier: 'VIEW_BUDGET', buttonTitle: '📊 View Budget', options: { opensAppToForeground: true } },
    ]);

    // Scheduled Expense Actions
    await Notifications.setNotificationCategoryAsync('SCHED_APPROVAL_ACTIONS', [
      { identifier: 'SCHED_APPROVE', buttonTitle: '✅ Approve', options: { opensAppToForeground: false } },
      { identifier: 'SCHED_REJECT', buttonTitle: '❌ Reject', options: { opensAppToForeground: false } },
      { identifier: 'SCHED_EDIT', buttonTitle: '✏️ Edit', options: { opensAppToForeground: true } },
    ]);

    // Payment Due Actions
    await Notifications.setNotificationCategoryAsync('PAYMENT_DUE_ACTIONS', [
      { identifier: 'MARK_PAID', buttonTitle: '✅ Mark as Paid', options: { opensAppToForeground: true } },
      { identifier: 'REMIND_LATER', buttonTitle: '⏰ Remind Later', options: { opensAppToForeground: false } },
    ]);

    // Payment Evening Actions
    await Notifications.setNotificationCategoryAsync('PAYMENT_EVENING_ACTIONS', [
      { identifier: 'MARK_PAID', buttonTitle: '✅ Mark as Paid', options: { opensAppToForeground: true } },
      { identifier: 'SNOOZE_1H', buttonTitle: '⏰ Snooze 1 Hour', options: { opensAppToForeground: false } },
    ]);

    // SIP Due Approval Actions (v4.2.0)
    await Notifications.setNotificationCategoryAsync('SIP_DUE_ACTIONS', [
      { identifier: 'SIP_APPROVE_FETCH', buttonTitle: '📈 Fetch NAV & Log', options: { opensAppToForeground: true } },
      { identifier: 'SIP_APPROVE_OFFLINE', buttonTitle: '✅ Log (Units Later)', options: { opensAppToForeground: false } },
      { identifier: 'SIP_SKIP', buttonTitle: '⏭️ Skip Cycle', options: { opensAppToForeground: false } },
    ]);

    // Salary Hub Actions (v4.2.0)
    await Notifications.setNotificationCategoryAsync('SALARY_ALLOCATION_ACTIONS', [
      { identifier: 'SALARY_OPEN_WIZARD', buttonTitle: '💼 Allocate Now', options: { opensAppToForeground: true } },
    ]);

    await Notifications.setNotificationCategoryAsync('SALARY_SWEEP_ACTIONS', [
      { identifier: 'SALARY_OPEN_SWEEP', buttonTitle: '🐷 Sweep Surplus', options: { opensAppToForeground: true } },
    ]);

  } catch (error) {
    console.warn('Failed to setup notification categories:', error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// UTILITY FUNCTIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
};

const getTodayString = (): string => {
  return format(new Date(), 'yyyy-MM-dd');
};

const getDayOfWeekMessage = (): string => {
  const day = new Date().getDay();
  switch (day) {
    case 1: return "New week, fresh start. Log today's expenses!";
    case 5: return "Week's almost done. Record today's spending!";
    case 0:
    case 6: return "Weekend spending? Don't forget to track it!";
    default: return "Take 30 seconds to log today's expenses.";
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DAILY SPEND ALLOWANCE NOTIFICATION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const scheduleDailySpendNotification = async (): Promise<void> => {
  try {
    const hasPermission = await checkAndRequestPermission();
    if (!hasPermission) return;

    const [masterEnabled, dailySpendEnabled, dailySpendTime] = await Promise.all([
      AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED),
      AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_SPEND),
      AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_SPEND_TIME),
    ]);

    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDS.DAILY_SPEND_ALERT).catch(() => {});

    if (masterEnabled === 'false' || dailySpendEnabled === 'false') {
      return;
    }

    const timeStr = dailySpendTime || '09:00';
    const [hourRaw, minuteRaw] = timeStr.split(':').map(Number);
    const hour = Number.isFinite(hourRaw) ? hourRaw : 9;
    const minute = Number.isFinite(minuteRaw) ? minuteRaw : 0;

    const { getCurrentCycleSnapshot } = await import('../salary/salaryEngine');
    const snapshot = await getCurrentCycleSnapshot().catch(() => null);

    if (!snapshot?.profile?.is_setup_complete || !snapshot.dailyAllowance) {
      return;
    }

    const da = snapshot.dailyAllowance;
    const pocketLabel = da.bucketLabels.length > 0 ? da.bucketLabels.join(' + ') : 'Lifestyle';
    const daysLeft = snapshot.cycleRange.daysRemaining;

    let title = `💸 You can spend ${formatCurrency(Math.max(0, da.dailyLimitToday))} today`;
    let body = `From your ${pocketLabel} pocket (${formatCurrency(da.remainingCycle)} left · ${daysLeft}d until payday). Spend mindfully!`;

    if (da.isOverCycle) {
      title = `⚠️ ${pocketLabel} Budget Reached`;
      body = `You've exceeded your ${pocketLabel} plan by ${formatCurrency(da.overCycleAmount)}. Try pausing non-essential spends today.`;
    } else if (da.isOverToday) {
      title = `⚠️ Daily Limit Reached`;
      body = `You've spent ${formatCurrency(da.spentToday)} of your ${formatCurrency(da.dailyLimitToday)} ${pocketLabel} limit today. Pocket left: ${formatCurrency(da.remainingCycle)}.`;
    } else if (da.spentToday > 0) {
      title = `💸 ${formatCurrency(da.leftToday)} left to spend today`;
      body = `Daily limit: ${formatCurrency(da.dailyLimitToday)} · Spent ${formatCurrency(da.spentToday)} today · ${formatCurrency(da.remainingCycle)} left in ${pocketLabel}.`;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_IDS.DAILY_SPEND_ALERT,
      content: {
        title,
        body,
        sound: true,
        data: {
          type: 'daily_spend',
          screen: '/salary-hub',
          date: getTodayString(),
          dailyLimitToday: da.dailyLimitToday,
          leftToday: da.leftToday,
          remainingCycle: da.remainingCycle,
        },
        categoryIdentifier: 'DAILY_REMINDER_ACTIONS',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: 'daily-reports',
      },
    });
  } catch (error) {
    console.warn('Error scheduling daily spend notification:', error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DAILY REMINDER & REPORT NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const scheduleDailyReminder = async (): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const reminderEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_REMINDER);
  
  if (masterEnabled === 'false' || reminderEnabled === 'false') {
    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDS.DAILY_EXPENSE_REMINDER);
    return;
  }

  const reminderTime = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_REMINDER_TIME) || '21:00';
  const [hour, minute] = reminderTime.split(':').map(Number);

  // Cancel existing
  await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDS.DAILY_EXPENSE_REMINDER);

  // Schedule new reminder
  await Notifications.scheduleNotificationAsync({
    identifier: NOTIFICATION_IDS.DAILY_EXPENSE_REMINDER,
    content: {
      title: "📝 Don't forget to log today!",
      body: getDayOfWeekMessage(),
      sound: true,
      data: {
        type: 'daily_reminder',
        screen: '/(tabs)/add',
        date: getTodayString(),
      },
      categoryIdentifier: 'DAILY_REMINDER_ACTIONS',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
};

export const scheduleDailyReport = async (): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const reportEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_REPORT);
  
  if (masterEnabled === 'false' || reportEnabled === 'false') {
    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDS.DAILY_EXPENSE_REPORT);
    return;
  }

  const reportTime = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_REPORT_TIME) || '22:00';
  const [hour, minute] = reportTime.split(':').map(Number);

  // Cancel existing
  await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDS.DAILY_EXPENSE_REPORT);

  // Schedule new report
  await Notifications.scheduleNotificationAsync({
    identifier: NOTIFICATION_IDS.DAILY_EXPENSE_REPORT,
    content: {
      title: "📊 Today's Financial Summary",
      body: "Checking today's transactions...",
      sound: true,
      data: {
        type: 'daily_report',
        screen: '/(tabs)/analytics',
        date: getTodayString(),
      },
      categoryIdentifier: 'DAILY_REPORT_ACTIONS',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
};

export const updateDailyReportContent = async (): Promise<void> => {
  try {
    const hasPermission = await checkAndRequestPermission();
    if (!hasPermission) return;

    const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
    const reportEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_REPORT);
    if (masterEnabled === 'false' || reportEnabled === 'false') {
      return;
    }

    if (Platform.OS === 'web') return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const reportNotification = scheduled.find(n => n.identifier === NOTIFICATION_IDS.DAILY_EXPENSE_REPORT);
    
    if (!reportNotification) return;

    const db = getDatabase();
    if (!db) return;

    const today = getTodayString();
    
    // Get today's transactions (supports both YYYY-MM-DD and full ISO datetime strings)
    const transactions = await db.getAllAsync<{ amount: number; type: string | null; category: string }>(
      'SELECT amount, type, category FROM transactions WHERE substr(date, 1, 10) = ?',
      [today]
    );

    if (transactions.length === 0) {
      // Keep the repeating DAILY trigger intact for tomorrow; reset placeholder body if needed
      return;
    }

    // Calculate totals
    const isIncomeTx = (t: { type: string | null; category: string }) =>
      t.type === 'income' || t.category === 'Income';
    const isExpenseTx = (t: { type: string | null; category: string }) =>
      !isIncomeTx(t) &&
      t.category !== 'Transfer' &&
      t.category !== 'Debt/Credit' &&
      t.type !== 'transfer' &&
      t.type !== 'debt';

    const totalExpense = transactions.filter(isExpenseTx).reduce((sum, t) => sum + t.amount, 0);
    const totalIncome = transactions.filter(isIncomeTx).reduce((sum, t) => sum + t.amount, 0);
    const transactionCount = transactions.length;

    // Get top category
    const categoryTotals = transactions.reduce((acc, t) => {
      if (isExpenseTx(t)) {
        acc[t.category] = (acc[t.category] || 0) + t.amount;
      }
      return acc;
    }, {} as Record<string, number>);

    const topCategory = Object.entries(categoryTotals).sort(([,a], [,b]) => b - a)[0];
    const topCategoryAmount = topCategory?.[1] || 0;
    const topCategoryName = topCategory?.[0] || 'None';

    // Get month totals
    const currentMonth = today.substring(0, 7);
    const monthExpenses = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE substr(date, 1, 7) = ?
         AND category != 'Income'
         AND category != 'Transfer'
         AND category != 'Debt/Credit'`,
      [currentMonth]
    );

    // Get total balance (exclude system accounts)
    const balance = await db.getFirstAsync<{ total: number }>(
      "SELECT COALESCE(SUM(balance), 0) as total FROM accounts WHERE type != 'meta_categories' AND COALESCE(is_system, 0) = 0"
    );

    // Update notification content while preserving the repeating DAILY trigger
    const shortBody = `Spent ${formatCurrency(totalExpense)} · Earned ${formatCurrency(totalIncome)} · ${transactionCount} transactions`;
    const fullBody = `💸 Expenses Today:   ${formatCurrency(totalExpense)}
💰 Income Today:     ${formatCurrency(totalIncome)}
🏆 Top Spend:        ${topCategoryName} ${formatCurrency(topCategoryAmount)}
📈 Month so far:     ${formatCurrency(monthExpenses?.total || 0)}
💼 Total Balance:    ${formatCurrency(balance?.total || 0)}`;

    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_IDS.DAILY_EXPENSE_REPORT);
    
    const reportTime = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DAILY_REPORT_TIME) || '22:00';
    const [hour, minute] = reportTime.split(':').map(Number);

    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_IDS.DAILY_EXPENSE_REPORT,
      content: {
        title: "📊 Today's Financial Summary",
        body: Platform.OS === 'android' ? fullBody : shortBody,
        sound: true,
        data: {
          type: 'daily_report',
          screen: '/(tabs)/analytics',
          date: today,
          totalExpense,
          totalIncome,
          transactionCount,
          topCategory: topCategoryName,
          topCategoryAmount,
          monthExpense: monthExpenses?.total || 0,
          totalBalance: balance?.total || 0,
        },
        categoryIdentifier: 'DAILY_REPORT_ACTIONS',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });
  } catch (error) {
    console.error('Error updating daily report content:', error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DEBT NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const scheduleDebtNotifications = async (debtId: number): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const overdueEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DEBT_OVERDUE);
  const remindersEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DEBT_REMINDERS);
  
  if (masterEnabled === 'false') return;

  const db = getDatabase();
  if (!db) return;

  interface DebtRecord {
    id: number;
    name: string;
    principal: number;
    interest_rate: number;
    interest_type: 'none' | 'simple' | 'compound_monthly' | 'compound_quarterly' | 'compound_half_yearly' | 'compound_yearly';
    repayment_freq: 'daily' | 'weekly' | 'monthly' | 'custom';
    custom_freq_days?: number;
    start_date: string;
    expected_end_date?: string;
    status: 'active' | 'completed' | 'written_off';
    direction: 'borrowed' | 'lent';
    created_at: string;
    updated_at: string;
  }

  const debt = await db.getFirstAsync<DebtRecord>('SELECT * FROM debt_records WHERE id = ?', [debtId]);

  if (!debt || debt.status !== 'active') return;

  // Cancel existing debt notifications
  await cancelByPrefix(`${NOTIFICATION_IDS.DEBT_OVERDUE_PREFIX}${debtId}_`);
  await cancelByPrefix(`${NOTIFICATION_IDS.DEBT_DUE_SOON_PREFIX}${debtId}_`);

  // Get current balance and next due date from debt engine
  const { calculateCurrentBalance, calculateNextDueDate } = await import('../debttracker/DebtEngine');
  
  interface DebtRepayment {
    id: number;
    debt_id: number;
    payment_date: string;
    amount: number;
    payment_type: 'principal' | 'interest' | 'both';
    created_at: string;
  }
  
  const repayments = await db.getAllAsync<DebtRepayment>(
    'SELECT * FROM debt_repayments WHERE debt_id = ? ORDER BY payment_date DESC', [debtId]
  );
  
  const balanceResult = calculateCurrentBalance(debt, repayments);
  const currentBalance = balanceResult.currentBalance;
  const dueInfo = calculateNextDueDate(debt, repayments);

  if (!dueInfo?.nextDueDate) return;
  const nextDueDate = parseDate(dueInfo.nextDueDate);
  if (!nextDueDate) return;

  const now = new Date();
  const daysUntilDue = differenceInCalendarDays(nextDueDate, startOfDay(now));

  const overdueTimeStr = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DEBT_OVERDUE_TIME);
  const [overdueHour, overdueMinute] = (overdueTimeStr || '09:00').split(':').map(Number);

  const customTimeStr = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_DEBT_REMINDERS_TIME);
  const [hour, minute] = (customTimeStr || '09:00').split(':').map(Number);

  // Overdue notification
  if (daysUntilDue < 0 && overdueEnabled !== 'false') {
    const daysOverdue = Math.abs(daysUntilDue);
    const title = "🚨 Overdue Payment";
    const body = debt.direction === 'borrowed'
      ? `You owe ${formatCurrency(currentBalance)} to ${debt.name}. Payment was due ${daysOverdue} days ago.`
      : `${debt.name} owes you ${formatCurrency(currentBalance)}. Payment was due ${daysOverdue} days ago.`;

    await Notifications.scheduleNotificationAsync({
        identifier: `${NOTIFICATION_IDS.DEBT_OVERDUE_PREFIX}${debtId}_overdue`,
        content: {
          title,
          body,
          sound: true,
          data: {
            type: 'debt_overdue',
            debtId,
            debtName: debt.name,
            direction: debt.direction,
            amount: currentBalance,
            daysOverdue,
          },
          categoryIdentifier: debt.direction === 'borrowed' ? 'DEBT_PAYMENT_ACTIONS' : 'DEBT_LENDER_ACTIONS',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: overdueHour,
          minute: overdueMinute,
        },
      });
  }

  // Due soon notifications: schedule advance reminders at subDays(nextDueDate, offset)
  if (remindersEnabled !== 'false' && daysUntilDue >= 0) {
    const dueReminders = [
      {
        offset: 7,
        suffix: 'due_7',
        type: 'debt_due_soon',
        title: "📅 Payment Due in 7 Days",
        body: `${formatCurrency(currentBalance)} due to ${debt.name} on ${format(nextDueDate, 'MMM dd')}`,
      },
      {
        offset: 3,
        suffix: 'due_3',
        type: 'debt_due_soon',
        title: "⏰ Payment Due in 3 Days",
        body: `${formatCurrency(currentBalance)} due to ${debt.name} on ${format(nextDueDate, 'MMM dd')}`,
      },
      {
        offset: 1,
        suffix: 'due_1',
        type: 'debt_due_soon',
        title: "⚠️ Payment Due Tomorrow",
        body: `Don't forget: ${formatCurrency(currentBalance)} due to ${debt.name} tomorrow`,
      },
      {
        offset: 0,
        suffix: 'due_0',
        type: 'debt_due_today',
        title: "❗ Payment Due Today",
        body: `${formatCurrency(currentBalance)} is due today for ${debt.name}`,
      },
    ];

    for (const r of dueReminders) {
      const triggerDate = setMinutes(setHours(subDays(nextDueDate, r.offset), hour), minute);
      if (triggerDate > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.DEBT_DUE_SOON_PREFIX}${debtId}_${r.suffix}`,
          content: {
            title: r.title,
            body: r.body,
            sound: true,
            data: {
              type: r.type,
              debtId,
              debtName: debt.name,
              amount: currentBalance,
              dueDate: dueInfo.nextDueDate,
            },
            categoryIdentifier: 'DEBT_PAYMENT_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
          },
        });
      }
    }
  }
};

export const cancelDebtNotifications = async (debtId: number): Promise<void> => {
  await cancelByPrefix(`${NOTIFICATION_IDS.DEBT_OVERDUE_PREFIX}${debtId}_`);
  await cancelByPrefix(`${NOTIFICATION_IDS.DEBT_DUE_SOON_PREFIX}${debtId}_`);
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// CHIT FUND NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const scheduleChitNotifications = async (chitId: number): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const monthlyEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_CHIT_MONTHLY);
  const winningEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_CHIT_WINNING);
  
  if (masterEnabled === 'false') return;

  const db = getDatabase();
  if (!db) return;

  interface ChitFund {
    id: number;
    name: string;
    total_members: number;
    monthly_amount: number;
    total_pot: number;
    duration_months: number;
    start_date: string;
    foreman_commission: number;
    status: 'active' | 'completed' | 'cancelled';
    my_turn_month: number | null;
    notes: string | null;
    created_at: string;
  }

  const chitFund = await db.getFirstAsync<ChitFund>('SELECT * FROM chit_funds WHERE id = ?', [chitId]);

  if (!chitFund || chitFund.status !== 'active') return;

  interface ChitMonthlyRecord {
    id: number;
    chit_id: number;
    month_number: number;
    month_date: string;
    amount_paid: number | null;
    payment_date: string | null;
    payment_status: 'pending' | 'paid' | 'missed';
    winner_name: string | null;
    winner_is_me: number;
    bid_amount: number | null;
    pot_amount: number | null;
  }

  const monthlyRecords = await db.getAllAsync<ChitMonthlyRecord>(
    'SELECT month_number, month_date, payment_status, winner_is_me, bid_amount, pot_amount FROM chit_monthly_records WHERE chit_id = ?',
    [chitId]
  );

  // Cancel existing chit notifications
  await cancelByPrefix(`${NOTIFICATION_IDS.CHIT_MONTHLY_PREFIX}${chitId}_`);
  await cancelByPrefix(`${NOTIFICATION_IDS.CHIT_WINNING_PREFIX}${chitId}_`);

  const customTimeStr = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_CHIT_MONTHLY_TIME);
  const [hour, minute] = (customTimeStr || '09:00').split(':').map(Number);

  const now = new Date();

  // Monthly payment reminders
  if (monthlyEnabled !== 'false') {
    for (const record of monthlyRecords) {
      if (record.payment_status === 'paid') continue;

      const monthDate = parseDate(record.month_date);
      if (!monthDate) continue;

      const trigger3d = setMinutes(setHours(subDays(monthDate, 3), hour), minute);
      if (trigger3d > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_MONTHLY_PREFIX}${chitId}_month_${record.month_number}_3d`,
          content: {
            title: "🏦 Chit Payment Due in 3 Days",
            body: `${chitFund.name} — Pay ${formatCurrency(chitFund.monthly_amount)} by ${format(monthDate, 'MMM dd')}`,
            sound: true,
            data: {
              type: 'chit_monthly_due',
              chitId,
              chitName: chitFund.name,
              amount: chitFund.monthly_amount,
              monthNumber: record.month_number,
              dueDate: record.month_date,
            },
            categoryIdentifier: 'CHIT_PAYMENT_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: trigger3d,
          },
        });
      }

      const trigger1d = setMinutes(setHours(subDays(monthDate, 1), hour), minute);
      if (trigger1d > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_MONTHLY_PREFIX}${chitId}_month_${record.month_number}_1d`,
          content: {
            title: "⏰ Chit Payment Due Tomorrow",
            body: `${chitFund.name} — ${formatCurrency(chitFund.monthly_amount)} due tomorrow`,
            sound: true,
            data: {
              type: 'chit_monthly_due',
              chitId,
              chitName: chitFund.name,
              amount: chitFund.monthly_amount,
              monthNumber: record.month_number,
              dueDate: record.month_date,
            },
            categoryIdentifier: 'CHIT_PAYMENT_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: trigger1d,
          },
        });
      }

      const trigger0d = setMinutes(setHours(monthDate, hour), minute);
      if (trigger0d > now) {
        // Morning reminder
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_MONTHLY_PREFIX}${chitId}_month_${record.month_number}_0d`,
          content: {
            title: "💰 Chit Payment Due Today",
            body: `${chitFund.name} — Pay ${formatCurrency(chitFund.monthly_amount)} today`,
            sound: true,
            data: {
              type: 'chit_monthly_due',
              chitId,
              chitName: chitFund.name,
              amount: chitFund.monthly_amount,
              monthNumber: record.month_number,
              dueDate: record.month_date,
            },
            categoryIdentifier: 'CHIT_PAYMENT_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: trigger0d,
          },
        });
      }

      const triggerEve = setMinutes(setHours(monthDate, 19), 0);
      if (triggerEve > now) {
        // Evening reminder
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_MONTHLY_PREFIX}${chitId}_month_${record.month_number}_eve`,
          content: {
            title: "🔴 Chit Payment Still Pending",
            body: `${chitFund.name} — ${formatCurrency(chitFund.monthly_amount)} not recorded`,
            sound: true,
            data: {
              type: 'chit_monthly_evening',
              chitId,
              chitName: chitFund.name,
              amount: chitFund.monthly_amount,
              monthNumber: record.month_number,
            },
            categoryIdentifier: 'CHIT_PAYMENT_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerEve,
          },
        });
      }
    }
  }

  // Winning month notifications
  if (winningEnabled !== 'false' && chitFund.my_turn_month) {
    const winningRecord = monthlyRecords.find(r => r.month_number === chitFund.my_turn_month);
    if (winningRecord) {
      const winningDate = parseDate(winningRecord.month_date);
      if (!winningDate) return;

      // Calculate expected net amount
      const { calculateMonthlyPot, calculateWinnerNetAmount } = await import('../chitfund/ChitEngine');
      const monthlyPotResult = calculateMonthlyPot(chitFund, winningRecord.month_number, winningRecord.bid_amount || 0);
      const netResult = calculateWinnerNetAmount(chitFund, winningRecord.month_number, winningRecord.bid_amount || 0, winningRecord.winner_is_me ? 1 : 0);
      const netReceived = netResult.netReceived;
      const monthlyPot = monthlyPotResult.grossPot;

      const triggerWin30 = setMinutes(setHours(subDays(winningDate, 30), hour), minute);
      if (triggerWin30 > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_WINNING_PREFIX}${chitId}_win_upcoming`,
          content: {
            title: "🏆 Your Chit Turn is Next Month!",
            body: `${chitFund.name} — You win the pot next month! Expected to receive ${formatCurrency(netReceived)}`,
            sound: true,
            data: {
              type: 'chit_winning_upcoming',
              chitId,
              chitName: chitFund.name,
              netAmount: netReceived,
              monthNumber: chitFund.my_turn_month,
            },
            categoryIdentifier: 'GOAL_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerWin30,
          },
        });
      }

      const triggerWin7 = setMinutes(setHours(subDays(winningDate, 7), hour), minute);
      if (triggerWin7 > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_WINNING_PREFIX}${chitId}_win_week`,
          content: {
            title: "🎯 Chit Auction Coming Up",
            body: `${chitFund.name} — Your turn in 7 days. Pot value: ${formatCurrency(monthlyPot)}`,
            sound: true,
            data: {
              type: 'chit_winning_week',
              chitId,
              chitName: chitFund.name,
              potAmount: monthlyPot,
              monthNumber: chitFund.my_turn_month,
            },
            categoryIdentifier: 'GOAL_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerWin7,
          },
        });
      }

      const triggerWin0 = setMinutes(setHours(winningDate, hour), minute);
      if (triggerWin0 > now) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.CHIT_WINNING_PREFIX}${chitId}_win_day`,
          content: {
            title: "🏆 Today is Your Chit Day!",
            body: `${chitFund.name} — Today is your winning month! Expected net: ${formatCurrency(netReceived)}`,
            sound: true,
            data: {
              type: 'chit_winning_day',
              chitId,
              chitName: chitFund.name,
              netAmount: netReceived,
              monthNumber: chitFund.my_turn_month,
            },
            categoryIdentifier: 'GOAL_ACTIONS',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: triggerWin0,
          },
        });
      }
    }
  }
};

export const cancelChitNotifications = async (chitId: number): Promise<void> => {
  await cancelByPrefix(`${NOTIFICATION_IDS.CHIT_MONTHLY_PREFIX}${chitId}_`);
  await cancelByPrefix(`${NOTIFICATION_IDS.CHIT_WINNING_PREFIX}${chitId}_`);
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SAVINGS GOALS NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const checkSavingsGoalMilestones = async (): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const goalsEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_SAVINGS_GOALS);
  
  if (masterEnabled === 'false' || goalsEnabled === 'false') return;

  const db = getDatabase();
  if (!db) return;

  interface SavingsGoal {
    id: number;
    name: string;
    target_amount: number;
    current_amount: number;
    deadline: string | null;
    is_completed: number;
  }

  const goals = await db.getAllAsync<SavingsGoal>(
    'SELECT id, name, target_amount, current_amount, deadline, is_completed FROM savings_goals WHERE is_completed = 0'
  );

  const now = new Date();

  for (const goal of goals) {
    if (!goal.target_amount || goal.target_amount <= 0) continue;

    const percentage = (goal.current_amount / goal.target_amount) * 100;
    const remaining = Math.max(0, goal.target_amount - goal.current_amount);

    // Check milestones
    const milestones = [
      { threshold: 25, suffix: '25', title: '🎯 25% of the Way There!', body: `You've saved ${formatCurrency(goal.current_amount)} toward ${goal.name}. ${formatCurrency(remaining)} to go!` },
      { threshold: 50, suffix: '50', title: '🌟 Halfway to Your Goal!', body: `${goal.name} — 50% complete! ${formatCurrency(remaining)} more to go.` },
      { threshold: 75, suffix: '75', title: '🔥 Almost There — 75%!', body: `${goal.name} — Just ${formatCurrency(remaining)} left!` },
      { threshold: 100, suffix: '100', title: '🎉 Goal Achieved!', body: `You've reached your ${goal.name} goal of ${formatCurrency(goal.target_amount)}! Congratulations!` },
    ];

    for (const milestone of milestones) {
      if (percentage >= milestone.threshold) {
        const milestoneKey = `goal_${goal.id}_milestone_${milestone.suffix}`;
        const alreadyNotified = await AsyncStorage.getItem(milestoneKey);
        
        if (!alreadyNotified) {
          await Notifications.scheduleNotificationAsync({
            identifier: `${NOTIFICATION_IDS.SAVINGS_GOAL_PREFIX}${goal.id}_${milestone.suffix}`,
            content: {
              title: milestone.title,
              body: milestone.body,
              sound: true,
              data: {
                type: 'savings_milestone',
                goalId: goal.id,
                goalName: goal.name,
                milestone: milestone.threshold,
                currentAmount: goal.current_amount,
                targetAmount: goal.target_amount,
              },
              categoryIdentifier: 'GOAL_ACTIONS',
            },
            trigger: null, // Fire immediately
          });

          await AsyncStorage.setItem(milestoneKey, 'true');

          // Trigger celebration for 100% milestone
          if (milestone.threshold === 100) {
            console.log('🎉 Goal achieved! Trigger celebration for', goal.name);
          }
        }
      }
    }

    // Deadline reminders
    if (goal.deadline) {
      const targetDate = parseDate(goal.deadline);
      if (!targetDate) continue;

      const deadlineReminders = [
        {
          offset: 30,
          suffix: 'deadline_30',
          title: "📅 Goal Deadline in 30 Days",
          body: `${goal.name} — You need ${formatCurrency(remaining)} more in 30 days. Save ${formatCurrency(remaining / 30)}/day.`,
        },
        {
          offset: 7,
          suffix: 'deadline_7',
          title: "⚠️ Goal Deadline in 7 Days",
          body: `${goal.name} — ${formatCurrency(remaining)} still needed. Save ${formatCurrency(remaining / 7)}/day to make it!`,
        },
        {
          offset: 0,
          suffix: 'deadline_0',
          title: "📅 Goal Deadline Today",
          body: `${goal.name} deadline is today. ${formatCurrency(remaining)} still remaining.`,
        },
      ];

      for (const dr of deadlineReminders) {
        const triggerDate = setMinutes(setHours(subDays(targetDate, dr.offset), 10), 0);
        if (triggerDate > now) {
          await Notifications.scheduleNotificationAsync({
            identifier: `${NOTIFICATION_IDS.SAVINGS_GOAL_PREFIX}${goal.id}_${dr.suffix}`,
            content: {
              title: dr.title,
              body: dr.body,
              sound: true,
              data: {
                type: 'savings_deadline',
                goalId: goal.id,
                goalName: goal.name,
                remaining,
                daysLeft: dr.offset,
              },
              categoryIdentifier: 'GOAL_ACTIONS',
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: triggerDate,
            },
          });
        }
      }
    }
  }
};

export const cancelSavingsGoalNotifications = async (goalId: number): Promise<void> => {
  await cancelByPrefix(`${NOTIFICATION_IDS.SAVINGS_GOAL_PREFIX}${goalId}_`);
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// BUDGET ALERT NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const checkBudgetAlerts = async (): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const budgetEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_BUDGET_ALERTS);
  
  if (masterEnabled === 'false' || budgetEnabled === 'false') return;

  const db = getDatabase();
  if (!db) return;

  const currentMonth = format(new Date(), 'yyyy-MM');
  
  interface Budget {
    id: number;
    category: string;
    amount: number;
    spent: number;
  }

  const budgets = await db.getAllAsync<Budget>(`
    SELECT 
      cb.id, cb.category, cb.amount, 
      COALESCE(SUM(CASE WHEN t.category != 'Income' AND t.category != 'Transfer' AND t.category != 'Debt/Credit' THEN t.amount ELSE 0 END), 0) as spent
    FROM category_budgets cb
    LEFT JOIN transactions t ON cb.category = t.category AND substr(t.date, 1, 7) = ?
    WHERE cb.month = ? AND cb.amount > 0
    GROUP BY cb.id, cb.category, cb.amount
  `, [currentMonth, currentMonth]);

  for (const budget of budgets) {
    if (!budget.amount || budget.amount <= 0) continue;
    const percentage = (budget.spent / budget.amount) * 100;
    const remaining = budget.amount - budget.spent;
    const monthKey = `${currentMonth.replace('-', '_')}`;

    // 80% warning
    if (percentage >= 80 && percentage < 90) {
      const key = `budget_${budget.id}_80_${monthKey}`;
      const alreadyNotified = await AsyncStorage.getItem(key);
      
      if (!alreadyNotified) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.BUDGET_ALERT_PREFIX}${budget.id}_80`,
          content: {
            title: "⚠️ Budget Warning",
            body: `${budget.category} budget is 80% used. ${formatCurrency(remaining)} left for this month.`,
            sound: true,
            data: {
              type: 'budget_warning',
              budgetId: budget.id,
              category: budget.category,
              percentage: 80,
              remaining,
            },
            categoryIdentifier: 'BUDGET_ACTIONS',
          },
          trigger: null, // Fire immediately
        });

        await AsyncStorage.setItem(key, 'true');
      }
    }

    // 90% warning
    if (percentage >= 90 && percentage < 100) {
      const key = `budget_${budget.id}_90_${monthKey}`;
      const alreadyNotified = await AsyncStorage.getItem(key);
      
      if (!alreadyNotified) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.BUDGET_ALERT_PREFIX}${budget.id}_90`,
          content: {
            title: "🔴 Budget Almost Exhausted",
            body: `${budget.category} — Only ${formatCurrency(remaining)} left in budget!`,
            sound: true,
            data: {
              type: 'budget_critical',
              budgetId: budget.id,
              category: budget.category,
              percentage: 90,
              remaining,
            },
            categoryIdentifier: 'BUDGET_ACTIONS',
          },
          trigger: null, // Fire immediately
        });

        await AsyncStorage.setItem(key, 'true');
      }
    }

    // Exceeded budget
    if (percentage >= 100) {
      const overAmount = budget.spent - budget.amount;
      const tier = Math.floor(overAmount / 500) * 500; // Group by ₹500 increments
      const key = `budget_${budget.id}_exceeded_${tier}`;
      const alreadyNotified = await AsyncStorage.getItem(key);
      
      if (!alreadyNotified) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${NOTIFICATION_IDS.BUDGET_ALERT_PREFIX}${budget.id}_exceeded_${tier}`,
          content: {
            title: "❗ Budget Exceeded",
            body: `You've exceeded your ${budget.category} budget by ${formatCurrency(overAmount)}`,
            sound: true,
            data: {
              type: 'budget_exceeded',
              budgetId: budget.id,
              category: budget.category,
              overAmount,
            },
            categoryIdentifier: 'BUDGET_ACTIONS',
          },
          trigger: null, // Fire immediately
        });

        await AsyncStorage.setItem(key, 'true');
      }
    }
  }
};

export const scheduleMonthlyBudgetReview = async (): Promise<void> => {
  const hasPermission = await checkAndRequestPermission();
  if (!hasPermission) return;

  const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
  const budgetEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_BUDGET_ALERTS);
  
  if (masterEnabled === 'false' || budgetEnabled === 'false') return;

  // Schedule for 28th of each month at 10 AM
  await Notifications.scheduleNotificationAsync({
    identifier: 'budget_monthly_review',
    content: {
      title: "📊 Month Ending Soon — Budget Review",
      body: "You have active budgets. Review your spending before month end.",
      sound: true,
      data: {
        type: 'budget_monthly_review',
        screen: '/(tabs)/analytics',
      },
      categoryIdentifier: 'BUDGET_ACTIONS',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      day: 28,
      hour: 10,
      minute: 0,
    },
  });
};

export const cancelBudgetNotifications = async (budgetId: number): Promise<void> => {
  await cancelByPrefix(`${NOTIFICATION_IDS.BUDGET_ALERT_PREFIX}${budgetId}_`);
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MIGRATE EXISTING NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const migrateExistingNotifications = async (): Promise<void> => {
  try {
    // Schedule existing payment notifications
    const db = getDatabase();
    if (db) {

      // Schedule EMI notifications
      const emiRecords = await db.getAllAsync<{ id: number }>(
        'SELECT id FROM emi_records WHERE status = "active"'
      );
      for (const emi of emiRecords) {
        await scheduleEMINotifications(emi.id);
      }
    }
  } catch (error) {
    console.error('Error migrating existing notifications:', error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// RESCHEDULE ALL NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const rescheduleAll = async (): Promise<void> => {
  if (Platform.OS === 'web') return;
  try {
    console.log('🔄 Rescheduling all notifications...');
    
    // Cancel all existing notifications first
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notification of scheduled) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }

    // Setup channels and categories
    await setupNotificationChannels();
    await setupNotificationCategories();

    // Reschedule daily notifications
    await scheduleDailySpendNotification();
    await scheduleDailyReminder();
    await scheduleDailyReport();

    // Reschedule monthly budget review
    await scheduleMonthlyBudgetReview();

    // Reschedule debt notifications
    const db = getDatabase();
    if (db) {
      const debts = await db.getAllAsync<{ id: number }>('SELECT id FROM debt_records WHERE status = "active"');
      for (const debt of debts) {
        await scheduleDebtNotifications(debt.id);
      }

      // Reschedule chit fund notifications
      const chitFunds = await db.getAllAsync<{ id: number }>('SELECT id FROM chit_funds WHERE status = "active"');
      for (const chit of chitFunds) {
        await scheduleChitNotifications(chit.id);
      }

      // Reschedule EMI notifications
      const emiRecords = await db.getAllAsync<{ id: number }>('SELECT id FROM emi_records WHERE status = "active"');
      for (const emi of emiRecords) {
        await scheduleEMINotifications(emi.id);
      }

      // Reschedule Scheduled Expense weekly notifications
      try {
        const scheduledExpenses = await db.getAllAsync<any>(
          'SELECT * FROM scheduled_expenses WHERE is_active = 1 AND status = "active"'
        );
        const { scheduleNotificationsForExpense } = await import('../../src/scheduled/ScheduledExpenseEngine');
        for (const se of scheduledExpenses) {
          await scheduleNotificationsForExpense(se);
        }
      } catch (e) {
        console.warn('Failed to reschedule scheduled expenses:', e);
      }

      // Reschedule active upcoming bills
      try {
        const activeBills = await db.getAllAsync<{
          id: number;
          name: string;
          amount: number;
          due_date: string;
          category: string | null;
          account_id: number | null;
        }>(
          `SELECT id, name, amount, due_date, category, account_id
           FROM upcoming_bills
           WHERE status IN ('pending', 'overdue', 'snoozed')`
        );
        const { reschedulePaymentNotifications } = await import('../paymentNotifications');
        for (const bill of activeBills) {
          await reschedulePaymentNotifications({
            id: bill.id,
            type: 'bill',
            name: bill.name,
            amount: bill.amount,
            dueDate: bill.due_date,
            category: bill.category || 'Bills',
            accountId: bill.account_id ?? undefined,
          });
        }
      } catch (e) {
        console.warn('Failed to reschedule upcoming bills:', e);
      }
    }

    // Reschedule growth notifications
    try {
      const { checkAndFireGrowthNotifications } = await import('./GrowthNotifications');
      await checkAndFireGrowthNotifications();
    } catch (e) {
      console.warn('Failed to reschedule growth notifications:', e);
    }

    console.log('✅ All notifications rescheduled successfully');
  } catch (error) {
    console.error('❌ Error rescheduling notifications:', error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// EMI NOTIFICATIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const scheduleEMINotifications = async (emiId: number): Promise<void> => {
  try {
    const db = getDatabase();
    if (!db) return;

    const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
    const emiRemindersEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_EMI_REMINDERS);

    if (masterEnabled === 'false' || emiRemindersEnabled === 'false') {
      return;
    }

    const emiRecord = await db.getFirstAsync<{
      id: number;
      name: string;
      lender_name: string | null;
      emi_amount: number;
      due_day: number;
    }>('SELECT * FROM emi_records WHERE id = ?', [emiId]);

    if (!emiRecord) return;

    const payments = await db.getAllAsync<{
      id: number;
      month_number: number;
      due_date: string;
      payment_status: string;
    }>('SELECT * FROM emi_payments WHERE emi_id = ? AND payment_status = "pending"', [emiId]);

    const now = new Date();
    const todayStart = startOfDay(now);

    const customTimeStr = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_EMI_REMINDERS_TIME);
    const [hour, minute] = (customTimeStr || '09:00').split(':').map(Number);

    for (const payment of payments) {
      const dueDate = parseDate(payment.due_date);
      if (!dueDate) continue;
      const daysUntilDue = differenceInCalendarDays(dueDate, todayStart);

      // Schedule reminders at 7 days, 3 days, and 1 day before due date
      const reminderDays = [7, 3, 1];

      for (const days of reminderDays) {
        const reminderDate = setMinutes(setHours(subDays(dueDate, days), hour), minute);
        if (reminderDate > now) {
          const notificationId = `${NOTIFICATION_IDS.EMI_PREFIX}${emiId}_${payment.month_number}_${days}d`;

          await Notifications.scheduleNotificationAsync({
            identifier: notificationId,
            content: {
              title: `EMI Payment Due in ${days} Day${days > 1 ? 's' : ''}`,
              body: `${emiRecord.name}${emiRecord.lender_name ? ` (${emiRecord.lender_name})` : ''} - ${formatCurrency(emiRecord.emi_amount)} due on ${format(dueDate, 'MMM dd')}`,
              data: {
                screen: '/emi-tracker/detail',
                itemId: emiId,
                itemType: 'emi',
                itemAmount: emiRecord.emi_amount,
                itemName: emiRecord.name,
              },
              categoryIdentifier: 'emi-reminders',
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: reminderDate,
              channelId: 'emi-reminders',
            },
          });
        }
      }

      // Schedule on due date
      if (daysUntilDue === 0) {
        const dueTriggerDate = setMinutes(setHours(dueDate, hour), minute);
        if (dueTriggerDate > now) {
          const notificationId = `${NOTIFICATION_IDS.EMI_PREFIX}${emiId}_${payment.month_number}_0d`;

          await Notifications.scheduleNotificationAsync({
            identifier: notificationId,
            content: {
              title: `EMI Payment Due Today`,
              body: `${emiRecord.name}${emiRecord.lender_name ? ` (${emiRecord.lender_name})` : ''} - ${formatCurrency(emiRecord.emi_amount)} is due today`,
              data: {
                screen: '/emi-tracker/detail',
                itemId: emiId,
                itemType: 'emi',
                itemAmount: emiRecord.emi_amount,
                itemName: emiRecord.name,
              },
              categoryIdentifier: 'emi-reminders',
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: dueTriggerDate,
              channelId: 'emi-reminders',
            },
          });
        }
      }

      // Schedule overdue notification (at most once per day)
      if (daysUntilDue < 0 && Math.abs(daysUntilDue) <= 7) {
        const todayStr = getTodayString();
        const overdueGuardKey = `emi_overdue_notified_${emiId}_${payment.month_number}_${todayStr}`;
        const alreadySentToday = await AsyncStorage.getItem(overdueGuardKey);

        if (!alreadySentToday) {
          const notificationId = `${NOTIFICATION_IDS.EMI_PREFIX}${emiId}_${payment.month_number}_overdue_${todayStr}`;
          const overdueTriggerDate = setMinutes(setHours(now, hour), minute);

          await Notifications.scheduleNotificationAsync({
            identifier: notificationId,
            content: {
              title: `EMI Payment Overdue`,
              body: `${emiRecord.name}${emiRecord.lender_name ? ` (${emiRecord.lender_name})` : ''} - ${formatCurrency(emiRecord.emi_amount)} was due on ${format(dueDate, 'MMM dd')}`,
              data: {
                screen: '/emi-tracker/detail',
                itemId: emiId,
                itemType: 'emi',
                itemAmount: emiRecord.emi_amount,
                itemName: emiRecord.name,
              },
              categoryIdentifier: 'emi-reminders',
            },
            trigger: overdueTriggerDate > now
              ? {
                  type: Notifications.SchedulableTriggerInputTypes.DATE,
                  date: overdueTriggerDate,
                  channelId: 'emi-reminders',
                }
              : null,
          });
          await AsyncStorage.setItem(overdueGuardKey, 'true');
        }
      }
    }
  } catch (error) {
    console.error('Error scheduling EMI notifications:', error);
  }
};

export const cancelEMINotifications = async (emiId: number): Promise<void> => {
  try {
    await cancelByPrefix(`${NOTIFICATION_IDS.EMI_PREFIX}${emiId}_`);
  } catch (error) {
    console.error('Error cancelling EMI notifications:', error);
  }
};

export const scheduleEMIAutoPayNotification = async (
  emiId: number,
  paymentId: number,
  amount: number,
  emiName: string
): Promise<void> => {
  try {
    const masterEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_MASTER_ENABLED);
    const emiAutopayEnabled = await AsyncStorage.getItem(SETTINGS_KEYS.NOTIF_EMI_AUTOPAY);

    if (masterEnabled === 'false' || emiAutopayEnabled === 'false') {
      return;
    }

    const notificationId = `${NOTIFICATION_IDS.EMI_AUTOPAY_PREFIX}${emiId}_${paymentId}`;

    await Notifications.scheduleNotificationAsync({
      identifier: notificationId,
      content: {
        title: 'EMI AutoPay Successful',
        body: `${emiName} - ${formatCurrency(amount)} has been automatically paid`,
        data: {
          screen: '/emi-tracker/detail',
          itemId: emiId,
          itemType: 'emi',
        },
        categoryIdentifier: 'emi-autopay',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + 1000),
        channelId: 'emi-autopay',
      },
    });
  } catch (error) {
    console.error('Error scheduling EMI AutoPay notification:', error);
  }
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// INITIALIZATION
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const initializeNotificationManager = async (): Promise<void> => {
  try {
    // Configure notification handler
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    // Setup channels and categories
    await setupNotificationChannels();
    await setupNotificationCategories();

    // Reschedule all notifications on app start
    await rescheduleAll();

    console.log('🔔 Notification Manager initialized successfully');
  } catch (error) {
    console.warn('⚠️ Notification Manager initialization failed:', error);
  }
};
