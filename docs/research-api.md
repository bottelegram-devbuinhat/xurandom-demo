# Nghiên cứu API / provider — shortlink, rewarded ads, CAPTCHA, auth, notification, UI

- Ngày kiểm tra mọi nguồn: **2026-12-22**
- Phạm vi: prototype local, không deploy, không tạo tài khoản/API key/secret, không mua/gửi tiền, không API nạp tiền. Không thu thập/hiển thị username/password Liên Quân/Garena thật.
- Nguyên tắc: mỗi khẳng định API/điều khoản dưới đây kèm URL nguồn chính thức của provider/tổ chức. Số payout/CPM chỉ ghi khi nguồn chính thức nêu và luôn là số provider công bố, **không** phải cam kết doanh thu cho dự án này. Provider nào cấm incentivized/reward traffic thì ghi rõ **KHÔNG DÙNG** cho mô hình thưởng Xu.

## Kết luận nhanh (khuyến nghị)

1. **Prototype local: mock toàn bộ.** Tự dựng “task engine” giả lập callback server-side (token một lần, hết hạn, idempotent) để test luồng cộng Xu mà không cần provider thật.
2. **Nếu sau này lên thật, ưu tiên format rewarded được phép tường minh**: Google rewarded (Ad Manager web / H5 games / AdMob app) với opt-in + công bố thưởng/xác suất + SSV; hoặc LootLabs (có postback API chính thức cho reward system) sau khi đọc kỹ điều khoản hiện hành và xác nhận traffic VN/điều kiện duyệt bằng văn bản từ provider.
3. **KHÔNG DÙNG** quảng cáo thường (AdSense display, Monetag web pop/push…) rồi tự thưởng Xu cho việc xem/click: Google và Monetag đều cấm incentivized clicks/artificial traffic ngoài format rewarded được phép (chi tiết mục 2–3).
4. **Shortlink VN kiểu AloLink: chỉ có API tạo link + redirect, tài liệu công khai không thấy callback/postback xác minh hoàn thành** → không đủ tin cậy để tự cộng Xu chỉ từ việc người dùng quay lại trang. Chỉ dùng nếu provider bổ sung postback ký số, hoặc chấp nhận cơ chế yếu hơn (mã một lần ở đích + kiểm tra IP/thời gian) với giới hạn chặt.
5. CAPTCHA: Cloudflare Turnstile (ưu tiên, ít ma sát) hoặc hCaptcha; luôn verify server-side.
6. Chống gian lận cốt lõi nằm ở server: sổ cái Xu append-only, idempotency key, giới hạn theo tài khoản/IP/thiết bị (fingerprint chỉ là tín hiệu phụ, có thông báo riêng tư), rate-limit, audit log.

---

## 1. Shortlink / vượt link có callback xác minh hoàn thành

### 1.1. LootLabs — có Postback API chính thức (ứng viên mạnh nhất cho “vượt link → cộng Xu”)

- Tài liệu chính thức mô tả Postback API: mỗi khi người dùng hoàn thành task, LootLabs gửi **GET request** tới postback URL của publisher; mục đích nêu rõ gồm chống bypass bằng kiểm tra IP và xử lý reward system (giveaway/key system). Tham số: `click_id` (lấy từ `puid` gắn trong link), `ip`, `unique_id` cho mỗi task hoàn thành. Nguồn: https://help.lootlabs.gg/en/article/postback-api-1ndz3i2/ (kiểm tra 2026-12-22).
- Danh mục API chính thức còn liệt kê link-creation API, redirect/anti-bypass API, statistics API và “Rewarded Ad Buttons” cho website/web app/Telegram mini app. Nguồn: https://help.lootlabs.gg/en/category/api-documentation-1vutrk2/ và https://help.lootlabs.gg/en/article/website-telegram-mini-apps-reactjs-406la7/ (kiểm tra 2026-12-22).
- **Giới hạn bằng chứng**: trang postback công khai không nêu chữ ký HMAC/xác thực nguồn gửi, không nêu payout, giới hạn traffic VN hay điều kiện duyệt. Vì postback là GET chứa `click_id/ip/unique_id`, thiết kế của mình phải tự bù: `puid` là token ngẫu nhiên một lần do server mình phát (không phải user ID đoán được), đối chiếu IP khởi tạo vs IP postback, chống replay bằng `unique_id` + trạng thái task, hết hạn ngắn. Trước khi dùng thật phải hỏi provider bằng văn bản: cơ chế ký/xác thực postback, điều khoản incentivized traffic, hỗ trợ VN, payout tối thiểu/kỳ thanh toán — **chưa kiểm chứng** các điểm này.
- Đánh giá: cơ chế callback là **thật** (server-to-server), không chỉ redirect. Phù hợp mô hình nhiệm vụ nếu điều khoản cho phép.

