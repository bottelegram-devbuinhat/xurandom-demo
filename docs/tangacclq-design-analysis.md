# Phân tích thiết kế tangacclq.top — học phong cách, không sao chép

> Ngày đọc: **23/12/2026**. Chỉ đọc source/trang công khai, không đăng nhập, không vượt link, không lấy tài khoản/mật khẩu.
> File này ghi lại **phong cách thị giác** để áp dụng vào prototype của Anh. Không sao chép nguyên văn nội dung, hình ảnh, logo hay thương hiệu của họ.

## 0. Mức độ tin cậy của số liệu

| Ký hiệu | Nghĩa |
|---|---|
| **[Đo được]** | Đọc trực tiếp từ trang công khai (tiêu đề trang, đường dẫn ảnh `_next/image`, cấu trúc nội dung) hoặc quan sát giao diện render thật trên trình duyệt. |
| **[Ước lượng]** | Mã màu/kích thước suy ra từ giao diện render và ảnh chụp màn hình Anh gửi ngày 22/12/2026; không phải giá trị CSS gốc. |
| **[Chưa xác minh]** | Không lấy được bằng chứng công khai; không khẳng định. |

Lưu ý quan trọng: các trang phụ (`/chat`, `/shop`, `/tasks`) khi fetch text chỉ trả màn hình chờ "Đang tải giao diện..." kèm gợi ý tắt chặn quảng cáo — tức nội dung chính render phía client bằng JavaScript. Vì vậy phân tích component của các trang đó dựa trên ảnh chụp màn hình Anh gửi (trang chat, 22/12/2026) và quan sát trang chủ render thật, không dựa trên CSS gốc của từng trang phụ.

---

## 1. Công nghệ / framework nhận diện được

| Hạng mục | Nhận định | Bằng chứng |
|---|---|---|
| Framework | **Next.js (React)** [Đo được] | Ảnh bước hướng dẫn được phục vụ qua `/_next/image?url=%2Fimages%2Fsteps%2Fstep-1.jpg&w=3840&q=75` — endpoint tối ưu ảnh đặc trưng của Next.js. Trang chủ redirect `/` → `/home`. Các trang phụ render phía client (màn hình chờ tải giao diện). |
| CSS framework | **Chưa xác minh** — khả năng cao Tailwind CSS (phổ biến với Next.js, bảng màu trùng thang màu Tailwind: emerald/slate/rose/amber) nhưng không đọc được file CSS gốc để khẳng định class. | Bảng màu quan sát được khớp gần như nguyên thang Tailwind (xem mục 3). |
| Font | **Chưa xác minh** family gốc. Giao diện dùng sans-serif hiện đại, hỗ trợ tiếng Việt tốt. | Không đọc được `@font-face`/link font từ bản fetch text. |
| Icon | Icon nét mảnh kiểu Lucide/Feather [Ước lượng] — icon menu, Xu, nhiệm vụ vẽ stroke, bo tròn đầu nét. | Quan sát giao diện + ảnh chụp trang chat. |
| Animation library | **Chưa xác minh** — không có bằng chứng đủ để khẳng định Framer Motion/GSAP. Hiệu ứng quan sát được đều làm được bằng CSS transition/animation thuần. | Xem mục 4. |
| Ảnh | Ảnh nhân vật/game minh họa lớn ở hero và thẻ gói; ảnh bước hướng dẫn dạng JPG qua Next Image. | [Đo được] 4 ảnh `step-1..4.jpg`. |
| Popup thông báo | Có popup thông báo khi vào trang chủ (phải đóng mới xem tiếp) [Đo được]. | Quan sát render thật 23/12/2026. |
| Chống bot | Trang tự ghi có CAPTCHA chống bot [Đo được từ nội dung trang chủ]. | Không kiểm chứng cơ chế. |

---

## 2. Font chữ

Family gốc **[Chưa xác minh]**. Các giá trị dưới đây là **[Ước lượng]** từ giao diện render, dùng để tái tạo cảm giác tương đương, không phải số đo CSS gốc.

