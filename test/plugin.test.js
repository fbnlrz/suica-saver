// Unit tests against the SDK's permission-enforcing mock host.
// Not shipped: `pack` takes only server/ and client/ plus the root manifest,
// README, LICENSE and package.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockHost, PermissionDenied } = require('trek-plugin-sdk/testing');

const def = require('../server/index.js');

const BALANCE_SQL = 'SELECT yen FROM balance WHERE user_id = ?';
const USER_ID = 7;
const GRANTS = ['db:own', 'notify:send', 'hook:user-data'];

function host(opts) {
  const { balance, ...rest } = opts || {};
  return createMockHost({
    grants: GRANTS,
    actingUserId: USER_ID,
    queryResults: balance === undefined ? {} : { [BALANCE_SQL]: [{ yen: balance }] },
    ...rest,
  });
}

// The mock records which db method ran, never its sql or args, so read the
// transaction contents off the call itself. ctx and userlessCtx may share one
// db object — a Set keeps a shared one from being wrapped twice.
function spyTx(h) {
  const seen = [];
  for (const db of new Set([h.ctx.db, h.userlessCtx.db])) {
    const inner = db.tx.bind(db);
    db.tx = async (ops) => {
      seen.push(ops);
      return inner(ops);
    };
  }
  return seen;
}

async function state(h, req) {
  const drv = h.run(def);
  await drv.load();
  const res = await drv.route({ method: 'GET', path: '/state' }, req);
  assert.equal(res.status, 200);
  return JSON.parse(res.body);
}

// --- settings -------------------------------------------------------------
// The v1 bug: both fields are scope:'user', so they never appear in ctx.config
// and the widget silently served its defaults to everyone. A dropped `await`
// reintroduces it invisibly — a Promise is neither a string nor a finite
// number, so both resolvers fall through to the same defaults.

test('per-user settings reach /state through ctx.settings.get', async () => {
  const h = host({
    balance: 3000,
    userSettings: { card_type: 'icoca', low_threshold: '2500' },
  });
  const s = await state(h);
  assert.equal(s.card, 'icoca');
  assert.equal(s.lowThreshold, 2500);
  assert.equal(s.low, false);
});

test('a user below their own threshold is marked low', async () => {
  const h = host({
    balance: 900,
    userSettings: { card_type: 'pasmo', low_threshold: '2500' },
  });
  const s = await state(h);
  assert.equal(s.card, 'pasmo');
  assert.equal(s.low, true);
});

test('unset settings fall back to Suica and 1000 yen', async () => {
  const s = await state(host({ balance: 1500 }));
  assert.equal(s.card, 'suica');
  assert.equal(s.lowThreshold, 1000);
  assert.equal(s.low, false);
});

test('an unknown card value falls back rather than reaching the widget', async () => {
  const h = host({ balance: 1500, userSettings: { card_type: 'octopus' } });
  assert.equal((await state(h)).card, 'suica');
});

test('a non-numeric threshold falls back to the default', async () => {
  const h = host({ balance: 1500, userSettings: { low_threshold: 'soon' } });
  assert.equal((await state(h)).lowThreshold, 1000);
});

// --- bookings -------------------------------------------------------------

test('a booking writes the balance and its ledger line in one transaction', async () => {
  const h = host({ balance: 1000 });
  const tx = spyTx(h);
  const drv = h.run(def);
  await drv.load();
  const res = await drv.route({ method: 'POST', path: '/charge' }, { body: { amount: 3000 } });
  assert.equal(res.status, 200);

  assert.equal(tx.length, 1, 'expected exactly one transaction per booking');
  assert.equal(
    h.calls.filter((c) => c.method === 'db.exec').length,
    0,
    'a loose exec means the two writes can be torn apart'
  );

  const ops = tx[0];
  assert.equal(ops.length, 2, 'balance and ledger must commit together');
  assert.match(ops[0].sql, /INSERT INTO balance/);
  assert.match(ops[1].sql, /INSERT INTO ledger/);
  assert.deepEqual(ops[0].args, [USER_ID, 4000, ops[0].args[2]]);
  assert.deepEqual(ops[1].args, [USER_ID, 'charge', 3000, 4000, ops[1].args[4]]);
});