### 1.2. Linkvertise — Full Script API (redirect qua trang nhiệm vụ), chưa thấy postback công khai

- Help chính thức: Full Script API tự chuyển các link trên website thành link Linkvertise, chèn trang ad-tasks giữa trang gốc và đích; người dùng giải task thì publisher được trả; có blacklist/whitelist. Nguồn: https://help.linkvertise.com/hc/en-us/articles/27524089842065-How-do-I-integrate-the-Full-Script-API-on-any-Website (kiểm tra 2026-12-22).
- Chính sách gian lận chính thức: cấm click fraud, bot click, self-click, affiliate fraud, click farm; vi phạm bị khóa tài khoản và giữ thanh toán. Nguồn: https://help.linkvertise.com/hc/en-us/articles/28659025905937-Fraudulent-behavior (kiểm tra 2026-12-22).
- **Chưa kiểm chứng** từ nguồn chính thức đã đọc: postback/callback xác minh từng người dùng hoàn thành để cộng Xu, payout, điều kiện VN. Nếu chỉ có redirect về đích thì không phân biệt được “đã vượt thật” với “gõ thẳng URL đích” nếu đích là URL cố định — phải dùng đích là URL token một lần do server mình tạo và vẫn yếu hơn postback. Không khuyến nghị làm xương sống cộng Xu cho tới khi provider xác nhận postback.

### 1.3. AloLink (VN) — API tạo link rõ ràng, không thấy callback hoàn thành

- Tài liệu chính thức: API miễn phí cho mọi tài khoản, `GET/POST https://alolink.me/api?api=TOKEN&url=...` trả JSON link rút gọn; token phải giữ như mật khẩu, không để ở JS phía client; giới hạn 120 lần gọi/phút (429 khi vượt), lỗi 400/401; có API xem số dư chỉ-đọc. Nguồn: https://alolink.me/blog/api-rut-gon-link (kiểm tra 2026-12-22).
- Trang chủ chính thức công bố mức trả theo gói cho mỗi 1.000 lượt vượt hợp lệ, mỗi IP tính 1 lần/link/24 giờ, không tính lượt khi trùng IP/thiết bị trong 24 giờ, tự bấm, VPN/proxy, quốc gia chưa hỗ trợ, bỏ ngang giữa chừng; mức rút tối thiểu được nêu trên trang chủ. Đây là số provider công bố tại thời điểm kiểm tra, không phải cam kết cho dự án. Nguồn: https://alolink.me/ (kiểm tra 2026-12-22).
- **Điểm quyết định**: trong tài liệu API công khai đã đọc **không có** callback/postback/webhook báo “người dùng X đã vượt xong”. Tức cơ chế là tạo link + redirect qua trang trung gian; phía mình không có bằng chứng server-to-server để cộng Xu cho đúng tài khoản. Hệ quả: hoặc (a) không dùng để cộng Xu tự động, (b) dùng đích là trang nhận mã một lần (token trong URL đích, hết hạn, gắn phiên nhiệm vụ) + kiểm tra IP/thời gian tối thiểu + giới hạn ngày — vẫn có rủi ro chia sẻ mã/bypass, phải ghi rõ là cơ chế yếu. Điều khoản incentivized traffic của AloLink: **chưa kiểm chứng** từ trang điều khoản chính thức riêng; phải đọc/xác nhận trước khi dùng thật.

### 1.4. Thiết kế chống gian lận cho nhiệm vụ link (áp dụng bất kể provider)

