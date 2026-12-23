'use strict';
/**
 * Adapter interfaces cho provider bên ngoài + hạ tầng gọi provider an toàn.
 * Prototype mặc định dùng Mock: không gọi mạng, không cần key thật.
 * Đã code thật ở mức prototype: retry/backoff, circuit breaker, timeout, SSRF guard.
 * Roadmap: adapter thật cho từng provider (cần key + hợp đồng/chính sách của provider).
 */

// ---------- SSRF guard cho provider URL ----------
const PRIVATE_HOST = /^(localhost|.*\.local|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?)$/i;
function validateProviderUrl(rawUrl, allowlist = []) {
  let url;
  try { url = new URL(rawUrl); } catch { return { ok: false, reason: 'URL provider không hợp lệ.' }; }
  if (url.protocol !== 'https:') return { ok: false, reason: 'Provider URL bắt buộc dùng HTTPS.' };
  if (PRIVATE_HOST.test(url.hostname)) return { ok: false, reason: 'Provider URL trỏ vào mạng nội bộ/localhost bị chặn (SSRF guard).' };
  if (allowlist.length && !allowlist.includes(url.hostname)) {
    return { ok: false, reason: `Host ${url.hostname} không nằm trong allowlist provider.` };
  }
  return { ok: true, url: url.toString() };
}

// ---------- Retry + backoff + timeout ----------
async function withRetry(fn, { retries = 2, baseDelayMs = 100, timeoutMs = 3000, sleep } = {}) {
  const wait = sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await Promise.race([
        fn(attempt),
        wait(timeoutMs).then(() => { throw Object.assign(new Error('Provider timeout (mock).'), { code: 'PROVIDER_TIMEOUT' }); }),
      ]);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await wait(baseDelayMs * 2 ** attempt); // exponential backoff
    }
  }
  throw lastErr;
}

// ---------- Circuit breaker ----------
class CircuitBreaker {
  constructor({ failureThreshold = 3, cooldownMs = 30000, now = () => Date.now() } = {}) {
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
    this.now = now;
    this.failures = 0;
    this.openedAt = 0;
  }
  get state() {
    if (!this.openedAt) return 'closed';
    return this.now() - this.openedAt >= this.cooldownMs ? 'half-open' : 'open';
  }
  async call(fn) {
    if (this.state === 'open') {
      throw Object.assign(new Error('Circuit breaker đang mở: tạm dừng gọi provider.'), { code: 'CIRCUIT_OPEN' });
    }
    try {
      const result = await fn();
      this.failures = 0;
      this.openedAt = 0;
      return result;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold) this.openedAt = this.now();
      throw err;
    }
  }
}

// ---------- Adapter interfaces (mock) ----------
// Shortlink: createLink({ sessionId, destinationUrl }) -> { url, providerRef, note }
class MockShortlinkAdapter {
  constructor() { this.breaker = new CircuitBreaker(); }
  async createLink({ sessionId }) {
    return this.breaker.call(() => withRetry(async () => ({
      url: `https://example.invalid/mock-shortlink/${sessionId}`,
      providerRef: `mock-shortlink-${sessionId}`,
      note: 'Link mock demo, không mở được ngoài đời thật.',
    })));
  }
}
// Rewarded Ads: createSession({ sessionId, userId }) -> { url, providerRef, note }
class MockRewardedAdsAdapter {
  constructor() { this.breaker = new CircuitBreaker(); }
  async createSession({ sessionId }) {
    return this.breaker.call(() => withRetry(async () => ({
      url: `https://example.invalid/mock-rewarded-ad/${sessionId}`,
      providerRef: `mock-ads-${sessionId}`,
      note: 'Quảng cáo mock demo, không có quảng cáo thật. Nếu bạn dùng adblock, nhiệm vụ thật có thể không tải và sẽ không được cộng Xu.',
    })));
  }
}
// CAPTCHA: verify(token) -> { ok }
class MockCaptchaAdapter {
  async verify(token) { return { ok: token === 'mock-captcha-ok' }; }
}

function createAdapters(env = process.env) {
  const mode = (env.PROVIDER_MODE || 'mock').toLowerCase();
  if (mode !== 'mock') {
    throw new Error(
      `PROVIDER_MODE="${mode}" chưa được triển khai trong prototype. ` +
      'Hãy viết adapter thật theo interface trong src/adapters.js rồi mới bật.'
    );
  }
  // Nếu cấu hình base URL provider thật trong tương lai, bắt buộc qua SSRF guard.
  const allowlist = String(env.PROVIDER_HOST_ALLOWLIST || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const key of ['SHORTLINK_API_BASE']) {
    if (env[key]) {
      const check = validateProviderUrl(env[key], allowlist);
      if (!check.ok) throw new Error(`${key}: ${check.reason}`);
    }
  }
  return {
    mode,
    shortlink: new MockShortlinkAdapter(),
    rewardedAds: new MockRewardedAdsAdapter(),
    captcha: new MockCaptchaAdapter(),
  };
}

module.exports = {
  createAdapters, MockShortlinkAdapter, MockRewardedAdsAdapter, MockCaptchaAdapter,
  validateProviderUrl, withRetry, CircuitBreaker,
};
