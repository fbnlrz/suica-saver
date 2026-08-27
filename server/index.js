// Built plugin entry — runs in an isolated child process.
// Suica Saver: manual IC-card balance tracker. Every byte of state lives in the
// plugin's own SQLite database (db:own); nothing leaves the TREK instance.
const { definePlugin } = require('trek-plugin-sdk');

const DEFAULT_THRESHOLD = 1000; // ¥ — used when the setting is empty/invalid
const MAX_AMOUNT = 1000000; // ¥ — sanity cap for a single booking
const KNOWN_CARDS = ['suica', 'pasmo', 'icoca', 'other'];
const CARD_LABELS = {
  suica: 'Suica',
  pasmo: 'Pasmo',
  icoca: 'ICOCA',
  other: 'IC card',
};

const BALANCE_UPSERT =
  'INSERT INTO balance (user_id, yen, updated_at) VALUES (?, ?, ?) ' +
  'ON CONFLICT(user_id) DO UPDATE SET yen = excluded.yen, updated_at = excluded.updated_at';
const LEDGER_INSERT =
  'INSERT INTO ledger (user_id, kind, amount, balance_after, at) VALUES (?, ?, ?, ?, ?)';

function json(status, payload) {
  return {
    status,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  };
}

function parseAmount(body) {
  if (!body || typeof body !== 'object') return null;
  const amount = body.amount;
  if (typeof amount !== 'number' || !Number.isInteger(amount)) return null;
  if (amount <= 0 || amount > MAX_AMOUNT) return null;
  return amount;
}

// Both settings are scope:'user', and those never reach ctx.config — they come
// back only from ctx.settings.get, which yields undefined in a userless context.
// The property access itself throws on a host without the namespace, so the
// whole lookup sits inside the try.
async function setting(ctx, key) {
  let value;
  try {
    value = await ctx.settings.get(key);
  } catch {
    value = undefined;
  }
  if (value === undefined || value === null || value === '') {
    value = ctx.config ? ctx.config[key] : undefined;
  }
  return value;
}

async function resolveCard(ctx) {
  const raw = await setting(ctx, 'card_type');
  const card = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return KNOWN_CARDS.includes(card) ? card : 'suica';
}

async function resolveThreshold(ctx) {
  const raw = await setting(ctx, 'low_threshold');
  const n = typeof raw === 'string' ? Number(raw.trim()) : Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_THRESHOLD;
}

async function readBalance(ctx, userId) {
  const rows = await ctx.db.query('SELECT yen FROM balance WHERE user_id = ?', userId);
  return rows.length ? Number(rows[0].yen) : 0;
}

async function readState(ctx, userId) {
  const balance = await readBalance(ctx, userId);
  const card = await resolveCard(ctx);
  const lowThreshold = await resolveThreshold(ctx);
  const recent = await ctx.db.query(
    'SELECT kind, amount, balance_after, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 3',
    userId
  );
  return {
    balance,
    card,
    lowThreshold,
    low: balance < lowThreshold,
    recent,
  };
}

// ctx.db.tx is absent only on a host too old to be in this plugin's `trek`
// range — reachable solely on a build whose APP_VERSION is not semver, where
// the range gate is skipped rather than enforced.
async function writeAll(ctx, ops) {
  if (typeof ctx.db.tx === 'function') {
    await ctx.db.tx(ops);
    return;
  }
  for (const op of ops) await ctx.db.exec(op.sql, ...op.args);
}

// kind: 'charge' (+amount) | 'spend' (-amount) | 'set' (exact). Never below 0.
// The balance and its ledger line are one transaction: a balance the ledger
// cannot explain is worse than a booking that failed outright.
async function book(ctx, userId, kind, amount) {
  const previous = await readBalance(ctx, userId);
  let next;
  if (kind === 'charge') next = previous + amount;
  else if (kind === 'spend') next = previous - amount;
  else next = amount;
  if (next < 0) next = 0;

  const now = new Date().toISOString();
  await writeAll(ctx, [
    { sql: BALANCE_UPSERT, args: [userId, next, now] },
    { sql: LEDGER_INSERT, args: [userId, kind, amount, next, now] },
  ]);
  return { previous, balance: next };
}

