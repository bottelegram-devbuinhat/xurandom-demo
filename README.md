# XuRandom Demo — Prototype local kiếm Xu, mở gói random

Prototype **chạy local, dữ liệu demo, provider mock**. Không phải dịch vụ thật,
không bán tài khoản game, không thu tiền, không chứa username/password game thật.
Mọi mã nhận được là mã placeholder dạng `DEMO-…`, trạng thái bàn giao là mô phỏng.
Không đụng AnhDev Store, không deploy ở bước này.

**Phi mục tiêu tuyệt đối của prototype:** không tài xỉu/cờ bạc bằng Xu, không đổi
mật khẩu nick bằng OTP, không chợ mua bán tài khoản, không check tài khoản bằng
username/password, không xử lý credential Liên Quân/Garena thật, không mua/nạp
Xu thật. Giao diện/sidebar là bản riêng theo design system, không sao chép
logo/ảnh/nội dung của bất kỳ trang mẫu nào.

## Chạy local

Yêu cầu: Node.js >= 22.5 (dùng `node:sqlite` tích hợp). **Không cần `npm install`**
— chỉ dùng thư viện built-in của Node.

```bash
cd random-reward-prototype-2026-12-22
node server.js          # hoặc: npm start
# Mở http://localhost:3210
```

Đổi cổng / file DB / secret callback demo bằng biến môi trường (xem `.env.example`;
prototype không tự nạp file `.env`):

```bash
PORT=3210 DB_PATH=./data/demo.db CALLBACK_SECRET=demo-only-change-me node server.js
```

Tài khoản seed demo (chỉ dùng local, xoá/đổi trước khi deploy thật):

| Tài khoản | Mật khẩu demo | Vai trò |
|---|---|---|
| `user_demo` | `demo-user-123` | user |
| `mod_demo` | `demo-mod-123` | moderator (xem/duyệt) |
| `admin_demo` | `demo-admin-123` | admin (cấu hình/kho/kill switch) |
| `superadmin_demo` | `demo-super-123` | superadmin (đổi vai trò) |

Reset dữ liệu demo: dừng server, xoá `data/demo.db*`, chạy lại (tự seed lại).

## Test

```bash
npm test                # hoặc: node tests/run.js
```

Kết quả lần chạy gần nhất ghi ở `docs/test-results.md` (Passed/Failed/Not Run thật).
Bộ test chạy server HTTP thật với DB tạm, phủ: auth, CSRF, điểm danh/streak,
callback HMAC/timestamp/replay/trùng/quá nhanh, ledger append-only, adblock
no-callback, session hết hạn, double-spend idempotency, race mã cuối, hết kho,
không đủ Xu, weighted random, RBAC, kill switch, referral chống tự mời,
giới hạn ngày, anomaly→hold→duyệt, email xác minh, quên/đặt lại mật khẩu
(token sai/dùng lại/hết hạn/rate limit/session cũ bị thu hồi), đổi mật khẩu,
provider retry/timeout/circuit breaker, SSRF guard, rate limit, export không secret,
chat spam/lọc link/từ cấm/report/block/moderation, referral 10% hold/tự mời,
BXH tuần, sự kiện cố định, cấp thành viên.

Chưa chạy được trong môi trường subagent (ghi Not Run, không bịa):
screenshot desktop/mobile kiểm overlap, Lighthouse, provider thật.

## Kiến trúc

```
server.js            Điểm vào, lắng nghe PORT
src/app.js           HTTP server + toàn bộ API + bảo mật + admin (Node built-in http)
src/db.js            Schema SQLite, seed demo, ledger, weighted random
src/adapters.js      Interface provider + mock + retry/backoff/timeout/circuit breaker/SSRF guard
public/index.html    Landing + tài khoản + admin (tiếng Việt)
public/styles.css    Design system Obsidian #09090B + orange #FF5A1F
public/app.js        Frontend thuần, biến 1 chữ cái + legend cuối file (QT-48)
public/illustration-demo.svg  Minh họa tự tạo, ghi rõ demo
tests/run.js         Test tự động, ghi docs/test-results.md
data/demo.db         SQLite local (tự tạo, đã gitignore)
```

