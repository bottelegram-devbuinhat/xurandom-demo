# Nghiên cứu trang mẫu — tính năng / luồng UX

- Nguồn công khai đã fetch text: https://tangacclq.top/#minh-bach
- Ngày kiểm tra: 2026-12-22
- Phạm vi: chỉ phân tích tính năng/luồng UX ở mức khái quát. Không đăng nhập, không vượt quảng cáo/CAPTCHA, không sao chép nội dung, logo, ảnh, review, số liệu hay thương hiệu của trang mẫu. Các con số/giá/thống kê cụ thể trên trang mẫu **không** được tái sử dụng trong prototype.
- Bối cảnh áp dụng: prototype local kiếm Xu qua nhiệm vụ rồi random phần thưởng **demo hư cấu**. Tuyệt đối không thu thập/hiển thị username/password Liên Quân/Garena thật, không nạp tiền, không hứa payout/doanh thu/tỷ lệ duyệt.

## 1. Cấu trúc trang quan sát được (khái quát)

1. **Hero + lời hứa cốt lõi**: một câu giá trị ngắn (làm nhiệm vụ → tích Xu → đổi/random phần thưởng), kèm vài gạch đầu dòng lợi ích (không nạp thẻ, điểm danh hằng ngày, giao tự động) và CTA đăng ký/bắt đầu. Có banner ưu đãi tân thủ ở đầu trang và lặp lại CTA ở cuối trang.
2. **Dải tín hiệu tin cậy (trust strip)**: các ô số liệu tóm tắt (lượng đã bàn giao, tốc độ giao, tỷ lệ “trắng thông tin”, điểm đánh giá) — prototype **không** được bịa các số này; nếu chưa có dữ liệu thật thì bỏ hẳn hoặc ghi rõ “demo”.
3. **Ticker hoạt động gần đây**: dòng chạy các sự kiện gần đây (đăng ký, nhận thưởng, nạp kho). Rủi ro: nếu sự kiện không có thật thì là social proof giả. Prototype chỉ nên hiện sự kiện demo được gắn nhãn rõ, hoặc lịch sử của chính người dùng.
4. **“Cách hoạt động” theo bước**: luồng tuyến tính 4 bước — tạo tài khoản → làm nhiệm vụ mỗi ngày → chọn gói và random → nhận phần thưởng và lưu vào kho. Mỗi bước có tiêu đề, mô tả ngắn, 2 gạch lợi ích và CTA dẫn tới đúng màn hình. Trên mobile có gợi ý vuốt ngang.
5. **Khu gói random**: giới thiệu các gói theo cấp độ, nhấn mạnh mỗi lượt đều có kết quả, mỗi phần thưởng chỉ trao một lần, CTA vào trang random. Giá Xu và số lượng còn lại được trình bày như thông tin công khai.
6. **Mục minh bạch (anchor `#minh-bach`)**: bốn cam kết dạng thẻ — giá cố định công khai, không có lượt trượt, công khai số lượng còn lại/lịch sử gần đây, trạng thái “trắng thông tin”. Đây là phần đáng học về cấu trúc: trả lời trước các nghi ngờ chính (giá có bị đội không, có quay hụt không, còn hàng không, hàng có tranh chấp không).
7. **Review cộng đồng + điểm sao**: prototype không sao chép và không bịa review. Thay bằng: nhật ký giao dịch demo, tỷ lệ/xác suất công khai, hoặc bỏ trống tới khi có người dùng thật đồng ý đăng.
8. **FAQ dạng accordion**: các câu hỏi về cách nhận, có mất phí không, cơ chế doanh thu nhiệm vụ, cách random vận hành, tranh chấp sở hữu, độ đúng của thông tin hiển thị, ưu đãi đăng ký, kênh hỗ trợ khi lỗi. Cấu trúc này tốt để tái dùng với nội dung tự viết cho demo.
9. **Hỗ trợ/cộng đồng**: nút vào phòng chat, cam kết hỗ trợ và hoàn Xu khi lỗi, lịch sử giao dịch lưu trong trang cá nhân/kho đã nhận.

## 2. Luồng người dùng suy ra từ trang công khai

```text
Khách xem hero/minh bạch/FAQ
  → Đăng ký (có CAPTCHA chống bot theo trang mẫu tự mô tả)
  → Nhận Xu chào mừng vào ví
  → Điểm danh hằng ngày / nhiệm vụ vượt link / mời bạn / cộng đồng
  → Xu được cộng tự động sau khi hệ thống ghi nhận hoàn thành
  → Chọn gói random theo mức Xu, bốc thẻ
  → Hệ thống chọn ngẫu nhiên 1 phần thưởng còn trong kho của gói
  → Kết quả hiện ngay + lưu vĩnh viễn vào kho cá nhân
  → Lỗi thì liên hệ hỗ trợ, có chính sách hoàn Xu
```

