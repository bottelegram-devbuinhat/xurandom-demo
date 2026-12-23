# Nghiên cứu bảo mật & chống gian lận — Random Reward Prototype

> Ngày kiểm tra nguồn: **2026-12-22**. Phạm vi: prototype local tại `~/workspace/random-reward-prototype-2026-12-22/`. Không tạo tài khoản/key, không deploy, không dùng dữ liệu game thật, không bịa số liệu đo lường. Mọi ngưỡng (rate limit, hold, velocity…) trong file này là **tham số cấu hình cần hiệu chỉnh bằng dữ liệu thật**, không phải con số chuẩn ngành, trừ khi ghi rõ nguồn.

**Ký hiệu phân loại dùng xuyên suốt:**

- **[PROTO]** — nên code ngay trong prototype (local, mock được).
- **[ROADMAP]** — chỉ thiết kế/ghi nhận cho production, chưa cần code thật ở prototype.
- **[KHÔNG LÀM]** — vi phạm chính sách nhà cung cấp quảng cáo, quyền riêng tư, hoặc tạo rủi ro lớn hơn lợi ích.

**Nguyên tắc gốc:** client không bao giờ là nguồn sự thật cho Xu/inventory/reward. Mọi thay đổi số dư phải đi qua server, ghi ledger, và truy vết được. Không có callback đã xác thực (verified callback) thì không có reward.

---

## 1. Chống thất thoát Xu / inventory: ledger, idempotency, transaction, atomic claim, reconciliation

### 1.1 Ledger append-only, double-entry [PROTO]

- Không sửa/xoá dòng ledger đã ghi; sai thì ghi dòng bù (compensating entry) tham chiếu dòng gốc. Số dư là **kết quả suy ra** từ ledger (hoặc cache có thể rebuild từ ledger), không phải cột `balance` sửa tay không dấu vết.
- Mỗi giao dịch gồm ít nhất hai chân (double-entry): ví dụ nhận reward: `+Xu` cho user, `-Xu` từ tài khoản nguồn hệ thống (reward pool); mua vật phẩm: `-Xu` user, `+Xu` hệ thống, `-1` inventory item, `+1` túi user. Tổng các chân theo từng loại tài sản phải bằng 0 — đây là bất biến (invariant) để reconciliation kiểm tra.
- Mỗi dòng ledger tối thiểu: `id`, `tx_id` (nhóm các chân), `account_id`, `asset` (xu/item_id), `delta` (số nguyên, tránh float cho tiền/Xu), `reason_code`, `ref_type/ref_id` (order, ad callback, referral…), `idempotency_key`, `created_at` (giờ server), `actor` (user/admin/system).
- Dùng số nguyên cho Xu; nếu có đơn vị lẻ thì định nghĩa đơn vị nhỏ nhất ngay từ đầu, không dùng số thực nhị phân cho số dư.

### 1.2 Idempotency [PROTO]

- Mọi thao tác ghi có thể bị retry (claim, mua, webhook, callback quảng cáo) phải mang `idempotency_key` duy nhất do client/provider sinh, server lưu kèm kết quả; request trùng key trả lại **kết quả cũ**, không thực thi lại. Đây là cùng nguyên tắc provider thanh toán dùng cho webhook trùng lặp: lưu key, lần hai trả 200 mà không xử lý lại [S-Stripe].
- Ràng buộc duy nhất ở tầng DB: `UNIQUE(idempotency_key)` và/hoặc `UNIQUE(provider, provider_tx_id)` — không chỉ kiểm tra ở code (race condition hai request song song cùng qua bước "kiểm tra chưa tồn tại").
- Key trùng nhưng payload khác → từ chối (409), không âm thầm trả kết quả cũ, vì đó là dấu hiệu lỗi hoặc gian lận.

### 1.3 Transaction, locking, atomic claim [PROTO]

- Claim/mua/đổi thưởng là **một transaction DB duy nhất**: kiểm tra điều kiện (số dư đủ, còn stock, chưa claim, chưa quá cap) + ghi ledger + cập nhật inventory + đánh dấu claim đã dùng — tất cả commit hoặc rollback cùng nhau.
- Chống race "hai request cùng tiêu một Xu / cùng lấy item cuối": dùng cập nhật có điều kiện nguyên tử, ví dụ `UPDATE inventory SET qty = qty - 1 WHERE item_id = ? AND qty > 0` rồi kiểm tra số dòng bị ảnh hưởng; hoặc `SELECT ... FOR UPDATE` khoá dòng tài khoản/stock trong transaction; hoặc optimistic locking bằng cột `version`. Chọn một cơ chế và test bằng request song song (mục 11).
- Không giữ transaction mở trong lúc gọi mạng ngoài (provider quảng cáo, captcha, mail): xác thực bên ngoài trước, rồi mở transaction ngắn để ghi nhận.
- Cap theo ngày/cooldown kiểm tra **bên trong** cùng transaction/lock với thao tác cấp thưởng, không kiểm tra rời ở request trước (kẻ tấn công bắn song song sẽ lọt qua khe giữa hai bước).

### 1.4 Reconciliation (đối soát) [PROTO bản tối thiểu; ROADMAP bản tự động]

- Job đối soát định kỳ: (a) tổng ledger theo tài sản = 0 theo từng `tx_id` và toàn hệ thống; (b) số dư cache = tổng ledger theo account; (c) inventory còn lại + đã cấp = tồn ban đầu + nhập thêm; (d) số reward đã cấp khớp số callback đã xác thực. Lệch → báo động + đóng băng cấp thưởng liên quan (kill switch mục 5), không tự sửa số liệu lặng lẽ.
- Prototype: script/endpoint admin chạy đối soát thủ công và in báo cáo lệch. Production: chạy tự động, lưu snapshot, cảnh báo.