| Vai trò | Family gợi ý tương đương | Weight | Cỡ chữ ước lượng | Line-height | Letter-spacing |
|---|---|---|---|---|---|
| Tiêu đề hero (H1) | Sans hiện đại (Inter / Be Vietnam Pro / Plus Jakarta Sans) | 800 | 32–44px desktop, 26–30px mobile | 1.15–1.25 | -0.02em |
| Tiêu đề mục (H2) | Như trên | 700–800 | 24–32px | 1.2–1.3 | -0.01em |
| Tiêu đề thẻ (H3) | Như trên | 600–700 | 16–20px | 1.3–1.4 | 0 |
| Nội dung | Như trên | 400–500 | 14–16px | 1.5–1.65 | 0 |
| Chữ phụ/mô tả | Như trên | 400 | 13–14px | 1.5 | 0 |
| Nút bấm | Như trên | 600–700 | 14–15px | 1.2 | 0 |
| Badge/nhãn nhỏ | Như trên, có thể uppercase | 600–700 | 11–12px | 1.2 | 0.02–0.05em nếu uppercase |
| Số Xu/giá | Sans đậm hoặc mono cho số | 700–800 | 16–24px | 1.2 | 0 |

Đặc điểm cảm giác chữ: đậm, tròn, thân thiện kiểu game mobile; tiêu đề rất đậm (800) tạo tương phản mạnh với nền sáng; số liệu (Xu, thống kê) luôn đậm và lớn hơn chữ xung quanh.

Prototype hiện tại đã dùng Plus Jakarta Sans (tiêu đề) + Be Vietnam Pro (nội dung) + JetBrains Mono (số) — giữ nguyên được, cảm giác tương đương.

---

## 3. Bảng màu

Toàn bộ mã hex dưới đây là **[Ước lượng]** từ giao diện render thật ngày 23/12/2026, trừ khi ghi khác. Điểm đáng chú ý: gần như mọi màu đều trùng thang màu **Tailwind CSS** (emerald, slate, rose, amber) — nhiều khả năng họ dùng Tailwind hoặc chọn màu theo thang đó.

### 3.1. Nền và bề mặt

| Vai trò | Màu ước lượng | Ghi chú |
|---|---|---|
| Nền chính | Gradient `#F2FBF7` → `#EAF7F0` | Mint rất nhạt, sáng dần; có họa tiết bông tuyết xanh băng `#EAF4FB` mờ (mùa lễ) |
| Sidebar/header | `#FBFEFC` / `#F7FCF9` | Trắng ngả mint, gần như trắng |
| Card thường | `#FFFFFF` → `#F7FCFA` | Trắng tới trắng-mint, bóng mềm |
| Card hero/chào mừng | Gradient `#F8FEFB` → `#E7F7EE` | Mint nhạt rõ hơn nền |
| Card tương phản VIP | `#1E293B` → `#111827` | Navy-slate đậm (slate-800/900) |
| Banner Creator | `#160B18` | Gần đen ngả mận |
| Ô nhập liệu | `#FFFFFF`, viền `#D8E6DE` | |

### 3.2. Màu nhấn và nút

| Vai trò | Màu ước lượng | Ghi chú |
|---|---|---|
| Nút chính / menu đang chọn | Gradient `#08B981` → `#059669` | Emerald (emerald-500/600), chữ trắng |
| Nhấn phụ | `#0EA5A4` / `#10B981` | Teal/emerald cho icon, link, điểm nhấn |
| Nút phụ | `#FFFFFF`, chữ đậm, viền nhạt | |
| Nút khuyến mãi | `#F43F5E` (rose-500) | Hồng/đỏ cho ưu đãi, badge thông báo |
| Badge thông báo | `#EF4444` (red-500) | Chấm/số thông báo |
| Giá Xu | `#F59E0B` → `#F97316` | Amber→orange, luôn dùng cho Xu/tiền |
| Badge mint | Nền `#D1FAE5`, chữ `#059669` | Emerald-100/600 |
| Banner mùa lễ (Giáng sinh) | Gradient `#E11D48`–`#F43F5E` → `#15803D` | Đỏ/hồng sang xanh lá |

### 3.3. Chữ và viền