Điểm chưa kiểm chứng được từ text công khai (không đăng nhập nên không xác thực): màn hình nhiệm vụ thật, cách xác minh vượt link (callback hay chỉ redirect), chống gian lận thực tế, thuật toán random, tồn kho thật, thời gian giao thật, chất lượng hỗ trợ. Không suy diễn các điểm này thành sự thật trong prototype.

## 3. Bài học UX nên áp dụng cho prototype demo

- **Một vòng lặp duy nhất, nói rõ ngay hero**: Nhiệm vụ → Xu → Random demo. Tránh nhiều CTA cạnh tranh; CTA chính lặp ở hero, sau các bước và cuối trang.
- **Ví Xu luôn nhìn thấy** ở header sau đăng nhập; mọi biến động Xu có lịch sử (cộng/trừ, lý do, thời gian, mã giao dịch) để người dùng tự đối soát — đây là “minh bạch” thật thay cho số liệu marketing.
- **Trước khi random phải hiện**: giá Xu, số phần thưởng demo còn lại, danh sách phần thưởng khả thi và **xác suất từng loại** (nếu random có trọng số), điều kiện “luôn có kết quả” hay có lượt hụt. Không để người dùng tiêu Xu rồi mới biết luật.
- **Trạng thái nhiệm vụ rõ ràng**: chưa làm / đang chờ xác minh / đã cộng Xu / bị từ chối + lý do + cooldown lần sau. Tuyệt đối không cộng Xu chỉ vì người dùng bấm nút ở frontend.
- **Chống bấm nhầm khi tiêu Xu**: hộp xác nhận nêu giá và số dư sau khi trừ; khóa nút trong lúc xử lý để tránh double-spend; kết quả random có mã lượt để tra cứu.
- **Mobile-first**: thẻ gói vuốt ngang hoặc lưới 1 cột, nút bấm lớn, ví Xu và CTA random trong tầm ngón cái; ticker/ảnh trang trí không được đẩy CTA xuống quá sâu.
- **Nhãn DEMO xuyên suốt**: phần thưởng là vật phẩm hư cấu trong prototype, không có giá trị tiền, không đổi ra tài khoản game thật. Ghi ở hero, trang random và kết quả.
- **Không social proof giả**: không ticker “vừa nhận…”, không điểm sao, không số đã giao nếu không có dữ liệu thật và quyền hiển thị.

## 4. Rủi ro / điều không nên bắt chước

- Hứa “chắc chắn ra hàng thật / trắng thông tin / giao trong vài giây” là cam kết vận hành nặng; prototype demo không được hứa tương tự với tài khoản game thật.
- Mô hình “chia sẻ doanh thu nhà tài trợ nhiệm vụ” chỉ là lời giải thích trên trang mẫu, chưa kiểm chứng được nhà tài trợ nào, điều khoản nào. Xem `research-api.md`: nhiều mạng quảng cáo cấm incentivized clicks/traffic; chỉ dùng format rewarded được provider cho phép tường minh.
- Thu thập/hiển thị thông tin đăng nhập game của người dùng là ngoài phạm vi và bị cấm trong dự án này.
- Random có trả phí/Xu kiếm được cần công bố xác suất và lưu audit log; nếu sau này có giá trị thật, cần rà soát pháp lý riêng (khuyến mại, cờ bạc, bảo vệ người tiêu dùng, điều khoản game) — ngoài phạm vi nghiên cứu này, chưa kiểm chứng.

## 5. Đề xuất sitemap prototype

| Màn hình | Nội dung tối thiểu |
|---|---|
| Trang chủ | Hero demo, 4 bước, gói random + xác suất, minh bạch (luật Xu, lịch sử, chống gian lận), FAQ tự viết |
| Đăng ký/Đăng nhập | CAPTCHA, xác thực server-side, thông báo lỗi chung chung |
| Nhiệm vụ | Điểm danh, nhiệm vụ link/ads demo có trạng thái chờ xác minh, cooldown, giới hạn ngày |
| Random | Chọn gói, xác nhận tiêu Xu, animation bốc thẻ, kết quả + mã lượt |
| Ví & lịch sử | Số dư, sổ cái Xu, lịch sử nhiệm vụ/random, kho phần thưởng demo |
| Admin (local) | Cấu hình gói/xác suất/tồn kho demo, xem audit log, khóa tài khoản gian lận, không chứa credential game |
