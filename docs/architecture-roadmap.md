# Kiến trúc & Roadmap — Web kiếm Xu qua nhiệm vụ hợp lệ, đổi Xu lấy random phần thưởng demo

> Ngày lập: 22/12/2026 (Asia/Saigon)
> Trạng thái: **Tài liệu kế hoạch — prototype local / mock trước. Không deploy đêm nay.**
> Phạm vi cứng của tài liệu này:
> - **Không** có API nạp tiền / thanh toán thật.
> - **Không** deploy staging/production trong đêm nay; mọi mục triển khai bên dưới là kế hoạch cho các giai đoạn sau, chỉ thực hiện khi Anh chốt.
> - **Không** đụng AnhDev Store live (không dùng chung DB, domain, backend, bot, tài khoản admin, hay dữ liệu khách của shop).
> - **Không** xử lý username/password game thật ở bất kỳ giai đoạn nào trong tài liệu này. Phần thưởng random chỉ là **vật phẩm demo** (mã demo, vật phẩm ảo nội bộ, nội dung số do hệ thống tự sinh) — không phải tài khoản game, không phải thông tin đăng nhập của bất kỳ ai.
> - Shortlink / rewarded ads: **mock trước, provider thật sau** — và chỉ tích hợp provider thật khi đã đọc, hiểu và tuân thủ điều khoản của provider đó (xem mục 16).
> - **Không bịa payout/doanh thu.** Tài liệu này không đưa ra con số thu nhập, tỉ lệ chi trả, hay cam kết lợi nhuận nào. Mọi con số Xu trong ví dụ chỉ là số demo để minh hoạ cơ chế, không phải giá trị tiền thật.

---

## Mục lục

1. Mục tiêu / Phạm vi / Ngoài phạm vi
2. Nguyên tắc thiết kế xuyên suốt
3. Kiến trúc hệ thống
4. Mô hình dữ liệu
5. Ledger Xu append-only & chống cộng trùng
6. Task session, postback, idempotency, signature & replay window
7. Random inventory: transaction & locking
8. Admin & RBAC
9. Anti-multi-account hợp pháp, consent & privacy
10. Rate limit / CAPTCHA / risk scoring
11. Observability: logging, metrics, alerts
12. Backup & restore
13. Security checklist
14. Triển khai staging/production & migration từ prototype local
15. Bổ sung chi tiết kỹ thuật — prototype khả thi vs production roadmap (ledger double-entry, concurrency, idempotency, state machine/nonce, weighted pack, queue/cache/pagination, token bucket/circuit breaker, reconciliation, bảo mật chống thất thoát, chống gian lận, adblock, user/admin features, test matrix, reset mật khẩu, UI/UX & ảnh)
16. Rủi ro điều khoản provider / incentivized traffic
17. Roadmap theo giai đoạn & tiêu chí nghiệm thu
18. Quyết định Anh cần chốt sáng mai
19. Phụ lục: thuật ngữ & câu hỏi mở

---

## 1. Mục tiêu / Phạm vi / Ngoài phạm vi

### 1.1. Mục tiêu

Xây một web độc lập (tách hoàn toàn khỏi AnhDev Store) nơi người dùng:

1. Đăng ký / đăng nhập tài khoản nội bộ của hệ thống này.
2. Làm **nhiệm vụ hợp lệ** để nhận **Xu** (đơn vị điểm nội bộ, không quy đổi tiền mặt trong phạm vi tài liệu này):
   - Giai đoạn đầu: nhiệm vụ **mock** (giả lập shortlink / rewarded ads ngay trong hệ thống, không gọi provider ngoài).
   - Giai đoạn sau (nếu Anh chốt và điều khoản cho phép): nhiệm vụ qua **provider thật** (shortlink provider / rewarded ads network) bằng cơ chế postback/callback có chữ ký.
3. Dùng Xu để **đổi một lượt random** từ một "pack" (gói phần thưởng demo): hệ thống chọn ngẫu nhiên một `inventory_item` demo còn khả dụng, trừ Xu, ghi nhận redemption, và trao vật phẩm demo cho người dùng.
4. Xem lịch sử Xu (ledger), lịch sử nhiệm vụ, lịch sử đổi thưởng của chính mình.
5. Admin quản trị: cấu hình nhiệm vụ/pack, nạp inventory demo, xem audit log, xử lý tranh chấp theo quy trình có ghi vết.

Mục tiêu kỹ thuật đi kèm:

- **Không cộng Xu trùng, không trừ Xu trùng, không trao trùng một item** — kể cả khi postback gửi lại nhiều lần, người dùng bấm đúp, mạng chập chờn, hay hai request chạy song song.
- Mọi biến động Xu đều truy vết được: ai, vì sao, từ sự kiện nào, lúc nào.
- Chống lạm dụng ở mức hợp pháp và minh bạch: không fingerprint xâm phạm, không thu thập dữ liệu thừa, có consent/privacy rõ ràng.
- Prototype local chạy được, kiểm chứng được logic lõi (ledger, idempotency, locking) **trước khi** nghĩ tới provider thật hay production.

### 1.2. Trong phạm vi

| Hạng mục | Ghi chú |
|---|---|
| Auth nội bộ (đăng ký/đăng nhập/đăng xuất, session) | Chỉ tài khoản của hệ thống này |
| Ví Xu + ledger append-only | Mục 5 |
| Nhiệm vụ mock (shortlink mock, rewarded-ad mock) | Giả lập toàn bộ vòng đời: tạo session → hoàn thành → postback mock → cộng Xu |
| Adapter cho provider thật (thiết kế, chưa bật) | Interface chung; mỗi provider một adapter; chỉ bật khi qua cổng điều khoản (mục 16) |
| Pack & inventory demo + random redemption | Mục 7 |
| Admin panel + RBAC + audit log | Mục 8 |
| Rate limit, CAPTCHA, risk cơ bản | Mục 10 |
| Logging/metrics/alerts, backup/restore | Mục 11–12 |
| Kế hoạch staging/production + migration | Mục 14 (kế hoạch, không thực hiện đêm nay) |

### 1.3. Ngoài phạm vi (không làm trong tài liệu này)

- **Nạp tiền / thanh toán / rút tiền / quy đổi Xu ra tiền mặt** dưới mọi hình thức. Không tích hợp cổng thanh toán, không ví điện tử, không chuyển khoản.
- **Tài khoản game thật**: không mua/bán/trao/nhận username, password, token, cookie phiên của bất kỳ game/dịch vụ nào. Inventory chỉ chứa vật phẩm demo do hệ thống tự định nghĩa.
- **Deploy** bất cứ thứ gì lên internet trong đêm nay; không gắn domain thật, không mở đăng ký công khai.
- **Đụng AnhDev Store live**: không dùng chung hạ tầng, DB, secret, domain/subdomain, bot Telegram, hay dữ liệu của shop. Nếu sau này muốn liên kết hai hệ thống, đó là một quyết định riêng, có tài liệu riêng, và phải được Anh duyệt riêng.
- **Lách điều khoản provider**: không tự click, không bot traffic, không incentivize trái điều khoản, không giả lập hoàn thành nhiệm vụ (chi tiết mục 16).
- **Fingerprint xâm phạm**: không canvas/audio/font fingerprint lén, không theo dõi xuyên trang, không bán/chia sẻ dữ liệu người dùng cho bên thứ ba ngoài provider nhiệm vụ đã công bố.
- Ứng dụng mobile native, push notification, chương trình giới thiệu (referral) có thưởng — chưa xét; nếu muốn làm phải có tài liệu bổ sung vì referral là bề mặt lạm dụng lớn.

### 1.4. Định nghĩa "Xu" trong tài liệu này

- Xu là **điểm nội bộ** của hệ thống demo: chỉ kiếm được qua nhiệm vụ hợp lệ trong hệ thống và chỉ tiêu được vào random pack demo trong hệ thống.
- Xu **không** phải tiền, không có giá trị quy đổi được cam kết, không rút được, không chuyển nhượng giữa người dùng (trừ khi một tài liệu sau này quyết định khác và xét lại toàn bộ rủi ro lạm dụng/pháp lý).
- Mọi hiển thị cho người dùng phải nói rõ điều này để tránh hiểu nhầm "kiếm tiền".

---

## 2. Nguyên tắc thiết kế xuyên suốt

1. **Ledger là nguồn sự thật.** Số dư Xu không bao giờ được "sửa tay" trực tiếp; mọi thay đổi là một dòng ledger mới (append-only). Số dư hiển thị là giá trị suy ra / cache có thể đối soát lại từ ledger bất cứ lúc nào.
2. **Idempotency ở mọi điểm cộng/trừ.** Bất kỳ thao tác nào làm thay đổi Xu hoặc inventory đều phải an toàn khi gọi lại (retry) mà không tạo hiệu ứng trùng.
3. **Server quyết định, client chỉ hiển thị.** Việc "đã hoàn thành nhiệm vụ", "được bao nhiêu Xu", "random ra item nào" đều do server quyết định dựa trên bằng chứng kiểm chứng được (postback có chữ ký, trạng thái session), không tin dữ liệu client gửi lên.
4. **Mock trước, thật sau — cùng một interface.** Luồng mock và luồng provider thật đi qua cùng một đường code xử lý postback/idempotency/ledger, để khi thay mock bằng provider thật thì logic lõi đã được kiểm chứng.
5. **Ít dữ liệu nhất có thể.** Chỉ thu thập dữ liệu cần cho vận hành và chống lạm dụng hợp pháp; công bố rõ; cho phép người dùng xem/xoá theo chính sách (mục 9).
6. **Mọi hành động admin đều có audit log.** Không có thao tác quản trị "im lặng".
7. **Fail closed cho tiền điểm, fail open có kiểm soát cho hiển thị.** Khi không chắc chắn một postback có hợp lệ hay không: không cộng Xu, ghi log, đưa vào hàng chờ xem xét — thay vì cộng trước rồi thu hồi.
8. **Tách biệt hoàn toàn với AnhDev Store.** Repo, DB, secret, domain, tài khoản vận hành đều riêng. Không dùng lại secret/token của shop cho hệ thống này.
9. **Không hứa hẹn thu nhập.** UI, nội dung giới thiệu, và tài liệu không đưa con số payout/doanh thu; nếu sau này có provider thật, chỉ hiển thị đúng thông tin provider công bố và điều khoản áp dụng.

---

## 3. Kiến trúc hệ thống

### 3.1. Sơ đồ logic (mức thành phần)

```text
                         ┌────────────────────────────────────────────┐
                         │                Người dùng                   │
                         │           (trình duyệt web)                 │
                         └───────────────┬────────────────────────────┘
                                         │ HTTPS
                         ┌───────────────▼────────────────────────────┐
                         │           Web Frontend (SPA/SSR)            │
                         │  - Trang nhiệm vụ / ví Xu / pack / lịch sử  │
                         │  - Admin UI (route riêng, RBAC)             │
                         └───────────────┬────────────────────────────┘
                                         │ REST/JSON (session cookie)
                         ┌───────────────▼────────────────────────────┐
                         │              Backend API                    │
                         │  ┌────────────┐ ┌───────────────────────┐  │
                         │  │ Auth &     │ │ Task Service          │  │
                         │  │ Session    │ │ - tạo task_session    │  │
                         │  ├────────────┤ │ - nhận postback       │  │
                         │  │ Wallet /   │ │ - verify signature    │  │
                         │  │ Ledger     │ ├───────────────────────┤  │
                         │  ├────────────┤ │ Redemption Service    │  │
                         │  │ Pack /     │ │ - random + locking    │  │
                         │  │ Inventory  │ ├───────────────────────┤  │
                         │  ├────────────┤ │ Admin Service + RBAC  │  │
                         │  │ Risk /     │ │ Audit Log             │  │
                         │  │ Rate Limit │ └───────────────────────┘  │
                         │  └────────────┘                            │
                         └───────┬───────────────────┬────────────────┘
                                 │                   │
                    ┌────────────▼───────┐   ┌───────▼─────────────────┐
                    │   PostgreSQL       │   │  Provider Adapter Layer │
                    │  (nguồn sự thật:   │   │  - MockProvider (trước) │
                    │   ledger, sessions,│   │  - ShortlinkProvider    │
                    │   inventory, audit)│   │  - RewardedAdsProvider  │
                    └────────────────────┘   │    (sau, khi đủ điều    │
                                             │     kiện điều khoản)    │
                    ┌────────────────────┐   └───────┬─────────────────┘
                    │ Redis (tuỳ chọn)   │           │ postback/callback
                    │ - rate limit       │   ┌───────▼─────────────────┐
                    │ - cache số dư      │   │ Provider bên ngoài      │
                    │ - khoá ngắn hạn    │   │ (chỉ ở giai đoạn sau)   │
                    └────────────────────┘   └─────────────────────────┘
```

Ghi chú:

- Ở prototype local, có thể gộp frontend + backend thành một tiến trình và dùng SQLite/PostgreSQL local; nhưng **ranh giới module** (Auth, Task, Wallet/Ledger, Redemption, Admin, Risk, Provider Adapter) phải giữ như sơ đồ để migration lên staging không phải viết lại logic lõi (mục 14).
- Redis là tuỳ chọn ở giai đoạn đầu; rate limit và cache có thể bắt đầu bằng DB/bộ nhớ tiến trình, nhưng phải thiết kế interface để thay Redis vào mà không đổi logic nghiệp vụ. Khoá chống trùng **không** được dựa duy nhất vào Redis/bộ nhớ — ràng buộc duy nhất (unique constraint) trong DB mới là hàng rào cuối (mục 5–7).

### 3.2. Thành phần & trách nhiệm

| Thành phần | Trách nhiệm | Không được làm |
|---|---|---|
| Web Frontend | Hiển thị nhiệm vụ, ví, pack, lịch sử; gọi API; hiển thị trạng thái chờ/xác nhận | Tự quyết định cộng Xu; giữ secret provider; tin số dư từ client |
| Auth & Session | Đăng ký/đăng nhập, băm mật khẩu, session cookie an toàn, hết hạn/đăng xuất | Lưu mật khẩu plaintext; dùng chung tài khoản với AnhDev Store |
| Task Service | Tạo `task_session`, sinh token/nonce, nhận & xác thực postback, chuyển trạng thái, kích hoạt cộng Xu qua Ledger | Cộng Xu khi chưa verify signature/idempotency |
| Wallet/Ledger | Ghi ledger append-only, tính/đối soát số dư, chống cộng/trừ trùng | Sửa/xoá dòng ledger đã ghi |
| Pack/Inventory | Quản lý pack, item demo, trạng thái khả dụng | Chứa credential game thật |
| Redemption Service | Trừ Xu + chọn random item + trao item trong một transaction | Trừ Xu mà không trao, hoặc trao mà không trừ, khi lỗi giữa chừng |
| Provider Adapter | Chuẩn hoá sự kiện từ từng provider (mock/thật) về một format nội bộ; verify chữ ký theo từng provider | Để format riêng của provider rò rỉ vào logic lõi |
| Risk/Rate Limit | Giới hạn tần suất, CAPTCHA khi cần, điểm rủi ro, hàng chờ xem xét | Fingerprint xâm phạm; chặn oan không có đường khiếu nại |
| Admin Service | CRUD cấu hình, duyệt hàng chờ, xem audit; mọi thao tác ghi audit log | Thao tác không qua RBAC/audit |
| Observability | Log có cấu trúc, metrics, alert (mục 11) | Log secret, mật khẩu, token đầy đủ |

### 3.3. Luồng chính

**Luồng A — Làm nhiệm vụ mock (giai đoạn đầu):**

1. Người dùng đã đăng nhập mở danh sách nhiệm vụ → chọn nhiệm vụ mock.
2. Frontend gọi `POST /api/tasks/:taskId/sessions` → Backend tạo `task_session` ở trạng thái `started`, sinh `session_token` ngẫu nhiên dùng một lần, đặt hạn hết hạn (ví dụ ngắn, theo cấu hình), trả về URL/trang mock.
3. Người dùng hoàn thành "nhiệm vụ mock" trên trang giả lập (ví dụ chờ đếm ngược, bấm xác nhận — chỉ là giả lập để test luồng, không mô phỏng việc lách provider thật).
4. MockProvider gửi postback tới `POST /api/provider/postback/mock` kèm chữ ký HMAC bằng secret mock nội bộ, chứa `task_session_id`, `event_id` duy nhất, timestamp, kết quả.
5. Backend verify chữ ký + replay window + idempotency (mục 6) → chuyển `task_session` sang `completed` → ghi ledger cộng Xu (mục 5) trong cùng một transaction.
6. Frontend poll hoặc nhận trạng thái mới → hiển thị "+Xu" và số dư mới lấy từ server.

**Luồng B — Nhiệm vụ provider thật (giai đoạn sau, chỉ khi qua cổng mục 16):**

Giống luồng A, khác ở chỗ: bước 3 diễn ra trên trang của provider (shortlink đích / quảng cáo rewarded), bước 4 là postback thật từ provider với cơ chế chữ ký/IP allowlist theo tài liệu chính thức của provider đó. Logic từ bước 5 trở đi **không đổi**.

**Luồng C — Đổi Xu lấy random pack:**

