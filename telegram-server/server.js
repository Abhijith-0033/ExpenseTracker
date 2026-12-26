'use strict';
require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { initBot, processUpdate, notifyTransactionProcessed, sendCommandResponse } = require('./bot');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const APP_SECRET_KEY = process.env.APP_SECRET_KEY;
if (!APP_SECRET_KEY) {
  console.error('FATAL: APP_SECRET_KEY environment variable is not set!');
  process.exit(1);
}

const TELEGRAM_WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean)
  : [];

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser / native mobile clients with no Origin header
    if (origin === undefined) {
      return callback(null, true);
    }
    // Explicitly reject sandboxed/null origins
    if (origin === 'null' || !origin) {
      return callback(new Error('CORS not allowed'), false);
    }
    const normOrigin = origin.replace(/\/$/, '');
    if (allowedOrigins.includes(normOrigin)) {
      return callback(null, true);
    }
    return callback(new Error('CORS not allowed'), false);
  }
}));
app.use(express.json({ limit: '1mb' }));

function isValidUserId(userId) {
  return typeof userId === 'string' && userId.trim().length > 0 && userId.length <= 100 && /^[a-zA-Z0-9_\-\.\@]+$/.test(userId);
}

// Bounded in-memory rate limiter (30 req/min per app_user_id)
const rateLimitMap = new Map();
const MAX_RATE_LIMIT_ENTRIES = 10000;

function checkRateLimit(appUserId) {
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute
  const maxRequests = 30;

  if (rateLimitMap.size > MAX_RATE_LIMIT_ENTRIES) {
    for (const [key, rec] of rateLimitMap.entries()) {
      if (now - rec.windowStart > windowMs) {
        rateLimitMap.delete(key);
      }
    }
    if (rateLimitMap.size > MAX_RATE_LIMIT_ENTRIES) {
      const overflow = rateLimitMap.size - MAX_RATE_LIMIT_ENTRIES;
      let removed = 0;
      for (const key of rateLimitMap.keys()) {
        rateLimitMap.delete(key);
        if (++removed >= overflow) break;
      }
    }
  }

  if (!rateLimitMap.has(appUserId)) {
    rateLimitMap.set(appUserId, { count: 1, windowStart: now });
    return true;
  }

  const record = rateLimitMap.get(appUserId);
  if (now - record.windowStart > windowMs) {
    rateLimitMap.set(appUserId, { count: 1, windowStart: now });
    return true;
  }

  if (record.count >= maxRequests) return false;
  record.count++;
  return true;
}

