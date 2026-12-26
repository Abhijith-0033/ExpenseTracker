import { format } from 'date-fns';
import { getDatabase, initDatabase, getCategories, getAccounts, addTransactionDirect } from '../services/database';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TELEGRAM_KEYS } from './TelegramService';

// ── TRANSACTION PROCESSOR ────────────────────────────────────────────────────

/**
 * Process a single pending transaction from the bot.
 * Uses addTransactionDirect() to bypass the throttle guard.
 */
export async function processPendingTransaction(transaction: any): Promise<{
  success: boolean;
  transactionId?: number;
  error?: string;
}> {
  try {
    await initDatabase();
    const db = getDatabase();

    // ── STEP 1 — Resolve category ────────────────────────────────────────────
    const categories = await getCategories();
    const expenseCategories = categories.filter(c => c.name !== 'Income');

    let resolvedCategory = transaction.category || 'Others';
    const matchedNode = categories.find(
      (c: { name: string }) => c.name.toLowerCase() === resolvedCategory.toLowerCase()
    );
    if (!matchedNode) {
      // Category from bot doesn't exist in user's app — fall back to first expense category
      resolvedCategory = expenseCategories[0]?.name || 'Others';
    }

    // ── STEP 1B — Resolve subcategory ────────────────────────────────────────
    let resolvedSubcategory = '';
    if (transaction.subcategory && matchedNode) {
      const subLower = transaction.subcategory.toLowerCase();
      const found = (matchedNode.subcategories as string[]).find(
        (s: string) => s.toLowerCase() === subLower
      );
      if (found) {
        resolvedSubcategory = found;
      } else {
        resolvedSubcategory = transaction.subcategory;
        console.warn(
          `[Telegram] Subcategory '${transaction.subcategory}' not in ` +
          `'${resolvedCategory}' list. Saving as-is.`
        );
      }
    }

    // ── STEP 2 — Resolve account ──────────────────────────────────────────────
    const defaultAccountId = await AsyncStorage.getItem(TELEGRAM_KEYS.DEFAULT_ACCOUNT_ID);
    const accounts = await getAccounts();

    if (accounts.length === 0) {
      return { success: false, error: 'No accounts found in app' };
    }

    let account = accounts[0]; // fallback: first account

    // Try to find a "Cash" account as the primary fallback
    const cashAccount = accounts.find((a: { name: string }) => a.name.toLowerCase() === 'cash');
    if (cashAccount) account = cashAccount;

    // Priority 1: named account from bot message (e.g. transaction.account = "HDFC")
    if (transaction.account) {
      const byName = accounts.find(
        (a: { name: string }) => a.name.toLowerCase() === transaction.account.toLowerCase()
      );
      if (byName) account = byName;
    // Priority 2: default account saved by user in Telegram settings
    } else if (defaultAccountId) {
      const byId = accounts.find(
        (a: { id: number }) => a.id.toString() === defaultAccountId
      );
      if (byId) account = byId;
    }

    // ── STEP 3 — Duplicate check ──────────────────────────────────────────────
    // Reject identical (amount + category + date) within the last 5 minutes
    const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
    const datePrefix = String(transaction.date || '').substring(0, 10);

    const duplicate = await db.getFirstAsync<{ id: number }>(
      `SELECT id FROM transactions
       WHERE amount = ? AND category = ? AND substr(date, 1, 10) = ?
       AND created_at >= ?
       LIMIT 1`,
      [transaction.amount, resolvedCategory, datePrefix, fiveMinsAgo]
    );

    if (duplicate) {
      return {
        success: false,
        error: 'Duplicate transaction detected (same amount+category in last 5 min)',
      };
    }

    // ── STEP 4 — Insert transaction ───────────────────────────────────────────
    const txId = await addTransactionDirect({
      amount:      transaction.amount,
      category:    resolvedCategory,
      subcategory: resolvedSubcategory,
      account_id:  account.id,
      date:        transaction.date,
      description: transaction.note || 'Added via Telegram',
      source:      'telegram',
    });

    if (resolvedCategory === 'Income') {
      try {
        const { detectSalaryCredit } = await import('../services/salary/salaryEngine');
        const det = await detectSalaryCredit({
          txId,
          amount: transaction.amount,
          category: resolvedCategory,
          subcategory: resolvedSubcategory,
          accountId: account.id,
          date: transaction.date,
        });
        if (det.matched && det.cycleId) {
          const Notifications = await import('expo-notifications');
          await Notifications.scheduleNotificationAsync({
            identifier: `salary_credited_${det.cycleId}`,
            content: {
              title: '💼 Salary Credited!',
              body: `₹${transaction.amount.toLocaleString('en-IN')} detected. Tap to allocate across your salary rule buckets.`,
              sound: true,
              categoryIdentifier: 'SALARY_ALLOCATION_ACTIONS',
              data: { type: 'salary_credited', screen: '/salary-hub' },
            },
            trigger: null,
          });
        }
      } catch {}
    }

    return { success: true, transactionId: txId };
  } catch (err) {
    console.error('[Telegram] processPendingTransaction error:', err);
    return { success: false, error: (err as Error).message };
  }
}