1. Người dùng chọn pack → frontend gọi `POST /api/packs/:packId/redeem` kèm `Idempotency-Key` do client sinh cho lần bấm đó.
2. Backend mở transaction: kiểm tra số dư đủ → khoá các dòng liên quan → chọn ngẫu nhiên một `inventory_item` khả dụng của pack → đánh dấu item đã trao → ghi ledger trừ Xu → tạo `order/redemption` → commit (chi tiết mục 7).
3. Trả về item demo đã nhận; frontend hiển thị kết quả và số dư mới.
4. Nếu bấm đúp / retry cùng `Idempotency-Key`: trả lại kết quả cũ, không trừ thêm, không trao thêm.

**Luồng D — Admin:**

Admin đăng nhập bằng tài khoản có role phù hợp → mọi thao tác (tạo/sửa nhiệm vụ, pack, nạp item demo, duyệt/từ chối hàng chờ rủi ro, điều chỉnh Xu thủ công nếu được phép) đều qua RBAC và ghi `audit_logs` (mục 8). Điều chỉnh Xu thủ công, nếu có, vẫn phải đi qua ledger với loại giao dịch riêng và lý do bắt buộc — không sửa số dư trực tiếp.

### 3.4. Lựa chọn công nghệ (đề xuất, Anh chốt ở mục 18)

Tài liệu này không khoá cứng stack; đề xuất mặc định để prototype đi nhanh mà vẫn migration được:

- **Backend:** một ngôn ngữ/framework mà Anh và Muse đã quen, hỗ trợ transaction DB tốt, validation chặt, và test tự động. Ưu tiên tính đơn giản, ít phụ thuộc.
- **DB:** PostgreSQL cho staging/production; prototype local có thể dùng PostgreSQL local (khuyến nghị, để hành vi locking/unique giống production) hoặc SQLite nếu chỉ test logic một người dùng — nhưng phải ý thức SQLite không kiểm chứng được concurrency thật (mục 14).
- **Frontend:** web responsive, ưu tiên điện thoại; không cần app native.
- **Hàng đợi/job nền (khi cần):** job đối soát số dư, dọn session hết hạn, gửi alert — bắt đầu bằng cron/job đơn giản, chỉ thêm queue khi có nhu cầu thật.
- **Secret:** biến môi trường / secret manager của nền tảng deploy; không commit secret vào repo; secret mock và secret provider thật tách riêng; không dùng lại bất kỳ secret nào của AnhDev Store.

Tiêu chí chọn cuối cùng: chạy được trên máy yếu để dev local, deploy được lên staging rẻ/miễn phí ở giai đoạn thử, và không khoá vào nhà cung cấp nào khiến việc chuyển đi sau này thành viết lại.

### 3.5. Ranh giới tin cậy (trust boundaries)

- **Không tin client:** mọi số liệu Xu, kết quả nhiệm vụ, kết quả random từ client đều bị bỏ qua; server tự tính.
- **Không tin postback cho đến khi verify:** chữ ký, timestamp, idempotency, trạng thái session đều phải qua trước khi cộng Xu.
- **Không tin admin tuyệt đối:** RBAC phân quyền, audit log bất biến tương đối (append-only), thao tác nhạy cảm cần lý do và có thể cần hai người duyệt ở giai đoạn sau.
- **Provider là bên ngoài:** dữ liệu từ provider được coi là đầu vào không tin cậy — validate schema, giới hạn kích thước, không thực thi nội dung provider gửi.

---

## 4. Mô hình dữ liệu

Quy ước chung:

- Mọi bảng có `id` (UUID hoặc bigint tự tăng — chốt một kiểu và dùng nhất quán), `created_at`, `updated_at` (UTC trong DB, hiển thị theo Asia/Saigon ở frontend).
- Tiền điểm Xu dùng **số nguyên** (không dùng float) để tránh sai số làm tròn. Nếu sau này cần đơn vị nhỏ hơn, thêm cột scale rõ ràng thay vì đổi sang float.
- Trạng thái dùng enum có kiểm soát ở tầng ứng dụng + ràng buộc CHECK ở DB khi khả thi.
- Xoá mềm (soft delete) cho dữ liệu nghiệp vụ cần truy vết; không xoá cứng ledger/audit.
- Mọi khoá ngoại có index; mọi cột dùng cho idempotency/unique đều có unique constraint thật trong DB (không chỉ kiểm tra ở code).

### 4.1. `users`

| Cột | Kiểu / ràng buộc | Ghi chú |
|---|---|---|
| `id` | PK | |
| `email` hoặc `username` | unique, not null | Chốt một định danh đăng nhập chính; chuẩn hoá chữ thường cho email |
| `password_hash` | not null | Băm bằng thuật toán mạnh (Argon2id/bcrypt), kèm tham số; không bao giờ lưu plaintext |
| `display_name` | nullable | Tên hiển thị, không chứa thông tin nhạy cảm |
| `role` | enum: `user`, `support`, `admin`, `super_admin` | Mặc định `user`; nâng quyền chỉ qua quy trình admin có audit |
| `status` | enum: `active`, `suspended`, `banned`, `deleted` | Người dùng bị khoá không làm nhiệm vụ/đổi thưởng được |
| `email_verified_at` | nullable timestamp | Bắt buộc xác minh trước khi nhận Xu từ provider thật (giai đoạn sau) |
| `consent_version`, `consented_at` | nullable | Phiên bản điều khoản/privacy đã đồng ý (mục 9) |
| `created_at`, `updated_at`, `last_login_at` | timestamp | |

Không lưu: mật khẩu game, token dịch vụ ngoài, số giấy tờ tuỳ thân — trừ khi một yêu cầu pháp lý/provider cụ thể sau này buộc phải có và đã có đánh giá privacy riêng.

### 4.2. `sessions` (phiên đăng nhập)

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `user_id` | FK → `users` |
| `session_token_hash` | Chỉ lưu **hash** của token; token gốc chỉ nằm trong cookie `HttpOnly`, `Secure`, `SameSite` phù hợp |
| `expires_at` | Hạn tuyệt đối; có cơ chế gia hạn trượt có giới hạn nếu cần |
| `revoked_at` | Thu hồi khi đăng xuất/đổi mật khẩu/admin khoá tài khoản |
| `ip_address`, `user_agent` | Chỉ lưu nếu đã công bố trong privacy và cần cho bảo mật phiên; cân nhắc rút gọn/ẩn một phần và thời hạn lưu (mục 9) |
| `created_at`, `last_seen_at` | |

### 4.3. `wallets` và `ledger_entries` (ví & sổ cái Xu)

`wallets` — một dòng cho mỗi người dùng (có thể mở rộng nhiều loại điểm sau này, nhưng giai đoạn đầu chỉ một loại Xu):

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `user_id` | FK, **unique** |
| `balance_cached` | Số dư cache (số nguyên, `>= 0`); chỉ là cache — nguồn sự thật là ledger |
| `version` | Số phiên bản cho optimistic locking khi cập nhật cache |
| `updated_at` | |

`ledger_entries` — **append-only**, chi tiết cơ chế ở mục 5:

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `wallet_id`, `user_id` | FK |
| `entry_type` | enum: `task_reward`, `pack_redemption`, `admin_adjustment`, `reversal`, `expiry` (nếu có chính sách hết hạn Xu — cần Anh chốt), `system_correction` |
| `amount` | Số nguyên có dấu: dương = cộng, âm = trừ; **không bao giờ bằng 0** |
| `balance_after` | Số dư sau dòng này (phục vụ đối soát/hiển thị lịch sử) |
| `reference_type`, `reference_id` | Trỏ tới nguồn: `task_session`, `redemption`, `admin_action`… |
| `idempotency_key` | **Unique** trên phạm vi phù hợp (mục 5.3) — hàng rào chống cộng/trừ trùng |
| `reason` | Lý do người đọc được; bắt buộc với `admin_adjustment`/`reversal` |
| `created_by` | `system` / `provider:<tên>` / `admin:<id>` |
| `created_at` | Không có `updated_at` — dòng ledger không sửa |

### 4.4. `tasks` (định nghĩa nhiệm vụ)

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `code` | Mã nội bộ unique, ổn định |
| `title`, `description` | Nội dung hiển thị cho người dùng; không hứa hẹn thu nhập |
| `provider` | enum: `mock_shortlink`, `mock_rewarded_ad`, và sau này tên provider thật |
| `reward_xu` | Số Xu thưởng khi hoàn thành hợp lệ (số nguyên dương) — giá trị demo/cấu hình, không phải cam kết payout |
| `status` | `draft`, `active`, `paused`, `archived` |
| `cooldown_seconds` | Thời gian chờ giữa hai lần làm cùng nhiệm vụ |
| `daily_limit_per_user`, `total_limit` | Giới hạn chống lạm dụng (nullable = không giới hạn, nhưng mặc định nên có giới hạn) |
| `starts_at`, `ends_at` | Khung thời gian hiệu lực |
| `config` | JSON cấu hình riêng của provider (không chứa secret — secret nằm ở biến môi trường/secret manager) |
| `created_at`, `updated_at` | Mọi thay đổi cấu hình ghi audit |

### 4.5. `task_sessions` (một lượt làm nhiệm vụ)

| Cột | Ghi chú |
|---|---|
| `id` | PK; dùng làm định danh gửi kèm sang provider/mock |
| `user_id`, `task_id` | FK |
| `status` | `started`, `pending_verification`, `completed`, `rejected`, `expired`, `cancelled` |
| `session_token_hash` | Hash của token dùng một lần gắn với lượt này |
| `reward_xu_snapshot` | Xu thưởng **chốt tại thời điểm tạo session** — admin sửa `tasks.reward_xu` sau đó không làm thay đổi lượt đang chạy |
| `started_at`, `expires_at`, `completed_at` | Hết hạn thì postback đến muộn bị từ chối/đưa xem xét theo chính sách (mục 6) |
| `provider_event_id` | Định danh sự kiện phía provider khi hoàn thành (nullable đến lúc có postback) |
| `risk_flags` | JSON/cờ rủi ro tại thời điểm xét (mục 10) |
| `created_at`, `updated_at` | |

Ràng buộc quan trọng: một `task_session` chỉ được chuyển sang `completed` **một lần**; chuyển trạng thái dùng điều kiện `WHERE status = 'started'` (hoặc `pending_verification`) để hai postback song song không cùng thắng (mục 6.4).

### 4.6. `provider_events` (sự kiện/postback thô từ provider)

Lưu mọi postback nhận được — kể cả postback bị từ chối — để đối soát và điều tra:

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `provider` | Tên provider/mock |
| `provider_event_id` | ID sự kiện phía provider; **unique cùng `provider`** — chống xử lý trùng ở tầng sự kiện |
| `task_session_id` | FK nullable (postback lạ không khớp session vẫn lưu để điều tra, không cộng Xu) |
| `event_type` | `completed`, `rejected`, `chargeback`/`reversed` (nếu provider có cơ chế thu hồi), … |
| `signature_valid` | Boolean kết quả verify |
| `received_at`, `provider_timestamp` | Thời điểm nhận và timestamp provider gửi (để kiểm tra replay window) |
| `raw_payload` | JSON thô đã lọc secret; giới hạn kích thước; không lưu header chứa secret |
| `processing_status` | `received`, `processed`, `duplicate`, `rejected`, `pending_review` |
| `processing_note` | Lý do từ chối/đưa xem xét |
| `created_at` | Append-only về bản chất; chỉ cập nhật `processing_status` theo máy trạng thái |

### 4.7. `packs` (gói random)

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `code`, `title`, `description` | Hiển thị cho người dùng; mô tả rõ là phần thưởng demo |
| `cost_xu` | Xu cần để đổi một lượt (số nguyên dương) |
| `status` | `draft`, `active`, `paused`, `archived` |
| `starts_at`, `ends_at` | Khung hiệu lực |
| `created_at`, `updated_at` | Thay đổi ghi audit |

Nếu sau này pack có trọng số (weight) theo nhóm item, trọng số phải được công bố minh bạch cho người dùng ở mức phù hợp và lưu trong cấu hình có audit — không âm thầm thay đổi tỉ lệ sau khi người dùng đã tích Xu dựa trên mô tả cũ mà không thông báo.

### 4.8. `inventory_items` (vật phẩm demo trong kho)

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `pack_id` | FK → `packs` |
| `item_type` | Loại vật phẩm demo (ví dụ: `demo_code`, `virtual_badge`, `digital_content`) |
| `title`, `description` | Tên/mô tả hiển thị |
| `payload` | Nội dung trao cho người nhận (ví dụ mã demo do hệ thống sinh). **Tuyệt đối không chứa username/password/token của bất kỳ tài khoản thật nào.** Nếu payload là mã dùng một lần, cân nhắc mã hoá khi lưu và chỉ hiển thị cho đúng người nhận |
| `status` | `available`, `reserved`, `delivered`, `disabled` |
| `delivered_to_user_id`, `delivered_at` | Chỉ điền khi đã trao |
| `created_at`, `updated_at` | Nạp/thu hồi item ghi audit |

### 4.9. `orders` / `redemptions` (lượt đổi Xu lấy random)

Chọn một tên và dùng nhất quán; tài liệu này dùng `redemptions`:

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `user_id`, `pack_id` | FK |
| `inventory_item_id` | FK, **unique** — một item chỉ thuộc về tối đa một redemption |
| `cost_xu_snapshot` | Giá Xu chốt tại thời điểm đổi |
| `ledger_entry_id` | FK tới dòng ledger trừ Xu tương ứng |
| `idempotency_key` | **Unique theo `user_id`** — chống bấm đúp/retry (mục 7) |
| `status` | `completed`, `failed`, `refunded` (nếu có chính sách hoàn Xu khi lỗi hệ thống — hoàn bằng dòng ledger `reversal`, không xoá redemption) |
| `created_at` | |

### 4.10. `audit_logs`

| Cột | Ghi chú |
|---|---|
| `id` | PK |
| `actor_type`, `actor_id` | `admin`/`system`/`provider` + định danh |
| `action` | Ví dụ: `task.create`, `pack.update`, `inventory.import`, `wallet.admin_adjustment`, `user.suspend`, `risk.approve` |
| `target_type`, `target_id` | Đối tượng bị tác động |
| `before`, `after` | JSON trạng thái trước/sau (lọc bỏ secret/mật khẩu) |
| `reason` | Lý do; bắt buộc với thao tác nhạy cảm |
| `ip_address`, `user_agent` | Theo chính sách privacy đã công bố |
| `created_at` | Append-only; không sửa/xoá qua ứng dụng |

### 4.11. Bảng phụ trợ (khi cần)

- `rate_limit_buckets` hoặc dùng Redis: đếm theo khoá (user/IP/endpoint) và cửa sổ thời gian (mục 10).
- `risk_reviews`: hàng chờ xem xét thủ công cho postback/tài khoản bị gắn cờ — gồm trạng thái, người duyệt, quyết định, lý do.
- `captcha_challenges` (nếu tự quản): hoặc dựa vào nhà cung cấp CAPTCHA và chỉ lưu kết quả xác thực + thời điểm.
- `consent_records`: lịch sử đồng ý điều khoản/privacy theo phiên bản (nếu cần chi tiết hơn cột trên `users`).
- `job_runs`: lịch sử job đối soát/backup để observability (mục 11–12).

### 4.12. Quan hệ chính (tóm tắt)

```text
users 1—1 wallets 1—n ledger_entries
users 1—n sessions
users 1—n task_sessions n—1 tasks
task_sessions 1—n provider_events        (một session có thể nhận nhiều postback; chỉ một lần cộng Xu)
users 1—n redemptions n—1 packs 1—n inventory_items
redemptions 1—1 inventory_items          (unique)
redemptions 1—1 ledger_entries           (dòng trừ Xu)
task_sessions 1—0..1 ledger_entries      (dòng cộng Xu khi completed)
audit_logs: ghi mọi thao tác admin/system nhạy cảm, trỏ tới target bất kỳ
```

---

## 5. Ledger Xu append-only & chống cộng trùng

### 5.1. Nguyên tắc append-only

- `ledger_entries` chỉ có thao tác **INSERT**. Ứng dụng không có đường code UPDATE/DELETE trên bảng này; quyền DB của tài khoản ứng dụng nên bị thu hẹp tương ứng ở staging/production nếu nền tảng cho phép.
- Sai sót được sửa bằng **dòng bù trừ** (`reversal` / `system_correction`) trỏ về dòng gốc qua `reference_type`/`reference_id`, kèm lý do — không bao giờ sửa dòng cũ.
- `wallets.balance_cached` là cache để đọc nhanh; nó phải luôn bằng tổng `amount` của ledger của ví đó. Job đối soát (mục 5.5) kiểm tra định kỳ và báo alert nếu lệch.

### 5.2. Ghi ledger trong transaction

Mọi thao tác cộng/trừ Xu diễn ra trong **một DB transaction** gồm tối thiểu:

1. Khoá dòng `wallets` của người dùng (`SELECT ... FOR UPDATE`) để tuần tự hoá các biến động trên cùng một ví.
2. Kiểm tra điều kiện nghiệp vụ (số dư đủ khi trừ; session chưa completed khi cộng; giới hạn ngày…).
3. INSERT dòng `ledger_entries` với `idempotency_key` xác định.
4. Cập nhật `wallets.balance_cached` và `version` trong cùng transaction.
5. Cập nhật trạng thái liên quan (`task_sessions.status`, `inventory_items.status`, tạo `redemptions`…) trong cùng transaction.
6. Commit. Bất kỳ bước nào lỗi → rollback toàn bộ: không có trạng thái "đã trừ Xu mà chưa trao item" hay "đã cộng Xu mà session chưa completed".

### 5.3. Idempotency key cho ledger

