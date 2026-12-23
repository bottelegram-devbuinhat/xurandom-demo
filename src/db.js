'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin','superadmin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','held','banned')),
  xu_balance INTEGER NOT NULL DEFAULT 0 CHECK (xu_balance >= 0),
  version INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT UNIQUE,
  email TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  referred_by INTEGER REFERENCES users(id),
  referral_rewarded INTEGER NOT NULL DEFAULT 0,
  referral_ip_ok INTEGER NOT NULL DEFAULT 0,
  last_ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Ledger append-only + double-entry-lite: mỗi dòng có tài khoản nguồn/đích và số Xu dương,
-- delta_xu là góc nhìn của user. Trigger chặn UPDATE/DELETE để không sửa lịch sử.
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  delta_xu INTEGER NOT NULL,
  amount_xu INTEGER NOT NULL CHECK (amount_xu > 0),
  from_account TEXT NOT NULL,
  to_account TEXT NOT NULL,
  balance_after INTEGER NOT NULL,
  user_version INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_type TEXT,
  ref_id TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger
BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger
BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;

CREATE TABLE IF NOT EXISTS checkins (
  user_id INTEGER NOT NULL REFERENCES users(id),
  checkin_date TEXT NOT NULL,
  PRIMARY KEY (user_id, checkin_date)
);

CREATE TABLE IF NOT EXISTS packs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_xu INTEGER NOT NULL CHECK (price_xu > 0),
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pack_id INTEGER NOT NULL REFERENCES packs(id),
  code TEXT NOT NULL UNIQUE,
  rarity TEXT NOT NULL DEFAULT 'thuong',
  weight INTEGER NOT NULL DEFAULT 1 CHECK (weight > 0),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','sold')),
  sold_order_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  pack_id INTEGER NOT NULL REFERENCES packs(id),
  inventory_id INTEGER NOT NULL UNIQUE REFERENCES inventory(id),
  code_snapshot TEXT NOT NULL,
  price_xu INTEGER NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'delivered_simulated',
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('shortlink','rewarded_ads','captcha')),
  reward_xu INTEGER NOT NULL CHECK (reward_xu > 0),
  min_seconds INTEGER NOT NULL DEFAULT 0,
  daily_limit_per_user INTEGER NOT NULL DEFAULT 5,
  active INTEGER NOT NULL DEFAULT 1
);