Luồng chính: đăng ký (Xu chào mừng) → điểm danh/nhiệm vụ mock → callback
provider mô phỏng có HMAC cộng Xu vào ledger → mở gói random trừ Xu + rút mã
demo trong cùng transaction → lịch sử/thông báo; admin xem KPI/audit/đối soát,
sửa cấu hình, nạp kho demo, duyệt bất thường/khiếu nại, kill switch.

## Đã code thật trong prototype vs Mock vs Roadmap

### Đã code thật (chạy và có test)

- **Thuật toán/Xu:** ledger append-only (trigger chặn UPDATE/DELETE) +
  double-entry-lite (`from_account`/`to_account`/`amount_xu`) + `users.version`;
  transaction `BEGIN IMMEDIATE` cho cộng/trừ/mở gói; idempotency cho callback
  (`provider_event_id`), mở gói (`Idempotency-Key`), điểm danh (unique theo ngày
  Asia/Saigon), thưởng giới thiệu; task session state machine
  `pending → completed/expired/failed` + nonce + expiry 10 phút; random atomic
  claim + **weighted random** theo `inventory.weight`; rate limit token bucket
  (auth/write/callback/forgot); reconciliation Xu/kho; audit log; index SQLite;
  phân trang lịch sử/admin; cache đọc 5 giây cho packs + cache asset ETag;
  provider retry/backoff + timeout + circuit breaker (ở tầng adapter mock).
- **Bảo mật:** mật khẩu scrypt + salt; cookie session HttpOnly + SameSite=Lax
  (+ Secure khi HTTPS/`COOKIE_SECURE=1`); CSRF double-submit cho mọi mutation;
  CSP/X-Frame-Options/Referrer-Policy, escape HTML chống XSS; SQL parameterized
  chống SQLi; SSRF guard cho provider URL (HTTPS + chặn IP nội bộ + allowlist);
  webhook HMAC-SHA256 + timestamp chống replay + nonce; RBAC
  user/moderator/admin/superadmin; audit hành động admin; velocity/anomaly/hold;
  kill switch task/pack/provider/checkin; không log secret/token thô.
- **Reset/đổi mật khẩu:** token ngẫu nhiên 32 byte, DB chỉ lưu SHA-256 hash,
  hết hạn 15 phút, dùng 1 lần, rate limit theo account+IP, phản hồi chung chung
  không lộ tài khoản/email tồn tại; chỉ gửi khi email đã xác minh (nếu có email);
  sau reset thu hồi mọi session cũ + audit + thông báo + bắt đăng nhập lại;
  không gửi mật khẩu qua email/chat. Đổi mật khẩu khi đăng nhập bắt nhập mật khẩu
  hiện tại, tuỳ chọn đăng xuất thiết bị khác. Admin **không** xem/đặt mật khẩu
  user — chỉ gửi link reset hoặc khoá/mở (có audit).
- **Chống gian lận:** CAPTCHA adapter mock; giới hạn user/task/ngày + trần
  Xu nhiệm vụ/ngày; thời gian hoàn thành tối thiểu theo nhiệm vụ; chỉ callback
  server mới cộng Xu (client event không cộng); IP velocity tạo phiên;
  referral chống tự mời (thưởng sau điểm danh đầu, trùng IP thì không cộng +
  ghi anomaly); hold/review/khiếu nại. **Không** fingerprint lén.
- **Adblock hợp lệ:** nhiệm vụ không tải/no-callback thì đóng phiên, không cộng
  Xu, hiện hướng dẫn tắt adblock cho trang nhiệm vụ *nếu provider cho phép*;
  không né adblock trái chính sách.
- **User:** đăng ký/đăng nhập, quên/đặt lại mật khẩu, hồ sơ, gắn + xác minh
  email (mock), ví/ledger, điểm danh + streak, nhiệm vụ, referral, random,
  kho mã demo đã mở, lịch sử phân trang, thông báo, hỗ trợ/khiếu nại,
  xem phiên đăng nhập + thu hồi phiên khác.