// Secret key middleware for protected routes
function requireSecret(req, res, next) {
  const secret = req.headers['x-app-secret'];
  if (!timingSafeMatch(secret, APP_SECRET_KEY)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// ── WEBHOOK ENDPOINT ──────────────────────────────────────────────────────────

// Telegram sends updates here
app.post('/webhook', async (req, res) => {
  const providedSecret = req.headers['x-telegram-bot-api-secret-token'];
  if (!TELEGRAM_WEBHOOK_SECRET || !timingSafeMatch(providedSecret, TELEGRAM_WEBHOOK_SECRET)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Always respond immediately (Telegram requires < 5s response)
  res.sendStatus(200);
  // Process asynchronously
  setImmediate(() => processUpdate(req.body));
});

// ── API ENDPOINTS ─────────────────────────────────────────────────────────────

// GET /health — Railway health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// GET /api/pending/:app_user_id — App polls this to get pending transactions
app.get('/api/pending/:app_user_id', requireSecret, (req, res) => {
  const { app_user_id } = req.params;

  if (!isValidUserId(app_user_id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  if (!checkRateLimit(app_user_id)) {
    return res.status(429).json({ error: 'Too many requests. Wait a minute.' });
  }

  try {
    const transactions = db.getPendingTransactions(app_user_id);
    const commands = db.getPendingCommands(app_user_id);
    res.json({ transactions, commands });
  } catch (err) {
    console.error('Error fetching pending:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/processed/:transaction_id — App reports transaction processed
app.post('/api/processed/:transaction_id', requireSecret, async (req, res) => {
  const { transaction_id } = req.params;
  const { app_user_id, success, error_message } = req.body || {};

  if (!isValidUserId(app_user_id) || typeof transaction_id !== 'string' || transaction_id.length === 0 || transaction_id.length > 100) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  console.log(`[/api/processed] txId=${transaction_id} app_user_id=${app_user_id} success=${success}`);

  try {
    const tx = db.getTransactionById(transaction_id);
    if (!tx) {
      console.warn(`[/api/processed] Transaction not found: ${transaction_id}`);
      return res.status(404).json({ error: 'Transaction not found' });
    }

    if (tx.app_user_id !== app_user_id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    console.log(`[/api/processed] Found tx: category=${tx.category} amount=${tx.amount} status=${tx.status}`);

    db.updateTransactionStatus(
      transaction_id,
      'processed',
      new Date().toISOString()
    );

    res.json({ ok: true });

    // Send Telegram notification to user (async, don't block response)
    setImmediate(() => notifyTransactionProcessed(app_user_id, tx, success, error_message));
  } catch (err) {
    console.error('Error marking processed:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/command-response — App sends response to /today /balance etc
app.post('/api/command-response', requireSecret, async (req, res) => {
  const { app_user_id, command_id, response_text } = req.body || {};

  if (!isValidUserId(app_user_id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }
  const cmdId = Number(command_id);
  if (!Number.isInteger(cmdId) || cmdId <= 0) {
    return res.status(400).json({ error: 'Invalid command_id' });
  }
  if (typeof response_text !== 'string' || response_text.trim().length === 0 || response_text.length > 4000) {
    return res.status(400).json({ error: 'Invalid response_text' });
  }

  try {
    const updated = db.updateCommandResultOwned(cmdId, app_user_id, response_text);
    if (!updated) {
      return res.status(404).json({ error: 'Command not found' });
    }
    res.json({ ok: true });
    setImmediate(() => sendCommandResponse(app_user_id, response_text));
  } catch (err) {
    console.error('Error sending command response:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/sync-categories — App syncs its category list to server
app.post('/api/sync-categories', requireSecret, (req, res) => {
  const { app_user_id, categories } = req.body || {};

  if (!isValidUserId(app_user_id) || !Array.isArray(categories) || categories.length > 200) {
    return res.status(400).json({ error: 'Invalid payload' });
  }

  const normalized = [];
  for (const cat of categories) {
    if (typeof cat !== 'string' || cat.trim().length === 0 || cat.length > 100) {
      return res.status(400).json({ error: 'Invalid category entry' });
    }
    normalized.push(cat.trim());
  }

  try {
    db.syncCategories(app_user_id, normalized);
    res.json({ ok: true, synced: normalized.length });
  } catch (err) {
    console.error('Error syncing categories:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── SERVER START ──────────────────────────────────────────────────────────────

async function start() {
  initBot();

  if (!TELEGRAM_WEBHOOK_SECRET) {
    console.warn('⚠️ TELEGRAM_WEBHOOK_SECRET not set — /webhook will reject requests with 403 until configured.');
  }

  const railwayUrl = process.env.RAILWAY_URL;
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (railwayUrl && token && TELEGRAM_WEBHOOK_SECRET) {
    try {
      const https = require('https');
      const webhookUrl = `${railwayUrl.replace(/\/+$/, '')}/webhook`;
      const apiUrl =
        `https://api.telegram.org/bot${token}/setWebhook` +
        `?url=${encodeURIComponent(webhookUrl)}` +
        `&secret_token=${encodeURIComponent(TELEGRAM_WEBHOOK_SECRET)}`;

      https.get(apiUrl, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.ok) {
              console.log(`✅ Webhook registered: ${webhookUrl}`);
            } else {
              console.warn('⚠️ Webhook registration failed:', parsed);
            }
          } catch (parseErr) {
            console.warn('⚠️ Webhook registration response parse failed:', parseErr.message);
          }
        });
      }).on('error', (err) => {
        console.warn('⚠️ Could not register webhook:', err.message);
      });
    } catch (err) {
      console.warn('⚠️ Webhook setup error:', err);
    }
  } else if (!railwayUrl || !token) {
    console.warn('⚠️ RAILWAY_URL not set — webhook not registered. Set it after deployment.');
  }

  app.listen(PORT, () => {
    console.log(`🚀 Expense Tracker Bot server running on port ${PORT}`);
  });
}

start();
