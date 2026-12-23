'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  openDb, hashPassword, verifyPassword, applyLedger, withTx, audit, notify,
  pickWeighted, getSetting, getSettingInt, flagOn,
} = require('./db');
const { createAdapters } = require('./adapters');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TASK_SESSION_TTL_MS = 10 * 60 * 1000;
const CALLBACK_TOLERANCE_SEC = 300;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml; charset=utf-8' };
const ROLE_RANK = { user: 1, moderator: 2, admin: 3, superadmin: 4 };

function todayVN(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Saigon', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}
function signCallback(secret, rawBody) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** Token bucket rate limit trong bộ nhớ (prototype 1 tiến trình). */
class TokenBucket {
  constructor(capacity, refillPerSec) {
    this.capacity = capacity; this.refillPerSec = refillPerSec; this.buckets = new Map();
  }
  take(key, now = Date.now()) {
    const bucket = this.buckets.get(key) || { tokens: this.capacity, at: now };
    bucket.tokens = Math.min(this.capacity, bucket.tokens + ((now - bucket.at) / 1000) * this.refillPerSec);
    bucket.at = now;
    if (bucket.tokens < 1) { this.buckets.set(key, bucket); return false; }
    bucket.tokens -= 1;
    this.buckets.set(key, bucket);
    return true;
  }
}

function createApp(options = {}) {
  const dbPath = options.dbPath || process.env.DB_PATH || path.join(__dirname, '..', 'data', 'demo.db');
  const callbackSecret = options.callbackSecret || process.env.CALLBACK_SECRET || 'demo-only-change-me';
  const trustProxy = options.trustProxy ?? (process.env.TRUST_PROXY === '1');
  const db = openDb(dbPath);
  const adapters = createAdapters(options.env || process.env);
  const limiters = {
    auth: new TokenBucket(30, 0.5),
    write: new TokenBucket(90, 1.5),
    callback: new TokenBucket(90, 1.5),
  };
  // Cache đọc ngắn hạn cho packs/transparency, xoá khi có mutation liên quan.
  let readCache = { at: 0, packs: null, transparency: null };
  const bustCache = () => { readCache = { at: 0, packs: null, transparency: null }; };

  const clientIp = (req) => {
    if (trustProxy && req.headers['x-forwarded-for']) {
      return String(req.headers['x-forwarded-for']).split(',')[0].trim();
    }
    return req.socket.remoteAddress || 'unknown';
  };
  const isHttps = (req) => req.socket.encrypted ||
    (trustProxy && req.headers['x-forwarded-proto'] === 'https') || process.env.COOKIE_SECURE === '1';

  function sendJson(res, status, body, extraHeaders = {}) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    });
    res.end(JSON.stringify(body));
  }
  const fail = (res, status, code, message, extra = {}) =>
    sendJson(res, status, { ok: false, code, message, ...extra });

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = []; let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > 64 * 1024) { reject(Object.assign(new Error('Body quá lớn.'), { status: 413 })); req.destroy(); return; }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }
  async function readJson(req) {
    const raw = await readBody(req);
    if (!raw) return {};
    try { return JSON.parse(raw); } catch { throw Object.assign(new Error('JSON không hợp lệ.'), { status: 400 }); }
  }
  const cookiesOf = (req) => Object.fromEntries(
    String(req.headers.cookie || '').split(';').map((s) => s.trim()).filter(Boolean)
      .map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; })
  );

  function sessionUser(req) {
    const token = cookiesOf(req).session;
    if (!token) return null;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    return db.prepare(
      `SELECT u.id, u.username, u.display_name AS displayName, u.role, u.status,
              u.xu_balance AS xuBalance, u.version, u.referral_code AS referralCode, u.email, u.email_verified AS emailVerified
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    ).get(tokenHash, Date.now()) || null;
  }
  function startSession(req, userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const csrf = crypto.randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, ip, user_agent) VALUES (?,?,?,?,?)')
      .run(crypto.createHash('sha256').update(token).digest('hex'), userId,
        Date.now() + SESSION_TTL_MS, clientIp(req), String(req.headers['user-agent'] || '').slice(0, 200));
    db.prepare('UPDATE users SET last_ip = ? WHERE id = ?').run(clientIp(req), userId);
    const secure = isHttps(req) ? '; Secure' : '';
    return [
      `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`,
      // CSRF double-submit: cookie đọc được bởi JS của chính trang, header phải khớp.
      `csrf=${csrf}; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`,
    ];
  }
  /** CSRF cho mọi mutation có session cookie (callback provider dùng HMAC nên miễn). */
  function csrfOk(req) {
    const cookie = cookiesOf(req).csrf;
    const header = req.headers['x-csrf-token'];
    return Boolean(cookie && header && cookie.length === String(header).length &&
      crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(String(header))));
  }
  function requireUser(req, res, { mutation = false } = {}) {
    const user = sessionUser(req);
    if (!user) { fail(res, 401, 'UNAUTHORIZED', 'Bạn cần đăng nhập trước.'); return null; }
    if (user.status === 'banned') { fail(res, 403, 'BANNED', 'Tài khoản demo đang bị khoá. Hãy gửi khiếu nại nếu bạn cho rằng có nhầm lẫn.'); return null; }
    if (mutation && !csrfOk(req)) { fail(res, 403, 'CSRF', 'Thiếu hoặc sai CSRF token. Hãy tải lại trang rồi thử lại.'); return null; }
    return user;
  }
  function requireRole(req, res, minRole, opts) {
    const user = requireUser(req, res, opts);
    if (!user) return null;
    if (ROLE_RANK[user.role] < ROLE_RANK[minRole]) {
      fail(res, 403, 'FORBIDDEN', `Khu vực này cần quyền ${minRole} trở lên (RBAC demo).`);
      return null;
    }
    return user;
  }
  const rateLimited = (req, res, group) => {
    if (limiters[group].take(`${group}:${clientIp(req)}`)) return false;
    fail(res, 429, 'RATE_LIMITED', 'Bạn thao tác quá nhanh (rate limit demo). Hãy chờ một lúc rồi thử lại.');
    return true;
  };

  function packsWithStock() {
    if (readCache.packs && Date.now() - readCache.at < 5000) return readCache.packs;
    const packs = db.prepare(
      `SELECT p.id, p.slug, p.name, p.description, p.price_xu AS priceXu, p.active,
              SUM(CASE WHEN i.status = 'available' THEN 1 ELSE 0 END) AS stockAvailable,
              COUNT(i.id) AS stockTotal
       FROM packs p LEFT JOIN inventory i ON i.pack_id = p.id
       GROUP BY p.id ORDER BY p.price_xu ASC`
    ).all().map((p) => ({ ...p, active: Boolean(p.active), stockAvailable: p.stockAvailable || 0 }));
    readCache = { ...readCache, at: Date.now(), packs };
    return packs;
  }
  function streakOf(userId) {
    const rows = db.prepare('SELECT checkin_date FROM checkins WHERE user_id = ? ORDER BY checkin_date DESC LIMIT 60')
      .all(userId).map((r) => r.checkin_date);
    let streak = 0;
    let offset = rows.includes(todayVN()) ? 0 : -1;
    while (rows.includes(todayVN(offset))) { streak += 1; offset -= 1; }
    return streak;
  }
  function recordAnomaly(userId, kind, detail) {
    db.prepare('INSERT INTO anomaly_events (user_id, kind, detail) VALUES (?,?,?)').run(userId, kind, detail);
    const recent = db.prepare(
      "SELECT COUNT(*) AS c FROM anomaly_events WHERE user_id = ? AND status = 'open' AND created_at > datetime('now','-1 day')"
    ).get(userId).c;
    if (recent >= 3) {
      db.prepare("UPDATE users SET status = 'held' WHERE id = ? AND status = 'active'").run(userId);
      notify(db, userId, 'Tài khoản demo bị tạm giữ để rà soát',
        'Hệ thống ghi nhận nhiều dấu hiệu bất thường. Bạn vẫn xem được lịch sử và gửi khiếu nại; mở gói tạm dừng tới khi admin duyệt.');
    }
    return recent;
  }

  /**
   * Callback provider (mock): HMAC trên raw body + timestamp chống replay cũ
   * + provider_event_id idempotency + state machine phiên + trần Xu/ngày.
   * Client event không bao giờ tự cộng Xu: chỉ đường này cộng thưởng nhiệm vụ.
   */
  function processCallback(rawBody, signature, ip = null) {
    const expected = signCallback(callbackSecret, rawBody);
    const given = String(signature || '');
    if (!(given.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected)))) {
      return { status: 401, body: { ok: false, code: 'BAD_SIGNATURE', message: 'Chữ ký callback không hợp lệ.' } };
    }
    let payload;
    try { payload = JSON.parse(rawBody); } catch {
      return { status: 400, body: { ok: false, code: 'BAD_JSON', message: 'Callback không phải JSON hợp lệ.' } };
    }
    const { sessionId, providerEventId, status, timestamp, nonce } = payload || {};
    if (!sessionId || !providerEventId || status !== 'completed' || !timestamp) {
      return { status: 400, body: { ok: false, code: 'BAD_CALLBACK', message: 'Callback thiếu sessionId/providerEventId/timestamp hoặc status chưa completed.' } };
    }
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > CALLBACK_TOLERANCE_SEC) {
      return { status: 401, body: { ok: false, code: 'STALE_CALLBACK', message: 'Callback quá cũ hoặc lệch giờ (chống replay).' } };
    }
    if (!flagOn(db, 'flag_provider_enabled')) {
      return { status: 503, body: { ok: false, code: 'PROVIDER_DISABLED', message: 'Provider đang bị tắt bằng kill switch demo.' } };
    }
    try {
      const result = withTx(db, () => {
        const seen = db.prepare('SELECT provider_event_id FROM processed_callbacks WHERE provider_event_id = ?').get(providerEventId);
        if (seen) return { duplicate: true };
        const session = db.prepare('SELECT * FROM task_sessions WHERE id = ?').get(sessionId);
        if (!session) throw Object.assign(new Error('Không tìm thấy phiên nhiệm vụ.'), { status: 404, code: 'SESSION_NOT_FOUND' });
        if (nonce && nonce !== session.nonce) {
          throw Object.assign(new Error('Nonce phiên nhiệm vụ không khớp.'), { status: 401, code: 'BAD_NONCE' });
        }
        if (session.status === 'completed') return { duplicate: true, alreadyCompleted: true };
        if (session.status !== 'pending') return { duplicate: true, sessionStatus: session.status };
        if (session.expires_at < Date.now()) {
          db.prepare("UPDATE task_sessions SET status = 'expired' WHERE id = ?").run(sessionId);
          return { duplicate: false, expired: true, rewardXu: 0 };
        }
        const task = db.prepare('SELECT min_seconds FROM tasks WHERE id = ?').get(session.task_id);
        const elapsedSec = (Date.now() - Date.parse(`${session.created_at.replace(' ', 'T')}Z`)) / 1000;
        if (task && elapsedSec < task.min_seconds) {
          // Ghi anomaly và commit (không throw trong transaction để tránh rollback mất dấu vết).
          recordAnomaly(session.user_id, 'too_fast_callback', `Hoàn thành sau ${elapsedSec.toFixed(1)}s, tối thiểu ${task.min_seconds}s`);
          return { tooFast: true, minSeconds: task.min_seconds, retryAfterSec: Math.ceil(task.min_seconds - elapsedSec) };
        }
        db.prepare('INSERT INTO processed_callbacks (provider_event_id, session_id) VALUES (?,?)').run(providerEventId, sessionId);
        const earnedToday = db.prepare(
          `SELECT COALESCE(SUM(reward_xu),0) AS s FROM task_sessions
           WHERE user_id = ? AND status = 'completed' AND date(completed_at) = date('now')`
        ).get(session.user_id).s;
        if (earnedToday + session.reward_xu > getSettingInt(db, 'daily_task_xu_cap')) {
          db.prepare("UPDATE task_sessions SET status = 'failed', fail_reason = 'daily_cap' WHERE id = ?").run(sessionId);
          return { duplicate: false, capped: true, rewardXu: 0 };
        }
        db.prepare("UPDATE task_sessions SET status = 'completed', completed_at = datetime('now') WHERE id = ?").run(sessionId);
        const { balanceAfter } = applyLedger(db, {
          userId: session.user_id, delta: session.reward_xu,
          reason: 'Thưởng nhiệm vụ (mock callback)', refType: 'task_session', refId: sessionId,
          idempotencyKey: `callback:${providerEventId}`,
        });
        notify(db, session.user_id, 'Nhận Xu nhiệm vụ demo', `+${session.reward_xu} Xu từ nhiệm vụ mock. Số dư: ${balanceAfter} Xu demo.`);
        // Hoa hồng giới thiệu mô phỏng 10%: ghi held, chưa cộng ngay; chống tự mời bằng referral_ip_ok.
        const earner = db.prepare('SELECT referred_by, referral_ip_ok FROM users WHERE id = ?').get(session.user_id);
        if (earner && earner.referred_by && earner.referral_ip_ok) {
          const amount = Math.floor(session.reward_xu * getSettingInt(db, 'referral_rate_percent') / 100);
          if (amount > 0) {
            db.prepare('INSERT OR IGNORE INTO referral_earnings (referrer_id, referee_id, source_session, amount_xu) VALUES (?,?,?,?)')
              .run(earner.referred_by, session.user_id, sessionId, amount);
            notify(db, earner.referred_by, 'Hoa hồng giới thiệu demo đang hold',
              `${amount} Xu demo mô phỏng (10% nhiệm vụ của người được mời) đang giữ ${getSettingInt(db, 'referral_hold_hours')} giờ để rà soát chống gian lận.`);
          }
        }
        audit(db, session.user_id, 'task_callback_completed', `session=${sessionId} reward=${session.reward_xu}`, ip);
        return { duplicate: false, rewardXu: session.reward_xu, balanceAfter };
      });
      bustCache();
      if (result.tooFast) {
        return { status: 425, body: { ok: false, code: 'TOO_FAST', retryAfterSec: result.retryAfterSec,
          message: `Hoàn thành quá nhanh: cần tối thiểu ${result.minSeconds} giây cho nhiệm vụ này (chống gian lận demo).` } };
      }
      return { status: 200, body: { ok: true, demo: true, ...result } };
    } catch (err) {
      return { status: err.status || 500, body: { ok: false, code: err.code || 'CALLBACK_ERROR', message: err.message, retryAfterSec: err.retryAfterSec } };
    }
  }

  function reconciliation() {
    const mismatchedUsers = db.prepare(
      `SELECT u.id, u.username, u.xu_balance AS balance,
              COALESCE((SELECT SUM(delta_xu) FROM ledger l WHERE l.user_id = u.id),0) AS ledgerSum
       FROM users u`
    ).all().filter((u) => u.balance !== u.ledgerSum);
    const stock = db.prepare(
      `SELECT (SELECT COUNT(*) FROM inventory WHERE status='sold') AS sold,
              (SELECT COUNT(*) FROM orders) AS orders,
              (SELECT COUNT(*) FROM inventory WHERE status='available') AS available`
    ).get();
    const orphanSold = db.prepare(
      `SELECT COUNT(*) AS c FROM inventory i WHERE i.status='sold'
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.inventory_id = i.id)`
    ).get().c;
    return {
      ok: mismatchedUsers.length === 0 && stock.sold === stock.orders && orphanSold === 0,
      mismatchedUsers, stock, orphanSold,
      checkedAt: new Date().toISOString(),
    };
  }

  // Mailer mock/outbox demo: không gửi email thật, không log token thô.
  // Token reset chỉ lưu hash trong password_resets; bản rõ chỉ nằm trong "hộp thư" mock local
  // (giống email thật nằm trong hộp thư người dùng) và chỉ xem được khi DEMO_OUTBOX bật.
  const demoOutboxOn = () => (options.demoOutbox ?? process.env.DEMO_OUTBOX) !== '0' &&
    (options.demoOutbox ?? process.env.DEMO_OUTBOX) !== false;
  function sendResetMail(user, ipAddr, actorId = null) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?,?)')
      .run(crypto.createHash('sha256').update(token).digest('hex'), user.id, Date.now() + 15 * 60 * 1000);
    const to = user.email && user.email_verified ? user.email : `hop-thu-demo-local:${user.username}`;
    db.prepare('INSERT INTO mail_outbox (to_label, subject, body, kind) VALUES (?,?,?,?)').run(
      to, '[Demo] Đặt lại mật khẩu XuRandom Demo',
      `Xin chào ${user.username},\n\nMã đặt lại mật khẩu demo (hết hạn 15 phút, dùng 1 lần): ${token}\n` +
      'Nếu bạn không yêu cầu, hãy bỏ qua email demo này. Không chia sẻ mã này cho bất kỳ ai.\n' +
      'Đây là email mock của prototype local, không phải email thật.',
      'password_reset');
    audit(db, actorId || user.id, 'password_reset_requested', `via=${actorId ? 'admin' : 'self'}`, ipAddr);
  }
  const forgotLimiter = new TokenBucket(5, 5 / 900); // 5 lần / 15 phút theo account+IP
  const LEVELS = [
    [2500, 'Kim Cương demo'], [1000, 'Bạch Kim demo'], [500, 'Vàng demo'],
    [200, 'Bạc demo'], [0, 'Đồng demo'],
  ];
  function levelOf(userId) {
    const earned = db.prepare(
      'SELECT COALESCE(SUM(delta_xu),0) AS s FROM ledger WHERE user_id = ? AND delta_xu > 0'
    ).get(userId).s;
    const [, name] = LEVELS.find(([min]) => earned >= min);
    return { name, totalEarnedXu: earned };
  }
  function releaseReferralEarning(earning, actorId, ipAddr) {
    return withTx(db, () => {
      const fresh = db.prepare('SELECT * FROM referral_earnings WHERE id = ?').get(earning.id);
      if (!fresh || fresh.status !== 'held') return false;
      db.prepare("UPDATE referral_earnings SET status = 'released', released_at = datetime('now') WHERE id = ?").run(fresh.id);
      applyLedger(db, {
        userId: fresh.referrer_id, delta: fresh.amount_xu,
        reason: 'Hoa hồng giới thiệu mô phỏng 10% (đã hết hold demo)',
        refType: 'referral_earning', refId: fresh.id, idempotencyKey: `referral-earning:${fresh.id}`,
      });
      notify(db, fresh.referrer_id, 'Hoa hồng giới thiệu demo đã mở hold', `+${fresh.amount_xu} Xu demo mô phỏng.`);
      audit(db, actorId, 'referral_earning_released', `earning=${fresh.id} amount=${fresh.amount_xu}`, ipAddr);
      return true;
    });
  }
  function releaseDueReferrals(userId, ipAddr) {
    const holdHours = getSettingInt(db, 'referral_hold_hours');
    const due = db.prepare(
      `SELECT * FROM referral_earnings WHERE referrer_id = ? AND status = 'held'
       AND created_at <= datetime('now', ?)`
    ).all(userId, `-${holdHours} hours`);
    due.forEach((e) => releaseReferralEarning(e, userId, ipAddr));
    return due.length;
  }

  async function route(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    const method = req.method;
    const ip = clientIp(req);
    const page = () => {
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 200);
      const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
      return { limit, offset };
    };

    // ---- API công khai ----
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, demo: true, providerMode: adapters.mode });
    }
    if (method === 'GET' && pathname === '/api/packs') {
      return sendJson(res, 200, { ok: true, demo: true, packs: packsWithStock(), packsEnabled: flagOn(db, 'flag_packs_enabled') });
    }
    if (method === 'GET' && pathname === '/api/tasks') {
      const tasks = db.prepare(
        `SELECT id, slug, name, description, kind, reward_xu AS rewardXu, min_seconds AS minSeconds,
                daily_limit_per_user AS dailyLimit, active FROM tasks ORDER BY id`
      ).all().map((t) => ({ ...t, active: Boolean(t.active) }));
      return sendJson(res, 200, {
        ok: true, demo: true, tasks,
        checkinRewardXu: getSettingInt(db, 'checkin_reward_xu'),
        tasksEnabled: flagOn(db, 'flag_tasks_enabled'),
      });
    }
    if (method === 'GET' && pathname === '/api/transparency') {
      const recentOrders = db.prepare(
        `SELECT o.id, o.price_xu AS priceXu, o.delivery_status AS deliveryStatus, o.created_at AS createdAt,
                p.name AS packName, u.username
         FROM orders o JOIN packs p ON p.id = o.pack_id JOIN users u ON u.id = o.user_id
         ORDER BY o.id DESC LIMIT 10`
      ).all().map((o) => ({ ...o, username: `${String(o.username).slice(0, 2)}*** (demo)` }));
      const totals = db.prepare(
        `SELECT (SELECT COUNT(*) FROM orders) AS totalOrders,
                (SELECT COUNT(*) FROM inventory WHERE status = 'available') AS stockAvailable,
                (SELECT COUNT(*) FROM ledger) AS ledgerEntries`
      ).get();
      return sendJson(res, 200, {
        ok: true, demo: true,
        note: 'Số liệu dưới đây là dữ liệu demo chạy local, không phải số liệu kinh doanh thật.',
        packs: packsWithStock(), totals, recentOrders,
      });
    }

    // ---- Auth ----
    if (method === 'POST' && pathname === '/api/auth/register') {
      if (rateLimited(req, res, 'auth')) return;
      const { username, password, referralCode } = await readJson(req);
      const name = String(username || '').trim();
      if (!/^[A-Za-z0-9_]{3,32}$/.test(name)) return fail(res, 400, 'BAD_USERNAME', 'Tên đăng nhập 3-32 ký tự, chỉ gồm chữ, số và dấu gạch dưới.');
      if (typeof password !== 'string' || password.length < 8) return fail(res, 400, 'WEAK_PASSWORD', 'Mật khẩu demo cần tối thiểu 8 ký tự.');
      try {
        const created = withTx(db, () => {
          let referrer = null;
          if (referralCode) {
            referrer = db.prepare('SELECT id, last_ip FROM users WHERE referral_code = ?').get(String(referralCode).trim());
            if (!referrer) throw Object.assign(new Error('Mã giới thiệu demo không tồn tại.'), { status: 400, code: 'BAD_REFERRAL' });
          }
          const info = db.prepare(
            'INSERT INTO users (username, display_name, password_hash, role, referral_code, referred_by, referral_ip_ok, last_ip) VALUES (?,?,?,?,?,?,?,?)'
          ).run(name, name, hashPassword(password), 'user',
            `REF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            referrer ? referrer.id : null,
            referrer && referrer.last_ip && referrer.last_ip !== ip ? 1 : 0, ip);
          const id = Number(info.lastInsertRowid);
          const welcome = getSettingInt(db, 'welcome_xu');
          const { balanceAfter } = applyLedger(db, {
            userId: id, delta: welcome, reason: 'Xu demo chào mừng khi đăng ký', idempotencyKey: `welcome:${id}`,
          });
          notify(db, id, 'Chào mừng đến bản demo', `Bạn nhận ${welcome} Xu demo. Mọi dữ liệu ở đây chỉ để mô phỏng local.`);
          audit(db, id, 'register', `username=${name}${referrer ? ` referredBy=${referrer.id}` : ''}`, ip);
          return { id, balanceAfter, referrerId: referrer ? referrer.id : null, referrerIp: referrer ? referrer.last_ip : null };
        });
        const cookies = startSession(req, created.id);
        return sendJson(res, 201, {
          ok: true, demo: true,
          user: { id: created.id, username: name, role: 'user', xuBalance: created.balanceAfter },
          note: created.referrerId
            ? 'Đã ghi nhận người giới thiệu. Thưởng giới thiệu chỉ cộng khi bạn điểm danh lần đầu và không trùng IP với người giới thiệu (chống tự mời demo).'
            : undefined,
        }, { 'Set-Cookie': cookies });
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) return fail(res, 409, 'USERNAME_TAKEN', 'Tên đăng nhập đã tồn tại trong bản demo.');
        if (err.status) return fail(res, err.status, err.code, err.message);
        throw err;
      }
    }
    if (method === 'POST' && pathname === '/api/auth/login') {
      if (rateLimited(req, res, 'auth')) return;
      const { username, password } = await readJson(req);
      const row = db.prepare('SELECT id, username, role, status, xu_balance AS xuBalance, password_hash FROM users WHERE username = ?')
        .get(String(username || '').trim());
      if (!row || typeof password !== 'string' || !verifyPassword(password, row.password_hash)) {
        audit(db, row ? row.id : null, 'login_failed', `username=${String(username || '').slice(0, 32)}`, ip);
        return fail(res, 401, 'BAD_CREDENTIALS', 'Sai tên đăng nhập hoặc mật khẩu demo.');
      }
      if (row.status === 'banned') return fail(res, 403, 'BANNED', 'Tài khoản demo đang bị khoá.');
      const cookies = startSession(req, row.id);
      audit(db, row.id, 'login', '', ip);
      const { password_hash, ...user } = row;
      return sendJson(res, 200, { ok: true, demo: true, user }, { 'Set-Cookie': cookies });
    }
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const token = cookiesOf(req).session;
      if (token && !csrfOk(req)) return fail(res, 403, 'CSRF', 'Thiếu hoặc sai CSRF token.');
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?')
        .run(crypto.createHash('sha256').update(token).digest('hex'));
      return sendJson(res, 200, { ok: true }, {
        'Set-Cookie': ['session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0', 'csrf=; SameSite=Lax; Path=/; Max-Age=0'],
      });
    }
    // Quên mật khẩu: phản hồi chung chung, không lộ tài khoản/email có tồn tại hay không.
    // Chỉ gửi khi email đã xác minh (nếu tài khoản có email); chưa có email thì vào hộp thư mock local.
    if (method === 'POST' && pathname === '/api/auth/forgot') {
      const { identifier } = await readJson(req);
      const idf = String(identifier || '').trim().slice(0, 120);
      if (!forgotLimiter.take(`forgot:${idf.toLowerCase()}:${ip}`) || !limiters.auth.take(`auth:${ip}`)) {
        return fail(res, 429, 'RATE_LIMITED', 'Bạn yêu cầu đặt lại mật khẩu quá nhiều lần. Hãy chờ rồi thử lại.');
      }
      const row = db.prepare('SELECT id, username, email, email_verified FROM users WHERE username = ? OR email = ?').get(idf, idf);
      if (row && (!row.email || row.email_verified)) sendResetMail(row, ip);
      return sendJson(res, 200, {
        ok: true, demo: true,
        message: 'Nếu tài khoản tồn tại và email đã xác minh, hướng dẫn đặt lại mật khẩu sẽ được gửi tới hộp thư (bản demo: hộp thư mock local).',
      });
    }
    if (method === 'POST' && pathname === '/api/auth/reset') {
      if (rateLimited(req, res, 'auth')) return;
      const { token, newPassword } = await readJson(req);
      if (typeof newPassword !== 'string' || newPassword.length < 8) return fail(res, 400, 'WEAK_PASSWORD', 'Mật khẩu mới cần tối thiểu 8 ký tự.');
      const row = db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0 AND expires_at > ?')
        .get(crypto.createHash('sha256').update(String(token || '')).digest('hex'), Date.now());
      if (!row) return fail(res, 400, 'BAD_RESET_TOKEN', 'Mã đặt lại không hợp lệ, đã dùng hoặc đã hết hạn.');
      withTx(db, () => {
        db.prepare('UPDATE password_resets SET used = 1 WHERE token_hash = ?').run(row.token_hash);
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.user_id);
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id); // thu hồi mọi session cũ
        notify(db, row.user_id, 'Mật khẩu đã được đặt lại', 'Mật khẩu demo của bạn vừa được đặt lại và mọi phiên đăng nhập cũ đã bị thu hồi. Nếu không phải bạn, hãy liên hệ hỗ trợ.');
        audit(db, row.user_id, 'password_reset_done', 'all sessions revoked', ip);
      });
      return sendJson(res, 200, { ok: true, demo: true, message: 'Đã đặt lại mật khẩu. Mọi phiên cũ đã bị thu hồi, hãy đăng nhập lại.' });
    }
    // Hộp thư mock local (chỉ prototype): xem email demo. Tắt bằng DEMO_OUTBOX=0.
    if (method === 'GET' && pathname === '/api/dev/outbox') {
      if (!demoOutboxOn()) return fail(res, 404, 'NOT_FOUND', 'Hộp thư mock demo đang tắt.');
      const items = db.prepare('SELECT id, to_label AS toLabel, subject, body, kind, created_at AS createdAt FROM mail_outbox ORDER BY id DESC LIMIT 20').all();
      return sendJson(res, 200, { ok: true, demo: true, note: 'Hộp thư mock local, không phải email thật. Tắt khi deploy thật (DEMO_OUTBOX=0).', items });
    }
    if (method === 'GET' && pathname === '/api/me') {
      const user = sessionUser(req);
      if (!user) return sendJson(res, 200, { ok: true, demo: true, user: null });
      releaseDueReferrals(user.id, ip);
      const freshUser = sessionUser(req) || user;
      const checked = db.prepare('SELECT 1 AS x FROM checkins WHERE user_id = ? AND checkin_date = ?').get(user.id, todayVN());
      const unread = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0').get(user.id).c;
      return sendJson(res, 200, {
        ok: true, demo: true, user: freshUser, level: levelOf(user.id), checkinToday: Boolean(checked),
        checkinRewardXu: getSettingInt(db, 'checkin_reward_xu'),
        streak: streakOf(user.id), unreadNotifications: unread,
      });
    }

    // ---- Callback provider (mock, HMAC) ----
    if (method === 'POST' && pathname === '/api/callback/demo') {
      if (rateLimited(req, res, 'callback')) return;
      const raw = await readBody(req);
      const result = processCallback(raw, req.headers['x-signature'], ip);
      return sendJson(res, result.status, result.body);
    }

    // ---- Hồ sơ / bảo mật / thông báo / hỗ trợ ----
    if (method === 'PATCH' && pathname === '/api/profile') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const { displayName } = await readJson(req);
      const name = String(displayName || '').trim().slice(0, 60);
      if (!name) return fail(res, 400, 'BAD_NAME', 'Tên hiển thị không được trống.');
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, user.id);
      return sendJson(res, 200, { ok: true, demo: true, displayName: name });
    }
    if (method === 'POST' && pathname === '/api/profile/email') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const { email } = await readJson(req);
      const value = String(email || '').trim().toLowerCase().slice(0, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return fail(res, 400, 'BAD_EMAIL', 'Email demo không hợp lệ.');
      const code = String(crypto.randomInt(100000, 1000000));
      db.prepare('UPDATE users SET email = ?, email_verified = 0 WHERE id = ?').run(value, user.id);
      db.prepare('INSERT INTO mail_outbox (to_label, subject, body, kind) VALUES (?,?,?,?)').run(
        value, '[Demo] Xác minh email XuRandom Demo',
        `Mã xác minh email demo (mock, không gửi email thật): ${code}`, 'email_verify');
      // Lưu hash mã xác minh vào password_resets dùng chung cơ chế token 1 lần/hết hạn ngắn.
      db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?,?)')
        .run(crypto.createHash('sha256').update(`email-verify:${user.id}:${code}`).digest('hex'), user.id, Date.now() + 15 * 60 * 1000);
      audit(db, user.id, 'email_verify_requested', '', ip);
      return sendJson(res, 200, { ok: true, demo: true, message: 'Đã gửi mã xác minh tới hộp thư mock local (demo).' });
    }
    if (method === 'POST' && pathname === '/api/profile/email/verify') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const { code } = await readJson(req);
      const hash = crypto.createHash('sha256').update(`email-verify:${user.id}:${String(code || '').trim()}`).digest('hex');
      const row = db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND user_id = ? AND used = 0 AND expires_at > ?')
        .get(hash, user.id, Date.now());
      if (!row) return fail(res, 400, 'BAD_VERIFY_CODE', 'Mã xác minh email demo không hợp lệ hoặc đã hết hạn.');
      withTx(db, () => {
        db.prepare('UPDATE password_resets SET used = 1 WHERE token_hash = ?').run(hash);
        db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(user.id);
        audit(db, user.id, 'email_verified', '', ip);
      });
      return sendJson(res, 200, { ok: true, demo: true, emailVerified: true });
    }
    if (method === 'POST' && pathname === '/api/profile/change-password') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const { currentPassword, newPassword, revokeOthers } = await readJson(req);
      const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
      if (!verifyPassword(String(currentPassword || ''), row.password_hash)) {
        return fail(res, 401, 'BAD_CREDENTIALS', 'Mật khẩu hiện tại không đúng.');
      }
      if (typeof newPassword !== 'string' || newPassword.length < 8) return fail(res, 400, 'WEAK_PASSWORD', 'Mật khẩu mới cần tối thiểu 8 ký tự.');
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
      let revoked = 0;
      if (revokeOthers) {
        const currentHash = crypto.createHash('sha256').update(cookiesOf(req).session || '').digest('hex');
        revoked = Number(db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, currentHash).changes);
      }
      notify(db, user.id, 'Mật khẩu đã thay đổi', 'Mật khẩu demo của bạn vừa được thay đổi khi đang đăng nhập.');
      audit(db, user.id, 'change_password', `revokeOthers=${Boolean(revokeOthers)} revoked=${revoked}`, ip);
      return sendJson(res, 200, { ok: true, demo: true, revokedOtherSessions: revoked });
    }
    if (method === 'GET' && pathname === '/api/profile/sessions') {
      const user = requireUser(req, res); if (!user) return;
      const currentHash = crypto.createHash('sha256').update(cookiesOf(req).session || '').digest('hex');
      const sessions = db.prepare(
        'SELECT token_hash, ip, user_agent AS userAgent, expires_at AS expiresAt, created_at AS createdAt FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC'
      ).all(user.id, Date.now()).map((s) => ({
        ip: s.ip, userAgent: s.userAgent, expiresAt: s.expiresAt, createdAt: s.createdAt,
        current: s.token_hash === currentHash,
      }));
      return sendJson(res, 200, { ok: true, demo: true, sessions });
    }
    if (method === 'POST' && pathname === '/api/profile/sessions/revoke-others') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const currentHash = crypto.createHash('sha256').update(cookiesOf(req).session || '').digest('hex');
      const info = db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(user.id, currentHash);
      audit(db, user.id, 'revoke_other_sessions', `revoked=${info.changes}`, ip);
      return sendJson(res, 200, { ok: true, demo: true, revoked: Number(info.changes) });
    }
    if (method === 'GET' && pathname === '/api/notifications') {
      const user = requireUser(req, res); if (!user) return;
      const { limit, offset } = page();
      const items = db.prepare(
        'SELECT id, title, body, is_read AS isRead, created_at AS createdAt FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?'
      ).all(user.id, limit, offset).map((n) => ({ ...n, isRead: Boolean(n.isRead) }));
      return sendJson(res, 200, { ok: true, demo: true, notifications: items });
    }
    if (method === 'POST' && pathname === '/api/notifications/read-all') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
      return sendJson(res, 200, { ok: true, demo: true });
    }
    if (method === 'POST' && pathname === '/api/support/tickets') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const { kind, subject, message } = await readJson(req);
      const subj = String(subject || '').trim().slice(0, 120);
      const msg = String(message || '').trim().slice(0, 2000);
      if (!subj || !msg) return fail(res, 400, 'BAD_TICKET', 'Hãy nhập tiêu đề và nội dung hỗ trợ/khiếu nại.');
      const info = db.prepare('INSERT INTO support_tickets (user_id, kind, subject, message) VALUES (?,?,?,?)')
        .run(user.id, kind === 'appeal' ? 'appeal' : 'support', subj, msg);
      audit(db, user.id, 'support_ticket_created', `ticket=${info.lastInsertRowid} kind=${kind === 'appeal' ? 'appeal' : 'support'}`, ip);
      return sendJson(res, 201, { ok: true, demo: true, ticketId: Number(info.lastInsertRowid) });
    }
    if (method === 'GET' && pathname === '/api/support/tickets') {
      const user = requireUser(req, res); if (!user) return;
      const tickets = db.prepare(
        'SELECT id, kind, subject, message, status, created_at AS createdAt FROM support_tickets WHERE user_id = ? ORDER BY id DESC LIMIT 50'
      ).all(user.id);
      return sendJson(res, 200, { ok: true, demo: true, tickets });
    }

    // ---- Điểm danh + thưởng giới thiệu chống tự mời ----
    if (method === 'POST' && pathname === '/api/checkin') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      if (rateLimited(req, res, 'write')) return;
      if (!flagOn(db, 'flag_checkin_enabled')) return fail(res, 503, 'CHECKIN_DISABLED', 'Điểm danh đang bị tắt bằng kill switch demo.');
      try {
        const result = withTx(db, () => {
          db.prepare('INSERT INTO checkins (user_id, checkin_date) VALUES (?,?)').run(user.id, todayVN());
          const reward = getSettingInt(db, 'checkin_reward_xu');
          const applied = applyLedger(db, {
            userId: user.id, delta: reward, reason: 'Điểm danh hằng ngày (demo)',
            refType: 'checkin', refId: todayVN(), idempotencyKey: `checkin:${user.id}:${todayVN()}`,
          });
          // Thưởng giới thiệu: chỉ lần điểm danh đầu, khác IP với người giới thiệu.
          const me = db.prepare('SELECT referred_by, referral_rewarded, last_ip FROM users WHERE id = ?').get(user.id);
          let referralBonus = 0;
          if (me.referred_by && !me.referral_rewarded) {
            const referrer = db.prepare('SELECT last_ip FROM users WHERE id = ?').get(me.referred_by);
            db.prepare('UPDATE users SET referral_rewarded = 1 WHERE id = ?').run(user.id);
            if (referrer && referrer.last_ip && me.last_ip && referrer.last_ip !== me.last_ip) {
              referralBonus = getSettingInt(db, 'referral_bonus_xu');
              applyLedger(db, {
                userId: me.referred_by, delta: referralBonus, reason: 'Thưởng giới thiệu demo (người được mời điểm danh lần đầu)',
                refType: 'referral', refId: user.id, idempotencyKey: `referral:${user.id}`,
              });
              notify(db, me.referred_by, 'Thưởng giới thiệu demo', `+${referralBonus} Xu demo từ người bạn giới thiệu.`);
            } else {
              recordAnomaly(user.id, 'referral_same_ip', 'Không cộng thưởng giới thiệu vì trùng IP với người giới thiệu (chống tự mời).');
            }
          }
          return { ...applied, reward, referralBonus };
        });
        bustCache();
        return sendJson(res, 200, {
          ok: true, demo: true, rewardXu: result.reward, balanceAfter: result.balanceAfter,
          streak: streakOf(user.id),
        });
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) return fail(res, 409, 'ALREADY_CHECKED_IN', 'Hôm nay bạn đã điểm danh rồi (demo). Mai quay lại nhé.');
        throw err;
      }
    }

    // ---- Nhiệm vụ mock ----
    const taskSessionMatch = pathname.match(/^\/api\/tasks\/(\d+)\/sessions$/);
    if (method === 'POST' && taskSessionMatch) {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      if (rateLimited(req, res, 'write')) return;
      if (!flagOn(db, 'flag_tasks_enabled') || !flagOn(db, 'flag_provider_enabled')) {
        return fail(res, 503, 'TASKS_DISABLED', 'Nhiệm vụ/provider đang bị tắt bằng kill switch demo.');
      }
      const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND active = 1').get(Number(taskSessionMatch[1]));
      if (!task) return fail(res, 404, 'TASK_NOT_FOUND', 'Nhiệm vụ demo không tồn tại hoặc đang tắt.');
      const doneToday = db.prepare(
        `SELECT COUNT(*) AS c FROM task_sessions WHERE user_id = ? AND task_id = ?
         AND status = 'completed' AND date(completed_at) = date('now')`
      ).get(user.id, task.id).c;
      if (doneToday >= task.daily_limit_per_user) {
        return fail(res, 429, 'DAILY_TASK_LIMIT', `Bạn đã đạt giới hạn ${task.daily_limit_per_user} lần/ngày cho nhiệm vụ demo này.`);
      }
      const ipSessions = db.prepare(
        `SELECT COUNT(*) AS c FROM task_sessions WHERE ip = ? AND created_at > datetime('now','-1 hour')`
      ).get(ip).c;
      if (ipSessions >= 60) return fail(res, 429, 'IP_VELOCITY', 'IP này tạo quá nhiều phiên nhiệm vụ trong 1 giờ (chống gian lận demo).');
      const sessionId = crypto.randomUUID();
      const nonce = crypto.randomBytes(16).toString('hex');
      let link;
      try {
        if (task.kind === 'shortlink') link = await adapters.shortlink.createLink({ sessionId, destinationUrl: 'https://example.invalid/dich-demo' });
        else if (task.kind === 'rewarded_ads') link = await adapters.rewardedAds.createSession({ sessionId, userId: user.id });
        else {
          const verified = await adapters.captcha.verify('mock-captcha-ok');
          link = { url: null, providerRef: `mock-captcha-${sessionId}`, note: verified.ok ? 'CAPTCHA mock đã sẵn sàng.' : 'CAPTCHA mock chưa sẵn sàng.' };
        }
      } catch (err) {
        return fail(res, 502, err.code || 'PROVIDER_ERROR', 'Provider mock đang lỗi/timeout, chưa tạo phiên và không cộng Xu. Hãy thử lại sau.');
      }
      const expiresAt = Date.now() + TASK_SESSION_TTL_MS;
      db.prepare('INSERT INTO task_sessions (id, user_id, task_id, reward_xu, nonce, provider_ref, ip, expires_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(sessionId, user.id, task.id, task.reward_xu, nonce, link.providerRef, ip, expiresAt);
      return sendJson(res, 201, {
        ok: true, demo: true, sessionId, rewardXu: task.reward_xu, minSeconds: task.min_seconds,
        expiresAt, mockUrl: link.url, note: link.note,
        instructions: 'Phiên mock: chờ đủ thời gian tối thiểu rồi bấm hoàn thành demo. Server mô phỏng callback provider có HMAC; client tự báo hoàn thành không cộng Xu.',
        adblockGuidance: 'Nếu quảng cáo/nhiệm vụ không tải do adblock, phiên sẽ không có callback và không được cộng Xu. Nếu nhà cung cấp cho phép, hãy tắt adblock riêng cho trang nhiệm vụ rồi tạo phiên mới. Hệ thống không né adblock trái chính sách provider.',
      });
    }

    const mockCompleteMatch = pathname.match(/^\/api\/tasks\/sessions\/([A-Za-z0-9-]+)\/mock-complete$/);
    if (method === 'POST' && mockCompleteMatch) {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const session = db.prepare('SELECT * FROM task_sessions WHERE id = ?').get(mockCompleteMatch[1]);
      if (!session || session.user_id !== user.id) return fail(res, 404, 'SESSION_NOT_FOUND', 'Không tìm thấy phiên nhiệm vụ của bạn.');
      const payload = JSON.stringify({
        sessionId: session.id, providerEventId: `mock-event-${session.id}`,
        status: 'completed', timestamp: Math.floor(Date.now() / 1000), nonce: session.nonce,
      });
      const result = processCallback(payload, signCallback(callbackSecret, payload), ip);
      return sendJson(res, result.status, result.body);
    }

    // Adblock / không tải được: đóng phiên, KHÔNG cộng Xu, hướng dẫn hợp lệ.
    const noCallbackMatch = pathname.match(/^\/api\/tasks\/sessions\/([A-Za-z0-9-]+)\/no-callback-report$/);
    if (method === 'POST' && noCallbackMatch) {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const session = db.prepare('SELECT * FROM task_sessions WHERE id = ?').get(noCallbackMatch[1]);
      if (!session || session.user_id !== user.id) return fail(res, 404, 'SESSION_NOT_FOUND', 'Không tìm thấy phiên nhiệm vụ của bạn.');
      if (session.status === 'pending') {
        db.prepare("UPDATE task_sessions SET status = 'failed', fail_reason = 'adblock_or_no_callback' WHERE id = ?").run(session.id);
      }
      audit(db, user.id, 'task_no_callback_report', `session=${session.id}`, ip);
      return sendJson(res, 200, {
        ok: true, demo: true, credited: false,
        message: 'Đã đóng phiên nhiệm vụ. Không có callback từ provider nên không cộng Xu.',
        guidance: 'Nếu bạn dùng adblock và nhà cung cấp cho phép, hãy tắt adblock riêng cho trang nhiệm vụ rồi tạo phiên mới. Đừng dùng cách né adblock trái chính sách của provider.',
      });
    }

    // ---- Mở gói random: atomic claim + weighted + idempotency + double-spend guard ----
    const openPackMatch = pathname.match(/^\/api\/packs\/(\d+)\/open$/);
    if (method === 'POST' && openPackMatch) {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      if (rateLimited(req, res, 'write')) return;
      if (!flagOn(db, 'flag_packs_enabled')) return fail(res, 503, 'PACKS_DISABLED', 'Mở gói đang bị tắt bằng kill switch demo.');
      if (user.status === 'held') {
        return fail(res, 403, 'ACCOUNT_HELD', 'Tài khoản demo đang tạm giữ để rà soát bất thường. Bạn có thể gửi khiếu nại ở mục Hỗ trợ.');
      }
      const packId = Number(openPackMatch[1]);
      const idempotencyKey = String(req.headers['idempotency-key'] || '').slice(0, 128) || null;
      try {
        const order = withTx(db, () => {
          if (idempotencyKey) {
            const existing = db.prepare(
              `SELECT o.id AS orderId, o.code_snapshot AS code, o.price_xu AS priceXu,
                      o.delivery_status AS deliveryStatus, p.name AS packName, u.xu_balance AS balanceAfter
               FROM orders o JOIN packs p ON p.id = o.pack_id JOIN users u ON u.id = o.user_id
               WHERE o.idempotency_key = ? AND o.user_id = ?`
            ).get(idempotencyKey, user.id);
            if (existing) return { ...existing, duplicate: true };
          }
          const pack = db.prepare('SELECT * FROM packs WHERE id = ? AND active = 1').get(packId);
          if (!pack) throw Object.assign(new Error('Gói demo không tồn tại hoặc đang tắt.'), { status: 404, code: 'PACK_NOT_FOUND' });
          const fresh = db.prepare('SELECT xu_balance FROM users WHERE id = ?').get(user.id);
          if (fresh.xu_balance < pack.price_xu) {
            throw Object.assign(new Error(`Không đủ Xu: cần ${pack.price_xu} Xu, bạn có ${fresh.xu_balance} Xu (demo).`),
              { status: 402, code: 'INSUFFICIENT_XU' });
          }
          const available = db.prepare(
            "SELECT id, code, rarity, weight FROM inventory WHERE pack_id = ? AND status = 'available'"
          ).all(packId);
          if (available.length === 0) {
            throw Object.assign(new Error('Gói demo này đã hết kho. Admin demo có thể nạp thêm mã demo.'),
              { status: 409, code: 'OUT_OF_STOCK' });
          }
          const picked = pickWeighted(available);
          const info = db.prepare(
            'INSERT INTO orders (user_id, pack_id, inventory_id, code_snapshot, price_xu, idempotency_key) VALUES (?,?,?,?,?,?)'
          ).run(user.id, packId, picked.id, picked.code, pack.price_xu, idempotencyKey);
          const orderId = Number(info.lastInsertRowid);
          const upd = db.prepare("UPDATE inventory SET status = 'sold', sold_order_id = ? WHERE id = ? AND status = 'available'")
            .run(orderId, picked.id);
          if (upd.changes !== 1) throw Object.assign(new Error('Mã demo vừa được mở bởi giao dịch khác, hãy thử lại.'), { status: 409, code: 'INVENTORY_RACE' });
          const { balanceAfter } = applyLedger(db, {
            userId: user.id, delta: -pack.price_xu, reason: `Mở ${pack.name}`,
            refType: 'order', refId: orderId, idempotencyKey: `order:${orderId}`,
          });
          notify(db, user.id, 'Đã mở gói demo', `${pack.name}: mã demo ${picked.code}. Trạng thái bàn giao mô phỏng.`);
          audit(db, user.id, 'pack_opened', `pack=${packId} order=${orderId}`, ip);
          return {
            orderId, packName: pack.name, code: picked.code, rarity: picked.rarity,
            priceXu: pack.price_xu, balanceAfter, deliveryStatus: 'delivered_simulated', duplicate: false,
          };
        });
        bustCache();
        return sendJson(res, 200, {
          ok: true, demo: true, order,
          note: 'Mã thưởng demo/placeholder, không phải tài khoản game thật. Trạng thái bàn giao chỉ là mô phỏng.',
        });
      } catch (err) {
        if (err.status) return fail(res, err.status, err.code, err.message);
        throw err;
      }
    }

    if (method === 'GET' && pathname === '/api/history') {
      const user = requireUser(req, res); if (!user) return;
      const { limit, offset } = page();
      const ledger = db.prepare(
        `SELECT id, delta_xu AS deltaXu, balance_after AS balanceAfter, reason, from_account AS fromAccount,
                to_account AS toAccount, created_at AS createdAt
         FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`
      ).all(user.id, limit, offset);
      const orders = db.prepare(
        `SELECT o.id, o.code_snapshot AS code, o.price_xu AS priceXu, o.delivery_status AS deliveryStatus,
                o.created_at AS createdAt, p.name AS packName, i.rarity
         FROM orders o JOIN packs p ON p.id = o.pack_id JOIN inventory i ON i.id = o.inventory_id
         WHERE o.user_id = ? ORDER BY o.id DESC LIMIT ? OFFSET ?`
      ).all(user.id, limit, offset);
      return sendJson(res, 200, { ok: true, demo: true, ledger, orders, limit, offset });
    }

    // ---- Bảng xếp hạng tuần (dữ liệu demo thật của hệ thống) ----
    if (method === 'GET' && pathname === '/api/leaderboard') {
      const rows = db.prepare(
        `SELECT u.username, u.display_name AS displayName,
                COALESCE((SELECT SUM(delta_xu) FROM ledger l WHERE l.user_id = u.id AND delta_xu > 0
                          AND l.created_at >= datetime('now','-7 days')),0) AS earnedThisWeek,
                (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id
                 AND o.created_at >= datetime('now','-7 days')) AS packsOpened
         FROM users u ORDER BY earnedThisWeek DESC, packsOpened DESC LIMIT 20`
      ).all().map((r, i) => ({ rank: i + 1, ...r, level: levelOf(db.prepare('SELECT id FROM users WHERE username = ?').get(r.username).id).name }));
      return sendJson(res, 200, {
        ok: true, demo: true, period: '7 ngày gần nhất (demo)',
        note: 'BXH tính từ ledger demo thật của prototype, không phải số liệu người chơi thật.',
        leaderboard: rows,
      });
    }

    // ---- Sự kiện / lì xì demo cố định: không đặt cược, không hứa thưởng thật ----
    const eventKey = () => `event-${todayVN().slice(0, 7)}`; // theo tháng demo
    if (method === 'GET' && pathname === '/api/event') {
      const user = sessionUser(req);
      const claimed = user
        ? Boolean(db.prepare('SELECT 1 AS x FROM event_claims WHERE user_id = ? AND event_key = ?').get(user.id, eventKey()))
        : false;
      return sendJson(res, 200, {
        ok: true, demo: true, enabled: flagOn(db, 'flag_event_enabled'),
        eventKey: eventKey(), rewardXu: getSettingInt(db, 'event_reward_xu'), claimed,
        note: 'Sự kiện demo nhận Xu cố định, không đặt cược, không quay thưởng, Xu không có giá trị thật.',
      });
    }
    if (method === 'POST' && pathname === '/api/event/claim') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      if (!flagOn(db, 'flag_event_enabled')) return fail(res, 503, 'EVENT_DISABLED', 'Sự kiện demo đang tắt.');
      try {
        const result = withTx(db, () => {
          const reward = getSettingInt(db, 'event_reward_xu');
          db.prepare('INSERT INTO event_claims (user_id, event_key, reward_xu) VALUES (?,?,?)')
            .run(user.id, eventKey(), reward);
          return applyLedger(db, {
            userId: user.id, delta: reward, reason: 'Sự kiện demo nhận Xu cố định (không đặt cược)',
            refType: 'event', refId: eventKey(), idempotencyKey: `event:${user.id}:${eventKey()}`,
          });
        });
        return sendJson(res, 200, { ok: true, demo: true, rewardXu: getSettingInt(db, 'event_reward_xu'), balanceAfter: result.balanceAfter });
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) return fail(res, 409, 'ALREADY_CLAIMED', 'Bạn đã nhận sự kiện demo kỳ này rồi.');
        throw err;
      }
    }

    // ---- Chat cộng đồng demo + moderation cơ bản ----
    if (method === 'GET' && pathname === '/api/chat/messages') {
      const user = requireUser(req, res); if (!user) return;
      const { limit } = page();
      const messages = db.prepare(
        `SELECT m.id, m.body, m.created_at AS createdAt, u.id AS userId, u.username, u.display_name AS displayName
         FROM chat_messages m JOIN users u ON u.id = m.user_id
         WHERE m.status = 'visible'
           AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = ? AND b.blocked_id = m.user_id)
         ORDER BY m.id DESC LIMIT ?`
      ).all(user.id, Math.min(limit, 100)).reverse()
        .map((m) => ({ ...m, level: levelOf(m.userId).name, mine: m.userId === user.id }));
      return sendJson(res, 200, { ok: true, demo: true, messages, chatEnabled: flagOn(db, 'flag_chat_enabled') });
    }
    if (method === 'POST' && pathname === '/api/chat/messages') {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      if (!flagOn(db, 'flag_chat_enabled')) return fail(res, 503, 'CHAT_DISABLED', 'Chat demo đang tắt bằng kill switch.');
      if (user.status === 'held') return fail(res, 403, 'ACCOUNT_HELD', 'Tài khoản demo đang tạm giữ, chưa gửi được tin nhắn.');
      const recent = db.prepare(
        "SELECT COUNT(*) AS c FROM chat_messages WHERE user_id = ? AND created_at > datetime('now','-1 minute')"
      ).get(user.id).c;
      if (recent >= 5) return fail(res, 429, 'CHAT_RATE_LIMITED', 'Bạn gửi tin quá nhanh (tối đa 5 tin/phút trong demo).');
      const { body } = await readJson(req);
      const text = String(body || '').trim().slice(0, 280);
      if (!text) return fail(res, 400, 'EMPTY_MESSAGE', 'Tin nhắn demo không được trống.');
      const allowLinks = getSetting(db, 'chat_allow_links') === '1';
      if (!allowLinks && /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|top|xyz|io|vn)\b)/i.test(text)) {
        audit(db, user.id, 'chat_link_blocked', '', ip);
        return fail(res, 400, 'CHAT_LINK_BLOCKED', 'Chat demo không cho gửi link để chống spam/lừa đảo.');
      }
      const banned = String(getSetting(db, 'chat_banned_words') || '').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
      const lower = text.toLowerCase();
      if (banned.some((w) => lower.includes(w))) {
        audit(db, user.id, 'chat_banned_word_blocked', '', ip);
        return fail(res, 400, 'CHAT_BANNED_WORD', 'Tin nhắn chứa nội dung bị cấm trong chat demo (cờ bạc/mua bán tài khoản…).');
      }
      const info = db.prepare('INSERT INTO chat_messages (user_id, body) VALUES (?,?)').run(user.id, text);
      return sendJson(res, 201, { ok: true, demo: true, messageId: Number(info.lastInsertRowid) });
    }
    const chatReportMatch = pathname.match(/^\/api\/chat\/messages\/(\d+)\/report$/);
    if (method === 'POST' && chatReportMatch) {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const message = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(Number(chatReportMatch[1]));
      if (!message) return fail(res, 404, 'MESSAGE_NOT_FOUND', 'Không tìm thấy tin nhắn demo.');
      const { reason } = await readJson(req);
      try {
        db.prepare('INSERT INTO chat_reports (message_id, reporter_id, reason) VALUES (?,?,?)')
          .run(message.id, user.id, String(reason || '').trim().slice(0, 200));
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) return fail(res, 409, 'ALREADY_REPORTED', 'Bạn đã báo cáo tin nhắn này rồi.');
        throw err;
      }
      audit(db, user.id, 'chat_report', `message=${message.id}`, ip);
      return sendJson(res, 201, { ok: true, demo: true, message: 'Đã gửi báo cáo cho đội điều phối demo.' });
    }
    if (method === 'POST' && (pathname === '/api/chat/block' || pathname === '/api/chat/unblock')) {
      const user = requireUser(req, res, { mutation: true }); if (!user) return;
      const { userId } = await readJson(req);
      const target = db.prepare('SELECT id FROM users WHERE id = ?').get(Number(userId));
      if (!target || target.id === user.id) return fail(res, 400, 'BAD_BLOCK_TARGET', 'Không chặn được người dùng này.');
      if (pathname.endsWith('/unblock')) {
        db.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').run(user.id, target.id);
      } else {
        db.prepare('INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?,?)').run(user.id, target.id);
      }
      audit(db, user.id, pathname.endsWith('/unblock') ? 'chat_unblock' : 'chat_block', `target=${target.id}`, ip);
      return sendJson(res, 200, { ok: true, demo: true });
    }
    const adminChatHideMatch = pathname.match(/^\/api\/admin\/chat\/messages\/(\d+)\/hide$/);
    if (method === 'POST' && adminChatHideMatch) {
      const mod = requireRole(req, res, 'moderator', { mutation: true }); if (!mod) return;
      const message = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(Number(adminChatHideMatch[1]));
      if (!message) return fail(res, 404, 'MESSAGE_NOT_FOUND', 'Không tìm thấy tin nhắn demo.');
      withTx(db, () => {
        db.prepare("UPDATE chat_messages SET status = 'hidden' WHERE id = ?").run(message.id);
        db.prepare("UPDATE chat_reports SET status = 'resolved' WHERE message_id = ?").run(message.id);
        audit(db, mod.id, 'admin_chat_hide', `message=${message.id} author=${message.user_id}`, ip);
      });
      return sendJson(res, 200, { ok: true, demo: true });
    }
    const adminReferralReleaseMatch = pathname.match(/^\/api\/admin\/referral-earnings\/(\d+)\/release$/);
    if (method === 'POST' && adminReferralReleaseMatch) {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const earning = db.prepare('SELECT * FROM referral_earnings WHERE id = ?').get(Number(adminReferralReleaseMatch[1]));
      if (!earning) return fail(res, 404, 'EARNING_NOT_FOUND', 'Không tìm thấy hoa hồng giới thiệu demo.');
      const released = releaseReferralEarning(earning, admin.id, ip);
      return sendJson(res, 200, { ok: true, demo: true, released });
    }

    // ---- Admin / RBAC ----
    if (method === 'GET' && pathname === '/api/admin/overview') {
      if (!requireRole(req, res, 'moderator')) return;
      const { limit, offset } = page();
      const search = String(url.searchParams.get('search') || '').trim();
      const kpi = db.prepare(
        `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COALESCE(SUM(delta_xu),0) FROM ledger WHERE delta_xu > 0) AS xuIssued,
                (SELECT COALESCE(-SUM(delta_xu),0) FROM ledger WHERE delta_xu < 0) AS xuSpent,
                (SELECT COUNT(*) FROM orders) AS orders,
                (SELECT COUNT(*) FROM inventory WHERE status='available') AS stockAvailable,
                (SELECT COUNT(*) FROM task_sessions WHERE status='completed') AS tasksCompleted,
                (SELECT COUNT(*) FROM anomaly_events WHERE status='open') AS anomaliesOpen,
                (SELECT COUNT(*) FROM support_tickets WHERE status='open') AS ticketsOpen`
      ).get();
      const users = db.prepare(
        `SELECT id, username, display_name AS displayName, role, status, xu_balance AS xuBalance, created_at AS createdAt
         FROM users WHERE (? = '' OR username LIKE '%' || ? || '%') ORDER BY id LIMIT ? OFFSET ?`
      ).all(search, search, limit, offset);
      const recentLedger = db.prepare(
        `SELECT l.id, l.delta_xu AS deltaXu, l.balance_after AS balanceAfter, l.reason, l.created_at AS createdAt, u.username
         FROM ledger l JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 30`
      ).all();
      const recentOrders = db.prepare(
        `SELECT o.id, o.code_snapshot AS code, o.price_xu AS priceXu, o.delivery_status AS deliveryStatus,
                o.created_at AS createdAt, p.name AS packName, u.username
         FROM orders o JOIN packs p ON p.id = o.pack_id JOIN users u ON u.id = o.user_id
         ORDER BY o.id DESC LIMIT 30`
      ).all();
      const tasks = db.prepare(
        `SELECT id, slug, name, kind, reward_xu AS rewardXu, min_seconds AS minSeconds,
                daily_limit_per_user AS dailyLimit, active FROM tasks ORDER BY id`
      ).all().map((t) => ({ ...t, active: Boolean(t.active) }));
      const anomalies = db.prepare(
        `SELECT a.id, a.kind, a.detail, a.status, a.created_at AS createdAt, u.username, u.id AS userId
         FROM anomaly_events a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 30`
      ).all();
      const tickets = db.prepare(
        `SELECT t.id, t.kind, t.subject, t.message, t.status, t.created_at AS createdAt, u.username
         FROM support_tickets t JOIN users u ON u.id = t.user_id ORDER BY t.id DESC LIMIT 30`
      ).all();
      const auditLog = db.prepare(
        `SELECT a.id, a.action, a.detail, a.ip, a.created_at AS createdAt, u.username AS actor
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id ORDER BY a.id DESC LIMIT 30`
      ).all();
      const settings = Object.fromEntries(db.prepare('SELECT key, value FROM settings').all().map((s) => [s.key, s.value]));
      const chatMessages = db.prepare(
        `SELECT m.id, m.body, m.status, m.created_at AS createdAt, u.username,
                (SELECT COUNT(*) FROM chat_reports r WHERE r.message_id = m.id AND r.status='open') AS openReports
         FROM chat_messages m JOIN users u ON u.id = m.user_id ORDER BY m.id DESC LIMIT 30`
      ).all();
      const referralEarnings = db.prepare(
        `SELECT e.id, e.amount_xu AS amountXu, e.status, e.created_at AS createdAt,
                r.username AS referrer, f.username AS referee
         FROM referral_earnings e JOIN users r ON r.id = e.referrer_id JOIN users f ON f.id = e.referee_id
         ORDER BY e.id DESC LIMIT 30`
      ).all();
      const lowStock = packsWithStock().filter((p) => p.active && p.stockAvailable <= 2)
        .map((p) => `Gói demo "${p.name}" sắp hết kho (còn ${p.stockAvailable}).`);
      const alerts = [...lowStock];
      if (kpi.anomaliesOpen) alerts.push(`Có ${kpi.anomaliesOpen} sự kiện bất thường demo chưa duyệt.`);
      if (kpi.ticketsOpen) alerts.push(`Có ${kpi.ticketsOpen} phiếu hỗ trợ/khiếu nại demo đang mở.`);
      return sendJson(res, 200, {
        ok: true, demo: true, kpi, users, packs: packsWithStock(), tasks,
        recentLedger, recentOrders, anomalies, tickets, auditLog, settings,
        reconciliation: reconciliation(), alerts, chatMessages, referralEarnings,
      });
    }
    if (method === 'GET' && pathname === '/api/admin/reconciliation') {
      if (!requireRole(req, res, 'moderator')) return;
      return sendJson(res, 200, { ok: true, demo: true, reconciliation: reconciliation() });
    }
    const adminPackMatch = pathname.match(/^\/api\/admin\/packs\/(\d+)$/);
    if (method === 'PATCH' && adminPackMatch) {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const body = await readJson(req);
      const pack = db.prepare('SELECT * FROM packs WHERE id = ?').get(Number(adminPackMatch[1]));
      if (!pack) return fail(res, 404, 'PACK_NOT_FOUND', 'Không tìm thấy gói demo.');
      const price = body.priceXu === undefined ? pack.price_xu : Number(body.priceXu);
      const active = body.active === undefined ? pack.active : (body.active ? 1 : 0);
      if (!Number.isInteger(price) || price <= 0 || price > 100000) return fail(res, 400, 'BAD_PRICE', 'Giá Xu phải là số nguyên dương.');
      db.prepare('UPDATE packs SET price_xu = ?, active = ? WHERE id = ?').run(price, active, pack.id);
      audit(db, admin.id, 'admin_pack_config', `pack=${pack.id} price=${price} active=${active}`, ip);
      bustCache();
      return sendJson(res, 200, { ok: true, demo: true, packs: packsWithStock() });
    }
    const adminTaskMatch = pathname.match(/^\/api\/admin\/tasks\/(\d+)$/);
    if (method === 'PATCH' && adminTaskMatch) {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const body = await readJson(req);
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(adminTaskMatch[1]));
      if (!task) return fail(res, 404, 'TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ demo.');
      const reward = body.rewardXu === undefined ? task.reward_xu : Number(body.rewardXu);
      const active = body.active === undefined ? task.active : (body.active ? 1 : 0);
      const minSeconds = body.minSeconds === undefined ? task.min_seconds : Number(body.minSeconds);
      const dailyLimit = body.dailyLimit === undefined ? task.daily_limit_per_user : Number(body.dailyLimit);
      if (!Number.isInteger(reward) || reward <= 0 || reward > 100000) return fail(res, 400, 'BAD_REWARD', 'Thưởng Xu phải là số nguyên dương.');
      if (!Number.isInteger(minSeconds) || minSeconds < 0 || minSeconds > 3600) return fail(res, 400, 'BAD_MIN_SECONDS', 'Thời gian tối thiểu không hợp lệ.');
      if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 1000) return fail(res, 400, 'BAD_DAILY_LIMIT', 'Giới hạn ngày không hợp lệ.');
      db.prepare('UPDATE tasks SET reward_xu = ?, active = ?, min_seconds = ?, daily_limit_per_user = ? WHERE id = ?')
        .run(reward, active, minSeconds, dailyLimit, task.id);
      audit(db, admin.id, 'admin_task_config', `task=${task.id} reward=${reward} active=${active} min=${minSeconds} limit=${dailyLimit}`, ip);
      return sendJson(res, 200, { ok: true, demo: true });
    }
    if (method === 'POST' && pathname === '/api/admin/inventory') {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const body = await readJson(req);
      const pack = db.prepare('SELECT * FROM packs WHERE id = ?').get(Number(body.packId));
      const qty = Number(body.quantity);
      const weight = body.weight === undefined ? 4 : Number(body.weight);
      if (!pack) return fail(res, 404, 'PACK_NOT_FOUND', 'Không tìm thấy gói demo.');
      if (!Number.isInteger(qty) || qty < 1 || qty > 100) return fail(res, 400, 'BAD_QUANTITY', 'Số lượng nạp demo từ 1 đến 100.');
      if (!Number.isInteger(weight) || weight < 1 || weight > 1000) return fail(res, 400, 'BAD_WEIGHT', 'Trọng số random không hợp lệ.');
      const codes = withTx(db, () => {
        const created = [];
        const insert = db.prepare('INSERT INTO inventory (pack_id, code, rarity, weight) VALUES (?,?,?,?)');
        for (let i = 0; i < qty; i += 1) {
          const code = `DEMO-P${pack.id}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          insert.run(pack.id, code, weight <= 1 ? 'hiem-demo' : 'thuong-demo', weight);
          created.push(code);
        }
        return created;
      });
      audit(db, admin.id, 'admin_inventory_restock', `pack=${pack.id} qty=${qty} weight=${weight}`, ip);
      bustCache();
      return sendJson(res, 201, { ok: true, demo: true, created: codes.length, codes });
    }
    if (method === 'PATCH' && pathname === '/api/admin/settings') {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const body = await readJson(req);
      const allowedInt = ['checkin_reward_xu', 'welcome_xu', 'daily_task_xu_cap', 'referral_bonus_xu', 'referral_rate_percent', 'referral_hold_hours', 'event_reward_xu'];
      const allowedFlag = ['flag_tasks_enabled', 'flag_packs_enabled', 'flag_provider_enabled', 'flag_checkin_enabled', 'flag_chat_enabled', 'flag_event_enabled'];
      const updates = [];
      for (const key of allowedInt) {
        if (body[key] !== undefined) {
          const value = Number(body[key]);
          if (!Number.isInteger(value) || value < 0 || value > 1000000) return fail(res, 400, 'BAD_SETTING', `Cấu hình ${key} không hợp lệ.`);
          updates.push([key, String(value)]);
        }
      }
      for (const key of allowedFlag) {
        if (body[key] !== undefined) updates.push([key, body[key] ? '1' : '0']);
      }
      if (!updates.length) return fail(res, 400, 'NO_SETTING', 'Không có cấu hình hợp lệ để lưu.');
      withTx(db, () => {
        for (const [key, value] of updates) {
          db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
        }
        audit(db, admin.id, 'admin_settings', updates.map(([k, v]) => `${k}=${v}`).join(' '), ip);
      });
      bustCache();
      return sendJson(res, 200, { ok: true, demo: true, updated: Object.fromEntries(updates) });
    }
    const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (method === 'PATCH' && adminUserMatch) {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const body = await readJson(req);
      const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(adminUserMatch[1]));
      if (!target) return fail(res, 404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng demo.');
      // Admin không xem/đặt mật khẩu user: endpoint này cố ý không nhận password.
      if (body.password !== undefined || body.newPassword !== undefined) {
        return fail(res, 400, 'ADMIN_CANNOT_SET_PASSWORD', 'Admin không được đặt mật khẩu cho người dùng. Chỉ gửi link reset hoặc khoá/mở tài khoản.');
      }
      if (body.status !== undefined) {
        if (!['active', 'held', 'banned'].includes(body.status)) return fail(res, 400, 'BAD_STATUS', 'Trạng thái không hợp lệ.');
        db.prepare('UPDATE users SET status = ? WHERE id = ?').run(body.status, target.id);
        if (body.status === 'banned') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
        audit(db, admin.id, 'admin_user_status', `user=${target.id} status=${body.status}`, ip);
        notify(db, target.id, 'Trạng thái tài khoản demo thay đổi', `Admin đã chuyển tài khoản của bạn sang trạng thái: ${body.status}.`);
      }
      if (body.role !== undefined) {
        if (ROLE_RANK[admin.role] < ROLE_RANK.superadmin) {
          return fail(res, 403, 'FORBIDDEN', 'Chỉ superadmin demo mới đổi vai trò (RBAC).');
        }
        if (!ROLE_RANK[body.role]) return fail(res, 400, 'BAD_ROLE', 'Vai trò không hợp lệ.');
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run(body.role, target.id);
        audit(db, admin.id, 'admin_user_role', `user=${target.id} role=${body.role}`, ip);
      }
      return sendJson(res, 200, { ok: true, demo: true });
    }
    const adminAnomalyMatch = pathname.match(/^\/api\/admin\/anomalies\/(\d+)\/review$/);
    if (method === 'POST' && adminAnomalyMatch) {
      const mod = requireRole(req, res, 'moderator', { mutation: true }); if (!mod) return;
      const body = await readJson(req);
      const anomaly = db.prepare('SELECT * FROM anomaly_events WHERE id = ?').get(Number(adminAnomalyMatch[1]));
      if (!anomaly) return fail(res, 404, 'ANOMALY_NOT_FOUND', 'Không tìm thấy sự kiện bất thường.');
      withTx(db, () => {
        db.prepare("UPDATE anomaly_events SET status = 'reviewed' WHERE id = ?").run(anomaly.id);
        if (body.releaseHold) {
          db.prepare("UPDATE users SET status = 'active' WHERE id = ? AND status = 'held'").run(anomaly.user_id);
          notify(db, anomaly.user_id, 'Tài khoản demo đã được mở lại', 'Admin đã duyệt rà soát và mở lại tài khoản demo của bạn.');
        }
        audit(db, mod.id, 'admin_anomaly_review', `anomaly=${anomaly.id} release=${Boolean(body.releaseHold)}`, ip);
      });
      return sendJson(res, 200, { ok: true, demo: true });
    }
    const adminTicketMatch = pathname.match(/^\/api\/admin\/tickets\/(\d+)\/resolve$/);
    if (method === 'POST' && adminTicketMatch) {
      const mod = requireRole(req, res, 'moderator', { mutation: true }); if (!mod) return;
      const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(Number(adminTicketMatch[1]));
      if (!ticket) return fail(res, 404, 'TICKET_NOT_FOUND', 'Không tìm thấy phiếu hỗ trợ.');
      db.prepare("UPDATE support_tickets SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?").run(ticket.id);
      notify(db, ticket.user_id, 'Phiếu hỗ trợ demo đã xử lý', `Phiếu "${ticket.subject}" đã được đánh dấu đã xử lý trong bản demo.`);
      audit(db, mod.id, 'admin_ticket_resolve', `ticket=${ticket.id}`, ip);
      return sendJson(res, 200, { ok: true, demo: true });
    }
    const adminResetMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/send-reset$/);
    if (method === 'POST' && adminResetMatch) {
      const admin = requireRole(req, res, 'admin', { mutation: true }); if (!admin) return;
      const target = db.prepare('SELECT id, username, email, email_verified FROM users WHERE id = ?').get(Number(adminResetMatch[1]));
      if (!target) return fail(res, 404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng demo.');
      // Admin chỉ gửi link/mã reset, không xem và không đặt mật khẩu của user.
      sendResetMail(target, ip, admin.id);
      return sendJson(res, 200, { ok: true, demo: true, message: 'Đã gửi hướng dẫn đặt lại mật khẩu tới hộp thư của người dùng (mock local). Admin không xem được mật khẩu.' });
    }
    if (method === 'GET' && pathname === '/api/admin/export/ledger.csv') {
      const admin = requireRole(req, res, 'admin'); if (!admin) return;
      const rows = db.prepare(
        `SELECT l.id, u.username, l.delta_xu, l.balance_after, l.from_account, l.to_account, l.reason, l.created_at
         FROM ledger l JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 1000`
      ).all();
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = ['id,username,delta_xu,balance_after,from_account,to_account,reason,created_at',
        ...rows.map((r) => [r.id, r.username, r.delta_xu, r.balance_after, r.from_account, r.to_account, r.reason, r.created_at].map(esc).join(',')),
      ].join('\n');
      audit(db, admin.id, 'admin_export_ledger', `rows=${rows.length}`, ip);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ledger-demo.csv"',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(csv);
    }

    if (pathname.startsWith('/api/')) return fail(res, 404, 'NOT_FOUND', 'API demo không tồn tại.');

    // ---- Static (cache asset, chống path traversal) ----
    const fileName = pathname === '/' ? 'index.html' : pathname.slice(1);
    const filePath = path.normalize(path.join(PUBLIC_DIR, fileName));
    if (!filePath.startsWith(PUBLIC_DIR) || !MIME[path.extname(filePath)]) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Không tìm thấy trang demo.');
    }
    fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); return res.end('Không tìm thấy trang demo.'); }
      const etag = `"${crypto.createHash('sha256').update(data).digest('hex').slice(0, 16)}"`;
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath)],
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; base-uri 'self'; frame-ancestors 'none'",
        'Cache-Control': fileName === 'index.html' ? 'no-cache' : 'public, max-age=3600',
        ETag: etag,
      });
      res.end(data);
    });
  }

  const server = http.createServer((req, res) => {
    route(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) fail(res, err.status || 500, 'SERVER_ERROR', 'Lỗi server demo, hãy xem log local.');
    });
  });

  return { server, db, processCallback, reconciliation, signCallback: (raw) => signCallback(callbackSecret, raw) };
}

module.exports = { createApp, signCallback, TokenBucket };