- Server phát `task_session`: token ngẫu nhiên ≥128-bit, gắn user, provider, thời gian tạo/hết hạn (vài phút), IP/UA lúc bắt đầu, trạng thái `pending → verified/rejected/expired`.
- Chỉ cộng Xu khi có postback hợp lệ (ưu tiên) khớp token + `unique_id` chưa dùng + IP hợp lý; cộng Xu bằng giao dịch DB idempotent (unique constraint trên `provider + unique_id`), ghi sổ cái append-only.
- Giới hạn: số nhiệm vụ/ngày/tài khoản, cooldown giữa các lượt, trần Xu/ngày, cùng IP/thiết bị nhiều tài khoản thì giảm/giữ kiểm tra thay vì cộng ngay; không tiết lộ ngưỡng phát hiện cho người dùng.
- Không bao giờ tin frontend: nút “Tôi đã vượt xong”, timer phía client, hay việc quay lại trang đều không phải bằng chứng.

---

## 2. Rewarded ads web / PWA / mobile web

### 2.1. Google — rewarded là format được phép có điều kiện; ngoài format đó cấm thưởng cho xem/click

- Chính sách ad units có thưởng (AdMob Help): cấm thưởng bằng tiền trực tiếp (tiền mặt, crypto, gift card) trong mọi trường hợp; thưởng gián tiếp/phi tiền tệ (điểm, vật phẩm trong nền tảng của publisher) được phép nếu chỉ dùng trong platform/website/app của publisher, không chuyển nhượng được, giảm giá/voucher hàng vật lý ≤25% giá trị; **random rewards được phép** nếu công bố xác suất trước khi hiện quảng cáo, chi tiết phần thưởng dễ truy cập, xác suất > 0; phải công bố rõ hành động yêu cầu + phần thưởng trước mỗi lần, người dùng chủ động opt-in (trừ rewarded interstitial phải có lựa chọn từ chối rõ ràng), quảng cáo không được ép tương tác. Nguồn: https://support.google.com/admob/answer/7313578?hl=en-GB (kiểm tra 2026-12-22).
- AdSense Program policies: ngoài rewarded inventory, cấm yêu cầu người khác click/xem quảng cáo hoặc dùng cách trình bày lừa để lấy click/view, gồm cả trả công cho việc xem quảng cáo; cấm tham gia paid-to-click và các nguồn traffic nhân tạo. Nguồn: https://support.google.com/publisherpolicies/answer/48182?hl=en (kiểm tra 2026-12-22).
- Behavioral policies: Google ads không được đặt trên app hứa trả tiền/khuyến khích người dùng click/xem quảng cáo ngoài cơ chế rewarded hợp lệ. Nguồn: https://support.google.com/adsense/answer/2753860 (kiểm tra 2026-12-22).
- **Rewarded ads for web (Ad Manager)**: chạy trên desktop/mobile/tablet web inventory, người xem tự nguyện opt-in đổi lấy thưởng (ví dụ chính thức gồm tiền xu trong game); impression tính khi quảng cáo hiện, display ad phải hiện tối thiểu 7 giây mới cấp thưởng; có mục validate bằng server-side verification. Nguồn: https://support.google.com/admanager/answer/9116812?hl=ro (kiểm tra 2026-12-22).
- **H5 Games Ads (Ad Manager)**: hai format interstitial và rewarded cho game H5; rewarded là người dùng nhận thưởng khi xem quảng cáo toàn màn hình. Nguồn: https://support.google.com/admanager/answer/14637831?hl=en&ref_topic=14737621 (kiểm tra 2026-12-22). Lưu ý gaming interstitial là format limited-access, phải điền form xin quyền và không được dùng trên non-gaming inventory. Nguồn: https://support.google.com/admanager/answer/14640119?authuser=0000&hl=hr (kiểm tra 2026-12-22).
- **H5 qua AdSense code**: trang game gắn AdSense code + H5 Ad Placement API (`adBreak`/`adConfig`); nếu game chạy trong mobile app thì cần thêm slot AdMob interstitial/rewarded. Nguồn: https://support.google.com/adsense/answer/9955214 (kiểm tra 2026-12-22).
- **SSV (server-side verification) cho rewarded app**: AdMob gọi callback URL của mình khi người dùng xem xong; SSV bổ sung cho client callback để chống giả mạo; callback chứa tham số như `ad_network`, `ad_unit`, `reward_amount`, `reward_item`, `transaction_id`, `custom_data`, `signature`, `key_id`; verify bằng public key từ AdMob key server với ECDSA (khóa xoay vòng, cache không quá 24 giờ theo tài liệu dev). Nguồn: https://support.google.com/admob/answer/9603226?hl=en-GB và https://developers.google.com/admob/android/ssv (kiểm tra 2026-12-22).
- Điều kiện duyệt thực tế (tài khoản AdSense/Ad Manager, chất lượng nội dung, traffic, quốc gia VN, ngưỡng thanh toán): **chưa kiểm chứng** cho trường hợp cụ thể của Anh và không được hứa tỷ lệ duyệt. Prototype local không gắn quảng cáo Google thật.
- Hệ quả thiết kế: Xu demo không chuyển nhượng, không đổi tiền, công bố xác suất random trước khi xem rewarded ad, opt-in rõ ràng, chỉ cộng Xu sau SSV/postback hoặc sự kiện granted hợp lệ phía server kiểm chứng được; không thưởng cho click vào quảng cáo thường.