- **Admin:** KPI tính từ dữ liệu thật của prototype, danh sách/tìm user,
  trạng thái/vai trò (RBAC), pack/inventory (giá, bật/tắt, nạp mã + trọng số),
  task/provider (thưởng, bật/tắt), cấu hình Xu/giới hạn, duyệt bất thường,
  xử lý khiếu nại, audit log, reconciliation, cảnh báo tồn kho thấp/bất thường,
  feature flags/kill switch, export ledger CSV không chứa secret.
- **Cộng đồng an toàn:** chat demo local có lọc link/từ cấm cấu hình được
  (`chat_banned_words`, `chat_allow_links`), rate limit 5 tin/phút, báo cáo,
  chặn người dùng, moderator ẩn tin + audit; referral mô phỏng 10% Xu nhiệm vụ
  của người được mời, ghi **hold** (mặc định 24 giờ, admin mở sớm được), chống
  tự mời trùng IP; bảng xếp hạng 7 ngày tính từ ledger demo thật; sự kiện/lì xì
  demo **cố định** 1 lần/kỳ, không đặt cược/không quay thưởng/không hứa thưởng
  thật; cấp thành viên demo theo tổng Xu đã kiếm; sidebar điều hướng riêng
  trên desktop theo design system.
- **UI/UX:** mobile-first responsive, vùng chạm ≥44px trên thiết bị cảm ứng,
  skeleton khi tải gói/nhiệm vụ, trạng thái loading/empty/error/success, toast,
  form có label/autocomplete/validation tiếng Việt, focus ring rõ,
  `prefers-reduced-motion`, animation chỉ transform/opacity, không optimistic
  cho Xu/random (chỉ cập nhật sau khi server xác nhận), debounce tìm kiếm gói
  và tìm user admin, phân trang lịch sử, `content-visibility` cho section dưới
  fold, script `defer`, preconnect font. Minh họa SVG tự tạo có
  width/height/aspect-ratio + alt, ghi rõ demo, không dùng ảnh acc/skin.

### Mock (mô phỏng, không phải thật)

- Shortlink / rewarded ads / CAPTCHA: adapter mock, link `example.invalid`,
  không gọi mạng, không phát quảng cáo thật.
- Email: mailer mock/outbox local (`GET /api/dev/outbox`, tắt bằng
  `DEMO_OUTBOX=0`). Không gửi email thật. Token reset bản rõ chỉ nằm trong
  hộp thư mock (như email thật nằm trong hộp thư người dùng); DB chỉ lưu hash.
- Xu, mã thưởng `DEMO-…`, bàn giao `delivered_simulated`, số liệu minh bạch:
  toàn bộ là dữ liệu demo local, ghi rõ trên giao diện.

### Roadmap (chưa code)

- Adapter provider thật (shortlink/ads/CAPTCHA) + đối soát doanh thu provider.
- Email thật (SMTP/SES), 2FA TOTP + mã khôi phục, đăng nhập xã hội.
- Double-entry kế toán đầy đủ nhiều tài khoản, hàng đợi/worker riêng,
  Redis rate limit/cache khi nhiều tiến trình, Postgres khi scale.
- Chống gian lận nâng cao hợp lệ: device signal có đồng ý, review thủ công
  theo SLA, blacklist dùng chung (không fingerprint lén).
- Ảnh raster WebP/AVIF + srcset nếu sau này dùng ảnh chụp (hiện chỉ SVG tự tạo
  nên không cần); kiểm tra screenshot/Lighthouse trên trình duyệt thật.

## Adapter provider và key thật cần có

Interface ở `src/adapters.js`: `shortlink.createLink`, `rewardedAds.createSession`,
`captcha.verify`. Mặc định `PROVIDER_MODE=mock`; đặt mode khác sẽ báo lỗi rõ ràng
cho tới khi viết adapter thật. Khi nối thật cần (đặt qua biến môi trường của host,
không commit, không gửi qua chat):

- `CALLBACK_SECRET` dài ngẫu nhiên cho HMAC webhook; cấu hình URL callback
  `POST /api/callback/demo` phía provider (đổi path khi production hoá).