| Vai trò | Màu ước lượng |
|---|---|
| Tiêu đề | `#0F172A` (slate-900) |
| Nội dung | `#475569` (slate-600) |
| Chữ mờ/phụ | `#64748B` (slate-500) |
| Chữ trên nền đậm | `#FFFFFF` / `#E5E7EB` |
| Viền/đường chia | `#DDE8E2` – `#E2E8F0` (xám-xanh rất nhạt, tương phản thấp) |

### 3.4. Trạng thái (suy ra từ thang màu chung) [Ước lượng]

| Trạng thái | Màu |
|---|---|
| Thành công/online | Emerald `#10B981` |
| Cảnh báo | Amber `#F59E0B` |
| Lỗi/nguy hiểm | Red/rose `#EF4444` / `#F43F5E` |
| Thông tin | Sky/teal `#0EA5A4` |

### 3.5. Tỷ lệ phối màu tổng thể

Khoảng **70% nền mint/trắng sáng — 20% emerald — 10% điểm nóng** (rose/amber cho khuyến mãi và Xu). Đây là lý do trang trông "sạch, mát, dễ tin" nhưng vẫn có điểm hút mắt kiểu game. Card đậm navy/đen chỉ dùng làm điểm tương phản cho gói VIP/banner, không dùng làm nền chính.

---

## 4. Hiệu ứng

Không đọc được CSS gốc nên duration/easing dưới đây là **[Ước lượng]** theo cảm giác chuyển động quan sát được và chuẩn phổ biến; prototype nên dùng các giá trị này để đạt cảm giác tương đương.

| Hiệu ứng | Mô tả quan sát | Duration/easing gợi ý |
|---|---|---|
| Hover nút chính | Sáng/đậm hơn, nhấc nhẹ | 150–200ms, ease-out, `translateY(-1px)` |
| Hover card | Bóng đậm hơn, nhấc nhẹ | 200–300ms, `translateY(-2px)`, shadow tăng |
| Menu đang chọn | Nền emerald, chữ trắng, bo tròn | Transition màu 150ms |
| Popup thông báo vào trang | Hiện giữa màn hình kèm lớp mờ nền | Fade + scale 0.96→1, ~250ms |
| Toast/thông báo nhỏ | Trượt từ góc, tự biến mất | Slide/fade 250–300ms |
| Dòng hoạt động gần đây (ticker) | Danh sách "vừa nhận nick…" chạy/cuộn dọc hoặc ngang kiểu marquee | Cuộn đều, tốc độ chậm, dừng khi hover [Ước lượng] |
| Số thống kê | Đếm số tăng dần khi cuộn tới (nick đã bàn giao, thời gian giao, %) | 800–1500ms count-up [Ước lượng] |
| Cuộn trang | Section hiện dần khi scroll tới (fade-up) | Opacity + `translateY(12px→0)`, 400–600ms [Ước lượng] |
| Màn hình chờ trang phụ | Chữ "Đang tải giao diện..." + gợi ý tắt chặn quảng cáo + nút tải lại | [Đo được] — đây là loading state thật của họ |
| Skeleton | [Chưa xác minh] có skeleton riêng hay chỉ màn hình chờ chữ | Prototype nên tự làm skeleton tốt hơn |
| Hiệu ứng mùa lễ | Bông tuyết xanh băng mờ trên nền + banner Giáng sinh đỏ→xanh lá | [Đo được] tại thời điểm 23/12/2026 |
| Vuốt ngang mobile | Hàng thẻ bước hướng dẫn vuốt ngang, có dòng gợi ý vuốt | [Đo được] từ nội dung trang chủ |
| FAQ | Mở/gập từng câu hỏi | Accordion, transition chiều cao/opacity ~250ms [Ước lượng] |

Nguyên tắc chuyển động rút ra: nhanh, nhẹ, chỉ transform + opacity; không có hiệu ứng nặng làm chậm trang; điểm "wow" nằm ở màu và số liệu chuyển động, không nằm ở animation phức tạp.

---

## 5. Layout