- Mỗi nguyên nhân biến động Xu có một khoá xác định, suy ra từ nguồn của nó — không sinh ngẫu nhiên mỗi lần retry:
  - Cộng Xu từ nhiệm vụ: `task_reward:<task_session_id>` (một session chỉ cộng một lần).
  - Trừ Xu đổi pack: `pack_redemption:<user_id>:<client_idempotency_key>` (client sinh một khoá cho mỗi lần bấm đổi; retry giữ nguyên khoá).
  - Điều chỉnh admin: `admin_adjustment:<audit_log_id>` hoặc khoá do admin UI sinh cho mỗi lần submit.
  - Hoàn bù: `reversal:<ledger_entry_id_gốc>`.
- Cột `idempotency_key` có **unique constraint**. Nếu INSERT trùng khoá: transaction hiện tại bị huỷ/đánh dấu duplicate, hệ thống đọc lại dòng ledger đã tồn tại và trả về kết quả cũ (thành công như lần đầu) thay vì cộng/trừ lần nữa.
- Kiểm tra "đã tồn tại chưa" ở tầng code chỉ để trả thông điệp thân thiện; **unique constraint mới là hàng rào thật** khi hai request chạy song song.

### 5.4. Chống số dư âm & cộng vượt giới hạn

- Trừ Xu: chỉ thực hiện khi `balance_cached >= cost` ngay trong transaction đã khoá ví; thêm ràng buộc CHECK `balance_cached >= 0` ở DB làm hàng rào cuối.
- Cộng Xu: kiểm tra giới hạn theo nhiệm vụ/ngày/tổng trong cùng transaction hoặc bằng truy vấn đếm trên dữ liệu đã commit kèm khoá phù hợp, để hai postback song song không cùng lách giới hạn.
- Không cho phép `amount = 0`; không cho phép cộng Xu từ nguồn không có `reference` truy vết được.

### 5.5. Đối soát (reconciliation)

- Job định kỳ (và chạy tay được): với mỗi ví, so `balance_cached` với `SUM(ledger_entries.amount)`; so `balance_after` của dòng cuối với số dư cache; kiểm tra mỗi `task_session` completed có đúng một dòng `task_reward`; mỗi `redemption` completed có đúng một dòng trừ và một item đã trao.
- Lệch đối soát = sự cố nghiêm trọng: dừng cộng/trừ tự động cho phạm vi bị ảnh hưởng nếu cần, alert ngay (mục 11), điều tra bằng audit/provider_events trước khi ghi dòng bù trừ.
- Báo cáo đối soát lưu lại theo lần chạy (`job_runs`) để biết lần cuối hệ thống "sạch" là khi nào.

### 5.6. Hiển thị lịch sử cho người dùng

- Trang ví hiển thị lịch sử ledger của chính người dùng: thời gian (Asia/Saigon), loại biến động, số Xu +/−, số dư sau, mô tả nguồn (tên nhiệm vụ/pack). Không hiển thị idempotency key hay thông tin nội bộ chống lạm dụng.

---

## 6. Task session, postback, idempotency, signature & replay window

### 6.1. Vòng đời task session

```text
started ──postback hợp lệ──▶ completed        (cộng Xu đúng một lần)
   │  └──postback bị từ chối──▶ rejected      (không cộng; có lý do)
   │  └──quá hạn──────────────▶ expired       (không cộng tự động)
   └──người dùng huỷ──────────▶ cancelled
started ──cần xem xét─────────▶ pending_verification ──duyệt──▶ completed
                                                     └──từ chối──▶ rejected
```

- Session có hạn ngắn hợp lý theo loại nhiệm vụ (cấu hình theo task; mock có thể ngắn để test hết hạn). Hết hạn không có nghĩa là "mất trắng" nếu provider thật báo hoàn thành muộn vì lý do chính đáng — chính sách xử lý postback muộn phải được định nghĩa trước khi bật provider thật (mục 18), mặc định an toàn là đưa vào `pending_review` thay vì tự cộng.
- Mỗi người dùng có giới hạn số session `started` đồng thời cho cùng một task để tránh tạo session ồ ạt.
- Cooldown và giới hạn ngày tính từ các session `completed` (và cân nhắc tính cả `pending_verification` để tránh lách bằng cách treo nhiều session).

### 6.2. Postback endpoint

- Endpoint riêng cho từng provider: `POST /api/provider/postback/<provider>` (mock cũng dùng đúng khuôn này).
- Endpoint này **không** dùng session đăng nhập của người dùng; nó xác thực bằng chữ ký provider (và IP allowlist nếu provider hỗ trợ/công bố dải IP).
- Giới hạn kích thước body, validate schema chặt, timeout ngắn, trả mã trạng thái theo đúng quy ước provider yêu cầu (một số provider retry khi không nhận được mã/ nội dung xác nhận đúng định dạng — phải đọc tài liệu chính thức của provider đó trước khi tích hợp).
- Mọi postback — hợp lệ hay không — đều ghi `provider_events` (đã lọc secret) trước/song song quá trình xử lý, để không mất dấu vết khi điều tra.

### 6.3. Signature verification

- Mock: HMAC-SHA256 (hoặc thuật toán tương đương) bằng secret mock nội bộ, ký trên chuỗi chuẩn hoá gồm các trường quan trọng (`provider_event_id`, `task_session_id`, `event_type`, `timestamp`, số Xu nếu có). So sánh chữ ký bằng hàm constant-time.
- Provider thật: dùng **đúng** cơ chế tài liệu chính thức của provider quy định (HMAC, hash kèm secret, chữ ký bất đối xứng, IP allowlist…). Không tự chế cơ chế thay thế, không bỏ qua bước verify vì "provider này chắc không ai giả".
- Secret postback lưu ở biến môi trường/secret manager, tách theo môi trường (local/staging/production) và theo provider; có kế hoạch xoay secret (rotation) mà không làm gián đoạn: hỗ trợ hai secret song song trong cửa sổ chuyển đổi nếu provider cho phép.
- Chữ ký sai → không cộng Xu, ghi `provider_events` với `signature_valid = false`, tăng metric/alert nếu tần suất bất thường (dấu hiệu dò quét/tấn công).

### 6.4. Idempotency & chống xử lý trùng postback

Ba lớp hàng rào, lớp sau mạnh hơn lớp trước:

1. **Tầng sự kiện:** unique `(provider, provider_event_id)` trên `provider_events`. Postback gửi lại cùng `event_id` → nhận diện duplicate, trả xác nhận thành công theo quy ước provider (để provider ngừng retry) nhưng **không** xử lý lại.
2. **Tầng session:** chuyển trạng thái có điều kiện — chỉ request nào đổi được `task_sessions` từ `started`/`pending_verification` sang `completed` mới được cộng Xu; request thua cuộc thấy trạng thái đã `completed` và dừng. Việc này xử lý cả trường hợp provider gửi hai `event_id` khác nhau cho cùng một session.
3. **Tầng ledger:** unique `idempotency_key = task_reward:<task_session_id>` (mục 5.3). Dù hai lớp trên có sơ hở, DB vẫn chặn dòng cộng thứ hai.

Cả ba lớp phải được kiểm chứng bằng test tự động: gửi cùng postback 2 lần, gửi 10 postback song song, gửi postback sau khi session đã completed/expired/rejected.

### 6.5. Replay window

- Postback phải chứa `timestamp` của provider; server từ chối (hoặc đưa xem xét) nếu lệch quá cửa sổ cho phép so với giờ server — cửa sổ chốt theo tài liệu provider và độ trễ thực tế quan sát được ở staging, mặc định chặt (theo phút, không theo ngày) cho mock.
- Đồng hồ server đồng bộ NTP; log độ lệch timestamp để phát hiện provider/server lệch giờ trước khi nó thành sự cố cộng Xu.
- Replay một postback cũ hợp lệ (đúng chữ ký nhưng quá cửa sổ) không được cộng Xu; kết hợp với idempotency ở mục 6.4, việc bắt/gửi lại postback không tạo thêm Xu.
- Nonce/`event_id` đã xử lý được giữ lại đủ lâu (theo chính sách lưu trữ mục 9) để replay trong cửa sổ lưu trữ luôn bị nhận diện.

### 6.6. Thứ tự kiểm tra khi nhận postback

1. Giới hạn kích thước/định dạng → parse schema.
2. Ghi `provider_events` (trạng thái `received`) — nếu trùng `(provider, provider_event_id)` thì đánh dấu duplicate và dừng.
3. Verify chữ ký (+ IP allowlist nếu có). Sai → `rejected`, dừng.
4. Kiểm tra replay window. Ngoài cửa sổ → `rejected`/`pending_review` theo chính sách, dừng.
5. Khớp `task_session`: tồn tại, thuộc đúng task/provider, chưa hết hạn (hoặc xử lý muộn theo chính sách), trạng thái cho phép hoàn thành. Không khớp → `rejected`/`pending_review`, dừng.
6. Kiểm tra risk/giới hạn (mục 10): nếu bị gắn cờ → `pending_verification` + hàng chờ duyệt, chưa cộng.
7. Transaction: chuyển session → `completed`, ghi ledger cộng Xu, cập nhật ví, đánh dấu event `processed` — tất cả hoặc không gì cả.
8. Trả xác nhận đúng định dạng provider yêu cầu.

### 6.7. Chargeback / thu hồi từ provider

Một số provider có thể báo sự kiện thu hồi (gian lận bị phát hiện phía họ, quảng cáo bị huỷ…). Thiết kế sẵn:

- Nhận `event_type` thu hồi qua cùng endpoint, verify chữ ký như thường.
- Nếu Xu chưa tiêu: ghi dòng ledger `reversal` trừ lại, session chuyển trạng thái phù hợp, thông báo người dùng kèm lý do và đường khiếu nại.
- Nếu Xu đã tiêu vào pack: **không** tự ý trừ âm số dư hay thu hồi item demo đã trao nếu chưa có chính sách Anh chốt; đưa vào hàng chờ xử lý thủ công với đầy đủ dấu vết. Chính sách này phải chốt trước khi bật provider thật (mục 18).
- Mock phải mô phỏng được sự kiện thu hồi để test luồng này trước.

---

## 7. Random inventory: transaction & locking

### 7.1. Yêu cầu đúng đắn

Một lượt đổi pack phải đồng thời thoả:

- Người dùng đủ Xu tại thời điểm đổi.
- Item được chọn là item `available` thuộc đúng pack, và **chỉ một** người nhận được item đó.
- Xu bị trừ đúng một lần, đúng `cost_xu_snapshot`.
- Lỗi giữa chừng không để lại trạng thái nửa vời.
- Retry/bấm đúp không tạo lượt đổi thứ hai.
- Tính ngẫu nhiên không bị client thao túng và không đoán trước được từ bên ngoài.

### 7.2. Transaction đổi thưởng (chuẩn)

Trong **một** DB transaction:

1. Kiểm tra idempotency: đã có `redemption` với `(user_id, idempotency_key)` chưa? Có → trả kết quả cũ, kết thúc (không mở transaction ghi mới).
2. Khoá dòng `wallets` của người dùng (`FOR UPDATE`); kiểm tra `balance_cached >= cost_xu`. Không đủ → rollback, trả lỗi "không đủ Xu" (không ghi ledger).
3. Chọn item: truy vấn các item `available` của pack với khoá dòng và bỏ qua dòng đang bị khoá bởi transaction khác (kiểu `FOR UPDATE SKIP LOCKED` trên PostgreSQL), chọn ngẫu nhiên **một** item trong tập ứng viên. Cách chọn phải tránh thiên lệch rõ rệt và tránh quét toàn bảng khi inventory lớn (ví dụ: lấy một tập ứng viên giới hạn theo thứ tự ngẫu nhiên ở DB, hoặc chọn theo offset ngẫu nhiên trên danh sách id khả dụng đã khoá — chốt cách cụ thể khi cài đặt kèm test phân phối cơ bản).
4. Nếu không còn item khả dụng → rollback (không trừ Xu), trả lỗi "pack đã hết phần thưởng".
5. Cập nhật item: `status = delivered`, `delivered_to_user_id`, `delivered_at` — với điều kiện `WHERE status = 'available'`; kiểm tra đúng 1 dòng bị ảnh hưởng.
6. INSERT ledger trừ Xu với `idempotency_key = pack_redemption:<user_id>:<client_key>`, cập nhật `balance_cached`.
7. INSERT `redemptions` liên kết user/pack/item/ledger.
8. Commit. Trả item demo + số dư mới.

Hàng rào DB bổ trợ: unique `redemptions.inventory_item_id`, unique `(user_id, idempotency_key)` trên `redemptions`, unique ledger idempotency key, CHECK số dư không âm.

### 7.3. Nguồn ngẫu nhiên

- Dùng bộ sinh số ngẫu nhiên an toàn mật mã của hệ điều hành/thư viện chuẩn (CSPRNG) ở phía server; không dùng `Math.random()`/hàm ngẫu nhiên yếu cho quyết định trao thưởng, không seed từ thời gian/id người dùng.
- Không để client gửi "item mong muốn", seed, hay bất kỳ tham số nào ảnh hưởng kết quả random.
- Ghi lại trong redemption/audit đủ thông tin để điều tra tranh chấp (item nào, lúc nào, pack nào, giá bao nhiêu) mà không cần lưu seed.

### 7.4. Hết hàng, pack tạm dừng, giá thay đổi

- Pack `paused`/`archived` hoặc ngoài khung thời gian: từ chối đổi, không trừ Xu.
- Admin đổi `cost_xu`: chỉ áp dụng cho lượt đổi mới; `cost_xu_snapshot` của lượt cũ giữ nguyên.
- Inventory sắp hết: metric/alert cho admin (mục 11); frontend hiển thị trạng thái hết hàng dựa trên dữ liệu server, không hứa "sắp có hàng" nếu chưa chắc.

### 7.5. Test bắt buộc cho random/locking

- Hai người dùng đổi cùng lúc khi pack còn đúng 1 item: đúng một người thành công, người còn lại nhận lỗi hết hàng và **không** bị trừ Xu.
- Một người bấm đổi 10 lần song song cùng idempotency key: đúng một redemption, một lần trừ.
- Một người đổi hai pack song song khi số dư chỉ đủ một: đúng một thành công, số dư không âm.
- Kill tiến trình giữa transaction (test ở local/staging): không có trạng thái nửa vời sau khi khởi động lại.

---

## 8. Admin & RBAC

### 8.1. Vai trò đề xuất

| Role | Quyền điển hình | Không được |
|---|---|---|
| `user` | Làm nhiệm vụ, đổi pack, xem lịch sử của mình | Xem dữ liệu người khác; truy cập route admin |
| `support` | Xem (read-only) thông tin người dùng/ledger/session để hỗ trợ; ghi chú xử lý | Sửa cấu hình, điều chỉnh Xu, duyệt risk một mình (tuỳ chính sách) |
| `admin` | CRUD task/pack/inventory demo, duyệt hàng chờ risk, tạm dừng task/pack, khoá/mở tài khoản | Nâng quyền super_admin; xoá audit/ledger |
| `super_admin` | Toàn quyền gồm quản lý role, điều chỉnh Xu thủ công (có lý do + audit), cấu hình hệ thống nhạy cảm | Vẫn không sửa/xoá ledger/audit trực tiếp |

Nguyên tắc: quyền tối thiểu (least privilege); mặc định không có quyền; kiểm tra quyền ở **server** cho từng endpoint (ẩn nút ở frontend không phải là bảo mật).

### 8.2. Bảo vệ tài khoản admin

- Mật khẩu mạnh riêng cho hệ thống này (không dùng lại mật khẩu AnhDev Store hay dịch vụ khác).
- Bắt buộc xác thực hai lớp (2FA/TOTP) cho `admin`/`super_admin` trước khi hệ thống mở cho người dùng thật.
- Session admin hết hạn ngắn hơn session thường; thao tác nhạy cảm (điều chỉnh Xu, nâng quyền, xoá/khoá hàng loạt) yêu cầu xác nhận lại mật khẩu/2FA.
- Route admin tách riêng, không index, có rate limit đăng nhập chặt và alert khi đăng nhập admin bất thường.
- Không có tài khoản admin dùng chung; mỗi người một tài khoản để audit có ý nghĩa.

### 8.3. Audit bắt buộc

Mọi thao tác ghi của admin/support đều tạo `audit_logs` (mục 4.10) trong cùng transaction với thay đổi (nếu thay đổi rollback thì audit của thay đổi đó cũng không tồn tại — hoặc ghi audit dạng "attempted/failed" riêng nếu cần truy vết lần thử). Điều chỉnh Xu thủ công: bắt buộc lý do, đi qua ledger `admin_adjustment`, hiển thị trong lịch sử của người dùng với mô tả minh bạch.

### 8.4. Hàng chờ xử lý thủ công

- `risk_reviews`: postback bị gắn cờ, tài khoản nghi multi-account, sự kiện thu hồi khi Xu đã tiêu, khiếu nại người dùng.
- Mỗi mục có: bằng chứng liên quan (link tới session/event/ledger), người xử lý, quyết định, lý do, thời điểm. Quyết định duyệt cộng Xu vẫn đi qua đúng đường ledger/idempotency như tự động — không có đường tắt.
- SLA xử lý và mẫu thông báo người dùng cần Anh chốt trước khi mở thật (mục 18).

---

## 9. Anti-multi-account hợp pháp, consent & privacy

### 9.1. Ranh giới hợp pháp/minh bạch