- Shortlink: `SHORTLINK_API_KEY`, `SHORTLINK_API_BASE` (qua SSRF guard +
  `PROVIDER_HOST_ALLOWLIST`).
- Rewarded ads: `REWARDED_ADS_APP_ID`, `REWARDED_ADS_SECRET` + chính sách
  adblock/SSV của mạng quảng cáo.
- CAPTCHA: `CAPTCHA_SITE_KEY`, `CAPTCHA_SECRET_KEY`.
- Email thật: thông tin SMTP/SES + domain đã xác thực SPF/DKIM/DMARC.

Callback mẫu (provider thật phải ký HMAC-SHA256 trên raw body, header `x-signature`):

```json
{"sessionId":"<uuid>","providerEventId":"<id duy nhất của provider>","status":"completed","timestamp":1735689600,"nonce":"<nonce của phiên>"}
```

## Design system và hiệu năng asset (số đo thật)

Áp dụng design system của Anh: Obsidian `#09090B` (không `#000000`), phân tầng
bề mặt, accent `#FF5A1F`, Plus Jakarta Sans / Be Vietnam Pro / JetBrains Mono,
SVG icon stroke 1.75 không emoji, lưới 4px, nút 40px/input 42px (≥44px cảm ứng),
z-index 5 bậc, reduced motion. Một điều chỉnh vì WCAG AA: chữ trên nút cam dùng
màu Obsidian (tương phản 6.38:1) thay vì trắng (2.84:1, không đạt AA).
Tương phản đo thật trên nền `#09090B`: chữ chính 18.11:1, chữ phụ 7.76:1,
chữ mờ 5.89:1, accent 6.38:1.

Kích thước asset chính đo tại thời điểm viết README (không phải điểm Lighthouse):

| File | Kích thước | Gzip |
|---|---|---|
| `public/index.html` | 25.783 B | 6.759 B |
| `public/styles.css` | 16.702 B | 4.218 B |
| `public/app.js` | 32.901 B | 8.852 B |
| `public/illustration-demo.svg` | 1.842 B | — |

Tối ưu đã làm thật: không framework/package frontend, SVG thay ảnh raster,
cache asset 1 giờ + ETag, HTML no-cache, skeleton, debounce, phân trang,
`content-visibility`, animation transform/opacity. Chưa đo Lighthouse/screenshot
(Not Run trong test) nên không khẳng định điểm hiệu năng.

## Giới hạn prototype

- Một tiến trình Node + SQLite file: rate limit/cache trong bộ nhớ, chưa scale ngang.
- Hộp thư mock xem được ở local (`DEMO_OUTBOX=1` mặc định cho prototype) —
  **bắt buộc tắt** và thay bằng email thật trước khi deploy.
- Tài khoản seed/mật khẩu demo công khai trong README này: chỉ dùng local.
- Chưa có 2FA, chưa có thanh toán/nạp tiền, Xu không có giá trị thật.
- Kiểm tra trực quan desktop/mobile chưa chạy (không có live browser trong
  môi trường build) — cần mở local kiểm tra overlap/cắt chữ trước khi khoe.

## Checklist trước khi deploy thật (chưa deploy ở bước này)

- [ ] Xoá tài khoản seed demo, đổi `CALLBACK_SECRET`, đặt `DEMO_OUTBOX=0`.
- [ ] HTTPS bắt buộc, `COOKIE_SECURE=1`, `TRUST_PROXY=1` chỉ sau proxy tin cậy.
- [ ] Email thật + SPF/DKIM/DMARC; kiểm tra luồng reset trên hộp thư thật.
- [ ] Adapter provider thật + allowlist host + kiểm tra chính sách adblock/SSV.
- [ ] Sao lưu DB định kỳ, chuyển Postgres/Redis khi nhiều tiến trình.
- [ ] Rà soát pháp lý: điều khoản, chính sách riêng tư, độ tuổi, thuế/doanh thu
      quảng cáo, quy định về random/phần thưởng tại nơi vận hành.
- [ ] Kiểm tra screenshot desktop/mobile + Lighthouse trên bản deploy thử.
- [ ] Giám sát: cảnh báo reconciliation lệch, anomaly tăng đột biến, lỗi provider.