| Hạng mục | Mô tả |
|---|---|
| Khung tổng | Sidebar trái (desktop) + nội dung phải; header trên cùng chứa tìm kiếm, số Xu, đăng nhập. Mobile: sidebar thu thành thanh điều hướng dưới hoặc menu trượt [Ước lượng từ ảnh chụp]. |
| Hero | Card lớn gradient mint: badge ưu đãi tân thủ, tiêu đề lớn, 3 gạch đầu dòng lợi ích có icon tick, nút CTA emerald, hàng thống kê số lớn. |
| Dòng hoạt động | Ticker/list hoạt động gần đây ngay dưới hero tạo cảm giác đông người dùng. |
| Bước hướng dẫn | 4 thẻ ngang (desktop), vuốt ngang (mobile); mỗi thẻ có ảnh, số bước, tiêu đề, mô tả, nút. |
| Kho gói random | Lưới thẻ gói; mỗi thẻ có ảnh, tên gói, giá Xu, số còn lại, nút mở. |
| Minh bạch/uy tín | Lưới 4 thẻ lợi ích + khối đánh giá sao. |
| FAQ | Accordion một cột. |
| CTA cuối trang | Banner ưu đãi + nút đăng ký lớn. |
| Bo góc | Card bo lớn ~16–24px [Ước lượng]; nút/badge bo tròn hẳn (pill) hoặc ~12px. |
| Đổ bóng | Bóng mềm, mờ, lệch xuống dưới; không bóng cứng. |
| Khoảng cách | Padding card rộng (~20–24px), gap lưới ~16–24px, section cách nhau lớn (~48–64px) [Ước lượng]. |
| Responsive | Mobile một cột, thẻ vuốt ngang cho hàng nhiều mục, nút bấm lớn dễ chạm, chữ tiêu đề thu nhỏ nhưng vẫn đậm. |

---

## 6. Component tiêu biểu

### 6.1. Nút chính
Pill/bo 12px, gradient emerald `#08B981→#059669`, chữ trắng đậm 14–15px, cao khoảng 40–48px, hover nhấc nhẹ. Nút khuyến mãi đổi sang rose. Nút phụ trắng viền nhạt.

### 6.2. Badge Xu
Chíp bo tròn nền amber nhạt hoặc trắng viền nhạt, icon đồng Xu vàng/cam, số Xu đậm màu amber/orange. Luôn đặt ở header để người dùng thấy số dư mọi lúc.

### 6.3. Thẻ gói random
Ảnh nhân vật/gói ở trên, tên gói đậm, giá Xu màu amber lớn, badge số lượng còn lại, nút mở emerald. Gói cao cấp dùng card nền navy đậm + chữ trắng + nhấn vàng để phân tầng giá trị.

### 6.4. Bảng xếp hạng / top
Từ ảnh chụp trang chat của Anh: khối "Top giàu" xếp hạng người dùng, danh sách online, chỉ báo đang gõ. Phong cách: hàng list trắng, avatar tròn, tên đậm, số Xu amber, hạng 1–3 nhấn màu vàng/bạc/đồng [Ước lượng].

### 6.5. Chat
Phòng chat cộng đồng: tin nhắn bong bóng, tên người dùng màu theo cấp/VIP, badge cấp, danh sách online bên cạnh, ô nhập dưới cùng, chỉ báo đang gõ. Có nhiều mục phụ quanh chat: giới thiệu nhận %, mua Xu, quà cuối tuần, random, đổi mật khẩu OTP, chợ, kiểm tra acc, bảng xếp hạng tuần, hồ sơ & VIP, lì xì giờ vàng (theo ảnh chụp 22/12/2026 — chỉ ghi nhận tồn tại, prototype không sao chép các tính năng rủi ro này).

### 6.6. Popup thông báo
Hiện ngay khi vào trang chủ, lớp nền mờ, card trắng bo lớn giữa màn hình, nút đóng rõ ràng [Đo được]. Dùng để báo ưu đãi/sự kiện.

### 6.7. Thẻ thống kê
Số rất lớn đậm màu slate-900/emerald, nhãn nhỏ xám bên dưới, đặt thành hàng 3–4 ô trong hero.

### 6.8. Badge trạng thái
Chíp nhỏ bo tròn: "Mới" (rose/emerald), số lượng còn lại (mint), cấp VIP (vàng/navy), online (chấm emerald).

---

## 7. Áp dụng vào prototype của Anh

Prototype: `~/workspace/random-reward-prototype-2026-12-22` (HTML/CSS/JS thuần, chạy local cổng 3210). Ngày 23/12/2026 đã đổi palette sang mint/emerald theo phong cách này.