Mục tiêu: giảm lạm dụng (một người tạo nhiều tài khoản để farm Xu) bằng biện pháp **tương xứng, công bố rõ, và tôn trọng quyền riêng tư**:

Được làm (khi đã công bố trong điều khoản/privacy):

- Yêu cầu xác minh email trước khi nhận Xu từ provider thật / đổi pack giá trị cao.
- Giới hạn theo tài khoản: cooldown, giới hạn nhiệm vụ/ngày, giới hạn đổi pack/ngày.
- Rate limit theo IP ở mức chống lạm dụng (mục 10), với ngưỡng không chặn oan mạng dùng chung (trường học, quán net, NAT nhà mạng).
- Tín hiệu rủi ro tổng hợp ở mức hành vi trong hệ thống của mình: tốc độ hoàn thành bất thường, mẫu postback bất thường, nhiều tài khoản cùng dùng một định danh thanh toán/thiết bị **đã được người dùng đồng ý cung cấp** — và chỉ dùng để đưa vào xem xét thủ công, không tự động kết tội.
- Điều khoản sử dụng nói rõ: một người một tài khoản (nếu Anh chốt chính sách này), hậu quả khi vi phạm, và đường khiếu nại khi bị xử lý oan.

Không làm:

- **Fingerprint xâm phạm lén**: canvas/audio/font/WebGL fingerprint, thu thập danh sách extension/font, hay bất kỳ kỹ thuật nhận diện thiết bị nào mà người dùng không được thông báo và đồng ý rõ ràng.
- Theo dõi xuyên trang web, mua/bán dữ liệu, chia sẻ dữ liệu cho bên thứ ba ngoài provider nhiệm vụ đã công bố và nhà cung cấp hạ tầng cần thiết.
- Thu thập giấy tờ tuỳ thân, vị trí chính xác, danh bạ, hay dữ liệu không cần thiết cho vận hành.
- Chặn/khoá hàng loạt chỉ dựa trên một tín hiệu yếu (ví dụ trùng IP) mà không có xem xét và khiếu nại.

### 9.2. Consent & privacy

- Trang điều khoản sử dụng + chính sách quyền riêng tư viết bằng tiếng Việt dễ hiểu, nêu: dữ liệu nào được thu thập (tài khoản, lịch sử nhiệm vụ/ledger, log bảo mật, IP/user-agent nếu có), mục đích, thời hạn lưu, bên thứ ba liên quan (provider nhiệm vụ, CAPTCHA, hạ tầng), quyền của người dùng (xem, sửa, xoá tài khoản/dữ liệu theo chính sách và pháp luật áp dụng).
- Đăng ký yêu cầu đồng ý rõ ràng (checkbox không tick sẵn) với phiên bản điều khoản hiện hành; lưu `consent_version`/`consented_at`. Thay đổi điều khoản quan trọng → thông báo và xin đồng ý lại trước khi tiếp tục làm nhiệm vụ.
- Cookie: chỉ cookie cần thiết cho đăng nhập/bảo mật theo mặc định; cookie phân tích/marketing (nếu sau này có) phải có cơ chế đồng ý riêng và tắt được.
- Xoá tài khoản: quy trình rõ ràng — vô hiệu hoá đăng nhập, ẩn danh/xoá dữ liệu cá nhân theo chính sách, nhưng giữ lại bản ghi ledger/audit đã ẩn danh ở mức cần cho đối soát/chống gian lận theo thời hạn công bố. Không hứa xoá tuyệt đối những gì pháp luật/đối soát buộc giữ, và nói rõ điều đó.
- Bảo mật dữ liệu cá nhân: mã hoá khi truyền (HTTPS), kiểm soát truy cập nội bộ theo RBAC, không xuất dữ liệu người dùng ra file không kiểm soát.

### 9.3. Xử lý nghi ngờ multi-account

Quy trình chuẩn: tín hiệu → gắn cờ → giới hạn tạm thời tương xứng (ví dụ chờ duyệt postback) → xem xét thủ công → quyết định có lý do → thông báo người dùng → khiếu nại được. Thu hồi Xu chỉ theo chính sách đã công bố và bằng dòng ledger bù trừ có truy vết, không trừ âm lặng lẽ.

---

## 10. Rate limit / CAPTCHA / risk scoring

### 10.1. Rate limit

Áp dụng theo nhiều chiều, ngưỡng cấu hình được và có metric khi chạm ngưỡng:

| Bề mặt | Chiều giới hạn | Ghi chú |
|---|---|---|
| Đăng ký / đăng nhập | IP + định danh tài khoản | Chống dò mật khẩu/tạo tài khoản hàng loạt; khoá tạm tăng dần |
| Tạo task session | User + IP | Chống tạo session ồ ạt |
| Postback endpoint | Provider + IP nguồn | Bảo vệ endpoint nhưng không chặn oan provider thật; ưu tiên verify chữ ký |
| Đổi pack | User | Chống bấm spam; idempotency vẫn là hàng rào chính |
| API nói chung | User/IP | Giới hạn tổng, trả `429` kèm `Retry-After` |

Triển khai: bắt đầu bằng bộ đếm trong DB/bộ nhớ cho prototype; khi chạy nhiều tiến trình/máy, chuyển sang Redis hoặc rate limit ở tầng proxy/CDN. Thông điệp lỗi cho người dùng không tiết lộ chi tiết cơ chế chống lạm dụng.

### 10.2. CAPTCHA

- Kích hoạt theo rủi ro (đăng ký hàng loạt, đăng nhập thất bại nhiều, tạo session bất thường) thay vì bắt mọi người giải CAPTCHA mọi lúc.
- Chọn nhà cung cấp CAPTCHA tôn trọng privacy ở mức chấp nhận được, công bố trong privacy policy; có phương án thay thế cho người dùng không giải được CAPTCHA (ví dụ chờ duyệt thủ công) để không khoá oan.
- Kết quả CAPTCHA chỉ là một tín hiệu; không thay thế idempotency/ledger/locking.

### 10.3. Risk scoring

- Điểm rủi ro tổng hợp từ tín hiệu trong hệ thống: tốc độ hoàn thành nhiệm vụ bất thường so với loại nhiệm vụ, tỉ lệ postback bị từ chối, tần suất chạm rate limit, tuổi tài khoản + chưa xác minh email, mẫu đổi pack dồn dập ngay sau khi cộng Xu.
- Ngưỡng hành động theo mức: cho qua / yêu cầu CAPTCHA / đưa postback vào `pending_verification` / tạm dừng quyền làm nhiệm vụ chờ xem xét. Không tự động ban vĩnh viễn chỉ bằng điểm số.
- Mọi quyết định tự động đều log lý do (cờ nào kích hoạt) để admin xem xét và người dùng khiếu nại được; định kỳ rà soát tỉ lệ chặn oan.
- Không dùng thuộc tính nhạy cảm (giới tính, tôn giáo, quan điểm…) làm tín hiệu rủi ro; không suy đoán các thuộc tính đó từ hành vi.

---

## 11. Observability: logging, metrics, alerts

### 11.1. Logging

- Log có cấu trúc (JSON) với: thời gian UTC, mức độ, thành phần, `request_id` xuyên suốt một request, `user_id` (khi có), mã sự kiện nghiệp vụ (ví dụ `task_session.completed`, `ledger.entry_created`, `postback.signature_invalid`).
- **Không log**: mật khẩu, token session gốc, secret provider, payload item demo đầy đủ, dữ liệu cá nhân không cần thiết.
- Log lỗi kèm stack trace ở phía server, nhưng thông điệp trả cho người dùng là thông điệp chung, không lộ chi tiết nội bộ.
- Thời hạn lưu log và quyền truy cập log được quy định rõ; log chứa IP/user-agent tuân theo chính sách privacy đã công bố.

### 11.2. Metrics tối thiểu

| Nhóm | Chỉ số |
|---|---|
| Nhiệm vụ | Session tạo/completed/rejected/expired theo task/provider; thời gian từ started → completed |
| Postback | Nhận/duplicate/chữ ký sai/ngoài replay window/pending_review theo provider |
| Ledger | Số dòng cộng/trừ theo loại; tổng Xu phát hành/tiêu thụ; kết quả đối soát gần nhất |
| Pack/inventory | Lượt đổi thành công/thất bại (hết hàng, không đủ Xu); tồn kho khả dụng theo pack |
| Auth/risk | Đăng ký/đăng nhập thất bại, chạm rate limit, CAPTCHA kích hoạt, tài khoản bị gắn cờ |
| Hệ thống | Độ trễ API (p50/p95), tỉ lệ lỗi 5xx, kết nối DB, job nền thành công/thất bại, dung lượng DB |

### 11.3. Alerts

Alert ngay (kênh Anh chốt — ví dụ email/Telegram của riêng hệ thống này, không dùng bot của AnhDev Store):

- Đối soát ledger lệch.
- Tỉ lệ postback chữ ký sai tăng đột biến.
- Lỗi 5xx / DB không kết nối được / job backup thất bại.
- Đăng nhập admin bất thường, điều chỉnh Xu thủ công giá trị lớn.
- Inventory pack đang active sắp/đã hết hàng.
- Xu phát hành trong một giờ vượt ngưỡng bất thường so với lịch sử.

Alert phải có: chuyện gì, từ khi nào, phạm vi ảnh hưởng, link/log để điều tra, và hành động gợi ý đầu tiên. Tránh alert trùng lặp gây nhiễu: gộp theo sự cố, nhắc lại theo chu kỳ hợp lý khi chưa xử lý.

### 11.4. Health check

- Endpoint health nội bộ kiểm tra: tiến trình sống, DB kết nối được, migration đúng phiên bản, job nền gần nhất chạy thành công.
- Health check không lộ thông tin nhạy cảm ra công khai; chi tiết chỉ cho admin/hệ thống giám sát.

---

## 12. Backup & restore

- **Phạm vi backup:** DB (toàn bộ), cấu hình không chứa secret, và danh sách phiên bản migration. Secret backup theo cơ chế riêng của secret manager, không nằm trong file backup DB.
- **Tần suất & lưu giữ:** chốt theo giai đoạn — prototype local: backup thủ công trước thay đổi lớn; staging/production: backup tự động hằng ngày (và cân nhắc point-in-time recovery nếu nền tảng hỗ trợ), giữ nhiều thế hệ (ngày/tuần/tháng), lưu ở nơi tách khỏi máy chủ chính, mã hoá khi lưu.
- **Restore phải được diễn tập:** định kỳ khôi phục backup vào môi trường thử, chạy đối soát ledger, kiểm tra đăng nhập/luồng chính. Backup chưa từng restore thử coi như chưa có backup.
- **Trước mỗi migration/deploy lớn:** backup mới + ghi rõ cách rollback (mục 14).
- **Dữ liệu người dùng trong backup** tuân theo cùng chính sách privacy/thời hạn lưu; khi xoá dữ liệu theo yêu cầu, tính cả vòng đời backup hết hạn tự nhiên và nói rõ trong privacy policy.

---

## 13. Security checklist

### 13.1. Auth & session

- [ ] Mật khẩu băm Argon2id/bcrypt với tham số đủ mạnh; chính sách độ dài tối thiểu; kiểm tra mật khẩu phổ biến đã lộ nếu khả thi.
- [ ] Cookie session `HttpOnly`, `Secure`, `SameSite` phù hợp; token ngẫu nhiên đủ dài; chỉ lưu hash ở DB.
- [ ] Đăng xuất thu hồi session phía server; đổi mật khẩu thu hồi các session khác.
- [ ] Chống CSRF cho mọi thao tác thay đổi trạng thái dùng cookie.
- [ ] Rate limit + khoá tạm cho đăng nhập; thông điệp lỗi không tiết lộ tài khoản có tồn tại hay không.
- [ ] 2FA cho admin/super_admin trước khi mở thật; xác nhận lại khi thao tác nhạy cảm.
- [ ] Luồng quên mật khẩu: token dùng một lần, hết hạn ngắn, chỉ lưu hash, không tiết lộ tồn tại tài khoản.

### 13.2. API & dữ liệu

- [ ] Validate mọi đầu vào (kiểu, độ dài, enum, giới hạn kích thước body); truy vấn DB bằng tham số hoá/ORM an toàn (chống SQL injection).
- [ ] Kiểm tra quyền sở hữu ở mọi endpoint: người dùng chỉ thấy dữ liệu của mình (chống IDOR) — test bằng cách thử truy cập id của người khác.
- [ ] Output encoding chống XSS; CSP và security headers phù hợp; HTTPS mọi nơi ở staging/production.
- [ ] Không trả stack trace/chi tiết DB cho client; mã lỗi nhất quán.
- [ ] Upload file (nếu sau này có): giới hạn loại/kích thước, quét, lưu ngoài thư mục thực thi. Giai đoạn đầu: không có upload từ người dùng.

### 13.3. Xu, nhiệm vụ, random

- [ ] Ledger append-only + unique idempotency (mục 5); đối soát chạy định kỳ và có alert.
- [ ] Postback verify chữ ký constant-time + replay window + ba lớp idempotency (mục 6).
- [ ] Random bằng CSPRNG phía server; transaction/locking đúng mục 7; test concurrency đạt.
- [ ] Giới hạn nhiệm vụ/ngày, cooldown, giới hạn đổi pack được kiểm tra trong transaction/khoá phù hợp.
- [ ] Admin điều chỉnh Xu bắt buộc lý do + audit; không đường sửa số dư trực tiếp.

### 13.4. Hạ tầng & vận hành

- [ ] Secret ở biến môi trường/secret manager; không commit vào repo; `.gitignore` + quét secret trong CI; secret tách theo môi trường/provider; kế hoạch rotation.
- [ ] Dependency cập nhật định kỳ; quét lỗ hổng dependency; khoá phiên bản (lockfile).
- [ ] DB không mở công khai; tài khoản DB quyền tối thiểu; kết nối mã hoá khi qua mạng.
- [ ] Backup tự động + restore diễn tập (mục 12).
- [ ] Log không chứa secret/mật khẩu/token; quyền xem log giới hạn.
- [ ] Tách biệt hoàn toàn với AnhDev Store: repo, DB, secret, domain, tài khoản vận hành riêng; kiểm tra không dùng lại bất kỳ credential nào của shop.
- [ ] Trước khi mở công khai: rà soát bảo mật độc lập ở mức phù hợp (ít nhất tự kiểm tra theo checklist này + test các luồng tiền điểm), và có kênh nhận báo cáo lỗ hổng.

### 13.5. Nội dung & tuân thủ

- [ ] Điều khoản/privacy công bố rõ: Xu là điểm nội bộ, không quy đổi tiền; một người một tài khoản (nếu chốt); hậu quả lạm dụng; đường khiếu nại.
- [ ] Không quảng cáo hứa hẹn thu nhập; không dùng thương hiệu/hình ảnh của game/provider khi chưa có quyền.
- [ ] Inventory demo không chứa credential thật; kiểm tra quy trình nạp inventory để không ai nạp nhầm dữ liệu thật vào.

---

## 14. Triển khai staging/production & migration từ prototype local

> Mục này là **kế hoạch**. Đêm nay không deploy bất cứ thứ gì. Mọi bước dưới đây chỉ thực hiện ở giai đoạn tương ứng trong roadmap (mục 17) và sau khi Anh chốt các quyết định ở mục 18.

### 14.1. Môi trường

| Môi trường | Mục đích | Dữ liệu | Truy cập |
|---|---|---|---|
| Local (prototype) | Dev + test logic lõi với mock | Dữ liệu giả, tài khoản test | Chỉ máy dev |
| Staging | Test tích hợp, postback mock/provider sandbox, diễn tập deploy/restore | Dữ liệu giả; không dữ liệu người dùng thật | Giới hạn (auth/IP allowlist), không index |
| Production | Người dùng thật (chỉ khi qua mọi cổng nghiệm thu) | Dữ liệu thật | Công khai có kiểm soát |

- Cấu hình khác nhau giữa môi trường chỉ qua biến môi trường; code giống hệt nhau. Secret mỗi môi trường riêng, kể cả secret mock.
- Staging không dùng chung DB/secret với production và tuyệt đối không dùng chung với AnhDev Store.

### 14.2. Migration DB

- Mọi thay đổi schema qua file migration có phiên bản, chạy được tiến (up) và có kế hoạch lùi (down hoặc khôi phục từ backup) cho thay đổi nguy hiểm.
- Migration phải tương thích ngược trong cửa sổ deploy (thêm cột/bảng trước, đổi code sau, dọn cột cũ ở bản sau) để rollback code không vỡ DB.
- Không sửa tay schema production; không chạy script dữ liệu không qua review + backup trước.
- Seed dữ liệu demo (task mock, pack demo, inventory demo) tách riêng khỏi migration schema; seed production (nếu có) phải được Anh duyệt nội dung.

### 14.3. Từ prototype local lên staging

1. Đóng băng logic lõi đã test ở local: ledger, idempotency, locking, RBAC — kèm bộ test tự động chạy xanh.
2. Chuyển DB local → PostgreSQL staging bằng migration từ đầu (không copy file DB local lên), seed dữ liệu giả.
3. Cấu hình biến môi trường staging, secret mock riêng, HTTPS, security headers, rate limit, CAPTCHA ở chế độ test.
4. Chạy lại toàn bộ test tích hợp + test concurrency + test postback (duplicate, replay, chữ ký sai) trên staging.
5. Diễn tập backup/restore và rollback deploy trên staging.
6. Chỉ khi staging đạt tiêu chí nghiệm thu giai đoạn tương ứng (mục 17) mới bàn production.

