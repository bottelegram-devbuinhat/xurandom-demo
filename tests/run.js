'use strict';
/**
 * Test tự động prototype (Node built-in, không package ngoài).
 * Server HTTP thật, cổng ngẫu nhiên, DB tạm. Ghi docs/test-results.md
 * với trạng thái Passed / Failed / Not Run thật.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp, signCallback } = require('../src/app');
const { validateProviderUrl, withRetry, CircuitBreaker } = require('../src/adapters');
const { pickWeighted, applyLedger, withTx } = require('../src/db');

const SECRET = 'test-secret-demo';
const results = [];
function check(name, condition, detail = '') {
  results.push({ name, status: condition ? 'Passed' : 'Failed', detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) process.exitCode = 1;
}
function notRun(name, detail) {
  results.push({ name, status: 'Not Run', detail });
  console.log(`NOT RUN  ${name} — ${detail}`);
}
const todayVN = (offset = 0) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Saigon', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(Date.now() + offset * 86400000));

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'random-reward-test-'));
  const { server, db } = createApp({
    dbPath: path.join(tmpDir, 'test.db'), callbackSecret: SECRET, trustProxy: true,
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, urlPath, { body, auth, ip = '1.1.1.1', headers = {}, csrf = true } = {}) {
    const res = await fetch(base + urlPath, {
      method,
      headers: {
        'Content-Type': 'application/json', 'x-forwarded-for': ip,
        ...(auth ? { Cookie: auth.cookie } : {}),
        ...(auth && csrf && method !== 'GET' ? { 'x-csrf-token': auth.csrf } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch { /* CSV/HTML */ }
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    const jar = {};
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      const i = pair.indexOf('=');
      jar[pair.slice(0, i)] = pair.slice(i + 1);
    }
    return {
      status: res.status, json, text, headers: res.headers, setCookies,
      auth: jar.session ? { cookie: `session=${jar.session}; csrf=${jar.csrf || ''}`, csrf: jar.csrf || '' } : null,
    };
  }
  const register = (username, ip, extra = {}) =>
    call('POST', '/api/auth/register', { ip, body: { username, password: 'mat-khau-demo-1', ...extra } });
  const login = (username, password, ip = '1.1.1.1') =>
    call('POST', '/api/auth/login', { ip, body: { username, password } });
  const balanceOf = async (auth, ip) => (await call('GET', '/api/me', { auth, ip })).json.user.xuBalance;
  const outboxToken = async (username) => {
    const items = (await call('GET', '/api/dev/outbox')).json.items;
    const mail = items.find((m) => m.kind === 'password_reset' && m.body.includes(`Xin chào ${username},`));
    return mail ? (mail.body.match(/dùng 1 lần\): (\S+)/) || [])[1] : null;
  };

  try {
    // ---------- Auth cơ bản ----------
    const reg = await register('tester1', '1.1.1.1');
    check('Đăng ký tài khoản demo nhận Xu chào mừng', reg.status === 201 && reg.json.user.xuBalance === 100);
    check('Cookie session HttpOnly + SameSite=Lax, có CSRF cookie',
      reg.setCookies.some((c) => c.startsWith('session=') && /HttpOnly/.test(c) && /SameSite=Lax/.test(c)) &&
      reg.setCookies.some((c) => c.startsWith('csrf=')));
    check('Đăng ký trùng tên bị chặn', (await register('tester1', '1.1.1.1')).status === 409);
    check('Đăng nhập sai mật khẩu bị chặn', (await login('tester1', 'sai-mat-khau')).status === 401);
    const lg = await login('tester1', 'mat-khau-demo-1');
    check('Đăng nhập đúng mật khẩu', lg.status === 200);
    const auth = lg.auth;
    const stored = db.prepare("SELECT password_hash FROM users WHERE username='tester1'").get().password_hash;
    check('Mật khẩu lưu băm scrypt, không plaintext', stored.startsWith('scrypt$') && !stored.includes('mat-khau'));

    // CSRF: mutation thiếu token bị chặn
    const csrfBlocked = await call('POST', '/api/checkin', { auth, body: {}, csrf: false });
    check('CSRF: mutation thiếu token bị chặn 403', csrfBlocked.status === 403 && csrfBlocked.json.code === 'CSRF');

    // ---------- Điểm danh + streak ----------
    const ci1 = await call('POST', '/api/checkin', { auth, body: {} });
    check('Điểm danh lần đầu cộng Xu', ci1.status === 200 && ci1.json.balanceAfter === 120);
    const ci2 = await call('POST', '/api/checkin', { auth, body: {} });
    check('Điểm danh trùng trong ngày bị chặn', ci2.status === 409 && ci2.json.code === 'ALREADY_CHECKED_IN');
    const streakUser = await register('streaker', '1.1.1.2');
    const streakId = db.prepare("SELECT id FROM users WHERE username='streaker'").get().id;
    db.prepare('INSERT INTO checkins (user_id, checkin_date) VALUES (?,?)').run(streakId, todayVN(-1));
    const ciStreak = await call('POST', '/api/checkin', { auth: streakUser.auth, ip: '1.1.1.2', body: {} });
    check('Streak điểm danh 2 ngày liên tiếp', ciStreak.json.streak === 2, `streak=${ciStreak.json.streak}`);

    // ---------- Nhiệm vụ + callback HMAC/timestamp/replay ----------
    const tasks = (await call('GET', '/api/tasks')).json.tasks;
    const shortlink = tasks.find((t) => t.kind === 'shortlink');
    const ads = tasks.find((t) => t.kind === 'rewarded_ads');
    const captcha = tasks.find((t) => t.kind === 'captcha');
    const sess = await call('POST', `/api/tasks/${shortlink.id}/sessions`, { auth, body: {} });
    check('Tạo task session mock có expiry + minSeconds', sess.status === 201 && sess.json.expiresAt > Date.now() && sess.json.minSeconds === 3);
    const sid = sess.json.sessionId;
    const nonce = db.prepare('SELECT nonce FROM task_sessions WHERE id = ?').get(sid).nonce;
    const mkPayload = (eventId, ts = Math.floor(Date.now() / 1000)) =>
      JSON.stringify({ sessionId: sid, providerEventId: eventId, status: 'completed', timestamp: ts, nonce });

    const badSig = await call('POST', '/api/callback/demo', { body: mkPayload('evt-1'), headers: { 'x-signature': 'ab'.repeat(32) } });
    check('Callback sai chữ ký HMAC bị chặn', badSig.status === 401 && badSig.json.code === 'BAD_SIGNATURE');
    const stalePayload = mkPayload('evt-stale', Math.floor(Date.now() / 1000) - 3600);
    const stale = await call('POST', '/api/callback/demo', { body: stalePayload, headers: { 'x-signature': signCallback(SECRET, stalePayload) } });
    check('Callback timestamp cũ (replay) bị chặn', stale.status === 401 && stale.json.code === 'STALE_CALLBACK');

    // Quá nhanh: chưa đủ min_seconds -> 425, không cộng
    const fastPayload = mkPayload('evt-fast');
    const fast = await call('POST', '/api/callback/demo', { body: fastPayload, headers: { 'x-signature': signCallback(SECRET, fastPayload) } });
    check('Callback hoàn thành quá nhanh bị chặn TOO_FAST', fast.status === 425 && fast.json.code === 'TOO_FAST');

    db.prepare("UPDATE task_sessions SET created_at = datetime('now','-30 seconds') WHERE id = ?").run(sid);
    const goodPayload = mkPayload('evt-1');
    const good = await call('POST', '/api/callback/demo', { body: goodPayload, headers: { 'x-signature': signCallback(SECRET, goodPayload) } });
    check('Callback đúng HMAC+timestamp cộng Xu', good.status === 200 && good.json.balanceAfter === 135, `balance=${good.json.balanceAfter}`);
    const dupPayload = mkPayload('evt-1');
    const dup = await call('POST', '/api/callback/demo', { body: dupPayload, headers: { 'x-signature': signCallback(SECRET, dupPayload) } });
    check('Callback trùng providerEventId không cộng lần hai', dup.status === 200 && dup.json.duplicate === true);
    const dup2Payload = mkPayload('evt-2');
    const dup2 = await call('POST', '/api/callback/demo', { body: dup2Payload, headers: { 'x-signature': signCallback(SECRET, dup2Payload) } });
    check('Callback sự kiện mới cho phiên đã completed vẫn không cộng trùng', dup2.json.duplicate === true);
    check('Số dư không đổi sau callback trùng', (await balanceOf(auth)) === 135);

    // ---------- Ledger append-only + double-entry + version ----------
    let appendOnly = false;
    try { db.prepare('UPDATE ledger SET delta_xu = 999 WHERE id = 1').run(); } catch { appendOnly = true; }
    check('Ledger append-only: UPDATE bị trigger chặn', appendOnly);
    const ledgerRow = db.prepare("SELECT * FROM ledger WHERE reason LIKE 'Thưởng nhiệm vụ%' ORDER BY id DESC").get();
    check('Ledger double-entry-lite có from/to account + amount dương',
      ledgerRow.from_account === 'system:rewards' && ledgerRow.to_account.startsWith('user:') && ledgerRow.amount_xu === 15);
    const version = db.prepare("SELECT version FROM users WHERE username='tester1'").get().version;
    check('users.version tăng theo mỗi biến động Xu', version >= 3, `version=${version}`);
    const sum = db.prepare("SELECT COALESCE(SUM(delta_xu),0) AS s FROM ledger WHERE user_id=(SELECT id FROM users WHERE username='tester1')").get().s;
    check('Tổng ledger khớp số dư ví', sum === 135);

    // ---------- Adblock / no-callback không cộng ----------
    const adSess = await call('POST', `/api/tasks/${ads.id}/sessions`, { auth, body: {} });
    const beforeAd = await balanceOf(auth);
    const adReport = await call('POST', `/api/tasks/sessions/${adSess.json.sessionId}/no-callback-report`, { auth, body: {} });
    check('Adblock/no-callback: đóng phiên, không cộng Xu, có hướng dẫn hợp lệ',
      adReport.status === 200 && adReport.json.credited === false && /adblock/i.test(adReport.json.guidance) &&
      (await balanceOf(auth)) === beforeAd);

    // ---------- Task session hết hạn ----------
    const capSess = await call('POST', `/api/tasks/${captcha.id}/sessions`, { auth, body: {} });
    db.prepare('UPDATE task_sessions SET expires_at = ? WHERE id = ?').run(Date.now() - 1000, capSess.json.sessionId);
    const expiredComplete = await call('POST', `/api/tasks/sessions/${capSess.json.sessionId}/mock-complete`, { auth, body: {} });
    check('Task session hết hạn: không cộng Xu', expiredComplete.json.expired === true && (await balanceOf(auth)) === beforeAd);

    // ---------- Auth session hết hạn ----------
    const expiredToken = 'expired-token-demo';
    const testerId = db.prepare("SELECT id FROM users WHERE username='tester1'").get().id;
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)')
      .run(crypto.createHash('sha256').update(expiredToken).digest('hex'), testerId, Date.now() - 1000);
    const meExpired = await call('GET', '/api/me', { auth: { cookie: `session=${expiredToken}`, csrf: '' } });
    check('Session đăng nhập hết hạn bị coi như chưa đăng nhập', meExpired.json.user === null);

    // ---------- Mở gói: idempotency double-spend, không đủ Xu ----------
    const packs = (await call('GET', '/api/packs')).json.packs;
    const basic = packs.find((p) => p.slug === 'goi-co-ban');
    const rare = packs.find((p) => p.slug === 'goi-hiem');
    const open1 = await call('POST', `/api/packs/${basic.id}/open`, { auth, body: {}, headers: { 'Idempotency-Key': 'open-key-1' } });
    check('Mở gói random nhận mã demo, trừ Xu đúng giá',
      open1.status === 200 && /^DEMO-/.test(open1.json.order.code) && open1.json.order.balanceAfter === 85);
    const openDup = await call('POST', `/api/packs/${basic.id}/open`, { auth, body: {}, headers: { 'Idempotency-Key': 'open-key-1' } });
    check('Double-spend: cùng Idempotency-Key trả cùng đơn, không trừ lần hai',
      openDup.json.order.duplicate === true && openDup.json.order.orderId === open1.json.order.orderId &&
      (await balanceOf(auth)) === 85);
    const poor = await register('tester_poor', '1.1.1.3');
    const noXu = await call('POST', `/api/packs/${rare.id}/open`, { auth: poor.auth, ip: '1.1.1.3', body: {} });
    check('Không đủ Xu bị chặn 402', noXu.status === 402 && noXu.json.code === 'INSUFFICIENT_XU');

    // ---------- Weighted random xác định ----------
    const picked = pickWeighted([{ code: 'A', weight: 1 }, { code: 'B', weight: 9 }], () => 0.05);
    const picked2 = pickWeighted([{ code: 'A', weight: 1 }, { code: 'B', weight: 9 }], () => 0.5);
    check('Weighted random chọn theo trọng số', picked.code === 'A' && picked2.code === 'B');

    // ---------- Race mã cuối + hết kho ----------
    const adminLogin = await login('admin_demo', 'demo-admin-123', '2.2.2.2');
    const admin = adminLogin.auth;
    check('Đăng nhập admin demo seed', adminLogin.status === 200 && adminLogin.json.user.role === 'admin');
    const packInfo = db.prepare("INSERT INTO packs (slug,name,description,price_xu) VALUES ('goi-test','Gói Test (demo)','Chỉ dùng cho test.',1)").run();
    const testPackId = Number(packInfo.lastInsertRowid);
    for (let i = 1; i <= 3; i += 1) db.prepare('INSERT INTO inventory (pack_id,code,weight) VALUES (?,?,4)').run(testPackId, `DEMO-TEST-000${i}`);
    withTx(db, () => applyLedger(db, { userId: testerId, delta: 1000, reason: 'Cấp Xu test', idempotencyKey: 'test:grant' }));
    const concurrent = await Promise.all(Array.from({ length: 6 }, (_, i) =>
      call('POST', `/api/packs/${testPackId}/open`, { auth, body: {}, headers: { 'Idempotency-Key': `race-${i}` } })));
    const won = concurrent.filter((r) => r.status === 200);
    check('Race mã cuối: mở đồng thời không bán trùng, đúng tồn kho',
      won.length === 3 && new Set(won.map((r) => r.json.order.code)).size === 3, `won=${won.length}`);
    check('Hết kho trả OUT_OF_STOCK', concurrent.filter((r) => r.json.code === 'OUT_OF_STOCK').length === 3);

    // ---------- RBAC ----------
    check('User thường bị chặn khỏi admin overview', (await call('GET', '/api/admin/overview', { auth })).status === 403);
    const modLogin = await login('mod_demo', 'demo-mod-123', '2.2.2.3');
    check('Moderator xem được overview', (await call('GET', '/api/admin/overview', { auth: modLogin.auth, ip: '2.2.2.3' })).status === 200);
    const modPatch = await call('PATCH', `/api/admin/packs/${basic.id}`, { auth: modLogin.auth, ip: '2.2.2.3', body: { priceXu: 1 } });
    check('Moderator thiếu quyền sửa cấu hình bị chặn 403', modPatch.status === 403);
    const adminPatch = await call('PATCH', `/api/admin/packs/${basic.id}`, { auth: admin, ip: '2.2.2.2', body: { priceXu: 55 } });
    check('Admin sửa giá gói demo', adminPatch.status === 200 && adminPatch.json.packs.find((p) => p.id === basic.id).priceXu === 55);
    const adminSetPw = await call('PATCH', `/api/admin/users/${testerId}`, { auth: admin, ip: '2.2.2.2', body: { password: 'whatever-123' } });
    check('Admin không được đặt mật khẩu user', adminSetPw.status === 400 && adminSetPw.json.code === 'ADMIN_CANNOT_SET_PASSWORD');
    const superLogin = await login('superadmin_demo', 'demo-super-123', '2.2.2.4');
    const roleByAdmin = await call('PATCH', `/api/admin/users/${testerId}`, { auth: admin, ip: '2.2.2.2', body: { role: 'moderator' } });
    check('Admin thường không đổi được vai trò (cần superadmin)', roleByAdmin.status === 403);
    const restock = await call('POST', '/api/admin/inventory', { auth: admin, ip: '2.2.2.2', body: { packId: testPackId, quantity: 2, weight: 1 } });
    check('Admin nạp mã demo có trọng số', restock.status === 201 && restock.json.created === 2);
    const overview = await call('GET', '/api/admin/overview', { auth: admin, ip: '2.2.2.2' });
    check('Admin KPI + reconciliation + audit từ dữ liệu prototype',
      overview.json.kpi.users >= 5 && overview.json.reconciliation.ok === true && overview.json.auditLog.length > 0);
    const csv = await call('GET', '/api/admin/export/ledger.csv', { auth: admin, ip: '2.2.2.2' });
    check('Export ledger CSV không chứa secret/hash mật khẩu',
      csv.status === 200 && csv.text.includes('delta_xu') && !csv.text.includes('scrypt') && !csv.text.includes('password'));

    // Kill switch
    await call('PATCH', '/api/admin/settings', { auth: admin, ip: '2.2.2.2', body: { flag_packs_enabled: false } });
    const killed = await call('POST', `/api/packs/${basic.id}/open`, { auth, body: {} });
    check('Kill switch tắt mở gói -> 503', killed.status === 503 && killed.json.code === 'PACKS_DISABLED');
    await call('PATCH', '/api/admin/settings', { auth: admin, ip: '2.2.2.2', body: { flag_packs_enabled: true } });

    // ---------- Referral chống tự mời ----------
    const referrer = await register('referrer1', '3.3.3.1');
    const refCode = (await call('GET', '/api/me', { auth: referrer.auth, ip: '3.3.3.1' })).json.user.referralCode;
    const referee = await register('referee1', '3.3.3.2', { referralCode: refCode });
    await call('POST', '/api/checkin', { auth: referee.auth, ip: '3.3.3.2', body: {} });
    check('Referral khác IP: người giới thiệu nhận thưởng sau điểm danh đầu',
      (await balanceOf(referrer.auth, '3.3.3.1')) === 120);
    const selfRef = await register('referee_self', '3.3.3.1', { referralCode: refCode });
    await call('POST', '/api/checkin', { auth: selfRef.auth, ip: '3.3.3.1', body: {} });
    check('Referral trùng IP (tự mời) không cộng thưởng', (await balanceOf(referrer.auth, '3.3.3.1')) === 120);

    // ---------- Giới hạn nhiệm vụ/ngày ----------
    await call('PATCH', `/api/admin/tasks/${captcha.id}`, { auth: admin, ip: '2.2.2.2', body: { dailyLimit: 1 } });
    const capUser = await register('capuser', '4.4.4.1');
    const cap1 = await call('POST', `/api/tasks/${captcha.id}/sessions`, { auth: capUser.auth, ip: '4.4.4.1', body: {} });
    await call('POST', `/api/tasks/sessions/${cap1.json.sessionId}/mock-complete`, { auth: capUser.auth, ip: '4.4.4.1', body: {} });
    const cap2 = await call('POST', `/api/tasks/${captcha.id}/sessions`, { auth: capUser.auth, ip: '4.4.4.1', body: {} });
    check('Giới hạn nhiệm vụ/ngày bị chặn', cap2.status === 429 && cap2.json.code === 'DAILY_TASK_LIMIT');
    await call('PATCH', `/api/admin/tasks/${captcha.id}`, { auth: admin, ip: '2.2.2.2', body: { dailyLimit: 10 } });

    // ---------- Anomaly -> hold -> duyệt mở ----------
    const fastUser = await register('fastuser', '5.5.5.1');
    for (let i = 0; i < 3; i += 1) {
      const s = await call('POST', `/api/tasks/${shortlink.id}/sessions`, { auth: fastUser.auth, ip: '5.5.5.1', body: {} });
      await call('POST', `/api/tasks/sessions/${s.json.sessionId}/mock-complete`, { auth: fastUser.auth, ip: '5.5.5.1', body: {} });
    }
    const heldMe = (await call('GET', '/api/me', { auth: fastUser.auth, ip: '5.5.5.1' })).json;
    check('Hoàn thành quá nhanh 3 lần -> tài khoản bị hold', heldMe.user.status === 'held');
    const heldOpen = await call('POST', `/api/packs/${basic.id}/open`, { auth: fastUser.auth, ip: '5.5.5.1', body: {} });
    check('Tài khoản held không mở được gói', heldOpen.status === 403 && heldOpen.json.code === 'ACCOUNT_HELD');
    const anomaly = db.prepare("SELECT id FROM anomaly_events WHERE status='open' ORDER BY id DESC").get();
    await call('POST', `/api/admin/anomalies/${anomaly.id}/review`, { auth: modLogin.auth, ip: '2.2.2.3', body: { releaseHold: true } });
    const releasedMe = (await call('GET', '/api/me', { auth: fastUser.auth, ip: '5.5.5.1' })).json;
    check('Moderator duyệt anomaly mở hold', releasedMe.user.status === 'active');

    // ---------- Hồ sơ / thông báo / hỗ trợ / phân trang ----------
    const profile = await call('PATCH', '/api/profile', { auth, body: { displayName: 'Tester Một' } });
    check('Cập nhật hồ sơ demo', profile.status === 200);
    const notifs = await call('GET', '/api/notifications?limit=5', { auth });
    check('Thông báo demo được tạo (thưởng/mở gói)', notifs.json.notifications.length > 0);
    const ticket = await call('POST', '/api/support/tickets', { auth, body: { kind: 'appeal', subject: 'Khiếu nại demo', message: 'Tôi muốn rà soát Xu demo.' } });
    check('Gửi phiếu hỗ trợ/khiếu nại demo', ticket.status === 201);
    const historyPage = await call('GET', '/api/history?limit=2&offset=0', { auth });
    check('Lịch sử có phân trang limit/offset', historyPage.json.ledger.length <= 2 && historyPage.json.limit === 2);

    // ---------- Email xác minh + quên/đặt lại mật khẩu ----------
    const mailUser = await register('mailuser', '6.6.6.1');
    await call('POST', '/api/profile/email', { auth: mailUser.auth, ip: '6.6.6.1', body: { email: 'mailuser@example.com' } });
    const outbox1 = (await call('GET', '/api/dev/outbox')).json.items;
    const verifyMail = outbox1.find((m) => m.kind === 'email_verify');
    const verifyCode = (verifyMail.body.match(/(\d{6})/) || [])[1];
    const verified = await call('POST', '/api/profile/email/verify', { auth: mailUser.auth, ip: '6.6.6.1', body: { code: verifyCode } });
    check('Xác minh email qua hộp thư mock', verified.status === 200 && verified.json.emailVerified === true);

    const forgotExist = await call('POST', '/api/auth/forgot', { ip: '6.6.6.2', body: { identifier: 'mailuser@example.com' } });
    const forgotGhost = await call('POST', '/api/auth/forgot', { ip: '6.6.6.3', body: { identifier: 'khong-ton-tai@example.com' } });
    check('Quên mật khẩu: phản hồi chung chung, không lộ tồn tại, không chứa token',
      forgotExist.status === 200 && forgotGhost.status === 200 &&
      forgotExist.json.message === forgotGhost.json.message &&
      !JSON.stringify(forgotExist.json).match(/[A-Za-z0-9_-]{32,}/));
    const resetToken = await outboxToken('mailuser');
    check('Token reset chỉ nằm trong hộp thư mock, DB chỉ lưu hash',
      Boolean(resetToken) && !db.prepare('SELECT token_hash FROM password_resets').all()
        .some((r) => r.token_hash === resetToken));
    const wrongReset = await call('POST', '/api/auth/reset', { ip: '6.6.6.2', body: { token: 'token-sai-hoan-toan', newPassword: 'mat-khau-moi-123' } });
    check('Reset bằng token sai bị chặn', wrongReset.status === 400);
    const oldSession = await login('mailuser', 'mat-khau-demo-1', '6.6.6.4');
    const resetOk = await call('POST', '/api/auth/reset', { ip: '6.6.6.2', body: { token: resetToken, newPassword: 'mat-khau-moi-123' } });
    check('Reset mật khẩu thành công', resetOk.status === 200);
    const meOld = await call('GET', '/api/me', { auth: oldSession.auth, ip: '6.6.6.4' });
    check('Session cũ bị thu hồi sau reset', meOld.json.user === null);
    const reuse = await call('POST', '/api/auth/reset', { ip: '6.6.6.2', body: { token: resetToken, newPassword: 'mat-khau-khac-123' } });
    check('Token reset dùng lại lần hai bị chặn', reuse.status === 400);
    check('Đăng nhập bằng mật khẩu mới sau reset', (await login('mailuser', 'mat-khau-moi-123', '6.6.6.5')).status === 200);
    // Token hết hạn
    await call('POST', '/api/auth/forgot', { ip: '6.6.6.6', body: { identifier: 'mailuser' } });
    const expToken = await outboxToken('mailuser');
    db.prepare('UPDATE password_resets SET expires_at = ? WHERE token_hash = ?')
      .run(Date.now() - 1000, crypto.createHash('sha256').update(expToken).digest('hex'));
    const expiredReset = await call('POST', '/api/auth/reset', { ip: '6.6.6.6', body: { token: expToken, newPassword: 'mat-khau-moi-456' } });
    check('Token reset hết hạn bị chặn', expiredReset.status === 400);
    // Rate limit forgot theo account+IP
    let forgot429 = false;
    for (let i = 0; i < 7; i += 1) {
      const r = await call('POST', '/api/auth/forgot', { ip: '6.6.6.9', body: { identifier: 'rate-limit-user' } });
      if (r.status === 429) forgot429 = true;
    }
    check('Rate limit quên mật khẩu theo account+IP', forgot429);
    // Admin gửi link reset (không đặt mật khẩu)
    const mailUserId = db.prepare("SELECT id FROM users WHERE username='mailuser'").get().id;
    const adminReset = await call('POST', `/api/admin/users/${mailUserId}/send-reset`, { auth: admin, ip: '2.2.2.2', body: {} });
    check('Admin gửi link reset qua hộp thư mock, không lộ mật khẩu',
      adminReset.status === 200 && Boolean(await outboxToken('mailuser')));

    // Đổi mật khẩu khi đăng nhập + đăng xuất thiết bị khác
    const s1 = await login('mailuser', 'mat-khau-moi-123', '6.6.7.1');
    const s2 = await login('mailuser', 'mat-khau-moi-123', '6.6.7.2');
    const wrongCurrent = await call('POST', '/api/profile/change-password',
      { auth: s1.auth, ip: '6.6.7.1', body: { currentPassword: 'sai', newPassword: 'mat-khau-moi-789' } });
    check('Đổi mật khẩu sai mật khẩu hiện tại bị chặn', wrongCurrent.status === 401);
    const changed = await call('POST', '/api/profile/change-password',
      { auth: s1.auth, ip: '6.6.7.1', body: { currentPassword: 'mat-khau-moi-123', newPassword: 'mat-khau-moi-789', revokeOthers: true } });
    const meS2 = await call('GET', '/api/me', { auth: s2.auth, ip: '6.6.7.2' });
    check('Đổi mật khẩu + đăng xuất thiết bị khác', changed.status === 200 && changed.json.revokedOtherSessions >= 1 && meS2.json.user === null);

    // ---------- Provider retry/timeout/circuit breaker/SSRF (unit) ----------
    let attempts = 0;
    const retried = await withRetry(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error('mock fail');
      return 'ok';
    }, { retries: 2, baseDelayMs: 1, timeoutMs: 1000 });
    check('Provider retry/backoff thành công sau lỗi tạm thời', retried === 'ok' && attempts === 3);
    let timedOut = false;
    try {
      await withRetry(() => new Promise((r) => setTimeout(r, 200)), { retries: 0, timeoutMs: 20 });
    } catch (err) { timedOut = err.code === 'PROVIDER_TIMEOUT'; }
    check('Provider timeout bị cắt đúng hạn', timedOut);
    const breaker = new CircuitBreaker({ failureThreshold: 2, cooldownMs: 60000 });
    for (let i = 0; i < 2; i += 1) { try { await breaker.call(async () => { throw new Error('down'); }); } catch { /* expected */ } }
    let circuitOpen = false;
    try { await breaker.call(async () => 'ok'); } catch (err) { circuitOpen = err.code === 'CIRCUIT_OPEN'; }
    check('Circuit breaker mở sau ngưỡng lỗi provider', circuitOpen && breaker.state === 'open');
    check('SSRF guard chặn localhost/IP nội bộ/http',
      !validateProviderUrl('https://127.0.0.1/admin').ok &&
      !validateProviderUrl('http://example.com').ok &&
      !validateProviderUrl('https://169.254.169.254/latest').ok &&
      validateProviderUrl('https://provider.example.com/api', ['provider.example.com']).ok &&
      !validateProviderUrl('https://evil.example.com/api', ['provider.example.com']).ok);

    // ---------- Minh bạch + static asset ----------
    const transparency = await call('GET', '/api/transparency');
    check('Minh bạch ghi rõ demo, không lộ mã thưởng công khai',
      transparency.json.demo === true && !JSON.stringify(transparency.json.recentOrders).includes('DEMO-'));
    const home = await call('GET', '/');
    check('Landing tiếng Việt có hero/FAQ/demo rõ ràng',
      home.status === 200 && home.text.includes('Prototype local') && home.text.includes('Câu hỏi thường gặp'));
    const css = await call('GET', '/styles.css');
    check('Asset tĩnh có cache + ETag', /max-age=3600/.test(css.headers.get('cache-control') || '') && Boolean(css.headers.get('etag')));
    const svg = await call('GET', '/illustration-demo.svg');
    check('Hình minh họa SVG tự tạo, ghi rõ demo', svg.status === 200 && svg.text.includes('KHÔNG PHẢI THƯỞNG THẬT'));

    // ---------- Rate limit auth ----------
    let saw429 = false;
    for (let i = 0; i < 40; i += 1) {
      const r = await login('tester1', 'sai-mat-khau', '9.9.9.9');
      if (r.status === 429) { saw429 = true; break; }
    }
    check('Rate limit token bucket cho đăng nhập', saw429);


    // ---------- Chat cộng đồng demo + moderation ----------
    const chatter = await register('chatter1', '7.7.7.1');
    const chatter2 = await register('chatter2', '7.7.7.2');
    const chatOk = await call('POST', '/api/chat/messages', { auth: chatter.auth, ip: '7.7.7.1', body: { body: 'Chào mọi người, mình đang thử bản demo' } });
    check('Chat demo gửi tin hợp lệ', chatOk.status === 201);
    const chatLink = await call('POST', '/api/chat/messages', { auth: chatter.auth, ip: '7.7.7.1', body: { body: 'Vào https://spam.example.com nhận quà' } });
    check('Chat lọc link chống spam', chatLink.status === 400 && chatLink.json.code === 'CHAT_LINK_BLOCKED');
    const chatBanned = await call('POST', '/api/chat/messages', { auth: chatter.auth, ip: '7.7.7.1', body: { body: 'ai ban acc khong' } });
    check('Chat lọc từ cấm mua bán tài khoản', chatBanned.status === 400 && chatBanned.json.code === 'CHAT_BANNED_WORD');
    let chatSpam429 = false;
    for (let i = 0; i < 6; i += 1) {
      const r = await call('POST', '/api/chat/messages', { auth: chatter.auth, ip: '7.7.7.1', body: { body: `tin spam demo ${i}` } });
      if (r.status === 429) chatSpam429 = true;
    }
    check('Chat rate limit chống spam 5 tin/phút', chatSpam429);
    const msgId = chatOk.json.messageId;
    const report = await call('POST', `/api/chat/messages/${msgId}/report`, { auth: chatter2.auth, ip: '7.7.7.2', body: { reason: 'Kiểm tra moderation demo' } });
    check('Báo cáo tin nhắn chat demo', report.status === 201);
    const chatterId = db.prepare("SELECT id FROM users WHERE username='chatter1'").get().id;
    await call('POST', '/api/chat/block', { auth: chatter2.auth, ip: '7.7.7.2', body: { userId: chatterId } });
    const afterBlock = await call('GET', '/api/chat/messages', { auth: chatter2.auth, ip: '7.7.7.2' });
    check('Chặn người dùng ẩn tin của họ trong chat', !afterBlock.json.messages.some((m) => m.userId === chatterId));
    const hide = await call('POST', `/api/admin/chat/messages/${msgId}/hide`, { auth: modLogin.auth, ip: '2.2.2.3', body: {} });
    const chatAfterHide = await call('GET', '/api/chat/messages', { auth: chatter.auth, ip: '7.7.7.1' });
    const auditHide = db.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE action='admin_chat_hide'").get().c;
    check('Moderator ẩn tin chat + ghi audit', hide.status === 200 && auditHide >= 1 &&
      !chatAfterHide.json.messages.some((m) => m.id === msgId));

    // ---------- Referral 10% mô phỏng + hold + chống tự mời ----------
    const ref2 = await register('referrer2', '8.8.8.1');
    const ref2Code = (await call('GET', '/api/me', { auth: ref2.auth, ip: '8.8.8.1' })).json.user.referralCode;
    const referee2 = await register('referee2', '8.8.8.2', { referralCode: ref2Code });
    const capSess2 = await call('POST', `/api/tasks/${captcha.id}/sessions`, { auth: referee2.auth, ip: '8.8.8.2', body: {} });
    await call('POST', `/api/tasks/sessions/${capSess2.json.sessionId}/mock-complete`, { auth: referee2.auth, ip: '8.8.8.2', body: {} });
    const earning = db.prepare("SELECT * FROM referral_earnings WHERE referee_id=(SELECT id FROM users WHERE username='referee2')").get();
    check('Referral 10% mô phỏng ghi held, chưa cộng ngay',
      earning && earning.amount_xu === 1 && earning.status === 'held' && (await balanceOf(ref2.auth, '8.8.8.1')) === 100,
      earning ? `amount=${earning.amount_xu} status=${earning.status}` : 'no earning');
    const release = await call('POST', `/api/admin/referral-earnings/${earning.id}/release`, { auth: admin, ip: '2.2.2.2', body: {} });
    check('Admin mở hold hoa hồng giới thiệu demo', release.json.released === true && (await balanceOf(ref2.auth, '8.8.8.1')) === 101);
    const selfRef2 = await register('referee_self2', '8.8.8.1', { referralCode: ref2Code });
    const capSess3 = await call('POST', `/api/tasks/${captcha.id}/sessions`, { auth: selfRef2.auth, ip: '8.8.8.1', body: {} });
    await call('POST', `/api/tasks/sessions/${capSess3.json.sessionId}/mock-complete`, { auth: selfRef2.auth, ip: '8.8.8.1', body: {} });
    const selfEarning = db.prepare("SELECT COUNT(*) AS c FROM referral_earnings WHERE referee_id=(SELECT id FROM users WHERE username='referee_self2')").get().c;
    check('Referral tự mời trùng IP không sinh hoa hồng 10%', selfEarning === 0);

    // ---------- BXH tuần + sự kiện cố định + cấp thành viên ----------
    const board = await call('GET', '/api/leaderboard');
    check('BXH tuần từ ledger demo thật, có cấp thành viên',
      board.status === 200 && board.json.leaderboard.length > 0 &&
      board.json.leaderboard[0].earnedThisWeek >= board.json.leaderboard[board.json.leaderboard.length - 1].earnedThisWeek &&
      Boolean(board.json.leaderboard[0].level));
    const eventUser = await register('eventuser', '8.8.9.1');
    const claim1 = await call('POST', '/api/event/claim', { auth: eventUser.auth, ip: '8.8.9.1', body: {} });
    const claim2 = await call('POST', '/api/event/claim', { auth: eventUser.auth, ip: '8.8.9.1', body: {} });
    check('Sự kiện/lì xì demo cố định nhận 1 lần, không đặt cược',
      claim1.status === 200 && claim1.json.rewardXu === 30 && claim2.status === 409);
    const meLevel = (await call('GET', '/api/me', { auth, ip: '1.1.1.1' })).json;
    check('Cấp thành viên demo theo tổng Xu đã kiếm', Boolean(meLevel.level && meLevel.level.name.includes('demo')));

    notRun('Screenshot desktop/mobile kiểm overlap/cắt chữ',
      'Subagent không có live browser; cần parent/Anh mở local kiểm tra trực quan.');
    notRun('Lighthouse / đo hiệu năng thật', 'Chưa chạy công cụ đo; không bịa điểm số. Chỉ ghi kích thước asset thật trong README.');
    notRun('Provider thật (shortlink/ads/CAPTCHA/email)', 'Prototype chỉ dùng mock/outbox local; chưa có key/hợp đồng provider thật.');
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.status === 'Passed').length;
  const failed = results.filter((r) => r.status === 'Failed').length;
  const skipped = results.filter((r) => r.status === 'Not Run').length;
  const lines = [
    '# Kết quả test tự động — Random Reward Prototype (demo)',
    '',
    `- Thời điểm chạy: ${new Date().toISOString()}`,
    `- Môi trường: Node ${process.version}, SQLite tích hợp (node:sqlite), DB tạm, server HTTP thật trên cổng ngẫu nhiên`,
    `- Tổng: ${passed} Passed / ${failed} Failed / ${skipped} Not Run (trên ${results.length} mục)`,
    '',
    '| # | Test | Trạng thái | Chi tiết |',
    '|---|---|---|---|',
    ...results.map((r, i) => `| ${i + 1} | ${r.name} | ${r.status} | ${r.detail || ''} |`),
    '',
    'Chạy lại: `npm test` (hoặc `node tests/run.js`) trong thư mục prototype.',
    'Mục Not Run là giới hạn thật của môi trường test, không tính là đạt.',
    '',
  ];
  const outPath = path.join(__dirname, '..', 'docs', 'test-results.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join('\n'));
  console.log(`\n${passed} Passed / ${failed} Failed / ${skipped} Not Run. Đã ghi docs/test-results.md`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