test('a spend never drives the balance below zero', async () => {
  const h = host({ balance: 500 });
  const tx = spyTx(h);
  const drv = h.run(def);
  await drv.load();
  await drv.route({ method: 'POST', path: '/spend' }, { body: { amount: 900 } });
  assert.equal(tx[0][0].args[1], 0);
  assert.equal(tx[0][1].args[3], 0, 'the ledger records the floored balance too');
});

for (const bad of [{ amount: 0 }, { amount: -5 }, { amount: 12.5 }, { amount: '500' }, {}, null]) {
  test('rejects amount ' + JSON.stringify(bad), async () => {
    const drv = host({ balance: 1000 }).run(def);
    await drv.load();
    const res = await drv.route({ method: 'POST', path: '/spend' }, { body: bad });
    assert.equal(res.status, 400);
  });
}

// --- low-balance notification --------------------------------------------

test('crossing the threshold downward notifies the acting user once', async () => {
  const h = host({ balance: 3000, userSettings: { low_threshold: '2500' } });
  const drv = h.run(def);
  await drv.load();
  const res = await drv.route({ method: 'POST', path: '/spend' }, { body: { amount: 1000 } });

  assert.equal(res.status, 200);
  assert.equal(h.notifications.length, 1);
  const n = h.notifications[0];
  assert.equal(n.scope, 'user');
  assert.equal(n.targetId, USER_ID);
  assert.equal(n.link, '/');
  assert.ok(n.title.length <= 200 && n.body.length <= 1000);
  assert.match(n.body, /2,000/);
});

test('spending again while already low stays quiet', async () => {
  const h = host({ balance: 2000, userSettings: { low_threshold: '2500' } });
  const drv = h.run(def);
  await drv.load();
  await drv.route({ method: 'POST', path: '/spend' }, { body: { amount: 500 } });
  assert.equal(h.notifications.length, 0);
});

test('a charge that stays above the threshold does not notify', async () => {
  const h = host({ balance: 3000, userSettings: { low_threshold: '2500' } });
  const drv = h.run(def);
  await drv.load();
  await drv.route({ method: 'POST', path: '/charge' }, { body: { amount: 1000 } });
  assert.equal(h.notifications.length, 0);
});

test('a booking still succeeds when the notification is refused', async () => {
  // Models an exhausted daily budget or a withheld grant: the send throws and
  // an uncaught throw would surface to the widget as HTTP 502.
  const h = createMockHost({
    grants: ['db:own'],
    actingUserId: USER_ID,
    userSettings: { low_threshold: '2500' },
    queryResults: { [BALANCE_SQL]: [{ yen: 3000 }] },
  });
  const drv = h.run(def);
  await drv.load();
  const res = await drv.route({ method: 'POST', path: '/spend' }, { body: { amount: 1000 } });
  assert.equal(res.status, 200, 'the money moved; the notification is best-effort');
  assert.equal(h.notifications.length, 0);
});

// --- GDPR -----------------------------------------------------------------

test('erasure is scoped to the one user and covers both tables', async () => {
  const h = host({});
  const tx = spyTx(h);
  const drv = h.run(def);
  await drv.load();
  await drv.deleteUserData(42);

  assert.equal(tx.length, 1);
  const ops = tx[0];
  assert.equal(ops.length, 2);
  for (const op of ops) {
    assert.match(op.sql, /WHERE user_id = \?/, 'never delete unscoped');
    assert.deepEqual(op.args, [42]);
  }
  assert.ok(ops.some((o) => /FROM ledger/.test(o.sql)));
  assert.ok(ops.some((o) => /FROM balance/.test(o.sql)));
});

test('export returns this user’s balance and ledger', async () => {
  const h = host({ balance: 4200 });
  const drv = h.run(def);
  await drv.load();
  const out = await drv.exportUserData(42);
  assert.equal(typeof out, 'object');
  assert.ok('balance_yen' in out && 'ledger' in out);
});

test('without hook:user-data the GDPR handlers are never reachable', async () => {
  // TREK does not error on a missing grant, it just never calls the handler —
  // the mock is where that silence becomes a visible failure.
  const drv = createMockHost({ grants: ['db:own'], actingUserId: USER_ID }).run(def);
  await drv.load();
  await assert.rejects(() => drv.deleteUserData(42), PermissionDenied);
});