### 2.2. Monetag — rewarded cho Telegram Mini App có postback; web thường cấm incentivized clicks

- Docs chính thức (SDK cho Telegram Mini Apps): Rewarded Interstitial/Rewarded Popup/In-App Interstitial; Monetag xác nhận sự kiện và gửi postback về server với `valued`/`non_valued`, estimated earnings và `ymid` do mình truyền; chỉ cấp thưởng khi `reward_event_type` là `valued`; postback lỗi được retry tới khoảng 38 giờ. Nguồn: https://docs.monetag.com/ và https://docs.monetag.com/docs/ad-formats/rewarded-interstitial/ (kiểm tra 2026-12-22).
- Macro postback chính thức gồm `{ymid}`, `{zone_id}`, `{event_type}`, `{reward_event_type}` (`valued` = được trả, `non_valued` = không trả, ví dụ fraud/fallback), `{estimated_price}`. Nguồn: https://docs.monetag.com/docs/postbacks/macroses/ (kiểm tra 2026-12-22).
- **Cảnh báo điều khoản**: trang chính thức Monetag nêu site cần traffic thật, nội dung gốc, tuân thủ content policy; bot traffic, click fraud, **incentivized clicks** và artificial traffic bị cấm và dẫn tới khóa tài khoản; không hỗ trợ free-hosted platform, cần domain tự host. Nguồn: https://monetag.com/ (kiểm tra 2026-12-22). Quy tắc nội dung publisher chính thức cũng cấm nhiều nhóm nội dung và spoofing/redirect để lấy traffic. Nguồn: https://help.monetag.com/en/articles/6726292-website-content-main-rules-for-publishers (kiểm tra 2026-12-22).
- Kết luận: **KHÔNG DÙNG** Monetag web thường để thưởng Xu cho xem/click. Chỉ cân nhắc Monetag rewarded trong đúng bối cảnh Telegram Mini App theo docs SDK, và vẫn phải xác nhận điều khoản hiện hành cho mô hình thưởng Xu trước khi dùng. CPM trong docs TMA là số provider công bố, không dùng để dự báo doanh thu.

### 2.3. Ad fraud — nguyên tắc chung

- Chỉ cấp thưởng từ tín hiệu server-to-server đã xác thực (SSV chữ ký của Google; postback `valued` của Monetag TMA; postback LootLabs kèm token một lần của mình), không cấp từ callback frontend đơn thuần.
- Idempotency theo `transaction_id`/`unique_id`/`ymid`; trần lượt/ngày; phát hiện bất thường (nhiều tài khoản cùng IP/thiết bị, tốc độ hoàn thành phi lý, tỷ lệ `non_valued` cao) thì giữ thưởng để rà soát.
- Không tự click/xem quảng cáo của mình, không nhờ người khác click, không bot/auto-refresh — các hành vi này bị Google/Linkvertise/Monetag cấm theo nguồn ở trên.

---

## 3. CAPTCHA

### 3.1. Cloudflare Turnstile (khuyến nghị chính)

- Luồng chính thức: widget phía client tạo token → server gọi Siteverify `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` với `secret` + `response` (bắt buộc), `remoteip` và `idempotency_key` (tùy chọn); token tối đa 2048 ký tự, hiệu lực 300 giây, dùng một lần; chỉ coi là hợp lệ sau khi Siteverify trả `success`. Nguồn: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/?cf_page=turnstile-ephemeral-ids-for-fraud-detection%2F (kiểm tra 2026-12-22).
- Áp dụng: đăng ký, đăng nhập khi có dấu hiệu bất thường, bắt đầu nhiệm vụ giá trị cao, random. Secret chỉ ở server; prototype local dùng test key/mô phỏng, không tạo key thật trong phạm vi này.