Nếu prototype local dùng SQLite: trước khi lên staging phải chuyển sang PostgreSQL local và chạy lại test concurrency, vì hành vi khoá/unique của SQLite không đại diện cho production.

### 14.4. Quy trình deploy (khi đến giai đoạn được phép)

1. Kiểm tra: test tự động xanh, migration đã review, backup mới đã có, thông báo bảo trì nếu cần.
2. Deploy staging → smoke test luồng chính (đăng nhập, nhiệm vụ mock, cộng Xu, đổi pack, admin/audit).
3. Anh duyệt → deploy production theo cửa sổ ít người dùng; theo dõi metrics/alerts sát sau deploy.
4. Rollback sẵn sàng: bản code trước + kế hoạch DB tương ứng; tiêu chí rollback định trước (lỗi 5xx tăng, đối soát lệch, postback lỗi hàng loạt).
5. Ghi lại phiên bản đã deploy, migration đã chạy, người duyệt — vào nhật ký vận hành/audit.

### 14.5. Những điều không làm khi triển khai

- Không deploy thẳng từ máy dev lên production bỏ qua staging/test.
- Không dùng dữ liệu người dùng thật ở staging/local.
- Không gắn provider thật vào production trước khi qua cổng điều khoản và test sandbox/postback thật ở staging (mục 16–17).
- Không mở đăng ký công khai ồ ạt ngay ngày đầu: mở theo đợt nhỏ, theo dõi lạm dụng/đối soát, rồi mới mở rộng.

---

## 15. Bổ sung chi tiết kỹ thuật — tách rõ prototype khả thi vs production roadmap

> Mục này bổ sung theo yêu cầu 23:13 +07 ngày 22/12/2026. Nguyên tắc đọc: cột **Prototype khả thi** là thứ làm được ngay ở local/mock để kiểm chứng logic; cột **Production roadmap** là thứ chỉ làm khi mở thật, có người dùng thật/provider thật. Không lấy yêu cầu production làm lý do trì hoãn prototype, và không lấy prototype chạy được làm bằng chứng production đã an toàn.

### 15.1. Bảng phân tầng tổng quan

| Hạng mục | Prototype khả thi (local/mock) | Production roadmap (khi mở thật) |
|---|---|---|
| Ledger | Append-only + double-entry rút gọn + `balance_version`, unique idempotency, đối soát chạy tay | Đối soát tự động theo lịch + alert, quyền DB thu hẹp UPDATE/DELETE ledger, lưu trữ dài hạn/ẩn danh theo chính sách |
| Concurrency | Row lock `FOR UPDATE` trên PostgreSQL local; test race thật | Tối ưu index/pool, giám sát lock wait/deadlock, giới hạn kết nối, cân nhắc tách read replica cho báo cáo |
| Idempotency | Mọi cộng/trừ/callback có key xác định + unique constraint + test retry | Thêm bảng lưu response idempotency có TTL, giám sát tỉ lệ duplicate bất thường |
| Task session | State machine + expiry + nonce dùng một lần, mock postback ký HMAC | Provider thật: signature/IP allowlist theo tài liệu provider, sandbox, xử lý chargeback theo chính sách đã chốt |
| Random pack | Atomic claim 1 item, weighted pack bằng trọng số cấu hình + CSPRNG | Công bố trọng số/tỉ lệ minh bạch, kiểm định phân phối, alert tồn kho, chống vét kho theo velocity |
| Queue/job | Job chạy tay/cron đơn giản: hết hạn session, đối soát, dọn token | Queue thật có retry/dead-letter, worker tách riêng, giám sát độ trễ hàng đợi |
| Cache | Cache số dư trong DB (`balance_cached`) + invalidate trong transaction; có thể chưa cần Redis | Redis cho rate limit/cache đọc, chiến lược invalidation rõ, không cache quyết định cộng/trừ |
| Pagination/index | Cursor/keyset pagination cho ledger/history; index FK + unique + trạng thái | Phân tích query chậm, index theo truy vấn thật, archive dữ liệu cũ |
| Rate limit | Token bucket trong bộ nhớ/DB cho prototype một tiến trình | Token bucket phân tán (Redis/proxy/CDN), ngưỡng theo dữ liệu thật, chống chặn oan NAT dùng chung |
| Provider resilience | Mock timeout/retry để test; circuit breaker ở mức thiết kế/cờ bật-tắt | Circuit breaker + retry backoff có jitter cho gọi provider, bulkhead, fallback tắt task khi provider lỗi |
| Audit | Append-only, ghi cùng transaction, không sửa/xoá qua app | Hash-chain/WORM lưu trữ ngoài, xuất audit phục vụ điều tra, phân quyền xem audit |
| Backup/restore | Backup thủ công + restore thử vào DB local khác | Backup tự động mã hoá, PITR nếu có, diễn tập restore định kỳ có biên bản |
| Bảo mật | Hashing, cookie an toàn, CSRF, XSS/CSP, SQLi, SSRF, RBAC, không log secret | Admin 2FA bắt buộc, secret manager, WAF/CDN nếu phù hợp, rà soát bảo mật độc lập |
| Chống gian lận | CAPTCHA khi rủi ro, limit user/task/day, min completion time, hold/review | Email/phone verification tuỳ mức, IP/ASN velocity, anomaly detection, blacklist/allowlist có khiếu nại |
| Adblock | Mô phỏng no-load/no-callback → no reward + hướng dẫn minh bạch | Chỉ hướng dẫn tắt adblock nếu điều khoản provider cho phép; không ép/né vi phạm |

### 15.2. Ledger append-only / double-entry / balance version

**Double-entry rút gọn cho Xu nội bộ:** mỗi biến động là một bút toán cân bằng giữa hai phía khái niệm:

- Cộng Xu từ nhiệm vụ: ghi `ledger_entries` dương cho ví người dùng, đối ứng là tài khoản hệ thống `system:task_reward_pool` âm tương ứng.
- Trừ Xu đổi pack: ghi âm cho ví người dùng, đối ứng `system:pack_sink` dương.
- Điều chỉnh admin: đối ứng `system:admin_adjustment`.
- Hoàn bù/reversal: bút toán ngược dấu, trỏ về bút toán gốc.

Triển khai khả thi ở prototype: một bảng `ledger_entries` có thêm cột `counterparty_account` (enum/text) và `entry_group_id` để nhóm các dòng của cùng một bút toán; ràng buộc kiểm tra tổng `amount` của một `entry_group_id` bằng 0 (kiểm tra trong transaction + job đối soát). Khi lên production, có thể tách bảng `ledger_accounts` riêng nếu cần báo cáo kế toán điểm chi tiết — nhưng không đổi nguyên tắc append-only và không viết lại lịch sử cũ.

**Balance version (optimistic concurrency cho cache số dư):**

- `wallets.version` tăng đúng 1 mỗi lần `balance_cached` thay đổi trong transaction.
- Cập nhật cache bằng điều kiện phiên bản: `UPDATE wallets SET balance_cached = ?, version = version + 1 WHERE id = ? AND version = ?`. Nếu 0 dòng bị ảnh hưởng → xung đột đồng thời → rollback/thử lại toàn bộ transaction theo quy tắc retry giới hạn (mục 15.4), không ghi đè mù.
- Row lock (`FOR UPDATE`) là cơ chế chính để tuần tự hoá biến động trên cùng ví; `version` là hàng rào phụ và là tín hiệu phát hiện đường code nào quên khoá. Hai cơ chế cùng tồn tại, không chọn một bỏ một ở production.
- `balance_after` trên từng dòng ledger phải khớp với `balance_cached` sau transaction; đối soát kiểm tra cả `version` (số lần thay đổi) so với số dòng ledger của ví.

**Bất biến phải giữ mọi lúc:**

1. `balance_cached = SUM(ledger_entries.amount của ví)` và `balance_cached >= 0`.
2. Tổng mọi `entry_group_id` bằng 0 (double-entry cân).
3. Không dòng ledger nào bị UPDATE/DELETE; sửa sai bằng reversal.
4. Mỗi nguyên nhân biến động có đúng một `idempotency_key` duy nhất.

### 15.3. Transaction, row lock & optimistic concurrency

- **Thứ tự khoá cố định** để tránh deadlock: luôn khoá theo cùng một thứ tự (ví → task_session/redemption → inventory_item) trong mọi transaction. Transaction nào cần nhiều ví/item thì khoá theo thứ tự id tăng dần.
- **Khoá ngắn:** không gọi mạng (provider, CAPTCHA, email) bên trong transaction đang giữ row lock. Mọi verify bên ngoài làm trước; transaction chỉ gồm đọc-khoá, kiểm tra, ghi, commit.
- **Timeout:** đặt `lock_timeout` và `statement_timeout` hợp lý; transaction chờ khoá quá lâu thì thất bại an toàn và client nhận thông điệp thử lại, thay vì treo vô hạn.
- **Deadlock/serialization failure:** bắt lỗi, retry toàn bộ transaction tối đa số lần giới hạn với backoff ngắn + jitter; idempotency key giữ nguyên qua các lần retry nội bộ để không nhân đôi hiệu ứng.
- **Optimistic concurrency** dùng cho sửa cấu hình admin (task/pack): form sửa gửi kèm `version` đã đọc; nếu người khác đã sửa trước, server từ chối và yêu cầu tải lại — tránh ghi đè cấu hình của nhau.
- Prototype phải test bằng PostgreSQL thật (không chỉ SQLite) cho các race ở mục 15.17; SQLite chỉ đủ cho test logic đơn luồng.

### 15.4. Idempotency cho mọi cộng/trừ/callback

| Thao tác | Idempotency key | Lưu ở đâu | Hành vi khi trùng |
|---|---|---|---|
| Cộng Xu từ task | `task_reward:<task_session_id>` | `ledger_entries.idempotency_key` unique | Trả kết quả cũ, không cộng thêm |
| Trừ Xu đổi pack | `pack_redemption:<user_id>:<client_key>` | Ledger + `redemptions(user_id, idempotency_key)` unique | Trả redemption cũ |
| Callback/postback provider | `(provider, provider_event_id)` | `provider_events` unique | Xác nhận theo quy ước provider, không xử lý lại |
| Điều chỉnh Xu admin | Khoá do admin UI sinh mỗi lần submit | Ledger unique + audit | Không điều chỉnh hai lần khi bấm đúp |
| Checkin/streak (nếu làm) | `checkin:<user_id>:<ngày Asia/Saigon>` | Ledger unique | Một ngày một lần |
| Referral reward (nếu làm) | `referral:<referee_user_id>:<mốc>` | Ledger unique | Một mốc một lần |
| Job nền gửi thông báo/đối soát | Khoá theo job + cửa sổ thời gian | `job_runs` unique | Chạy lại không nhân đôi hiệu ứng |

Quy tắc chung:

- Client sinh key cho thao tác do người dùng bấm (UUID ngẫu nhiên cho mỗi ý định bấm; retry mạng giữ nguyên key, bấm ý định mới thì key mới). Server không tự sinh key thay client cho các thao tác này, vì server không phân biệt được retry với ý định mới.
- Key có phạm vi rõ (theo user/thao tác) để người dùng này không "đoán" key của người khác gây xung đột.
- Response của thao tác idempotent khi trùng phải giống kết quả lần đầu ở mức nghiệp vụ (cùng redemption, cùng số dư sau), không trả lỗi gây hiểu nhầm là thất bại.
- Production: lưu thêm `idempotency_records` (key, hash của request, response tóm tắt, TTL) cho API ghi nói chung; cùng key nhưng payload khác → từ chối `409`, vì đó là lỗi client hoặc dấu hiệu lạm dụng.

### 15.5. Task state machine, expiry & nonce

Máy trạng thái đầy đủ (mở rộng mục 6.1):

```text
created ─▶ started ─▶ pending_verification ─▶ completed
              │              │    └─────────▶ rejected
              │              └──────────────▶ expired (quá hạn chờ duyệt theo chính sách)
              ├────────────▶ completed   (postback hợp lệ, không gắn cờ)
              ├────────────▶ rejected    (postback từ chối / risk từ chối)
              ├────────────▶ expired     (quá expires_at mà chưa hoàn thành)
              └────────────▶ cancelled   (người dùng huỷ / admin tắt task)
completed ─▶ reversed   (provider chargeback / reversal có chính sách)
```

- Chỉ các chuyển trạng thái trong sơ đồ mới hợp lệ; chuyển trạng thái thực hiện bằng UPDATE có điều kiện trạng thái hiện tại, kiểm tra đúng 1 dòng.
- **Nonce:** mỗi `task_session` có nonce ngẫu nhiên dùng một lần (chỉ lưu hash), gắn trong URL/token gửi sang mock/provider và phải khớp khi postback/quay về. Nonce hết hiệu lực khi session completed/expired/cancelled. Nonce chống việc dùng lại link/session của lượt khác; nonce không thay thế chữ ký provider.
- **Expiry:** `expires_at` chốt lúc tạo theo cấu hình task; job nền chuyển `started` quá hạn sang `expired`; postback đến sau expiry đi theo chính sách postback muộn (mặc định `pending_review`, không tự cộng).
- **Min completion time:** mỗi task có thời gian hoàn thành tối thiểu hợp lý; postback đến nhanh bất thường so với `started_at` → gắn cờ/hold để xem xét, không tự kết luận gian lận (mạng nhanh, provider báo sớm đều có thể xảy ra) — ngưỡng chốt theo dữ liệu staging/provider thật.
- Snapshot tại tạo session: `reward_xu_snapshot`, hạn, nonce hash, cấu hình giới hạn áp dụng — admin sửa task sau đó không đổi luật của lượt đang chạy.

### 15.6. Random atomic claim & weighted pack

**Atomic claim** (mở rộng mục 7.2): việc "chọn item" và "đánh dấu đã trao" là một thao tác nguyên tử trong transaction — item được khoá (`FOR UPDATE SKIP LOCKED`), đổi trạng thái với điều kiện `status='available'`, và chỉ transaction thắng mới ghi ledger/redemption. Không có bước "giữ chỗ" ngoài transaction ở prototype; nếu sau này cần reservation (ví dụ chờ xác nhận), phải có `reserved_until` + job giải phóng + test hết hạn reservation.

**Weighted pack (pack có trọng số):**

- Cấu hình trọng số theo nhóm/độ hiếm của item (ví dụ nhóm thường/hiếm) lưu trong `pack_weight_tiers` (pack_id, tier, weight, version, updated_by) — mọi thay đổi trọng số ghi audit và có hiệu lực từ thời điểm rõ ràng.
- Thuật toán chọn: trong transaction, xác định các tier còn item `available`; bốc một số ngẫu nhiên CSPRNG trong tổng trọng số của các tier còn hàng; chọn tier theo khoảng trọng số; rồi atomic claim một item ngẫu nhiên trong tier đó. Tier hết hàng bị loại khỏi tổng trọng số trước khi bốc — và điều này phải được mô tả minh bạch cho người dùng (tỉ lệ thực tế thay đổi khi một nhóm hết hàng).
- Không bốc lại âm thầm khi kết quả "không đẹp"; một lần trừ Xu = đúng một lần bốc theo thuật toán đã công bố. Mọi lần bốc ghi redemption + tier + item để điều tra.
- Test phân phối: chạy số lượng lớn lượt bốc trên dữ liệu giả, kiểm tra tỉ lệ quan sát nằm trong dung sai thống kê hợp lý so với trọng số; test này kiểm tra cài đặt, không phải cam kết tỉ lệ cho từng người dùng.
- Prototype có thể bắt đầu bằng pack không trọng số (mọi item ngang nhau); weighted chỉ bật khi Anh chốt mô tả minh bạch cho người dùng (mục 18).

### 15.7. Queue / background job

Việc đưa vào job nền (không làm trong request người dùng):

- Chuyển task session hết hạn, giải phóng reservation hết hạn (nếu có).
- Đối soát ledger định kỳ, tổng hợp metrics, cảnh báo tồn kho.
- Gửi thông báo/email (khi có), dọn token hết hạn, archive log cũ.
- Xử lý lại provider event ở `pending_review` khi admin duyệt (vẫn qua đường idempotency/ledger chuẩn).
- Backup theo lịch (production) và kiểm tra backup thành công.

Yêu cầu: mỗi job idempotent (chạy hai lần không nhân đôi hiệu ứng), có `job_runs` ghi bắt đầu/kết thúc/kết quả, retry có backoff và giới hạn, job lỗi vĩnh viễn vào dead-letter/hàng chờ xem xét kèm alert. Prototype: cron + script job là đủ; production nhiều worker mới cần queue thật (Redis/DB queue) với khoá chống hai worker chạy cùng một job.

### 15.8. Cache & cache invalidation

- Cache được phép: số dư hiển thị (`balance_cached` trong DB là cache chính), danh sách task/pack đang active, cấu hình ít đổi, kết quả rate limit.
- Cache không được phép quyết định: việc cộng/trừ Xu, chọn item, duyệt postback — các quyết định này luôn đọc dữ liệu đã khoá trong DB transaction.
- Invalidation: khi admin sửa task/pack/trọng số, hoặc inventory thay đổi trạng thái, xoá/đánh dấu hết hạn cache liên quan ngay trong cùng thao tác ghi (hoặc tăng `config_version` để client/server tự nhận biết bản cũ). Cache có TTL ngắn làm lưới an toàn cuối, không dựa duy nhất vào TTL cho dữ liệu tiền điểm.
- Số dư hiển thị sau thao tác cộng/trừ lấy từ response của transaction vừa commit, không lấy từ cache cũ; nếu dùng Redis cache số dư ở production, cập nhật/xoá cache sau commit và chấp nhận cửa sổ lệch hiển thị ngắn — nhưng quyết định nghiệp vụ không bao giờ đọc từ Redis.