function yen(n) {
  return '¥' + n.toLocaleString('en-US');
}

// Edge-triggered: only the booking that carries the balance *across* the
// threshold notifies, so spending again while already low stays quiet.
// A send must never fail the booking it reports — the budget is 100 sends per
// day per plugin, and an uncaught throw would surface to the widget as a 502.
async function notifyIfDropped(ctx, userId, card, threshold, previous, balance) {
  if (previous < threshold || balance >= threshold) return false;
  const label = CARD_LABELS[card] || CARD_LABELS.other;
  try {
    await ctx.notify.send({
      title: label + ' balance is low',
      body:
        'Your ' + label + ' card is down to ' + yen(balance) + ', below your ' +
        yen(threshold) + ' warning threshold. Recharge before your next gate.',
      link: '/',
      scope: 'user',
      targetId: userId,
    });
    return true;
  } catch (err) {
    ctx.log.warn('low-balance notification not sent: ' + err.message);
    return false;
  }
}

function bookingRoute(path, kind) {
  return {
    method: 'POST',
    path,
    auth: true,
    async handler(req, ctx) {
      if (!req.user) return json(401, { error: 'unauthorized' });
      const amount = parseAmount(req.body);
      if (amount === null) {
        return json(400, {
          error: 'amount must be a positive integer (yen, max ' + MAX_AMOUNT + ')',
        });
      }
      const { previous, balance } = await book(ctx, req.user.id, kind, amount);
      const state = await readState(ctx, req.user.id);
      state.notified = await notifyIfDropped(
        ctx,
        req.user.id,
        state.card,
        state.lowThreshold,
        previous,
        balance
      );
      return json(200, state);
    },
  };
}

module.exports = definePlugin({
  async onLoad(ctx) {
    await ctx.db.migrate(
      '001_balance',
      'CREATE TABLE IF NOT EXISTS balance (' +
        'user_id INTEGER PRIMARY KEY, yen INTEGER NOT NULL, updated_at TEXT)'
    );
    await ctx.db.migrate(
      '002_ledger',
      'CREATE TABLE IF NOT EXISTS ledger (' +
        'id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, ' +
        'amount INTEGER, balance_after INTEGER, at TEXT)'
    );
    ctx.log.info('suica-saver loaded');
  },

  routes: [
    {
      method: 'GET',
      path: '/state',
      auth: true,
      async handler(req, ctx) {
        if (!req.user) return json(401, { error: 'unauthorized' });
        return json(200, await readState(ctx, req.user.id));
      },
    },
    bookingRoute('/charge', 'charge'),
    bookingRoute('/spend', 'spend'),
    bookingRoute('/set', 'set'),
  ],

  // GDPR (hook:user-data). Both run userless — db:own is the only surface
  // reachable here, which is also the only place this plugin keeps anything.
  async deleteUserData({ userId }, ctx) {
    await writeAll(ctx, [
      { sql: 'DELETE FROM ledger WHERE user_id = ?', args: [userId] },
      { sql: 'DELETE FROM balance WHERE user_id = ?', args: [userId] },
    ]);
    ctx.log.info('erased IC-card balance and ledger for user ' + userId);
  },

  async exportUserData({ userId }, ctx) {
    const balance = await ctx.db.query(
      'SELECT yen, updated_at FROM balance WHERE user_id = ?',
      userId
    );
    const ledger = await ctx.db.query(
      'SELECT kind, amount, balance_after, at FROM ledger WHERE user_id = ? ORDER BY id',
      userId
    );
    return {
      balance_yen: balance.length ? Number(balance[0].yen) : 0,
      updated_at: balance.length ? balance[0].updated_at : null,
      ledger,
    };
  },
});