### 3.2. hCaptcha (phương án thay thế)

- Developer guide chính thức: lấy sitekey công khai + secret; server gửi token + secret tới `https://api.hcaptcha.com/siteverify` dạng form URL-encoded POST (không gửi JSON), chỉ cho phép hành động khi `success` là `true`, frontend callback đơn thuần không đủ ủy quyền; token dùng một lần và phải verify trong thời gian ngắn; nên kèm IP người dùng. Nguồn: https://docs.hcaptcha.com/ (kiểm tra 2026-12-22).

---

## 4. Auth / session / rate-limit / fingerprint hợp pháp

- OWASP Session Management Cheat Sheet: session ID phải khó đoán (entropy cao, sinh bằng CSPRNG), không chứa thông tin nhạy cảm/PII, đổi ID khi thay đổi mức đặc quyền (đăng nhập), cookie `Secure` + `HttpOnly` + `SameSite`, có idle timeout và absolute timeout phía server, hủy session phía server khi đăng xuất. Nguồn: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html (kiểm tra 2026-12-22).
- Mật khẩu tài khoản của chính web demo: hash bằng Argon2id/bcrypt/scrypt (không MD5/SHA nhanh không muối), thông báo lỗi đăng nhập chung chung chống dò tài khoản, rate-limit + backoff theo tài khoản và IP, CAPTCHA sau ngưỡng thất bại. Đây là áp dụng nguyên tắc OWASP ở trên; ngưỡng cụ thể là quyết định sản phẩm, không phải số provider.
- Rate-limit API nhiệm vụ/random: giới hạn theo user + IP + thiết bị, trả 429 kèm thời gian chờ; khóa double-submit bằng idempotency key cho mọi thao tác trừ/cộng Xu.
- Fingerprint: tài liệu chính thức của Fingerprint nêu việc dùng cho attribution/personalization thường cần consent như cookie, còn fraud prevention/security thường dựa trên legitimate interest theo GDPR, nhưng vẫn cần minh bạch; thư viện open-source FingerprintJS chạy phía client nên dễ bị spoof/reverse-engineer và độ chính xác thấp hơn bản thương mại. Nguồn: https://docs.fingerprint.com/docs/privacy-and-compliance và https://github.com/fingerprintjs/fingerprintjs (kiểm tra 2026-12-22).
- Kết luận fingerprint: chỉ dùng như **một tín hiệu rủi ro phụ** (hash phía server, thời gian lưu ngắn, thông báo riêng tư rõ ràng, không dùng để định danh tuyệt đối hay khóa tài khoản chỉ dựa trên fingerprint). Pháp luật VN về dữ liệu cá nhân cho trường hợp cụ thể: **chưa kiểm chứng** trong nghiên cứu này, cần rà soát riêng trước khi thu thập thật.

## 5. Notification (web/PWA)

- Nền tảng: Notifications API để hiển thị, Push API + service worker để nhận khi trang không mở; cần secure context (HTTPS/localhost) và người dùng cấp quyền. Tài liệu Mozilla về kiến trúc Push/Notifications/service worker: https://wiki.mozilla.org/Firefox/Push_Notifications (kiểm tra 2026-12-22).
- Nguyên tắc UX bắt buộc: chỉ xin quyền từ hành động chủ động của người dùng (bấm nút “Bật thông báo”), giải thích lợi ích trước; nếu bị từ chối thì không hỏi lại dồn dập, hướng dẫn tự bật trong cài đặt trình duyệt; thông báo trong prototype chỉ là nhắc điểm danh/nhiệm vụ demo, không spam quảng cáo, có tắt trong cài đặt.
- Chưa kiểm chứng: giới hạn iOS PWA hiện hành và nhà cung cấp push cụ thể — kiểm tra lại tài liệu MDN/Apple chính thức trước khi triển khai thật. Prototype local có thể mô phỏng notification trong trang (toast) thay vì Web Push thật.

## 6. Font / icon / animation / chart / UI libraries