### 15.9. Pagination & index

- Danh sách dài (ledger, history, provider_events, audit, users admin) dùng **keyset/cursor pagination** theo `(created_at, id)` thay vì OFFSET sâu; giới hạn kích thước trang tối đa ở server.
- Index tối thiểu: mọi FK; unique idempotency; `(user_id, created_at)` cho ledger/history; `(status, expires_at)` cho job hết hạn session; `(pack_id, status)` cho inventory claim; `(provider, provider_event_id)` unique; `(actor_id, created_at)` cho audit.
- Truy vấn báo cáo admin nặng chạy trên bản sao/đọc giới hạn thời gian, không khoá bảng nghiệp vụ; production cân nhắc read replica khi báo cáo bắt đầu ảnh hưởng luồng người dùng.
- Không trả toàn bộ bảng cho frontend "tự lọc"; lọc/sắp xếp/phân trang ở server với tham số đã validate (chống cả lạm dụng lẫn SQLi qua cột sắp xếp — danh sách cột sắp xếp cho phép cố định).

### 15.10. Token bucket, circuit breaker, retry backoff

**Token bucket (rate limit):** mỗi khoá giới hạn (user/IP/endpoint) có một bucket: dung lượng tối đa (burst cho phép) và tốc độ nạp lại (giới hạn bền vững). Request tiêu một token; hết token → `429` + `Retry-After`. Cách này cho phép bùng nổ ngắn hợp lệ (mở nhiều tab) nhưng chặn spam bền vững. Ngưỡng từng bề mặt ở mục 10.1; prototype một tiến trình dùng bộ nhớ/DB, production dùng Redis/proxy để nhất quán nhiều tiến trình.

**Circuit breaker (khi gọi provider/dịch vụ ngoài):**

- Ba trạng thái: đóng (gọi bình thường) → mở (provider lỗi liên tục: ngừng gọi, tắt/ẩn task liên quan, trả thông điệp bảo trì nhiệm vụ) → nửa mở (thử một lượng nhỏ request để kiểm tra provider hồi phục).
- Ngưỡng mở dựa trên tỉ lệ lỗi/timeout trong cửa sổ thời gian; khi mở phải alert và ghi audit hệ thống. Postback đến vẫn được nhận và lưu `provider_events` kể cả khi breaker mở cho chiều gọi ra.
- Mock provider phải mô phỏng được lỗi/timeout để test breaker trước khi có provider thật.

**Retry backoff:**

- Chỉ retry thao tác idempotent hoặc có idempotency key; không retry mù thao tác cộng/trừ không key.
- Backoff tăng dần theo cấp số nhân + jitter ngẫu nhiên, có trần thời gian và số lần tối đa; tôn trọng `Retry-After` của provider.
- Phân biệt lỗi retry được (timeout, 5xx, deadlock) với lỗi không retry (chữ ký sai, không đủ Xu, hết hàng, validation) — lỗi nghiệp vụ trả ngay, không retry.

---

### 15.11. Reconciliation (đối soát) mở rộng

Ngoài đối soát ví/ledger ở mục 5.5, production đối soát thêm:

- **Đối soát provider:** số session completed theo từng provider so với số provider event processed; chênh lệch → điều tra trước khi tin số liệu. Nếu provider có báo cáo/đối soát riêng, so khớp định kỳ theo quy trình của provider đó.
- **Đối soát inventory:** item `delivered` phải có đúng một redemption; redemption completed phải có đúng một item delivered và một dòng ledger trừ; item available + delivered + disabled khớp tổng đã nạp theo audit nạp kho.
- **Đối soát double-entry:** mọi `entry_group_id` cân bằng 0; tổng tài khoản hệ thống khớp tổng Xu đã phát hành trừ đã tiêu.
- Kết quả đối soát lưu `job_runs` + báo cáo; lệch bất kỳ loại nào cũng alert và có quy trình xử lý: đóng băng phạm vi liên quan (kill switch mục 15.12), điều tra bằng audit/provider_events, sửa bằng reversal/correction có lý do, đối soát lại sạch mới mở lại.

### 15.12. Bảo mật chống thất thoát Xu/inventory (mở rộng mục 13)

| Mối đe doạ | Biện pháp bắt buộc |
|---|---|
| Lộ mật khẩu DB | Hash Argon2id/bcrypt, salt riêng từng mật khẩu, không log mật khẩu, rate limit đăng nhập |
| Đánh cắp session | Cookie `HttpOnly` + `Secure` + `SameSite`, token ngẫu nhiên dài, chỉ lưu hash, hết hạn + thu hồi được, đổi mật khẩu thu hồi session khác |
| CSRF | Token CSRF cho form/API dùng cookie + kiểm tra Origin/Referer khi phù hợp; thao tác nhạy cảm xác nhận lại |
| XSS | Escape output mặc định của framework, không chèn HTML thô từ người dùng/provider, CSP chặt (hạn chế script inline/nguồn ngoài), cookie HttpOnly |
| SQLi | Truy vấn tham số hoá/ORM, danh sách cột sắp xếp cho phép, không nối chuỗi SQL từ đầu vào |
| SSRF | Server không fetch URL do người dùng cung cấp tuỳ tiện; nếu phải gọi provider, dùng allowlist domain cố định, chặn IP nội bộ/metadata endpoint, timeout + giới hạn kích thước response |
| Giả webhook/postback | Verify signature constant-time, timestamp + replay window, nonce/event id idempotency, IP allowlist nếu provider hỗ trợ (mục 6) |
| Lộ secret | Secret manager/biến môi trường, không commit, không log, không trả qua API/admin UI, rotation có kế hoạch, secret tách môi trường/provider |
| Leo thang quyền | RBAC kiểm tra ở server từng endpoint, quyền tối thiểu, test authz bằng tài khoản thiếu quyền |
| Admin bị chiếm | 2FA bắt buộc cho admin/super_admin ở production, session ngắn, xác nhận lại thao tác nhạy cảm, alert đăng nhập/điều chỉnh bất thường, audit mọi thao tác |
| Vét Xu/inventory | Giới hạn đổi thưởng theo user/ngày/pack, velocity limit, hold/review khi bất thường, kill switch tắt nhanh task/pack/đổi thưởng |
| Log rò rỉ | Không log secret/mật khẩu/token/payload item đầy đủ; lọc dữ liệu nhạy cảm trước khi log; quyền xem log giới hạn |

**Kill switch & feature flags:** cờ bật/tắt độc lập cho: từng provider, từng task, đổi pack, đăng ký mới, checkin/referral (nếu có). Kill switch phải tắt được hiệu lực ngay ở server (không chờ deploy), thao tác bật/tắt ghi audit, và trạng thái cờ hiển thị rõ trong admin. Đây là công cụ đầu tiên khi phát hiện thất thoát/lạm dụng: tắt bề mặt bị tấn công trước, điều tra sau.

**Velocity/anomaly cho Xu/inventory:** giới hạn tốc độ cộng Xu và đổi thưởng theo user/IP/task/pack trong cửa sổ ngắn; phát hiện bất thường so với lịch sử của chính tài khoản và mặt bằng hệ thống; vượt ngưỡng → hold/review hoặc CAPTCHA, không tự ban. Ngưỡng chốt từ dữ liệu staging/thử nghiệm nhỏ, rà soát tỉ lệ chặn oan định kỳ.

### 15.13. Chống gian lận / multi-account hợp pháp (mở rộng mục 9–10)

- **CAPTCHA theo rủi ro** (mục 10.2), không bắt mọi người mọi lúc; có đường thay thế khi không giải được.
- **Email verification** trước khi nhận Xu provider thật/đổi pack; **phone verification là tuỳ chọn** chỉ khi rủi ro thực tế đòi hỏi và đã đánh giá privacy/chi phí — không thu số điện thoại "cho chắc".
- **Device signals minh bạch:** chỉ dùng tín hiệu thiết bị/trình duyệt ở mức đã công bố và có consent (ví dụ user-agent phục vụ bảo mật phiên); **không** fingerprint lén (canvas/audio/font/WebGL), không nhận diện xuyên trang. Tín hiệu thiết bị, nếu có, chỉ là một yếu tố đưa vào review, không tự kết tội.
- **IP/ASN velocity:** đếm tốc độ đăng ký/hoàn thành nhiệm vụ theo IP và ASN (nhà mạng) để phát hiện farm tập trung; ngưỡng phải tính đến NAT dùng chung (trường học, quán net, nhà mạng di động) — vượt ngưỡng thì tăng kiểm tra (CAPTCHA/hold), không chặn cứng cả dải IP khi chưa xem xét.
- **Callback provider-only:** Xu từ nhiệm vụ chỉ cộng qua postback đã verify của provider/mock; **no client-only reward** — client báo "đã xem xong/đã click xong" không bao giờ đủ để cộng Xu.
- **Min completion time** (mục 15.5) + **limit user/task/day** + cooldown + giới hạn tổng theo task.
- **Hold/review:** Xu từ sự kiện bị gắn cờ ở trạng thái chờ duyệt (`pending_verification`), chưa tiêu được; duyệt/từ chối có lý do, thông báo người dùng, khiếu nại được. Thời gian hold tối đa và SLA duyệt công bố rõ để không giữ Xu vô hạn.
- **Blacklist/allowlist:** blacklist áp cho định danh lạm dụng đã xác minh (tài khoản, email, IP/ASN trong trường hợp cực đoan) với thời hạn và lý do; allowlist cho trường hợp chặn oan đã xác minh (ví dụ mạng trường học). Mọi thêm/bớt blacklist/allowlist ghi audit; người bị ảnh hưởng có đường khiếu nại và được trả lời theo SLA.
- **Referral anti-self** (nếu làm referral): không tự giới thiệu chính mình; thưởng referral chỉ khi người được giới thiệu đạt mốc thật (xác minh + hoàn thành nhiệm vụ hợp lệ đầu tiên), có giới hạn, hold/review cho cụm giới thiệu bất thường, và idempotency theo mốc (mục 15.4).

### 15.14. Adblock hợp lệ

- **Detect no-load/no-callback:** nếu quảng cáo/shortlink không tải được hoặc provider không gửi callback, hệ thống ghi nhận session ở trạng thái chưa hoàn thành/hết hạn và hiển thị hướng dẫn trung tính: nhiệm vụ chưa được ghi nhận, có thể thử lại. **No callback = no reward** — không có callback đã verify thì không cộng Xu, kể cả khi người dùng khẳng định đã xem.
- **Hướng dẫn tắt adblock chỉ khi provider cho phép:** chỉ hiển thị hướng dẫn tắt trình chặn quảng cáo cho trang này nếu điều khoản provider và chính sách của hệ thống cho phép; nội dung hướng dẫn trung thực, không doạ nạt, không giấu lựa chọn từ chối.
- **Không ép/né vi phạm:** không dùng kỹ thuật lách adblock trái điều khoản provider, không ngụy trang quảng cáo, không ép người dùng tắt bảo vệ trên toàn bộ trình duyệt, không phạt tài khoản chỉ vì dùng adblock (hậu quả duy nhất là nhiệm vụ đó không được ghi nhận).
- Mock phải mô phỏng được kịch bản adblock/no-callback để test thông điệp và trạng thái session trước khi có provider thật.
- Metric riêng cho tỉ lệ no-callback theo task/provider để phân biệt lỗi tích hợp với adblock phía người dùng; tỉ lệ tăng đột biến sau deploy thường là lỗi của mình, điều tra trước khi đổ cho người dùng.

### 15.15. Tính năng người dùng: cơ bản → nâng cao

**Cơ bản (prototype/MVP):**

- Auth: đăng ký, đăng nhập, đăng xuất, quên/đặt lại mật khẩu an toàn.
- Profile: tên hiển thị, email, trạng thái xác minh, đổi mật khẩu.
- Wallet/ledger: số dư, lịch sử cộng/trừ có phân trang, mô tả nguồn từng dòng.
- Tasks: danh sách nhiệm vụ khả dụng, cooldown/giới hạn còn lại hiển thị trung thực, trạng thái session đang chạy.
- Random pack: xem pack, giá Xu, trạng thái tồn kho, đổi thưởng, kết quả.
- Reward vault demo: kho phần thưởng demo đã nhận, xem lại payload demo của chính mình.
- History: lịch sử nhiệm vụ, đổi thưởng, trạng thái chờ duyệt/từ chối kèm lý do.
- Support/appeal cơ bản: gửi yêu cầu hỗ trợ/khiếu nại gắn với session/redemption cụ thể.

**Nâng cao (chỉ khi lõi ổn định và Anh chốt):**

- Checkin/streak: điểm danh ngày theo Asia/Saigon, idempotency theo ngày, chính sách streak/đứt streak công bố rõ; Xu checkin vẫn qua ledger.
- Referral anti-self (mục 15.13) với trang theo dõi mốc giới thiệu.
- Notifications: thông báo trong web (và email nếu có) cho cộng Xu chờ duyệt, kết quả duyệt, pack sắp hết — có tuỳ chọn tắt thông báo không thiết yếu.
- Security/sessions: xem danh sách phiên đăng nhập, đăng xuất thiết bị khác, bật 2FA cho người dùng thường.
- Self-limits: người dùng tự đặt giới hạn (ví dụ số lượt đổi pack/ngày, nhắc nghỉ) — tôn trọng giới hạn tự đặt ở server, nới lỏng giới hạn có thời gian chờ nếu cần chống bốc đồng.
- Xuất dữ liệu cá nhân của chính mình (lịch sử Xu/nhiệm vụ) ở định dạng đọc được.

Mỗi tính năng nâng cao phải qua cùng cổng: idempotency, ledger, rate limit, audit (nếu admin can thiệp), và mô tả minh bạch cho người dùng trước khi bật.

### 15.16. Tính năng admin: cơ bản → nâng cao

**Cơ bản (prototype/MVP):**

- KPI thật từ dữ liệu hệ thống: người dùng đăng ký/active, session completed/rejected/expired, Xu phát hành/tiêu thụ, lượt đổi pack, tồn kho — **chỉ số liệu thật của hệ thống, không bịa payout/doanh thu**.
- Users/roles/status: tìm kiếm, xem chi tiết, khoá/mở, gán role theo RBAC, mọi thao tác audit.
- Packs/inventory: CRUD pack, nạp/thu hồi item demo, xem tồn kho, tắt/bật pack.
- Tasks/providers: CRUD task mock, bật/tắt provider, xem postback gần nhất và lỗi verify.
- Xu config/limits: thưởng nhiệm vụ, giá pack, cooldown, giới hạn ngày — thay đổi có audit và hiệu lực rõ ràng.
- Anomaly review: hàng chờ hold/review, duyệt/từ chối có lý do.
- Audit viewer: lọc theo actor/action/target/thời gian, chỉ đọc.

**Nâng cao (production roadmap):**

- Reports/reconciliation: báo cáo đối soát theo kỳ, xuất báo cáo không chứa secret/dữ liệu thừa, so khớp provider.
- Alerts cấu hình được: ngưỡng alert, kênh nhận, lịch sử alert và xử lý.
- Feature flags/kill switch (mục 15.12) với phân quyền riêng cho thao tác tắt khẩn cấp.
- Backup/export: xem trạng thái backup, kích hoạt backup, export dữ liệu vận hành **không kèm secret/mật khẩu hash/token**; export dữ liệu người dùng phải có lý do + audit + quyền cao.
- Multi-level RBAC: role tuỳ biến theo nhóm quyền (support chỉ đọc, operator duyệt review, admin cấu hình, super_admin quản lý role/điều chỉnh Xu), nguyên tắc không ai tự nâng quyền cho chính mình, rà soát quyền định kỳ.
- Quản lý blacklist/allowlist, ngưỡng risk/velocity, cấu hình CAPTCHA — thay đổi đều audit và có thể rollback cấu hình.

---

### 15.17. Test matrix bổ sung

Mọi test dưới đây chạy ở prototype local/mock trước; test nào liên quan concurrency phải chạy trên PostgreSQL. "Đạt" nghĩa là có test tự động hoặc biên bản test tay lặp lại được, không phải cảm nhận.