-- State machine: pending -> completed | expired | failed. Không có đường quay lại pending.
CREATE TABLE IF NOT EXISTS task_sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  reward_xu INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','expired','failed')),
  nonce TEXT NOT NULL,
  provider_ref TEXT,
  ip TEXT,
  fail_reason TEXT,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS processed_callbacks (
  provider_event_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL DEFAULT 'support' CHECK (kind IN ('support','appeal')),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS anomaly_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Mailer mock/outbox demo: mô phỏng hộp thư local, KHÔNG gửi email thật.
-- Chỉ bật xem outbox khi DEMO_OUTBOX=1 (mặc định bật ở prototype local, tắt khi deploy thật).
CREATE TABLE IF NOT EXISTS mail_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_label TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','hidden','deleted')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS chat_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL REFERENCES chat_messages(id),
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (message_id, reporter_id)
);
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id INTEGER NOT NULL REFERENCES users(id),
  blocked_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS referral_earnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id INTEGER NOT NULL REFERENCES users(id),
  referee_id INTEGER NOT NULL REFERENCES users(id),
  source_session TEXT UNIQUE,
  amount_xu INTEGER NOT NULL CHECK (amount_xu > 0),
  status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held','released','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  released_at TEXT
);
CREATE TABLE IF NOT EXISTS event_claims (
  user_id INTEGER NOT NULL REFERENCES users(id),
  event_key TEXT NOT NULL,
  reward_xu INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_pack_status ON inventory(pack_id, status);
CREATE INDEX IF NOT EXISTS idx_task_sessions_user ON task_sessions(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(id DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, id DESC);
`;

const DEFAULT_SETTINGS = {
  checkin_reward_xu: '20',
  welcome_xu: '100',
  daily_task_xu_cap: '200',
  referral_bonus_xu: '20',
  flag_tasks_enabled: '1',
  flag_packs_enabled: '1',
  flag_provider_enabled: '1',
  flag_checkin_enabled: '1',
  flag_chat_enabled: '1',
  flag_event_enabled: '1',
  chat_allow_links: '0',
  chat_banned_words: 'casino,ca do,tai xiu,ban acc,mua acc',
  referral_rate_percent: '10',
  referral_hold_hours: '24',
  event_reward_xu: '30',
};

function getSetting(db, key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}
function getSettingInt(db, key) { return Number(getSetting(db, key)); }
function flagOn(db, key) { return getSetting(db, key) === '1'; }

function hashPassword(password) {
  // scrypt N=16384,r=8,p=1 (mặc định Node), salt ngẫu nhiên 16 byte, khóa 64 byte.
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

/** Cộng/trừ Xu + ghi ledger append-only. Phải gọi trong transaction. Tăng users.version. */
function applyLedger(db, { userId, delta, reason, refType = null, refId = null, idempotencyKey = null, fromAccount, toAccount }) {
  if (!Number.isInteger(delta) || delta === 0) throw new Error('delta Xu phải là số nguyên khác 0.');
  const user = db.prepare('SELECT xu_balance, version FROM users WHERE id = ?').get(userId);
  if (!user) throw Object.assign(new Error('Không tìm thấy người dùng.'), { code: 'USER_NOT_FOUND' });
  const balanceAfter = user.xu_balance + delta;
  if (balanceAfter < 0) throw Object.assign(new Error('Không đủ Xu.'), { code: 'INSUFFICIENT_XU', status: 402 });
  const version = user.version + 1;
  db.prepare('UPDATE users SET xu_balance = ?, version = ? WHERE id = ? AND version = ?')
    .run(balanceAfter, version, userId, user.version);
  const from = fromAccount || (delta > 0 ? 'system:rewards' : `user:${userId}`);
  const to = toAccount || (delta > 0 ? `user:${userId}` : 'system:pack_sales');
  const info = db.prepare(
    `INSERT INTO ledger (user_id, delta_xu, amount_xu, from_account, to_account, balance_after, user_version, reason, ref_type, ref_id, idempotency_key)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(userId, delta, Math.abs(delta), from, to, balanceAfter, version, reason,
    refType, refId === null ? null : String(refId), idempotencyKey);
  return { ledgerId: Number(info.lastInsertRowid), balanceAfter, version };
}

function withTx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* đã rollback */ }
    throw err;
  }
}

function audit(db, actorUserId, action, detail = '', ip = null) {
  // Không bao giờ ghi secret/mật khẩu/token vào audit.
  db.prepare('INSERT INTO audit_log (actor_user_id, action, detail, ip) VALUES (?,?,?,?)')
    .run(actorUserId, action, String(detail).slice(0, 500), ip);
}

function notify(db, userId, title, body) {
  db.prepare('INSERT INTO notifications (user_id, title, body) VALUES (?,?,?)').run(userId, title, body);
}

/** Chọn ngẫu nhiên có trọng số (weighted). rng tiêm được để test xác định. */
function pickWeighted(items, rng = () => crypto.randomInt(1_000_000) / 1_000_000) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