// ── COMMAND PROCESSOR ────────────────────────────────────────────────────────

/**
 * Process a bot command (query_today, query_balance, etc.)
 * Returns formatted text to send back to Telegram.
 */
export async function processCommand(command: any): Promise<string | null> {
  try {
    await initDatabase();
    const db = getDatabase();
    const nowLocal = new Date();
    const today = format(nowLocal, 'yyyy-MM-dd');

    switch (command.command) {
      case 'query_today': {
        const rows = await db.getAllAsync<{
          amount: number; category: string; description: string; type?: string;
        }>(
          `SELECT t.amount, t.category, t.description
           FROM transactions t
           WHERE substr(t.date, 1, 10) = ?
           ORDER BY t.created_at DESC`,
          [today]
        );

        if (rows.length === 0) return '📊 *Today\'s Summary*\n\nNo transactions today.';

        const expenses = rows.filter(r => r.category !== 'Income' && r.category !== 'Transfer' && r.category !== 'Debt/Credit');
        const incomes = rows.filter(r => r.category === 'Income');
        const totalExpense = expenses.reduce((s, r) => s + r.amount, 0);
        const totalIncome = incomes.reduce((s, r) => s + r.amount, 0);

        const lines = [
          `📊 *Today's Summary*\n`,
          `💸 Expenses: ₹${totalExpense.toLocaleString('en-IN')}`,
          `💰 Income: ₹${totalIncome.toLocaleString('en-IN')}`,
          `\n*Transactions:*`,
          ...rows.slice(0, 10).map(r => {
            const desc = r.description ? ` — ${r.description}` : '';
            return `• ${r.category}: ₹${r.amount.toLocaleString('en-IN')}${desc}`;
          }),
        ];

        if (rows.length > 10) lines.push(`_...and ${rows.length - 10} more_`);
        return lines.join('\n');
      }

      case 'query_balance': {
        const accounts = await getAccounts();
        if (accounts.length === 0) return '💼 *Account Balances*\n\nNo accounts found.';

        const total = accounts.reduce((s, a) => s + a.balance, 0);
        const lines = [
          `💼 *Account Balances*\n`,
          ...accounts.map(a => `🏦 ${a.name}: ₹${a.balance.toLocaleString('en-IN')}`),
          `───────────────`,
          `Total: ₹${total.toLocaleString('en-IN')}`,
        ];
        return lines.join('\n');
      }

      case 'query_week': {
        const dow = nowLocal.getDay();
        const diffToMonday = dow === 0 ? -6 : 1 - dow;
        const monday = new Date(
          nowLocal.getFullYear(),
          nowLocal.getMonth(),
          nowLocal.getDate() + diffToMonday
        );
        const mondayStr = format(monday, 'yyyy-MM-dd');

        const rows = await db.getAllAsync<{ amount: number; category: string }>(
          `SELECT amount, category FROM transactions
           WHERE substr(date, 1, 10) >= ?
           ORDER BY date ASC`,
          [mondayStr]
        );

        const expenses = rows.filter(r => r.category !== 'Income' && r.category !== 'Transfer' && r.category !== 'Debt/Credit');
        const incomes = rows.filter(r => r.category === 'Income');

        // Top categories
        const catTotals: Record<string, number> = {};
        for (const r of expenses) {
          catTotals[r.category] = (catTotals[r.category] || 0) + r.amount;
        }
        const topCats = Object.entries(catTotals)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 3)
          .map(([cat, amt]) => `• ${cat}: ₹${amt.toLocaleString('en-IN')}`);

        const lines = [
          `📅 *This Week's Summary*\n`,
          `💸 Expenses: ₹${expenses.reduce((s, r) => s + r.amount, 0).toLocaleString('en-IN')}`,
          `💰 Income: ₹${incomes.reduce((s, r) => s + r.amount, 0).toLocaleString('en-IN')}`,
          topCats.length ? `\n*Top Categories:*\n${topCats.join('\n')}` : '',
        ];
        return lines.filter(Boolean).join('\n');
      }

      case 'query_month': {
        const monthPrefix = format(nowLocal, 'yyyy-MM');

        const rows = await db.getAllAsync<{ amount: number; category: string }>(
          `SELECT amount, category FROM transactions
           WHERE substr(date, 1, 7) = ?`,
          [monthPrefix]
        );

        const expenses = rows.filter(r => r.category !== 'Income' && r.category !== 'Transfer' && r.category !== 'Debt/Credit');
        const incomes = rows.filter(r => r.category === 'Income');

        const catTotals: Record<string, number> = {};
        for (const r of expenses) {
          catTotals[r.category] = (catTotals[r.category] || 0) + r.amount;
        }
        const topCats = Object.entries(catTotals)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 5)
          .map(([cat, amt]) => `• ${cat}: ₹${amt.toLocaleString('en-IN')}`);

        const monthName = nowLocal.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
        const lines = [
          `📆 *${monthName} Summary*\n`,
          `💸 Expenses: ₹${expenses.reduce((s, r) => s + r.amount, 0).toLocaleString('en-IN')}`,
          `💰 Income: ₹${incomes.reduce((s, r) => s + r.amount, 0).toLocaleString('en-IN')}`,
          topCats.length ? `\n*Top Categories:*\n${topCats.join('\n')}` : '',
        ];
        return lines.filter(Boolean).join('\n');
      }

      case 'query_summary': {
        const monthPrefix = format(nowLocal, 'yyyy-MM');

        const rows = await db.getAllAsync<{ amount: number; category: string }>(
          `SELECT amount, category FROM transactions
           WHERE substr(date, 1, 7) = ?`,
          [monthPrefix]
        );

        const expenses = rows.filter(r => r.category !== 'Income' && r.category !== 'Transfer' && r.category !== 'Debt/Credit');
        const incomes = rows.filter(r => r.category === 'Income');
        const totalExpense = expenses.reduce((s, r) => s + r.amount, 0);
        const totalIncome = incomes.reduce((s, r) => s + r.amount, 0);

        const catTotals: Record<string, number> = {};
        for (const r of expenses) {
          catTotals[r.category] = (catTotals[r.category] || 0) + r.amount;
        }
        const topCats = Object.entries(catTotals)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 5)
          .map(([cat, amt]) => `• ${cat}: ₹${amt.toLocaleString('en-IN')}`);

        const daysElapsed = nowLocal.getDate();
        const daysInMonth = new Date(nowLocal.getFullYear(), nowLocal.getMonth() + 1, 0).getDate();
        const daysLeft = daysInMonth - daysElapsed;
        const avgDaily = totalExpense / daysElapsed;
        const projected = avgDaily * daysInMonth;

        const monthName = nowLocal.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
        const lines = [
          `📊 *${monthName} Summary Report*\n`,
          `💸 *Total Expenses:* ₹${totalExpense.toLocaleString('en-IN')}`,
          `💰 *Total Income:* ₹${totalIncome.toLocaleString('en-IN')}`,
          `💳 *Net Balance:* ₹${(totalIncome - totalExpense).toLocaleString('en-IN')}`,
          `────────────────`,
          `📅 *Days Elapsed:* ${daysElapsed} / ${daysInMonth}`,
          `⏱ *Days Remaining:* ${daysLeft} days`,
          `📈 *Avg Daily Spend:* ₹${Math.round(avgDaily).toLocaleString('en-IN')}`,
          `🔮 *Projected Monthly Spend:* ₹${Math.round(projected).toLocaleString('en-IN')}`,
          topCats.length ? `\n*Top Categories:*\n${topCats.join('\n')}` : '',
        ];
        return lines.filter(Boolean).join('\n');
      }

      case 'query_budget': {
        const { getBudgetStatus } = await import('../services/budgets');
        const statuses = await getBudgetStatus(nowLocal);

        if (statuses.length === 0) {
          return '📊 *Monthly Budgets*\n\nNo budgets set for this month.';
        }

        const lines = [
          `📊 *Monthly Budget Status*\n`,
          ...statuses.map(b => {
            const pct = Math.round(b.percentage);
            const alertEmoji = pct >= 100 ? '🔴' : pct >= 80 ? '🟡' : '🟢';
            return (
              `*${b.category}* ${alertEmoji}\n` +
              `• Budget: ₹${b.budget.toLocaleString('en-IN')}\n` +
              `• Spent:  ₹${b.spent.toLocaleString('en-IN')} (${pct}%)\n` +
              `• Left:   ₹${b.remaining.toLocaleString('en-IN')}`
            );
          }),
        ];
        return lines.join('\n\n');
      }

      default:
        return null;
    }
  } catch (err) {
    console.error('[Telegram] processCommand error:', err);
    return null;
  }
}