| Hạng mục | Lựa chọn đề xuất | Ghi chú giấy phép/nguồn |
|---|---|---|
| Font tiếng Việt | Be Vietnam Pro (body) + một display font hỗ trợ tiếng Việt nếu cần | OFL 1.1 theo file license trong repo google/fonts: https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/OFL.txt (kiểm tra 2026-12-22). Tự host subset `vietnamese` để nhẹ và ổn định offline local. |
| Icon | Lucide (SVG, stroke nhất quán) | ISC (một số icon gốc Feather theo MIT) theo tổng hợp thư mục UI: https://lucky.graphics/speak-design/directory/ (kiểm tra 2026-12-22). Trước khi cài phải đối chiếu LICENSE trong repo chính thức của Lucide — điểm này ghi là cần verify lại lúc implementation. |
| Animation | CSS transform/opacity cho hiệu ứng bốc thẻ; Motion (MIT) nếu dùng React; Anime.js (MIT) nếu vanilla | Giấy phép MIT theo cùng thư mục trên: https://lucky.graphics/speak-design/directory/ (kiểm tra 2026-12-22). Tôn trọng `prefers-reduced-motion`, không animation gây chóng mặt/nhấp nháy mạnh. |
| Chart (admin/thống kê demo) | Chart.js (MIT, canvas, không cần framework) hoặc Apache ECharts (Apache-2.0) nếu dữ liệu lớn | Theo thư mục trên: https://lucky.graphics/speak-design/directory/ (kiểm tra 2026-12-22). Prototype nhỏ ưu tiên Chart.js hoặc tự vẽ SVG để giảm phụ thuộc. |
| UI component | Tự dựng design token + component nhỏ; nếu React thì cân nhắc shadcn/ui (copy code vào repo, MIT) | Tránh template sao chép giao diện trang mẫu. Mọi màu/font/spacing theo design system riêng của dự án, kiểm tra tương phản và vùng chạm ≥44px trên mobile. |

Lưu ý: các giấy phép thư viện UI ở trên lấy từ thư mục tổng hợp, không phải trang chính thức của từng thư viện; khi implementation phải mở LICENSE chính thức của đúng phiên bản cài đặt và lưu vào repo. Đây là điểm **chưa kiểm chứng chính thức** trong lượt nghiên cứu này.

## 7. Kiến trúc tích hợp đề xuất cho prototype

```text
[Web/PWA demo] --(opt-in nhiệm vụ)--> [Server local: tạo task_session + token 1 lần]
      |                                        |
      |<-- redirect/link nhiệm vụ -------------|
      v                                        |
[Provider giả lập / LootLabs / Google SSV] --postback--> [Server: verify chữ ký/token,
                                                           idempotent, cộng Xu vào sổ cái]
[Random] --(xác nhận + idempotency key)--> [Server: trừ Xu + bốc theo xác suất đã công bố
                                            + audit log + trả kết quả demo]
```

- Bảng dữ liệu tối thiểu: `users`, `sessions`, `xu_ledger` (append-only), `task_sessions`, `provider_events` (unique provider+event id), `reward_pools`, `reward_items_demo`, `draws`, `audit_logs`.
- Mọi số dư Xu tính từ sổ cái hoặc cập nhật trong cùng transaction với bút toán; không sửa số dư trực tiếp không dấu vết.
- Cấu hình provider để trống trong prototype; adapter giả lập phát postback local có ký HMAC bằng secret dev tự sinh trong máy, không dùng secret thật.

## 8. Điểm chưa kiểm chứng (không được suy diễn thành cam kết)

1. LootLabs: chữ ký/xác thực postback, điều khoản incentivized traffic, hỗ trợ/payout cho VN, điều kiện duyệt.
2. Linkvertise: có postback xác minh từng người dùng hay không, payout, điều kiện VN.
3. AloLink: điều khoản incentivized traffic chính thức; xác nhận không có callback ngoài tài liệu công khai đã đọc.
4. Google: điều kiện duyệt AdSense/Ad Manager/H5 cho site cụ thể, ngưỡng thanh toán, fill rate ở VN.
5. Monetag ngoài Telegram Mini App: không dùng cho thưởng Xu theo cảnh báo incentivized clicks; điều khoản TMA cho mô hình Xu cụ thể cần xác nhận.
6. Pháp lý VN: dữ liệu cá nhân/fingerprint, khuyến mại/random có giá trị, điều khoản game — cần rà soát riêng trước khi lên thật.
7. Giấy phép thư viện UI theo repo chính thức từng phiên bản; giới hạn Web Push iOS hiện hành.