---

## 2. Webhook / callback: chữ ký, timestamp, chống replay

### 2.1 Nguyên tắc chung [PROTO với mock signer; ROADMAP với provider thật]

- Xác thực chữ ký trên **raw body/query nguyên trạng** trước khi parse tin tưởng bất kỳ trường nào; so sánh chữ ký bằng hàm constant-time; secret chỉ ở server (env/secret store), không ở client, không trong repo.
- Timestamp nằm trong phần được ký; từ chối callback quá cũ/quá lệch đồng hồ theo dung sai của provider (ví dụ Stripe: thư viện mặc định dung sai 5 phút, không đặt dung sai = 0 vì tắt hẳn kiểm tra độ mới) [S-Stripe]. Đồng bộ NTP cho server.
- Chống replay bằng hai lớp: cửa sổ timestamp **và** idempotency theo `transaction_id`/event id duy nhất của provider (mục 1.2) — chữ ký hợp lệ bị phát lại trong cửa sổ vẫn không cấp thưởng lần hai.
- Kiểm tra nội dung sau khi chữ ký đúng: đúng `ad_unit`/sản phẩm của mình, đúng `user_id`, đúng loại/số lượng reward kỳ vọng, đúng `custom_data` phiên mình đã phát hành. Chữ ký đúng của provider cho tài khoản người khác vẫn là callback không thuộc về mình.
- Trả 2xx nhanh sau khi đã ghi nhận bền vững (hoặc đã ghi vào hàng đợi bền vững); provider thường retry khi không nhận 2xx nên handler bắt buộc idempotent. Lỗi chữ ký → 4xx, ghi audit, không cấp gì.
- Không tin IP nguồn đơn độc; nếu provider công bố dải IP thì dùng làm lớp phụ, chữ ký vẫn là chính.

### 2.2 Google AdMob rewarded SSV (server-side verification) [ROADMAP khi có app/provider thật]

- SSV là callback Google gửi tới URL mình đăng ký để thông báo user nên được thưởng, bổ sung cho callback phía client và chống giả mạo tốt hơn [S-AdMobSSV-Help] [S-AdMobSSV-Dev].
- Callback chứa các tham số như `ad_network`, `ad_unit`, `custom_data`, `key_id`, `reward_amount`, `reward_item`, `signature`, `timestamp`, `transaction_id`, `user_id`, gửi theo thứ tự alphabet; chữ ký ECDSA trên SHA-256, hai tham số cuối luôn là `signature` và `key_id`; khoá công khai lấy từ máy chủ khoá của AdMob và không cache quá 24 giờ vì khoá được xoay vòng [S-AdMobSSV-Dev].
- Hệ quả thiết kế: không tự sắp xếp lại/encode lại query string trước khi verify; dedupe theo `transaction_id`; gắn `custom_data` = mã phiên reward dùng một lần do server phát trước khi hiện quảng cáo, `user_id` = id nội bộ (không phải email/thông tin cá nhân).
- Client callback (`onUserEarnedReward` tương đương) chỉ để cập nhật UI "đang chờ xác nhận"; **chỉ cấp Xu khi SSV đã verify**. Nếu provider không có SSV/callback ký được thì tính năng reward giá trị cao không được cấp tự động — xem mục 8.

---

## 3. Bảo mật web: CSRF, XSS, CSP, SQLi, SSRF

### 3.1 CSRF [PROTO]

- Mọi request thay đổi trạng thái dùng POST/PUT/DELETE (không GET), kèm CSRF token synchronizer (duy nhất theo session, bí mật, không đoán được) kiểm tra ở server; cookie session `SameSite=Lax` hoặc `Strict` là lớp phòng thủ chiều sâu, không thay token; cân nhắc kiểm tra `Origin`/`Referer` và Fetch Metadata cho trình duyệt hiện đại [S-OWASP-CSRF].
- Lưu ý: XSS phá được mọi biện pháp CSRF, nên chống XSS (3.2) là điều kiện tiên quyết [S-OWASP-CSRF].

### 3.2 XSS + CSP [PROTO]

