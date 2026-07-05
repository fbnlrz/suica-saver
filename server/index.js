// Built plugin entry — runs in an isolated child process.
// Suica Saver: manual IC-card balance tracker, all data in the plugin's own
// SQLite database (db:own). No outbound network access.
const { definePlugin } = require('trek-plugin-sdk');

const DEFAULT_THRESHOLD = 1000; // ¥ — used when the setting is empty/invalid
const MAX_AMOUNT = 1000000; // ¥ — sanity cap for a single booking
const KNOWN_CARDS = ['suica', 'pasmo', 'icoca', 'other'];

function json(status, payload) {
  return {
    status,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  };
}

// Body may arrive as an object or a raw JSON string depending on the proxy.
function parseAmount(body) {
  let b = body;
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      return null;
    }
  }
  if (!b || typeof b !== 'object') return null;
  const amount = b.amount;
  if (typeof amount !== 'number' || !Number.isInteger(amount)) return null;
  if (amount <= 0 || amount > MAX_AMOUNT) return null;
  return amount;
}

function resolveCard(ctx) {
  const raw = ctx.config && ctx.config.card_type;
  const card = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return KNOWN_CARDS.includes(card) ? card : 'suica';
}

function resolveThreshold(ctx) {
  const raw = ctx.config && ctx.config.low_threshold;
  const n = typeof raw === 'string' ? Number(raw.trim()) : Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_THRESHOLD;
}

async function readBalance(ctx, userId) {
  const rows = await ctx.db.query(
    'SELECT yen FROM balance WHERE user_id = ?',
    userId
  );
  return rows.length ? Number(rows[0].yen) : 0;
}

async function readState(ctx, userId) {
  const balance = await readBalance(ctx, userId);
  const lowThreshold = resolveThreshold(ctx);
  const recent = await ctx.db.query(
    'SELECT kind, amount, balance_after, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 3',
    userId
  );
  return {
    balance,
    card: resolveCard(ctx),
    lowThreshold,
    low: balance < lowThreshold,
    recent,
  };
}

// kind: 'charge' (+amount) | 'spend' (-amount) | 'set' (exact). Never below 0.
async function book(ctx, userId, kind, amount) {
  const current = await readBalance(ctx, userId);
  let next;
  if (kind === 'charge') next = current + amount;
  else if (kind === 'spend') next = current - amount;
  else next = amount;
  if (next < 0) next = 0;

  const now = new Date().toISOString();
  await ctx.db.exec(
    'INSERT INTO balance (user_id, yen, updated_at) VALUES (?, ?, ?) ' +
      'ON CONFLICT(user_id) DO UPDATE SET yen = excluded.yen, updated_at = excluded.updated_at',
    userId,
    next,
    now
  );
  await ctx.db.exec(
    'INSERT INTO ledger (user_id, kind, amount, balance_after, at) VALUES (?, ?, ?, ?, ?)',
    userId,
    kind,
    amount,
    next,
    now
  );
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
      await book(ctx, req.user.id, kind, amount);
      return json(200, await readState(ctx, req.user.id));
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
});