| # | Kịch bản | Cách test | Kết quả phải thấy |
|---|---|---|---|
| 1 | Replay postback | Gửi lại nguyên văn postback hợp lệ đã xử lý | Không cộng thêm Xu; event đánh dấu duplicate; response xác nhận theo quy ước |
| 2 | Replay ngoài cửa sổ | Postback đúng chữ ký nhưng timestamp cũ quá replay window | Bị từ chối/pending_review; không cộng Xu; có log/metric |
| 3 | Race item cuối | Pack còn 1 item, 2+ người đổi song song | Đúng 1 người nhận item; người còn lại lỗi hết hàng, không bị trừ Xu |
| 4 | Double spend | Số dư đủ 1 lượt, gửi 2+ request đổi song song (khác idempotency key) | Đúng 1 lượt thành công; số dư không âm; ledger khớp |
| 5 | Bấm đúp cùng key | Gửi 10 request đổi cùng idempotency key song song | Đúng 1 redemption, 1 lần trừ, mọi response cùng kết quả |
| 6 | Expired session | Tạo task session, chờ/ép hết hạn, gửi postback hợp lệ | Không tự cộng; đi theo chính sách postback muộn; trạng thái đúng |
| 7 | CSRF | Gửi request thay đổi trạng thái không có CSRF token / sai Origin | Bị từ chối; không thay đổi dữ liệu |
| 8 | Authz / IDOR | User A thử xem/sửa dữ liệu của user B; user thường gọi API admin | Bị từ chối ở server; không lộ dữ liệu; có log |
| 9 | Rate limit | Vượt ngưỡng đăng nhập/tạo session/đổi pack | Nhận `429` + `Retry-After`; người dùng hợp lệ khác không bị ảnh hưởng oan |
| 10 | Provider timeout/retry | Mock provider chậm/timeout/5xx rồi hồi phục | Circuit breaker mở/đóng đúng; retry backoff có jitter; không cộng trùng khi provider gửi lại |
| 11 | Adblock / no-callback | Mô phỏng quảng cáo không tải, không có callback | Session không completed; no reward; thông điệp hướng dẫn trung tính |
| 12 | Admin thiếu quyền | Support/admin thường thử điều chỉnh Xu, nâng role, export dữ liệu | Bị từ chối theo RBAC; audit ghi lần thử nếu chính sách yêu cầu |
| 13 | Chữ ký sai | Postback sửa payload/sai secret | Không cộng; `signature_valid=false`; metric/alert khi tần suất cao |
| 14 | Min completion time | Postback đến nhanh bất thường | Gắn cờ/hold review; không tự ban; duyệt tay cộng đúng một lần |
| 15 | Kill switch | Tắt task/pack/provider giữa lúc có session đang chạy | Request mới bị chặn ngay; session đang chạy xử lý theo chính sách đã định; audit ghi thao tác tắt |
| 16 | Đối soát lệch (giả lập) | Sửa tay `balance_cached` ở DB test rồi chạy đối soát | Đối soát phát hiện lệch, alert, chỉ rõ ví/dòng liên quan |
| 17 | Backup/restore | Backup DB test, xoá/hỏng bản sao, restore vào DB khác | Restore thành công; đối soát sạch; luồng chính chạy được |
| 18 | Weighted pack | Bốc số lượng lớn trên dữ liệu giả, gồm tier hết hàng giữa chừng | Tỉ lệ trong dung sai; tier hết hàng không được chọn; không item nào trao trùng |
| 19 | Reset mật khẩu | Mục 15.18.6 | Token hết hạn/dùng lại/sai đều bị từ chối; session cũ bị thu hồi |
| 20 | UI states/a11y | Mục 15.19.5 | Đủ trạng thái loading/empty/error/success; kiểm tra bàn phím, contrast, reduced motion |

### 15.18. Reset & đổi mật khẩu an toàn

#### 15.18.1. Phân tầng prototype vs production

| Hạng mục | Prototype khả thi | Production roadmap |
|---|---|---|
| Mailer | Mailer mock: ghi email reset vào log/hộp thư giả local, không gửi ra ngoài; giao diện xem email mock chỉ ở local | Provider email thật có xác thực domain (SPF/DKIM/DMARC), giám sát bounce/complaint, mẫu email tiếng Việt, không chứa thông tin nhạy cảm thừa |
| Điều kiện reset | Chỉ tài khoản có email đã xác minh (`email_verified_at`) mới nhận link reset qua email | Giữ nguyên; tài khoản chưa xác minh email đi đường hỗ trợ có kiểm chứng riêng, không reset qua email chưa xác minh |
| 2FA/recovery | Thiết kế sẵn cột/bảng; có thể chưa bật cho user thường ở prototype | Admin 2FA bắt buộc; user thường bật tuỳ chọn; recovery code dùng một lần, chỉ lưu hash |
| Thông báo bảo mật | Ghi audit + thông báo trong web khi đổi/reset mật khẩu | Thêm email thông báo thay đổi mật khẩu/đăng nhập thiết bị mới |

#### 15.18.2. Luồng quên mật khẩu (reset qua email)

1. Người dùng nhập email tại trang quên mật khẩu.
2. Server **luôn trả thông điệp chung** kiểu "Nếu email này có tài khoản, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu" — giống hệt nhau dù email có tồn tại, chưa xác minh, hay đang bị rate limit ở mức hiển thị — để chống enumeration (dò xem email nào đã đăng ký). Thời gian phản hồi cũng không được chênh lệch rõ rệt giữa hai trường hợp.
3. Rate limit theo tài khoản/email và theo IP (token bucket mục 15.10): giới hạn số email reset trong cửa sổ thời gian; vượt ngưỡng thì không gửi thêm nhưng vẫn trả thông điệp chung. CAPTCHA kích hoạt khi có dấu hiệu lạm dụng hàng loạt.
4. Nếu tài khoản tồn tại và email đã xác minh: sinh token reset ngẫu nhiên mạnh bằng CSPRNG (đủ dài, không đoán được, không suy ra từ id/thời gian), chỉ lưu **hash** của token trong DB kèm `user_id`, `expires_at` ngắn (theo phút, chốt cụ thể khi cài đặt), `used_at = null`, và thông tin yêu cầu ở mức privacy đã công bố.
5. Gửi email chứa link reset một lần tới đúng email đã xác minh. Email **không bao giờ chứa mật khẩu** (cũ hay mới), không chứa Xu/thông tin tài khoản thừa; nêu rõ link hết hạn khi nào và nếu không phải mình yêu cầu thì bỏ qua.
6. Người dùng mở link → trang đặt mật khẩu mới. Server kiểm tra: token tồn tại theo hash, chưa hết hạn, chưa dùng, tài khoản còn active. Token sai/hết hạn/đã dùng → thông điệp chung, hướng dẫn yêu cầu link mới; không tiết lộ token sai ở điểm nào.
7. Đặt mật khẩu mới đạt chính sách độ mạnh → trong một transaction: cập nhật `password_hash`, đánh dấu token đã dùng (`used_at`), **thu hồi toàn bộ session hiện có** của người dùng, ghi audit `password.reset`. Token dùng một lần tuyệt đối: dùng lại link cũ sau đó phải thất bại.
8. Gửi thông báo (email + trong web khi đăng nhập lại) rằng mật khẩu vừa được đặt lại; nếu không phải mình, hướng dẫn liên hệ hỗ trợ/khoá tài khoản.
9. Người dùng **đăng nhập lại** bằng mật khẩu mới (không tự đăng nhập luôn sau reset, để phiên mới đi qua đúng luồng auth + 2FA nếu có).

Yêu cầu token reset lưu ở bảng riêng (ví dụ `password_reset_tokens`: `id`, `user_id`, `token_hash` unique, `expires_at`, `used_at`, `created_at`) — không lưu token gốc ở bất kỳ đâu, kể cả log/email log phía server.

#### 15.18.3. Đổi mật khẩu khi đã đăng nhập

- Bắt buộc nhập **mật khẩu hiện tại** đúng mới đổi được; sai nhiều lần → rate limit + cảnh báo bảo mật.
- Mật khẩu mới phải khác mật khẩu hiện tại và đạt chính sách độ mạnh.
- Sau khi đổi: thu hồi mọi session khác (**logout other devices**), giữ session hiện tại (hoặc yêu cầu đăng nhập lại toàn bộ nếu Anh chốt chặt hơn); ghi audit `password.change`; gửi thông báo bảo mật.
- Đổi email (nếu cho phép) là thao tác nhạy cảm riêng: xác nhận mật khẩu hiện tại, xác minh email mới trước khi có hiệu lực, thông báo cho email cũ, audit đầy đủ. Email chưa xác minh không dùng cho reset.

#### 15.18.4. Admin trong luồng mật khẩu

- Admin **không xem được, không đặt được** mật khẩu của người dùng; không có màn hình/API nào hiển thị mật khẩu hay hash cho admin.
- Admin chỉ được: gửi lại email reset (tới email đã xác minh của người dùng), khoá/mở tài khoản, thu hồi session — mọi thao tác đều có lý do + audit và tuân RBAC (support có thể chỉ được gửi reset, khoá/mở cần admin tuỳ chính sách).
- Không "đặt mật khẩu tạm rồi báo cho user qua chat" — đường đó phá vỡ toàn bộ mô hình bảo mật và audit.

#### 15.18.5. 2FA & recovery roadmap

- Production: admin/super_admin bắt buộc TOTP 2FA trước khi mở thật; user thường bật tuỳ chọn, khuyến khích khi tài khoản có nhiều Xu/phần thưởng.
- Secret TOTP mã hoá khi lưu, không log, không hiển thị lại sau khi thiết lập; xác nhận mã đúng mới kích hoạt.
- Recovery code: sinh một bộ mã dùng một lần, hiển thị đúng một lần khi tạo, chỉ lưu hash; dùng recovery code → audit + thông báo + yêu cầu tạo bộ mới.
- Mất cả 2FA lẫn recovery code: đường hỗ trợ có kiểm chứng danh tính theo chính sách Anh chốt, không có đường tắt qua admin đặt lại tuỳ tiện.
- Reset mật khẩu không tự tắt 2FA; đăng nhập lại sau reset vẫn yêu cầu 2FA nếu đã bật.

#### 15.18.6. Test bắt buộc cho reset/đổi mật khẩu

| Kịch bản | Kết quả phải thấy |
|---|---|
| Token hết hạn | Bị từ chối, thông điệp chung, mật khẩu không đổi |
| Token dùng lại (reuse) | Lần hai bị từ chối dù mật khẩu mới hợp lệ |
| Token sai/sửa một ký tự | Bị từ chối, không lộ thông tin, có rate limit khi thử nhiều |
| Enumeration | Email có/không có tài khoản nhận cùng thông điệp, thời gian phản hồi không chênh rõ |
| Rate limit reset | Vượt ngưỡng account/IP → không gửi thêm email, vẫn thông điệp chung |
| Session revoke sau reset | Mọi session cũ mất hiệu lực ngay; phải đăng nhập lại |
| Đổi mật khẩu sai current password | Bị từ chối; thử nhiều lần bị rate limit/cảnh báo |
| Logout other devices | Session thiết bị khác bị thu hồi, session hiện tại theo chính sách đã chốt |
| Admin thử xem/đặt mật khẩu user | Không có đường nào thực hiện được; gửi reset/khoá-mở thì có audit |
| Email reset | Không chứa mật khẩu; link đúng domain, hết hạn ghi rõ |

### 15.19. UI/UX & tối ưu ảnh — roadmap + tiêu chí nghiệm thu

#### 15.19.1. Phân tầng prototype vs roadmap

| Hạng mục | Prototype khả thi | Roadmap khi mở thật |
|---|---|---|
| Layout | Mobile-first, responsive một cột → mở rộng desktop, touch target tối thiểu 44px | Tinh chỉnh theo dữ liệu thiết bị thật, kiểm tra thêm kích thước màn hình phổ biến của người dùng |
| Trạng thái UI | Đủ loading/empty/error/success/disabled/pending cho mọi màn hình chính | Thêm trạng thái offline/mất mạng, bảo trì, kill switch theo từng tính năng |
| Form & a11y | Label rõ, lỗi gắn với trường, focus visible, contrast WCAG AA, reduced motion | Kiểm định a11y bằng công cụ + test tay với bàn phím/screen reader ở mức khả thi |
| Hiệu năng cảm nhận | Skeleton, debounce tìm kiếm, phân trang server, không optimistic cho Xu/random | Virtualization cho danh sách rất dài, preload có chọn lọc, ngân sách hiệu năng theo dõi theo bản phát hành |
| Ảnh | Ảnh tự tạo/tự sở hữu, WebP, `srcset`, alt, aspect-ratio chống CLS | AVIF khi hạ tầng hỗ trợ tốt, CDN ảnh, kiểm tra ngân sách dung lượng ảnh mỗi trang |
| Kiểm chứng | Screenshot desktop + mobile các màn hình chính trước khi coi là xong | So sánh screenshot theo bản phát hành, đo hiệu năng thật trên staging/production rồi mới công bố số |

Không bịa điểm Lighthouse/hiệu năng: chỉ ghi số đo thật, kèm điều kiện đo (thiết bị, mạng, trang, thời điểm), khi đã đo trên môi trường tương ứng.

#### 15.19.2. Nguyên tắc UI/UX

- **Mobile-first:** thiết kế cho điện thoại trước (người dùng chính dùng điện thoại), desktop là bản mở rộng; nội dung và thao tác chính không bị giấu sau hover.
- **Touch target tối thiểu 44×44px** cho nút/link thao tác; khoảng cách giữa các target đủ để không bấm nhầm, đặc biệt nút đổi pack/xác nhận.
- **Trạng thái đầy đủ cho mọi màn hình:** loading (skeleton đúng hình khối nội dung), empty (giải thích + hành động tiếp theo), error (thông điệp tiếng Việt dễ hiểu + thử lại), success (xác nhận rõ + số dư/trạng thái mới từ server), disabled (kèm lý do khi cần, ví dụ chưa đủ Xu, đang cooldown kèm thời gian còn lại), pending (đang chờ duyệt postback — không hứa chắc chắn được cộng).
- **Form a11y:** mỗi trường có `label` gắn đúng, gợi ý và lỗi mô tả bằng chữ (không chỉ màu), lỗi tổng hợp đầu form khi submit, focus chuyển tới lỗi đầu tiên, thứ tự Tab hợp lý, focus ring nhìn thấy rõ.
- **WCAG AA:** tương phản chữ/nền đạt AA, chữ đủ lớn đọc trên điện thoại, không truyền đạt thông tin chỉ bằng màu (trạng thái cộng/trừ Xu có dấu +/− và chữ, không chỉ xanh/đỏ).
- **Reduced motion:** tôn trọng `prefers-reduced-motion` — tắt/giảm animation trang trí, hiệu ứng random pack có bản tĩnh tương đương; animation không được chặn thao tác hay che kết quả.
- **Ngôn ngữ:** tiếng Việt rõ ràng, nói thẳng Xu là điểm nội bộ demo, không hứa hẹn thu nhập, không dùng chữ gây hiểu nhầm "kiếm tiền/rút tiền".

#### 15.19.3. Hiệu năng cảm nhận (perceived performance)

- **Skeleton** cho danh sách nhiệm vụ, ví/ledger, pack — giữ nguyên khung layout để không nhảy trang.
- **Không optimistic update cho Xu/random:** số dư và kết quả random chỉ hiển thị sau khi server xác nhận; trong lúc chờ hiển thị trạng thái đang xử lý và khoá nút để chống bấm đúp (idempotency phía server vẫn là hàng rào thật). Optimistic chỉ dùng cho thao tác vô hại, dễ hoàn tác (ví dụ đánh dấu đã đọc thông báo).
- **Debounce** tìm kiếm/lọc (300ms là điểm khởi đầu hợp lý, chốt khi cài đặt), huỷ request cũ khi gõ tiếp, không gọi API theo từng ký tự không kiểm soát.
- **Pagination** phía server cho ledger/history/admin (mục 15.9); **virtualization** chỉ khi danh sách hiển thị một lúc thật dài (admin/provider_events) — không thêm thư viện nặng cho danh sách ngắn.
- **Cache/lazy/preload:** cache tĩnh (CSS/JS/ảnh) với versioning; lazy-load ảnh dưới màn hình đầu; preload chỉ tài nguyên thật sự cần cho màn hình đầu (font chính, ảnh hero nếu có) — preload thừa làm chậm chính trang nó định tăng tốc.
- Phản hồi tức thì cho thao tác bấm (trạng thái pressed/loading trên nút) trong khi chờ server, để người dùng không bấm lặp vì tưởng chưa nhận.

#### 15.19.4. Ảnh: tự tạo, định dạng, chống CLS

- Chỉ dùng **ảnh tự tạo/tự sở hữu hoặc có quyền sử dụng rõ ràng**; không lấy ảnh thương hiệu game/provider khi chưa có quyền; không dùng ảnh chứa credential/thông tin thật.
- Định dạng: **WebP** mặc định, **AVIF** khi pipeline/hạ tầng hỗ trợ và có fallback; ảnh gốc giữ riêng, bản web nén theo kích thước hiển thị thật.
- **`srcset`/`sizes`** theo bề rộng hiển thị mobile/desktop; không tải ảnh desktop lớn cho điện thoại.
- **`alt`** mô tả đúng nội dung cho ảnh có nghĩa; ảnh trang trí thuần tuý để `alt=""`.
- **`aspect-ratio`** (hoặc width/height) khai báo trước cho mọi ảnh để giữ chỗ — **không CLS** khi ảnh tải xong; skeleton ảnh cùng tỉ lệ.
- **Asset budget:** đặt ngân sách dung lượng cho mỗi trang chính (tổng ảnh, JS, CSS) khi cài đặt prototype, kiểm tra mỗi bản phát hành; vượt ngân sách phải có lý do và được duyệt, không âm thầm phình trang. Con số ngân sách cụ thể chốt theo thiết kế thật, không bịa trong tài liệu này.

#### 15.19.5. Tiêu chí nghiệm thu UI/UX/ảnh