### 7.1. Đã áp dụng
- Token màu trong `public/styles.css`: nền gradient `#F2FBF7→#EAF7F0`, card trắng/`#F7FCFA`, chữ slate `#0F172A/#475569/#64748B`, nhấn emerald `#059669/#08B981`, viền `#DDE8E2`.
- Hình minh họa SVG đổi cùng palette.
- Giữ font Plus Jakarta Sans + Be Vietnam Pro + JetBrains Mono (tương đương cảm giác, hỗ trợ tiếng Việt tốt).
- Test sau đổi màu: 87 Passed / 0 Failed; chụp desktop 1280 + mobile 390 kiểm tra tương phản đạt.

### 7.2. Nên áp dụng tiếp (học phong cách, tự viết nội dung)
1. **Badge Xu ở header**: chíp amber + số đậm, luôn thấy số dư.
2. **Thẻ gói phân tầng**: gói thường card trắng, gói cao cấp card navy `#111827` chữ trắng nhấn amber — tạo cảm giác giá trị mà không cần ảnh nhân vật của họ.
3. **Ticker hoạt động demo**: dòng hoạt động chạy chậm, ghi rõ là dữ liệu demo, không bịa người dùng thật.
4. **Thống kê count-up** khi cuộn tới, số liệu thật của prototype/demo ghi nhãn rõ.
5. **Popup thông báo** chỉ dùng khi có thông tin thật (sự kiện/bảo trì), có nút đóng, không lạm dụng.
6. **Bo góc lớn hơn** cho card (16px) và nút pill để giống cảm giác game mobile.
7. **Skeleton loading** tử tế thay màn hình chờ chữ — làm tốt hơn họ.
8. **Hiệu ứng mùa lễ** tùy chọn: họa tiết mờ trên nền, tắt được, tôn trọng `prefers-reduced-motion`.
9. **Bảng xếp hạng/chat** giữ phong cách list trắng, avatar tròn, số Xu amber; badge cấp tự thiết kế.

### 7.3. Không sao chép / không làm theo
- Không dùng tên thương hiệu, logo, ảnh nhân vật, ảnh bước hướng dẫn, hay nguyên văn câu chữ quảng cáo của họ.
- Không bịa số liệu uy tín (nick đã giao, đánh giá 4.9/5, lịch sử nhận) — prototype ghi nhãn demo rõ ràng.
- Không thêm tài xỉu, đổi mật khẩu OTP, chợ mua bán acc, kiểm tra acc bằng mật khẩu — các tính năng rủi ro đã loại khỏi prototype từ đầu.
- Không hứa hẹn nhận tài khoản game thật khi chưa có nguồn hợp lệ và điều khoản rõ ràng.

---

## 8. Nguồn đã đọc (23/12/2026)

| URL | Nội dung lấy được |
|---|---|
| https://tangacclq.top/ (redirect `/home`) | Trang chủ đầy đủ: hero, thống kê, ticker hoạt động, 4 bước, kho gói, minh bạch, đánh giá, FAQ, CTA; 4 ảnh bước qua `/_next/image`. |
| https://tangacclq.top/chat | Chỉ màn hình chờ tải giao diện (render phía client). Component chat phân tích từ ảnh chụp Anh gửi 22/12/2026. |
| https://tangacclq.top/shop | Chỉ màn hình chờ tải giao diện. Thẻ gói phân tích từ trang chủ + ảnh chụp. |
| https://tangacclq.top/tasks | Chỉ màn hình chờ tải giao diện. |
| Quan sát giao diện render thật trên trình duyệt (23/12/2026) | Bảng màu, popup thông báo, banner mùa lễ, card VIP/Creator, sidebar/header. |
| Ảnh chụp màn hình Anh gửi 22/12/2026 | Trang chat: menu tính năng, top giàu, online, đang gõ, lì xì giờ vàng. |

Không đọc được file CSS/JS gốc qua fetch text công khai trong lần này, nên mọi mã màu/duration đều ghi rõ là ước lượng từ giao diện render. Nếu cần số đo CSS thật, phải mở DevTools trên trình duyệt thật và đọc computed style từng phần tử.