function seed(db) {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?,?)').run(key, value);
  }
  const count = db.prepare('SELECT COUNT(*) AS c FROM packs').get().c;
  if (count > 0) return;

  withTx(db, () => {
    // Tài khoản demo local — ghi rõ, không phải secret thật. Xoá/đổi trước khi deploy thật.
    const insertUser = db.prepare(
      'INSERT INTO users (username, display_name, password_hash, role, referral_code) VALUES (?,?,?,?,?)'
    );
    const seeds = [
      ['superadmin_demo', 'Super Admin Demo', 'demo-super-123', 'superadmin', 'REF-SUPER-DEMO'],
      ['admin_demo', 'Admin Demo', 'demo-admin-123', 'admin', 'REF-ADMIN-DEMO'],
      ['mod_demo', 'Điều Phối Demo', 'demo-mod-123', 'moderator', 'REF-MOD-DEMO'],
      ['user_demo', 'Người Dùng Demo', 'demo-user-123', 'user', 'REF-USER-DEMO'],
    ];
    const ids = {};
    for (const [username, display, password, role, ref] of seeds) {
      ids[username] = Number(insertUser.run(username, display, hashPassword(password), role, ref).lastInsertRowid);
    }
    applyLedger(db, { userId: ids.admin_demo, delta: 500, reason: 'Xu demo khởi tạo cho admin_demo', idempotencyKey: 'seed:admin_demo' });
    applyLedger(db, { userId: ids.user_demo, delta: 100, reason: 'Xu demo chào mừng cho user_demo', idempotencyKey: 'seed:user_demo' });
    notify(db, ids.user_demo, 'Chào mừng đến bản demo', 'Bạn nhận 100 Xu demo. Mọi dữ liệu ở đây chỉ để mô phỏng local.');

    const insertPack = db.prepare('INSERT INTO packs (slug, name, description, price_xu) VALUES (?,?,?,?)');
    const packs = [
      ['goi-co-ban', 'Gói Cơ Bản (demo)', 'Mở ngẫu nhiên 1 mã thưởng demo trong kho gói này. Mã demo không phải tài khoản game.', 50, 12],
      ['goi-nang-cao', 'Gói Nâng Cao (demo)', 'Kho mã thưởng demo ít hơn, có mã hiếm trọng số thấp. Chỉ để mô phỏng weighted random.', 120, 8],
      ['goi-hiem', 'Gói Hiếm (demo)', 'Kho mã thưởng demo rất ít để thử tình huống hết kho. Chỉ để mô phỏng.', 300, 5],
    ];
    const insertInv = db.prepare('INSERT INTO inventory (pack_id, code, rarity, weight) VALUES (?,?,?,?)');
    packs.forEach(([slug, name, desc, price, qty], idx) => {
      const packId = Number(insertPack.run(slug, name, desc, price).lastInsertRowid);
      for (let i = 1; i <= qty; i += 1) {
        const rare = i % 4 === 0;
        insertInv.run(packId, `DEMO-P${idx + 1}-${String(i).padStart(4, '0')}`,
          rare ? 'hiem-demo' : 'thuong-demo', rare ? 1 : 4);
      }
    });

    const insertTask = db.prepare(
      'INSERT INTO tasks (slug, name, description, kind, reward_xu, min_seconds, daily_limit_per_user) VALUES (?,?,?,?,?,?,?)'
    );
    insertTask.run('shortlink-mock', 'Vượt link rút gọn (mock)', 'Mô phỏng nhiệm vụ shortlink. Không có link thật, không gọi provider thật.', 'shortlink', 15, 3, 5);
    insertTask.run('rewarded-ads-mock', 'Xem quảng cáo nhận thưởng (mock)', 'Mô phỏng rewarded ads. Không phát quảng cáo thật. Adblock chặn quảng cáo thì không cộng Xu.', 'rewarded_ads', 25, 5, 5);
    insertTask.run('captcha-mock', 'Xác minh CAPTCHA (mock)', 'Mô phỏng bước CAPTCHA qua adapter mock. Không thu thập fingerprint.', 'captcha', 10, 0, 10);
  });
}

function openDb(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  seed(db);
  return db;
}

module.exports = {
  openDb, hashPassword, verifyPassword, applyLedger, withTx, audit, notify,
  pickWeighted, getSetting, getSettingInt, flagOn, DEFAULT_SETTINGS,
};