// ── UNDO PROCESSOR ───────────────────────────────────────────────────────────

/**
 * Process an undo request atomically.
 * Finds the matching Telegram transaction by amount + date (preferring exact category)
 * and deletes it, refunding account balance only when deletion actually removed a row.
 */
export async function processUndo(undoRecord: any): Promise<{ success: boolean; error?: string }> {
  try {
    await initDatabase();
    const db = getDatabase();

    const datePrefix = typeof undoRecord.date === 'string'
      ? undoRecord.date.substring(0, 10)
      : format(new Date(), 'yyyy-MM-dd');

    let outcome: { success: boolean; error?: string } = {
      success: false,
      error: 'Transaction not found locally',
    };

    await db.withTransactionAsync(async () => {
      const found = await db.getFirstAsync<{
        id: number; amount: number; category: string; account_id: number;
      }>(
        `SELECT id, amount, category, account_id FROM transactions
         WHERE amount = ? AND substr(date, 1, 10) = ?
           AND source = 'telegram'
         ORDER BY CASE WHEN lower(category) = lower(?) THEN 0 ELSE 1 END,
                  created_at DESC
         LIMIT 1`,
        [undoRecord.amount, datePrefix, undoRecord.category || '']
      );

      if (!found) {
        outcome = { success: false, error: 'Transaction not found locally' };
        return;
      }

      const delRes = await db.runAsync(
        'DELETE FROM transactions WHERE id = ?',
        [found.id]
      );

      if (!delRes || delRes.changes <= 0) {
        outcome = { success: false, error: 'Transaction already removed' };
        return;
      }

      const isIncome = found.category === 'Income';
      const balanceDelta = isIncome ? -found.amount : found.amount;

      await db.runAsync(
        'UPDATE accounts SET balance = balance + ? WHERE id = ?',
        [balanceDelta, found.account_id]
      );

      outcome = { success: true };
    });

    return outcome;
  } catch (err) {
    console.error('[Telegram] processUndo error:', err);
    return { success: false, error: (err as Error).message };
  }
}