- Mặc định coi mọi dữ liệu user/provider là không tin cậy: render bằng `textContent`/auto-escape của framework; không `innerHTML` với dữ liệu chưa sanitize; nếu buộc nhận HTML của user thì sanitize bằng thư viện được bảo trì (OWASP gợi ý DOMPurify) [S-OWASP-XSS].
- Encode theo đúng ngữ cảnh (HTML/attribute/URL/JS/CSS khác nhau); validate scheme URL (`javascript:` bị chặn) [S-OWASP-XSS].
- CSP là lớp chiều sâu, không thay sanitize: gửi header `Content-Security-Policy` trên mọi response, bắt đầu chặt (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` hoặc `'self'`), chỉ mở đúng nguồn script/style/font/img/connect cần thiết; tránh `'unsafe-inline'`/`'unsafe-eval'` cho script, dùng nonce/hash khi cần inline [S-MDN-CSP]. Chi tiết CSP cho asset/font/ảnh ở mục 10.

### 3.3 SQL injection [PROTO]

- Parameterized query/prepared statement cho mọi giá trị động; tên bảng/cột/chiều sắp xếp không parameterize được thì map qua allow-list cố định của ứng dụng; không tự escape thủ công, không nối chuỗi SQL [S-OWASP-SQLi].
- Tài khoản DB của app quyền tối thiểu (không DROP/GRANT, không đọc bảng ngoài phạm vi); lỗi DB không trả chi tiết SQL ra client.

### 3.4 SSRF [PROTO nếu có bất kỳ fetch URL nào; còn lại ROADMAP]

- Prototype không nên có tính năng "fetch URL user nhập". Nếu có (ảnh đại diện từ URL, webhook đích, import): allow-list scheme `https` + host + port cố định là mạnh nhất; không nhận URL đầy đủ từ user khi đích đã biết trước; tắt redirect hoặc validate lại từng hop [S-OWASP-SSRF].
- Trường hợp buộc fetch đích tuỳ ý: resolve DNS, chặn IP private/loopback/link-local/reserved (gồm dải metadata cloud), chống DNS rebinding bằng cách kết nối đúng IP đã validate, giới hạn timeout/kích thước response, chỉ `http/https` [S-OWASP-SSRF]. Production thêm egress firewall/segmentation [ROADMAP].

### 3.5 Kiểm soát API đi kèm [PROTO]

- Broken Object Level Authorization (BOLA/IDOR) là rủi ro API hàng đầu: mọi endpoint nhận id đối tượng phải kiểm tra quyền sở hữu/quyền của session hiện tại trên chính đối tượng đó, ở server, deny-by-default; ẩn nút ở UI không phải bảo mật [S-OWASP-API1].
- Giới hạn kích thước payload, độ dài chuỗi, số phần tử mảng, page size; timeout thực thi — thuộc nhóm Unrestricted Resource Consumption [S-OWASP-API4].

---

## 4. Session, mật khẩu, reset mật khẩu

### 4.1 Session [PROTO]

- Session id ngẫu nhiên bằng CSPRNG, entropy đủ lớn (OWASP yêu cầu tối thiểu 64 bit; thực tế nên dùng token dài hơn nhiều, ví dụ 128 bit trở lên), không chứa thông tin cá nhân, lưu phía server để revoke được ngay [S-OWASP-Session].
- Cookie: `Secure; HttpOnly; SameSite=Strict` (ưu tiên) hoặc `Lax`, `Path=/`, cân nhắc tiền tố `__Host-`; không lưu token xác thực trong `localStorage`/`sessionStorage` (XSS đọc được) [S-OWASP-Session].
- Đổi session id sau đăng nhập và sau mọi thay đổi mức quyền; idle timeout + absolute timeout kiểm tra ở server; logout huỷ session phía server, không chỉ xoá cookie [S-OWASP-Session].
- Prototype chạy local HTTP: ghi rõ `Secure` chỉ bật khi có HTTPS thật; không "tắt cho tiện" rồi quên khi lên production — cấu hình theo môi trường và có test kiểm tra header.

### 4.2 Lưu mật khẩu [PROTO]

- Không bao giờ lưu plaintext hay hash nhanh (MD5/SHA-256 trần). OWASP khuyến nghị Argon2id tối thiểu m=19 MiB, t=2, p=1; không có Argon2id thì scrypt/bcrypt (work factor ≥10, giới hạn 72 byte) hoặc PBKDF2-HMAC-SHA256 ≥600.000 vòng khi cần FIPS; salt riêng từng user; pepper là lớp phụ nếu quản lý secret tốt [S-OWASP-Password].
- Chính sách mật khẩu: ưu tiên độ dài/passphrase, cho phép ký tự unicode/khoảng trắng, độ dài tối đa ít nhất 64, không cắt ngắn lặng lẽ, chặn mật khẩu phổ biến/đã lộ khi có điều kiện; không bắt đổi mật khẩu định kỳ [S-OWASP-Auth].

### 4.3 Reset mật khẩu an toàn [PROTO — bổ sung 23:15]

Chuẩn theo OWASP Forgot Password Cheat Sheet [S-OWASP-Forgot]:

1. **Generic response:** endpoint yêu cầu reset luôn trả cùng một thông điệp ("nếu email tồn tại, hướng dẫn đã được gửi") và thời gian phản hồi đồng đều, bất kể email có tồn tại hay không — chống dò tài khoản (account enumeration). Không thay đổi trạng thái tài khoản (khoá, đổi mật khẩu) chỉ vì có yêu cầu reset; chỉ đổi khi token hợp lệ được trình ra [S-OWASP-Forgot].
2. **Token mạnh, hash-only:** token sinh bằng CSPRNG, đủ dài chống brute-force, gắn với đúng một user; DB chỉ lưu **hash của token** (như lưu mật khẩu/token bí mật), không lưu token thô — lộ DB không dùng được token [S-OWASP-Forgot].
3. **Expiry ngắn + single-use:** token hết hạn sau khoảng ngắn cấu hình được (ví dụ hàng chục phút — tham số, không phải chuẩn cứng) và bị huỷ ngay sau khi dùng; yêu cầu reset mới huỷ token cũ chưa dùng của cùng user. OWASP: token/code phải dùng một lần và hết hạn sau khoảng phù hợp [S-OWASP-Forgot].
4. **Rate limit:** giới hạn theo IP + theo tài khoản/email đích + toàn cục cho cả bước yêu cầu lẫn bước nhập token; vượt ngưỡng trả 429/thông điệp generic, không tiết lộ tài khoản tồn tại. Rate limit là kiểm soát bắt buộc cho luồng nhạy cảm kiểu này [S-OWASP-API4].
5. **Revoke sessions:** reset thành công → huỷ toàn bộ session hiện có của user (hoặc hỏi user; mặc định an toàn là huỷ hết) và yêu cầu đăng nhập lại; đồng thời huỷ mọi token reset còn lại [S-OWASP-Forgot].
6. **Audit + notify:** ghi audit log (thời gian, IP, user, kết quả — không ghi token/mật khẩu) và gửi thông báo "mật khẩu đã được đổi" tới email/kênh đã đăng ký để chủ tài khoản phát hiện chiếm đoạt.
7. **Admin không đặt/xem mật khẩu:** admin không xem được mật khẩu hiện tại (chỉ có hash), không đặt mật khẩu tuỳ ý cho user; hỗ trợ khôi phục chỉ bằng cách kích hoạt luồng reset gửi tới kênh của chính user, mọi thao tác admin ghi audit (mục 5).
8. **Mailer mock trong prototype:** mailer giả lập không log token thô ra console/file/log dùng chung; nếu cần xem link reset khi test local thì ghi vào hộp thư mock riêng trong thư mục dữ liệu local bị loại khỏi repo, hoặc hiển thị một lần trong giao diện dev có cờ môi trường rõ ràng — và tắt hẳn ngoài local. Token thô không xuất hiện trong audit log, analytics, hay URL của trang đích sau khi dùng (tránh rò qua Referer/log proxy: sau khi nhận token, chuyển hướng sang URL sạch).
9. **2FA/recovery [ROADMAP]:** TOTP/WebAuthn cho user và bắt buộc cho admin; recovery code dùng một lần, lưu hash-only; reset mật khẩu không tự động tắt 2FA; khôi phục 2FA là luồng riêng, chặt hơn, có audit + notify + thời gian chờ khi rủi ro cao. OWASP tách hướng dẫn reset MFA khỏi reset mật khẩu [S-OWASP-Forgot].

---

## 5. RBAC, admin, 2FA, audit, kill switch

- **RBAC [PROTO]:** vai trò tối thiểu `user` / `support` (chỉ xem, không sửa số dư) / `admin`; kiểm tra quyền ở server cho từng endpoint và từng đối tượng (BOLA/BFLA, mục 3.5) [S-OWASP-API1]; deny-by-default; tách quyền nguy hiểm (cấp/thu Xu thủ công, sửa inventory, bật/tắt tính năng) thành permission riêng, không gộp một cờ `is_admin` cho mọi thứ.
- **Admin 2FA [ROADMAP production; PROTO có thể mock cờ]:** bắt buộc 2FA cho tài khoản admin, session admin ngắn hơn session user, re-authentication cho thao tác nhạy cảm (cấp Xu thủ công, đổi cấu hình reward, kill switch).
- **Audit log append-only [PROTO]:** mọi thao tác admin và mọi biến động Xu/inventory thủ công ghi: actor, hành động, đối tượng, giá trị trước/sau hoặc delta, lý do bắt buộc nhập, IP, thời gian server. Audit không sửa/xoá được từ UI admin; cấp Xu thủ công vẫn qua ledger với `reason_code` riêng (không sửa số dư trực tiếp).
- **Kill switch [PROTO]:** cờ cấu hình phía server tắt nhanh từng tính năng (cấp reward quảng cáo, claim, referral, đổi thưởng) mà không cần deploy; khi bật, API trả lỗi rõ ràng, UI hiển thị bảo trì; chỉ admin có permission riêng mới gạt được và mọi lần gạt ghi audit. Đây là phanh khẩn cấp khi reconciliation lệch hoặc bị tấn công.
- **Nguyên tắc bốn mắt [ROADMAP]:** thao tác giá trị lớn (cấp Xu hàng loạt, sửa tồn kho) cần người thứ hai duyệt khi đội ngũ đủ người; prototype chỉ ghi nhận thiết kế.

---

## 6. Rate limit, velocity, anomaly, hold/review

- **Rate limit nhiều lớp [PROTO]:** theo IP, theo tài khoản, theo thiết bị/phiên và theo endpoint; chặt hơn cho đăng nhập, reset mật khẩu, claim, đổi thưởng; trả `429` kèm `Retry-After`; giới hạn cả kích thước payload/tần suất thao tác đắt đỏ [S-OWASP-API4]. Không chỉ dựa IP (NAT dùng chung, IP xoay vòng).
- **Velocity/cap nghiệp vụ [PROTO]:** cap reward/ngày/tài khoản, cooldown giữa hai lần claim, cap tổng pool/ngày; kiểm tra trong transaction cấp thưởng (mục 1.3). Cap là hàng rào thiệt hại tối đa ngay cả khi mọi lớp khác thủng.
- **Anomaly signals [PROTO dạng rule đơn giản; ROADMAP mô hình]:** tần suất claim bất thường so với lịch sử tài khoản, nhiều tài khoản cùng hành vi đồng bộ, callback đến nhanh bất khả thi so với thời lượng quảng cáo tối thiểu, tỉ lệ thất bại captcha/đăng nhập cao, referral dồn dập. Rule phải giải thích được (ghi lý do gắn cờ) — không hộp đen không truy vết.
- **Hold/review [PROTO trạng thái; ROADMAP quy trình vận hành]:** reward nghi ngờ vào trạng thái `held` (chưa tiêu được) chờ duyệt thay vì cấp thẳng hoặc từ chối thẳng; duyệt/thu hồi đều ghi ledger + audit + lý do; user được thông báo trạng thái và kênh khiếu nại. Không tự động khoá vĩnh viễn chỉ từ một tín hiệu yếu (IP dùng chung, VPN) — tránh phạt oan.
- **Captcha khi rủi ro tăng [ROADMAP tích hợp thật; PROTO mock]:** Turnstile/hCaptcha chỉ là một tín hiệu, verify ở server bằng siteverify với secret; token Turnstile dùng một lần, hiệu lực 300 giây [S-Cloudflare-Turnstile]; hCaptcha: POST form-encoded tới siteverify, chỉ cho qua khi `success=true`, callback frontend đơn độc không uỷ quyền được request [S-hCaptcha]. Fail-closed khi siteverify lỗi/timeout đối với hành động giá trị cao; có đường dự phòng cho user thật (thử lại, hỗ trợ) để không khoá oan người dùng khuyết tật/mạng yếu.

---

## 7. Multi-account, referral anti-self, quyền riêng tư

### 7.1 Tín hiệu multi-account hợp pháp [PROTO rule nhẹ; ROADMAP hệ thống risk]

Được dùng (minh bạch trong chính sách quyền riêng tư, tối thiểu hoá, có thời hạn lưu):

- Dữ liệu vận hành tự nhiên: IP/ASN, thời gian, tần suất hành động, lịch sử ledger/referral, email đã xác thực, số điện thoại đã xác thực nếu sản phẩm thật sự cần.
- Tín hiệu thiết bị mức nhẹ do trình duyệt cung cấp công khai (user-agent, ngôn ngữ, múi giờ) — chỉ như một yếu tố cộng điểm rủi ro, không kết luận đơn độc.
- Liên kết hành vi: cùng nguồn referral vòng tròn, chuyển Xu/vật phẩm khép kín giữa nhóm tài khoản, claim đồng bộ bất thường.

**[KHÔNG LÀM]** vì riêng tư/chính sách:

- Fingerprinting lén lút xâm lấn (canvas/audio fingerprint bí mật, thu thập vượt nhu cầu) không thông báo/đồng ý; mua bán/chia sẻ dữ liệu định danh với bên thứ ba để "chống gian lận" không có cơ sở pháp lý.
- Cấm cứng theo IP/VPN/thiết bị dùng chung (ký túc xá, gia đình, NAT nhà mạng) — chỉ tăng kiểm tra/hold, có khiếu nại.
- Thu thập giấy tờ tuỳ thân, sinh trắc học, danh bạ, vị trí chính xác chỉ để phát thưởng nhỏ — không tương xứng.
- Lưu IP/tín hiệu vô thời hạn; cần chính sách retention và xoá/ẩn danh hoá sau thời hạn vận hành.

### 7.2 Referral anti-self [PROTO]

- Không tự giới thiệu chính mình: `referrer_id != referee_id` kiểm tra ở server; chặn vòng referral ngắn (A→B→A) và cây referral tự nuôi.
- Thưởng referral chỉ trả sau hành động thật có giá trị và đã qua cửa sổ hold (ví dụ referee hoàn thành reward đã xác thực đầu tiên), không trả ngay khi đăng ký — đăng ký hàng loạt là rẻ nhất cho kẻ gian.
- Cap thưởng referral theo ngày/tổng cho mỗi referrer; tài khoản mới tạo hàng loạt từ cùng tín hiệu rủi ro bị hold để duyệt (mục 6).
- Mọi khoản referral qua ledger với `ref` tới referee và sự kiện kích hoạt, để thu hồi bằng dòng bù khi phát hiện gian lận, không xoá lịch sử.
- Không hiển thị thông tin cá nhân của referee cho referrer ngoài mức cần thiết (không email/IP).

---

## 8. Adblock detection, điều khoản quảng cáo, "no verified callback = no reward"

- **Nguyên tắc cứng [PROTO]:** không có callback đã xác thực chữ ký từ provider (mục 2) thì không cấp reward. Client báo "đã xem xong", timer phía client, hay việc quảng cáo "có vẻ đã hiện" đều không đủ.
- **Adblock detection hợp lệ:** được phép phát hiện quảng cáo không tải được để hiển thị thông báo lịch sự ("quảng cáo chưa tải được, hãy thử lại/tắt chặn quảng cáo cho trang này") và không mở luồng reward khi quảng cáo không hiện. Đây là xử lý UX/trạng thái lỗi, không phải cấp thưởng thay thế.
- **[KHÔNG LÀM]:**
  - Né adblock: đổi tên miền/đường dẫn để lách bộ lọc, chèn quảng cáo qua proxy của mình, che giấu nguồn quảng cáo, ép xem quảng cáo bằng thủ thuật giao diện. Vừa phá niềm tin user vừa rủi ro vi phạm điều khoản provider.
  - Tự click/khuyến khích click quảng cáo, traffic tự động/bot, lạm phát impression/click: Google coi là invalid traffic, có thể bị giới hạn/tắt phân phối quảng cáo hoặc đóng tài khoản; nhà phát hành chịu trách nhiệm về chất lượng traffic của mình [S-AdMob-InvalidTraffic].
  - Hứa trả tiền/quà quy đổi tiền cho việc xem/click quảng cáo ngoài định dạng rewarded hợp lệ; rewarded inventory có chính sách riêng: user phải chủ động chọn xem từng quảng cáo rewarded, không tự động phát nối tiếp theo opt-in một lần, không đặt rewarded trong luồng hứa bồi hoàn tiền tệ, reward ngẫu nhiên phải công bố xác suất, mô tả reward rõ ràng và phải giao được reward đã hứa [S-AdMob-Policies] [S-AdMob-Behavioural]. **Lưu ý phạm vi:** chính sách chi tiết thay đổi theo sản phẩm (AdMob app / AdSense web / H5) và theo thời gian — trước khi tích hợp thật phải đọc lại trang chính sách hiện hành của đúng sản phẩm; prototype local không gắn quảng cáo thật nên chỉ áp dụng nguyên tắc thiết kế.
  - Cấp reward khi quảng cáo bị chặn/không hiện "để user đỡ thiệt" — đó là in Xu không có doanh thu và huấn luyện hành vi chặn quảng cáo.
- **Thiết kế đúng:** trạng thái rõ ràng `ad_unavailable` / `ad_blocked_suspected` / `waiting_verification` / `rewarded` / `verification_failed`; user thử lại được; không phạt tài khoản chỉ vì dùng adblock.

---

## 9. Tổng hợp phân loại: code prototype / roadmap / không làm

| Hạng mục | Phân loại |
|---|---|
| Ledger append-only + double-entry, số nguyên, reason code | [PROTO] |
| Idempotency key + unique constraint DB, atomic claim, transaction/locking, cap trong transaction | [PROTO] |
| Reconciliation thủ công (script/admin) + kill switch | [PROTO] |
| Reconciliation tự động + cảnh báo, bốn mắt duyệt | [ROADMAP] |
| Mock webhook signer/verifier (HMAC, timestamp, replay, dedupe) | [PROTO] |
| AdMob SSV thật, Turnstile/hCaptcha thật, mail thật | [ROADMAP] (cần tài khoản/key thật) |
| CSRF token, XSS-safe render, CSP chặt, parameterized query, BOLA check, giới hạn payload | [PROTO] |
| SSRF allow-list nếu có fetch URL; egress firewall | [PROTO] / [ROADMAP] |
| Session server-side, cookie flags, đổi id, timeout, revoke | [PROTO] |
| Argon2id (hoặc tương đương OWASP), chính sách mật khẩu | [PROTO] |
| Reset mật khẩu: generic response, token hash-only, expiry ngắn, single-use, rate limit, revoke sessions, audit/notify, mailer mock không log token thô | [PROTO] |
| 2FA user/admin, recovery code, WebAuthn/passkey | [ROADMAP] (admin 2FA bắt buộc ở production) |
| RBAC + permission tách nhỏ, audit append-only | [PROTO] |
| Rate limit/velocity/cap, rule anomaly giải thích được, trạng thái hold | [PROTO] |
| Mô hình risk/ML, hàng đợi review vận hành đầy đủ | [ROADMAP] |
| Referral anti-self, thưởng sau hành động thật + hold, cap | [PROTO] |
| Fingerprinting lén, cấm cứng IP/VPN, thu giấy tờ/sinh trắc cho reward nhỏ | [KHÔNG LÀM] |
| Né adblock, tự click/khuyến khích click, bot traffic, cấp reward không verified callback | [KHÔNG LÀM] |
| Admin xem/đặt mật khẩu user, sửa số dư trực tiếp không qua ledger | [KHÔNG LÀM] |

---

## 10. UI/UX & image: security-performance (bổ sung 23:15)

### 10.1 CSP cho asset/font/ảnh [PROTO]

- Self-host asset chính (JS/CSS/font/ảnh giao diện) cùng origin để CSP giữ được `default-src 'self'`; font ngoài (nếu dùng) phải khai đúng `font-src` + `style-src` của nhà cung cấp, không mở `*`. CSP là lớp chiều sâu chống XSS, không thay sanitize [S-MDN-CSP].
- Không nhúng script/iframe/ảnh từ nguồn không tin cậy hoặc URL user nhập tuỳ ý: ảnh ngoài có thể theo dõi user (tracking pixel), đổi nội dung sau khi duyệt, gây mixed-content và rò Referer. Nếu buộc hiển thị ảnh ngoài: allow-list host, proxy/cache qua server của mình kèm kiểm tra loại file/kích thước (và chống SSRF mục 3.4), đặt `referrerpolicy` phù hợp.
- SVG từ user/nguồn ngoài coi là tài liệu có thể chứa script: sanitize hoặc phục vụ như ảnh với CSP sandbox/header an toàn, không inline thẳng vào DOM.

### 10.2 Ảnh: hiệu năng và ổn định layout [PROTO]

- Định dạng hiện đại WebP/AVIF kèm fallback; `srcset` + `sizes` để trình duyệt chọn kích thước theo thiết bị/layout; `<picture>` khi cần nhiều định dạng/crop [S-web.dev-Images].
- Khai `width`/`height` (hoặc `aspect-ratio`) cho mọi ảnh để dành chỗ, tránh nhảy layout (CLS); ảnh dưới màn hình đầu `loading="lazy"`, ảnh hero/LCP không lazy và cân nhắc `fetchpriority`; cache asset tĩnh bằng tên file có hash + `Cache-Control` dài, HTML cache ngắn [ROADMAP tinh chỉnh CDN].
- `alt` có nghĩa cho ảnh nội dung, `alt=""` cho ảnh trang trí; không dùng ảnh chứa chữ thay cho text thật (hại a11y, SEO, dịch thuật).

### 10.3 Accessibility & chuyển động [PROTO]

- Mục tiêu WCAG 2.2 AA: tương phản chữ thường tối thiểu 4.5:1 (chữ lớn 3:1) [S-WCAG22], focus visible, thao tác được bằng bàn phím, nhãn form rõ, lỗi form mô tả bằng chữ (không chỉ màu), vùng chạm đủ lớn.
- Tôn trọng `prefers-reduced-motion`: giảm/tắt animation quay thưởng, confetti, chuyển cảnh khi user yêu cầu; không nhấp nháy gây khó chịu/nguy hiểm; animation không được chặn thao tác hoặc che thông tin reward.
- Trạng thái reward/hold/lỗi phải đọc được bằng screen reader (`aria-live` hợp lý cho kết quả claim), không chỉ đổi màu/icon.

### 10.4 QA hình ảnh [PROTO quy trình; không bịa số]

- Screenshot QA ở các bề rộng điện thoại/desktop tiêu biểu, kiểm tra tràn chữ tiếng Việt, ảnh vỡ, CLS nhìn thấy được, trạng thái loading/lỗi/hold.
- **Không bịa điểm Lighthouse/Core Web Vitals:** chỉ ghi số khi đã chạy đo thật trên bản build cụ thể, kèm ngày, thiết bị/mạng giả lập và URL/bản build; chưa đo thì ghi "chưa đo".

---

## 11. Test matrix bảo mật & gian lận

Mỗi ca ghi: điều kiện → thao tác → kết quả kỳ vọng → bằng chứng (ledger/audit/response). Ưu tiên test tự động cho [PROTO]; ca cần provider thật đánh dấu [ROADMAP].

### 11.1 Ledger / claim / inventory

| # | Ca | Kỳ vọng |
|---|---|---|
| L1 | Claim hợp lệ một lần | Ledger đủ hai chân, tổng = 0, số dư đúng |
| L2 | Gửi lại cùng idempotency key | Trả kết quả cũ, không thêm dòng ledger |
| L3 | Cùng key, payload khác | 409, không thay đổi số dư |
| L4 | 20 request claim song song cho 1 lượt thưởng | Đúng 1 thành công, còn lại lỗi rõ ràng |
| L5 | Hai user tranh item cuối cùng song song | Đúng 1 người nhận, inventory không âm |
| L6 | Số dư không đủ mua/đổi | Từ chối, không ghi ledger một phần |
| L7 | Vượt cap ngày/cooldown, kể cả bắn song song | Không cấp vượt cap |
| L8 | Sửa tay số dư cache (giả lập lệch) rồi chạy reconciliation | Báo lệch đúng account/amount, kill switch gợi ý |
| L9 | Thu hồi reward gian lận | Dòng bù tham chiếu dòng gốc, lịch sử còn nguyên |

### 11.2 Webhook / callback

| # | Ca | Kỳ vọng |
|---|---|---|
| W1 | Chữ ký đúng, đúng ad_unit/user/custom_data | Cấp đúng 1 lần |
| W2 | Sai chữ ký / sửa 1 ký tự payload | 4xx, không cấp, có audit |
| W3 | Phát lại nguyên callback hợp lệ (replay) | Không cấp lần hai (dedupe transaction_id) |
| W4 | Timestamp quá cũ/quá tương lai ngoài dung sai | Từ chối |
| W5 | Chữ ký đúng nhưng ad_unit của người khác | Từ chối |
| W6 | custom_data không tồn tại/đã dùng/hết hạn | Từ chối, không cấp |
| W7 | Provider retry sau timeout của mình | Vẫn đúng 1 lần cấp |
| W8 | Client tự gọi API "đã xem xong" không callback | Không cấp Xu |

### 11.3 Web / session / phân quyền

| # | Ca | Kỳ vọng |
|---|---|---|
| S1 | POST đổi trạng thái thiếu/sai CSRF token | 403 |
| S2 | Tên hiển thị chứa `<script>`/payload XSS, xem ở trang admin | Render dạng text, không chạy script |
| S3 | Kiểm tra header CSP/cookie flags trên response thật | Đúng chính sách đã khai; không `unsafe-inline` script |
| S4 | Input SQLi (`' OR 1=1 --`…) vào login/search/id | Không bypass, không lộ lỗi SQL |
| S5 | Fetch URL trỏ IP private/metadata (nếu có tính năng) | Bị chặn |
| S6 | User A đọc/sửa đối tượng của user B bằng cách đổi id (BOLA) | 403/404 |
| S7 | User thường gọi endpoint admin (BFLA) | 403, có audit |
| S8 | Session sau logout/đổi mật khẩu dùng lại | Bị từ chối phía server |
| S9 | Đăng nhập sai nhiều lần | Rate limit/chậm dần, thông điệp generic |
| S10 | Payload quá lớn/page size quá lớn | 413/400, không sập |

### 11.4 Reset mật khẩu (bổ sung 23:15)

| # | Ca | Kỳ vọng |
|---|---|---|
| R1 | Yêu cầu reset cho email tồn tại và không tồn tại | Cùng thông điệp generic, thời gian tương đương |
| R2 | Token đúng, còn hạn | Đổi được mật khẩu, token bị huỷ |
| R3 | Dùng lại token đã dùng (reuse) | Từ chối |
| R4 | Token hết hạn (expiry) | Từ chối, hướng dẫn yêu cầu lại |
| R5 | Token sai/ngẫu nhiên, token của user khác | Từ chối generic, không đổi gì |
| R6 | Yêu cầu reset mới khi token cũ chưa dùng | Token cũ mất hiệu lực |
| R7 | Spam yêu cầu/nhập token vượt rate limit | 429/generic, không dò được tài khoản |
| R8 | Sau reset, session cũ ở thiết bị khác | Bị revoke, phải đăng nhập lại |
| R9 | Kiểm tra DB/log/mailer mock | Chỉ có hash token; không token thô trong log/audit |
| R10 | Admin cố xem/đặt mật khẩu user | Không có chức năng; chỉ kích hoạt luồng reset + audit |
| R11 | Thông báo đổi mật khẩu | Gửi tới kênh đã đăng ký, có audit |

### 11.5 Gian lận / referral / vận hành

| # | Ca | Kỳ vọng |
|---|---|---|
| F1 | Tự referral chính mình, vòng A→B→A | Không trả thưởng |
| F2 | Đăng ký hàng loạt không hành động thật | Không có thưởng referral |
| F3 | Claim dồn dập vượt velocity | Hold/review hoặc 429, có lý do gắn cờ |
| F4 | Nhiều tài khoản cùng tín hiệu rủi ro claim đồng bộ | Hold để duyệt, không khoá cứng vĩnh viễn tự động |
| F5 | Bật kill switch từng tính năng | API từ chối rõ ràng, tính năng khác vẫn chạy, có audit |
| F6 | Admin cấp Xu thủ công không lý do | Bị chặn; có lý do thì qua ledger + audit |
| F7 | Adblock/không tải được quảng cáo | Thông báo thử lại, không cấp reward, không phạt |
| F8 | Captcha token dùng lại/hết hạn/siteverify lỗi [ROADMAP khi tích hợp thật] | Fail-closed cho hành động giá trị cao |

### 11.6 UI/UX/image

| # | Ca | Kỳ vọng |
|---|---|---|
| U1 | Screenshot điện thoại + desktop các trạng thái reward/hold/lỗi | Không tràn/vỡ layout, chữ Việt đọc rõ |
| U2 | Ảnh tải chậm/tắt ảnh | Có alt, khung giữ chỗ, không nhảy layout lớn |
| U3 | `prefers-reduced-motion` bật | Animation giảm/tắt, vẫn hoàn thành luồng |
| U4 | Điều hướng bàn phím + focus visible + tương phản AA | Đạt kiểm tra thủ công theo WCAG 2.2 AA |
| U5 | CSP chặn asset ngoài allow-list | Console báo vi phạm, trang vẫn dùng được |
| U6 | Lighthouse/CWV | Chỉ ghi số đo thật kèm điều kiện đo; chưa đo ghi "chưa đo" |

---

## 12. Nguồn chính thức (kiểm tra 2026-12-22)

- [S-OWASP-CSRF] OWASP Cheat Sheet Series — Cross-Site Request Forgery Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- [S-OWASP-XSS] OWASP Cheat Sheet Series — Cross Site Scripting Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- [S-OWASP-SQLi] OWASP Cheat Sheet Series — SQL Injection Prevention: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- [S-OWASP-SSRF] OWASP Cheat Sheet Series — Server Side Request Forgery Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- [S-OWASP-Session] OWASP Cheat Sheet Series — Session Management: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- [S-OWASP-Password] OWASP Cheat Sheet Series — Password Storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- [S-OWASP-Auth] OWASP Cheat Sheet Series — Authentication: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- [S-OWASP-Forgot] OWASP Cheat Sheet Series — Forgot Password: https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
- [S-OWASP-API1] OWASP API Security Top 10 2023 — API1 Broken Object Level Authorization: https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/
- [S-OWASP-API4] OWASP API Security Top 10 2023 — API4 Unrestricted Resource Consumption: https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/
- [S-MDN-CSP] MDN Web Docs — Content Security Policy (CSP): https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP
- [S-AdMobSSV-Dev] Google for Developers — AdMob server-side verification (Android): https://developers.google.com/admob/android/ssv
- [S-AdMobSSV-Help] Google AdMob Help — Validate rewarded ad views with server-side verification: https://support.google.com/admob/answer/9603226?hl=en-GB
- [S-AdMob-InvalidTraffic] Google AdMob Help — Invalid traffic: https://support.google.com/admob/answer/3342054
- [S-AdMob-Policies] Google AdMob Help — AdSense Program policies (gồm rewarded inventory): https://support.google.com/admob/answer/48182
- [S-AdMob-Behavioural] Google AdMob Help — Behavioural policies: https://support.google.com/admob/answer/2753860?hl=en-GB
- [S-Cloudflare-Turnstile] Cloudflare Turnstile docs — Validate the token (Siteverify): https://developers.cloudflare.com:2053/turnstile/get-started/server-side-validation/
- [S-hCaptcha] hCaptcha Developer Guide (siteverify): https://docs.hcaptcha.com/
- [S-Stripe] Stripe Documentation — Receive Stripe events in your webhook endpoint (signature, timestamp, replay): https://docs.stripe.com/webhooks?lang=python
- [S-WCAG22] W3C — Web Content Accessibility Guidelines (WCAG) 2.2: https://www.w3.org/TR/WCAG22/,text
- [S-web.dev-Images] web.dev — Image performance (srcset/sizes, WebP/AVIF, picture): https://web.dev/learn/performance/image-performance

> Ghi chú: chính sách quảng cáo và tài liệu provider thay đổi theo thời gian/sản phẩm; trước khi tích hợp thật phải kiểm tra lại đúng trang hiện hành. File này là nghiên cứu thiết kế cho prototype local, không phải tư vấn pháp lý.