- [ ] Screenshot desktop + mobile cho: trang chủ/nhiệm vụ, ví/ledger, pack/đổi thưởng, lịch sử, đăng nhập/đăng ký/quên mật khẩu, admin chính — kiểm tra không vỡ layout, không tràn chữ, target ≥44px.
- [ ] Mỗi màn hình chính có đủ trạng thái loading/empty/error/success/disabled/pending và đã xem tận mắt từng trạng thái (kể cả ép lỗi mạng ở local).
- [ ] Đi hết luồng chính chỉ bằng bàn phím; focus visible; form lỗi đọc được bằng chữ và gắn đúng trường.
- [ ] Kiểm tra tương phản WCAG AA cho chữ chính/phụ/nút; trạng thái không chỉ dựa vào màu.
- [ ] Bật reduced motion: animation trang trí tắt/giảm, luồng random vẫn rõ kết quả.
- [ ] Đổi pack/cộng Xu không optimistic: tắt mạng giữa chừng không hiển thị số dư/kết quả sai.
- [ ] Ảnh: WebP/AVIF + srcset + alt + aspect-ratio; tải trang không nhảy layout (CLS quan sát bằng công cụ đo thật, ghi số đo kèm điều kiện, không bịa).
- [ ] Asset budget từng trang chính được đo và ghi lại; vượt ngân sách có quyết định rõ ràng.

---

## 16. Rủi ro điều khoản provider / incentivized traffic

### 16.1. Rủi ro cốt lõi

Mô hình "làm nhiệm vụ nhận Xu, đổi Xu lấy phần thưởng" là **incentivized traffic** (lưu lượng có khuyến khích) đối với shortlink/rewarded ads provider. Nhiều provider:

- Cấm hoặc hạn chế incentivized traffic, traffic từ chương trình thưởng điểm, hoặc yêu cầu khai báo/chấp thuận trước.
- Cấm tự click, bot, VPN/proxy che giấu nguồn, traffic chất lượng thấp, hoàn thành nhiệm vụ không thật.
- Có quyền từ chối thanh toán, thu hồi (chargeback), khoá tài khoản publisher khi phát hiện vi phạm — kể cả vi phạm do người dùng của mình gây ra.
- Yêu cầu cách hiển thị quảng cáo/shortlink, thời gian chờ, nội dung trang đích, độ tuổi người dùng, khu vực địa lý cụ thể.

Hậu quả nếu làm sai: mất tài khoản provider, mất toàn bộ số dư phía provider, Xu đã cộng cho người dùng không có nguồn bù đắp, và uy tín hệ thống sụp đổ. Vì vậy cổng điều khoản dưới đây là **điều kiện tiên quyết**, không phải thủ tục giấy tờ.

### 16.2. Cổng điều khoản trước khi tích hợp provider thật

Chỉ tích hợp một provider khi đã hoàn thành và lưu lại bằng chứng:

1. Đọc toàn bộ điều khoản publisher + chính sách incentivized traffic của provider đó tại thời điểm tích hợp; lưu bản chụp/link + ngày đọc.
2. Xác nhận rõ mô hình của mình được phép: thưởng điểm nội bộ cho việc hoàn thành shortlink/xem rewarded ad có thuộc loại traffic provider chấp nhận không; nếu điều khoản mơ hồ, hỏi provider bằng văn bản và chờ trả lời rõ ràng — không tự suy diễn có lợi cho mình.
3. Xác nhận yêu cầu kỹ thuật/chính sách: cơ chế postback/signature, giới hạn tần suất, độ tuổi/khu vực, cách hiển thị, cấm adblock-bypass hay không, quy trình chargeback/khiếu nại.
4. Xác nhận điều kiện tài khoản publisher: thông tin đăng ký trung thực, phương thức nhận thanh toán phía provider (đây là quan hệ giữa Anh và provider; tài liệu này không đưa con số payout/doanh thu và hệ thống người dùng không có API nạp/rút tiền).
5. Anh duyệt bằng quyết định rõ ràng cho từng provider trước khi bật ở production; duyệt một provider không tự động duyệt provider khác.

### 16.3. Điều cấm tuyệt đối trong vận hành

- Tự click/tự xem quảng cáo của chính mình, nhờ người quen click hộ, bot/script giả lập hoàn thành.
- Khuyến khích người dùng lách thời gian chờ, dùng VPN/proxy, tạo nhiều tài khoản để farm nhiệm vụ.
- Che giấu bản chất incentivized traffic trước provider, khai báo sai nguồn traffic.
- Hiển thị quảng cáo/shortlink sai cách provider quy định, ép tắt adblock trái điều khoản (mục 15.14).
- Hứa hẹn với người dùng mức thu nhập/giá trị Xu quy đổi tiền khi không có căn cứ và không thuộc phạm vi hệ thống.

### 16.4. Giảm thiểu rủi ro khi đã vận hành provider thật

- Giới hạn user/task/day, cooldown, min completion time, hold/review, velocity — vừa chống gian lận với mình, vừa bảo vệ chất lượng traffic gửi cho provider.
- Kill switch theo provider/task để tắt ngay khi provider cảnh báo hoặc số liệu bất thường.
- Theo dõi tỉ lệ rejected/chargeback theo provider; tăng bất thường là tín hiệu dừng và điều tra, không phải tăng volume bù lại.
- Chính sách Xu khi provider chargeback đã chốt trước (mục 6.7, 18) và công bố cho người dùng.
- Kế hoạch dự phòng: hệ thống vẫn vận hành được ở chế độ mock/demo hoặc tắt nhiệm vụ provider mà không sập ví/pack; Xu đã phát hành có chính sách xử lý rõ nếu provider ngừng hợp tác.
- Rà soát lại điều khoản provider định kỳ và khi provider thông báo thay đổi; thay đổi điều khoản có thể buộc tắt provider đó.

### 16.5. Rủi ro pháp lý/nội dung liên quan (cần Anh cân nhắc, không phải tư vấn pháp lý)

- Xu/điểm thưởng và random pack cần mô tả minh bạch, tránh bị hiểu là cờ bạc/đổi thưởng có giá trị tiền; phần thưởng demo không có giá trị quy đổi là ranh giới quan trọng của tài liệu này — nếu sau này muốn phần thưởng có giá trị thật, phải đánh giá lại toàn bộ pháp lý/điều khoản trước.
- Độ tuổi người dùng, quảng cáo cho trẻ vị thành niên, dữ liệu cá nhân: tuân thủ pháp luật áp dụng tại nơi vận hành và điều khoản provider; khi chưa rõ, hỏi ý kiến chuyên môn thay vì đoán.
- Thương hiệu/nội dung: không dùng tên/hình ảnh game, provider, hay bên thứ ba theo cách gây hiểu nhầm liên kết/tài trợ.

---

## 17. Roadmap theo giai đoạn & tiêu chí nghiệm thu

> Không giai đoạn nào tự động chuyển sang giai đoạn sau. Mỗi giai đoạn kết thúc bằng nghiệm thu theo tiêu chí ghi rõ và quyết định của Anh có đi tiếp hay không. Đêm nay (22/12/2026) chỉ có tài liệu này — không deploy, không mở đăng ký, không gắn provider thật.

### Giai đoạn 0 — Tài liệu & quyết định nền (hiện tại)

- Nội dung: tài liệu kiến trúc này; Anh chốt các quyết định ở mục 18.
- Nghiệm thu: Anh xác nhận phạm vi (mock trước, demo reward, không nạp tiền, tách khỏi AnhDev Store) và stack/môi trường dev local.

### Giai đoạn 1 — Prototype local: lõi Xu + nhiệm vụ mock + random demo

- Nội dung: auth cơ bản, wallet/ledger append-only double-entry, task mock + postback mock ký HMAC, pack/inventory demo + atomic claim, lịch sử, admin cơ bản + RBAC + audit, rate limit cơ bản, reset mật khẩu với mailer mock, UI mobile-first đủ trạng thái.
- Nghiệm thu:
  - [ ] Test matrix mục 15.17 các mục 1–9, 11–13, 15–17, 19–20 đạt trên PostgreSQL local.
  - [ ] Đối soát ledger sạch sau chuỗi thao tác hỗn hợp (cộng, trừ, reversal, admin adjustment).
  - [ ] Screenshot desktop/mobile các màn hình chính đạt mục 15.19.5 ở mức prototype.
  - [ ] Không một đường nào cộng Xu từ client-only, sửa số dư trực tiếp, hay trao trùng item.
  - [ ] Chạy hoàn toàn local, dữ liệu giả, không đụng AnhDev Store.

### Giai đoạn 2 — Hoàn thiện prototype: chống gian lận, vận hành, tính năng người dùng cơ bản

- Nội dung: CAPTCHA theo rủi ro, hold/review, velocity/anomaly cơ bản, kill switch/feature flags, checkin/streak và referral anti-self nếu Anh chốt, notifications trong web, support/appeal, job nền (expiry, đối soát, dọn token), metrics/alerts ở mức local/staging chuẩn bị.
- Nghiệm thu:
  - [ ] Test matrix mục 10, 14, 18 (nếu weighted) đạt; tỉ lệ chặn oan trong test tay được ghi lại.
  - [ ] Kill switch tắt được từng bề mặt và có audit.
  - [ ] Hàng chờ review xử lý trọn vòng: gắn cờ → duyệt/từ chối → thông báo → khiếu nại.
  - [ ] Điều khoản/privacy bản nháp tiếng Việt sẵn sàng để Anh duyệt.

### Giai đoạn 3 — Staging: diễn tập production không người dùng thật

- Nội dung: deploy staging theo mục 14, HTTPS, secret riêng, mailer thật ở chế độ test/staging nếu cần, backup tự động + restore diễn tập, observability đầy đủ, rà soát security checklist mục 13 + 15.12.
- Nghiệm thu:
  - [ ] Toàn bộ test matrix đạt trên staging.
  - [ ] Restore từ backup vào môi trường sạch thành công, đối soát sạch.
  - [ ] Rollback deploy diễn tập thành công.
  - [ ] Alert thử nghiệm đến đúng kênh, nội dung đủ để điều tra.
  - [ ] Admin 2FA bật; RBAC test bằng tài khoản thiếu quyền đạt.

### Giai đoạn 4 — Provider thật ở chế độ thử nghiệm giới hạn (chỉ khi qua cổng mục 16.2)

- Nội dung: tích hợp **một** provider đã qua cổng điều khoản, sandbox/test mode nếu provider có, postback thật trên staging, đối soát provider, chính sách chargeback/hold đã công bố.
- Nghiệm thu:
  - [ ] Bằng chứng cổng điều khoản lưu đầy đủ, Anh duyệt riêng provider này.
  - [ ] Postback thật: signature, replay, duplicate, timeout/retry, no-callback đều xử lý đúng trên staging.
  - [ ] Đối soát provider khớp; chargeback mô phỏng/thật xử lý đúng chính sách.
  - [ ] Kill switch provider hoạt động; tắt provider không ảnh hưởng ví/pack.

### Giai đoạn 5 — Production mở theo đợt nhỏ

- Nội dung: deploy production theo mục 14.4, mở đăng ký theo đợt nhỏ, theo dõi lạm dụng/đối soát/alert sát sao, hỗ trợ/khiếu nại theo SLA đã chốt.
- Nghiệm thu mở rộng đợt tiếp theo:
  - [ ] Đối soát sạch liên tục trong đợt thử; không thất thoát Xu/inventory chưa giải thích được.
  - [ ] Tỉ lệ rejected/chargeback/provider cảnh báo trong ngưỡng Anh chấp nhận (ngưỡng chốt từ số liệu thật của đợt thử, không bịa trước).
  - [ ] Backup/restore production đã diễn tập; sự cố (nếu có) có biên bản và biện pháp.
  - [ ] Anh duyệt mở rộng sau khi xem báo cáo đợt thử.

### Giai đoạn 6 — Mở rộng có kiểm soát (tuỳ chọn, từng mục một quyết định)

- Thêm provider khác (mỗi provider qua cổng riêng), weighted pack công bố minh bạch, tính năng nâng cao mục 15.15–15.16, tối ưu hiệu năng/ảnh theo số đo thật.
- Mỗi mở rộng lặp lại vòng: thiết kế → test matrix liên quan → staging → mở theo đợt → báo cáo → Anh duyệt.

---

## 18. Quyết định Anh cần chốt sáng mai

> Sáng mai Anh chốt các mục dưới đây thì mới bắt đầu Giai đoạn 1. Mục nào chưa chốt, mặc định an toàn ghi kèm sẽ được áp dụng cho prototype và ghi rõ là tạm thời.

1. **Tên/định vị sản phẩm:** tên web, mô tả một câu cho người dùng, xác nhận cách gọi "Xu" là điểm nội bộ demo, không quy đổi tiền.
2. **Stack & môi trường dev:** ngôn ngữ/framework backend, frontend, PostgreSQL local theo cách nào trên máy yếu; repo riêng đặt ở đâu.
3. **Định danh đăng nhập:** email hay username; có bắt buộc xác minh email ngay ở prototype không (mặc định: có luồng xác minh, mailer mock).
4. **Nhiệm vụ mock đầu tiên:** mock shortlink, mock rewarded ad, hay cả hai; thời gian chờ giả lập, Xu thưởng demo, cooldown, giới hạn ngày (số demo để test cơ chế, không phải payout).
5. **Pack demo đầu tiên:** giá Xu, loại item demo (mã demo/huy hiệu/nội dung số), số lượng inventory giả, có weighted hay không (mặc định: không weighted ở prototype đầu).
6. **Chính sách Xu:** Xu có hết hạn không (mặc định: không hết hạn ở prototype); xử lý khi provider chargeback mà Xu đã tiêu (mặc định: hàng chờ thủ công, không trừ âm); postback muộn sau expiry (mặc định: pending_review).
7. **Một người một tài khoản:** có ghi vào điều khoản không; mức xử lý khi nghi multi-account và đường khiếu nại.
8. **Tính năng vòng đầu:** checkin/streak, referral có làm ở Giai đoạn 2 không hay để sau; notifications trong web đủ chưa.
9. **Admin:** ai có tài khoản admin/support, phân quyền ban đầu; kênh nhận alert riêng của hệ thống này.
10. **Điều khoản/privacy:** Anh duyệt nội dung nháp khi có; độ tuổi tối thiểu người dùng; thời hạn lưu log/dữ liệu.
11. **Provider thật (chưa làm ngay):** có định hướng provider nào không để đọc điều khoản sớm; xác nhận nguyên tắc không tích hợp khi chưa qua cổng mục 16.2.
12. **Thiết kế giao diện:** phong cách/màu sắc riêng cho web này (không mặc định lấy của AnhDev Store, không áp design system khác khi Anh chưa nói), ảnh tự tạo theo phong cách nào.
13. **Ngân sách vận hành:** mức chi tối đa cho staging/production/email/CAPTCHA khi đến giai đoạn đó (tài liệu này không tự giả định con số).
14. **Tiêu chí dừng:** điều kiện nào thì dừng dự án hoặc tắt provider (ví dụ provider cấm incentivized, lạm dụng vượt kiểm soát) để quyết định nhanh khi sự cố xảy ra.

---

## 19. Phụ lục: thuật ngữ & câu hỏi mở

### 19.1. Thuật ngữ

| Thuật ngữ | Nghĩa trong tài liệu này |
|---|---|
| Xu | Điểm nội bộ demo; kiếm qua nhiệm vụ hợp lệ, tiêu vào random pack demo; không quy đổi tiền |
| Task session | Một lượt làm nhiệm vụ cụ thể của một người dùng, có trạng thái và hạn riêng |
| Postback/callback | Provider/mock gọi về server báo kết quả nhiệm vụ; phải verify chữ ký mới cộng Xu |
| Ledger | Sổ cái append-only ghi mọi biến động Xu; nguồn sự thật của số dư |
| Idempotency | Gọi lại cùng thao tác không tạo hiệu ứng trùng |
| Atomic claim | Chọn và đánh dấu trao item trong cùng transaction, chỉ một người thắng |
| Hold/review | Giữ Xu/sự kiện chờ duyệt thủ công khi bị gắn cờ rủi ro |
| Kill switch | Cờ tắt khẩn cấp một bề mặt (provider/task/pack/đăng ký) ngay ở server |
| Incentivized traffic | Lưu lượng người dùng được thưởng để thực hiện hành động quảng cáo/shortlink; chịu điều khoản riêng của provider |
| Reward vault | Kho phần thưởng demo người dùng đã nhận |
| Double-entry | Mỗi biến động Xu có phía đối ứng hệ thống, tổng bút toán bằng 0 |
| Replay window | Cửa sổ thời gian postback còn được chấp nhận; ngoài cửa sổ bị từ chối/xem xét |

### 19.2. Câu hỏi mở (chưa chốt, không tự giả định)

- Provider cụ thể nào (nếu có) cho phép mô hình incentivized này bằng văn bản?
- Phần thưởng demo nào đủ hấp dẫn để test hành vi người dùng mà không tạo kỳ vọng giá trị tiền?
- Ngưỡng velocity/risk nào cân bằng được chống farm và chặn oan mạng dùng chung — chỉ trả lời được bằng số liệu thử nghiệm thật.
- Có cần phone verification không, hay email + risk controls là đủ ở quy mô ban đầu?
- Weighted pack có cần thiết không, và công bố tỉ lệ ở mức chi tiết nào là minh bạch mà không gây hiểu nhầm?
- Quy mô người dùng kỳ vọng ở đợt mở đầu tiên để định cỡ hạ tầng/rate limit/hỗ trợ?

---

*Hết tài liệu. Trạng thái: kế hoạch kiến trúc + roadmap cho prototype local/mock trước; không deploy, không provider thật, không nạp tiền, không đụng AnhDev Store live, không xử lý username/password game thật. Mọi con số Xu trong tài liệu là cấu hình demo minh hoạ cơ chế, không phải payout/doanh thu.*
