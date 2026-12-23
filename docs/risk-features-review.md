# Đánh giá rủi ro tính năng — tham chiếu tangacclq.top/chat

> **Ngày kiểm tra nguồn:** 2026-12-22  
> **Phạm vi:** Ảnh Anh gửi 23:18 ngày 22/12/2026 về `tangacclq.top/chat`: sidebar gồm Mời bạn bè 10%, Mua Xu, Quà Cuối Tuần, Random Nick, Đổi mật khẩu nick OTP, Chợ Buôn Bán, Check Acc, BXH Top tuần, Phòng chat, Hồ sơ & Cấp VIP; sảnh chat có lì xì giờ vàng, Top Đại Gia, số người online, trạng thái typing, Tài Xỉu ăn x1.9.  
> **Tính chất tài liệu:** Nghiên cứu rủi ro/compliance để quyết định phạm vi prototype. **Đây không phải ý kiến pháp lý.** Không kết luận chắc chắn một tính năng là hợp pháp hay bất hợp pháp khi chưa biết luồng tiền, điều khoản, độ tuổi người dùng, giấy phép/chủ thể vận hành, cách quy đổi Xu, nguồn tài khoản và dữ liệu thực tế. Trước khi vận hành thật, nhận tiền thật, phát thưởng thật hoặc cho người dùng ngoài nhóm thử nghiệm dùng, cần luật sư Việt Nam rà soát trên hồ sơ/flows thật.

## 1. Kết luận điều hành

Ảnh tham chiếu không chỉ là một giao diện chat/reward. Nó ghép nhiều lớp rủi ro chồng nhau:

1. **Cờ bạc/cá cược:** Tài Xỉu ăn x1.9, nhất là nếu Xu mua bằng tiền, rút/đổi được thành tiền, acc, thẻ, vật phẩm hoặc lợi ích có giá trị ngoài hệ thống.
2. **Chuyển nhượng tài khoản game:** Random Nick, Chợ Buôn Bán, Check Acc và đổi mật khẩu OTP đều có thể chạm điều khoản Garena về tài khoản không chuyển nhượng/chỉ dùng cá nhân; đồng thời tạo rủi ro credential, chiếm đoạt, lừa đảo và tranh chấp.
3. **Đơn vị ảo/điểm thưởng:** Mua Xu + lì xì + quà + referral + VIP/BXH có thể biến Xu thành đơn vị có giá trị kinh tế. Nghị định 147/2024/NĐ-CP đặt giới hạn rất chặt cho vật phẩm ảo, đơn vị ảo, điểm thưởng **trong trò chơi điện tử trên mạng** — không quy đổi ngược thành tiền/thẻ/hiện vật có giá trị giao dịch bên ngoài, không mua bán giữa người chơi. Việc website này có thuộc phạm vi “trò chơi điện tử trên mạng” hay là website thương mại/khuyến mại/mạng xã hội cần phân loại pháp lý riêng; không nên tự suy diễn để né quy định.
4. **Khuyến mại/may rủi:** Quà Cuối Tuần, lì xì giờ vàng, random reward, mời bạn bè 10% có thể là khuyến mại, chương trình may rủi hoặc quảng cáo gây nhầm lẫn tùy thể lệ, giá trị thưởng, điều kiện mua/nạp và cách công bố xác suất.
5. **Chat cộng đồng:** Phòng chat mở tạo rủi ro spam, scam, link độc, dụ chuyển tiền/credential, nội dung độc hại, tiếp cận trẻ vị thành niên. Nếu đủ yếu tố mạng xã hội/trang thông tin tổng hợp, nghĩa vụ xác thực, lưu trữ, quản lý nội dung theo Nghị định 147/2024 có thể phát sinh.
6. **Dữ liệu cá nhân:** Hồ sơ, VIP, BXH, online/typing, lịch sử nạp/chơi/chat, IP/thiết bị, referral graph đều là dữ liệu cần mục đích, đồng ý, bảo mật, thời hạn lưu và quyền của chủ thể; trẻ em có yêu cầu riêng.

**Quyết định cho prototype (theo yêu cầu đã chốt):** không làm Tài Xỉu, không làm dịch vụ đổi mật khẩu OTP, không làm chợ acc, không check credential, không dùng credential thật. Các phần còn lại chỉ làm bản an toàn: dữ liệu giả, điểm demo không mua/rút/quy đổi, không thưởng thật, không hứa hẹn lợi ích kinh tế, có moderation và giới hạn độ tuổi/thu thập dữ liệu.

## 2. Cách đọc mức rủi ro

- **Rất cao:** Có khả năng chạm cấm đoán hình sự/hành chính nghiêm trọng, điều khoản nền tảng cốt lõi, credential/tiền của người dùng, hoặc trẻ vị thành niên; prototype phải loại bỏ.
- **Cao:** Chỉ triển khai thật sau tư vấn pháp lý + kiểm soát vận hành; bản demo phải cắt giá trị thật.
- **Trung bình:** Làm được ở dạng an toàn nếu minh bạch, không gây nhầm lẫn, có moderation/privacy controls.
- **Thấp:** Chủ yếu rủi ro UX/niềm tin; vẫn cần tránh số liệu giả và dark pattern.

Mức rủi ro dưới đây là **rủi ro tiềm ẩn nếu làm giống ảnh và vận hành thật**, không phải phán quyết về trang tham chiếu. Chưa kiểm chứng được trang đó có giấy phép, thể lệ, luồng rút tiền hay cơ chế thật nào.

## 3. Nguồn chính thức/chính thống đã dùng

Tất cả URL dưới đây kiểm tra ngày **2026-12-22**. Ưu tiên Garena, cổng Chính phủ, cơ quan nhà nước, Thư viện Pháp luật và chính sách nhà cung cấp quảng cáo. Bài tổng hợp không thay thế văn bản gốc; khi ra quyết định thật phải đối chiếu văn bản hợp nhất còn hiệu lực tại thời điểm vận hành.

| Chủ đề | Nguồn | Điểm dùng trong đánh giá |
|---|---|---|
| Điều khoản Garena | Garena Terms of Service — https://content.garena.com/legal/tos/tos_en.html | Mục 6.2: tài khoản không chuyển nhượng, chỉ dùng cá nhân; không cho bên thứ ba truy cập/sử dụng hoặc chuyển tài khoản/vật phẩm ảo; vi phạm có thể bị đình chỉ/chấm dứt. Mục 3.1/7.8: giấy phép và vật phẩm ảo giới hạn, không thương mại. |
| Mua bán acc | Garena Free Fire support, Account Trading — http://ffsupport.garena.com/hc/en-us/articles/4501218599066-Account-Trading | Trang hỗ trợ Garena nêu chia sẻ/mua/bán/đổi acc vi phạm ToS và có thể bị khóa vĩnh viễn. Đây là game khác Liên Quân nên chỉ dùng làm tín hiệu cách Garena diễn giải ToS, không thay điều khoản riêng của Liên Quân tại Việt Nam. |
| Tài xỉu/đánh bạc | Thư viện Pháp luật, tổng hợp Điều 321/322 BLHS và xử phạt hành chính — https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/tu-van-phap-luat/78731/nam-2025-choi-tai-xiu-danh-bai-online-co-bi-phat-khong? và https://thuvienphapluat.vn/phap-luat/choi-game-tai-xiu-online-co-vi-pham-phap-luat-ve-hanh-vi-danh-bac-trai-phep-hay-khong-nguoi-danh-ba-24771.html?rel=goi-y-cung-tag | Được/thua bằng tiền hoặc hiện vật có giá trị, kể cả online, có thể bị xem là đánh bạc trái phép; tổ chức đánh bạc có khung riêng. Cần luật sư xác định giá trị Xu và vai trò nhà vận hành. |
| Đơn vị ảo/điểm thưởng | Cổng Xây dựng chính sách Chính phủ về Nghị định 147/2024/NĐ-CP — https://xaydungchinhsach.chinhphu.vn/nghi-dinh-147-2024-nd-cp-khong-mua-ban-vat-pham-ao-giua-nhung-nguoi-choi-tro-choi-dien-tu-voi-nhau-119241113161443995.htm | Điều 57: vật phẩm ảo/đơn vị ảo/điểm thưởng chỉ dùng trong phạm vi trò chơi và mục đích đã báo cáo; không quy đổi ngược thành tiền/thẻ/hiện vật có giá trị giao dịch bên ngoài; không mua bán giữa người chơi; không gắn khuyến mãi thưởng tiền/hiện vật thật bên ngoài vào giao diện/tính năng game. |
| Mạng xã hội/xác thực/trẻ em | Thư viện Pháp luật về Nghị định 147/2024 — https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/74936/chinh-thuc-bat-buoc-xac-thuc-tai-khoan-mang-xa-hoi-bang-so-dien-thoai-khong-xac-thuc-thi-khong-duoc-binh-luan?ref=luatkhoa.ghost.io ; Báo Nhân Dân — https://nhandan.vn/quy-dinh-moi-ve-tai-khoan-mang-xa-hoi-post845059.html | Nếu là mạng xã hội: xác thực tài khoản để đăng/bình luận/chia sẻ; trẻ dưới 16 tuổi do cha mẹ/người giám hộ đăng ký và giám sát; có yêu cầu lưu trữ thông tin tài khoản/IP/nhật ký và máy chủ/quản lý nội dung. Phân loại “phòng chat” có phải mạng xã hội hay không cần kiểm chứng. |
| Khuyến mại | Thư viện Pháp luật về Luật Thương mại/Nghị định 81/2018/NĐ-CP — https://thuvienphapluat.vn/phap-luat/quy-dinh-cua-phap-luat-thuong-mai-ve-thu-tuc-thong-bao-hoat-dong-khuyen-mai-va-dang-ky-hoat-dong-kh-1095.html và https://thuvienphapluat.vn/phap-luat/de-thuc-han-thong-bao-hoat-dong-khuyen-mai-thi-can-phai-thuc-hien-theo-thu-tuc-nhu-the-nao-theo-qu-510596-2153.html | Tùy hình thức/giá trị/kênh thực hiện có thể phải thông báo hoặc đăng ký khuyến mại; chương trình may rủi cần thể lệ và thủ tục riêng. Không tự kết luận mọi quà tặng đều phải đăng ký. |
| Thương mại điện tử | Thư viện Pháp luật về Nghị định 52/2013/NĐ-CP, 85/2021/NĐ-CP — https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/tu-van-phap-luat/39881/website-nao-phai-dang-ky-voi-bo-cong-thuong | Website bán hàng có đặt hàng trực tuyến thường phải thông báo; sàn/website cung cấp dịch vụ TMĐT phải đăng ký. Chợ giữa người dùng với nhau làm tăng khả năng bị xem là sàn/nền tảng trung gian. Cần kiểm tra luật TMĐT mới và hiệu lực chuyển tiếp tại thời điểm vận hành thật. |
| Dữ liệu cá nhân/trẻ em | Cổng Chính phủ về Nghị định 13/2023/NĐ-CP — https://xaydungchinhsach.chinhphu.vn/print/xu-ly-du-lieu-ca-nhan-cua-tre-em-the-nao-119230418165321666.htm | Xử lý dữ liệu trẻ em phải vì lợi ích tốt nhất của trẻ; trẻ từ đủ 7 tuổi cần đồng ý của trẻ và cha mẹ/người giám hộ (trừ ngoại lệ luật định), phải xác minh tuổi; ngừng/xóa khi sai mục đích hoặc rút đồng ý. |
| An ninh mạng/credential | UBND xã Kim Đông (cổng .gov.vn) tóm tắt Luật An ninh mạng 2018 Điều 8 — https://kimdong.ninhbinh.gov.vn/chuyen-doi-so/cac-hanh-vi-bi-cam-khi-su-dung-khong-gian-mang-949.html | Cấm tổ chức đánh bạc qua mạng, chiếm đoạt tài sản, xâm nhập trái phép, lừa đảo/giả mạo, thu thập/mua bán trái phép thông tin tài khoản ngân hàng/thẻ, v.v. Áp dụng cụ thể cho credential game cần đánh giá hành vi và quyền truy cập. |
| Quảng cáo | Bộ Văn hóa, Thể thao và Du lịch — https://bvhttdl.gov.vn/quy-dinh-cua-phap-luat-ve-hoat-dong-kinh-doanh-trong-linh-vuc-quang-cao-20241230104833498.htm | Luật Quảng cáo cấm quảng cáo hàng hóa/dịch vụ cấm kinh doanh, quảng cáo sai/gây nhầm lẫn, và quảng cáo ảnh hưởng xấu đến trẻ em. |
| Người tiêu dùng | Cổng phổ biến pháp luật Cà Mau (.gov.vn) về Luật Bảo vệ quyền lợi người tiêu dùng 2023 Điều 10 — http://pbgdpl.camau.gov.vn/cac-hanh-vi-bi-nghiem-cam-trong-bao-ve-quyen-loi-nguoi-tieu-dung.4106 | Cấm lừa dối/gây nhầm lẫn bằng thông tin sai/thiếu; cấm thu thập/lưu trữ/sử dụng thông tin người tiêu dùng trái luật; nền tảng số không được hiển thị đánh giá không trung thực. |
| Rewarded ads | Google AdMob Help, Behavioural policies — https://support.google.com/admob/answer/2753860?hl=en-GB ; AdSense/AdMob programme policies — https://support.google.com/admob/answer/48182 ; Invalid traffic — https://support.google.com/admob/answer/3342054 | Không tự click/kích thích click; ngoại lệ rewarded inventory có điều kiện; không đặt quảng cáo trong flow hứa tiền/khuyến khích có thể quy đổi thành tiền; phần thưởng ngẫu nhiên phải công bố xác suất; phải mô tả đúng và trao thưởng như hứa; người dùng phải chủ động opt-in từng quảng cáo rewarded. |

### Giới hạn nguồn

- Chưa tìm được trong lần kiểm tra này một trang điều khoản riêng, công khai, dễ trích dẫn của **Liên Quân Mobile tại Việt Nam** tách khỏi ToS Garena chung. Vì vậy không khẳng định điều khoản riêng của Liên Quân giống hệt từng chữ; cần lưu bản ToS/điều khoản trong game, chính sách xử phạt và trang hỗ trợ chính thức tại thời điểm triển khai.
- Pháp luật Việt Nam về TMĐT, dữ liệu cá nhân, an ninh mạng và khuyến mại đang có văn bản sửa đổi/thay thế theo thời gian. Tài liệu này không chốt hiệu lực chuyển tiếp sau 2026; luật sư phải kiểm tra văn bản hợp nhất và ngày hiệu lực trước khi vận hành.
- Không truy cập/không kiểm chứng backend, điều khoản, thể lệ, luồng nạp/rút, giấy phép hay dữ liệu thật của `tangacclq.top`. Mọi nhận định về trang tham chiếu đều có điều kiện “nếu…”.

## 4. Phân tích từng tính năng

### 4.1. Tài Xỉu ăn x1.9 bằng Xu — **Rất cao / LOẠI BỎ**

**Vì sao rủi ro:** Tài Xỉu là trò may rủi đặt cược kết quả xúc xắc; hệ số x1.9 cho thấy quan hệ cược–thắng/thua. Nếu Xu mua bằng tiền thật, nạp qua thẻ/chuyển khoản, đổi được acc/vật phẩm/thẻ/quà, bán lại cho người khác, hoặc dùng để giảm giá/mua hàng, Xu có thể mang giá trị kinh tế dù giao diện gọi là “Xu”, “điểm” hay “coin”. Khi đó cần đánh giá theo pháp luật đánh bạc/tổ chức đánh bạc, không chỉ theo tên gọi nội bộ. Nguồn pháp luật tóm tắt: tài xỉu được/thua bằng tiền, tài sản, hiện vật có thể bị xử phạt hành chính; Điều 321/322 BLHS xử lý đánh bạc/tổ chức đánh bạc trong các điều kiện nhất định, và dùng internet là tình tiết đáng chú ý.

Ngay cả khi Xu “không rút tiền”, rủi ro chưa biến mất nếu:

- Xu mua bằng tiền và thua làm mất giá trị đã mua;
- Xu đổi được acc/random nick/quà/VIP có giá trị;
- người chơi mua bán Xu/acc ngoài hệ thống tạo thị trường thứ cấp;
- nhà vận hành thu phí, bán Xu, giữ phần thua hoặc hưởng lợi từ vòng cược;
- trẻ vị thành niên tham gia cơ chế cờ bạc mô phỏng.

**Bằng chứng cần kiểm chứng nếu ai đó đề xuất làm thật:** bảng giá mua Xu; điều khoản rút/đổi; danh mục đổi thưởng; phí; tỷ lệ thắng/thua và RNG; ai giữ quỹ; giới hạn tuổi; giấy phép trò chơi/cá cược (nếu có); dòng tiền và thuế; ý kiến luật sư về phân loại Xu là tiền/hiện vật/đơn vị ảo.

**Prototype:** Loại bỏ hoàn toàn. Không làm bản “Tài Xỉu điểm ảo” để lách, không hiển thị x1.9, không nút cược, không lịch sử thắng/thua. Nếu cần minh họa sảnh, thay bằng nhiệm vụ không cược: điểm danh, quiz, mini-game kỹ năng không đặt cược và không thưởng giá trị thật.

### 4.2. Mua Xu — **Cao / CẦN TƯ VẤN PHÁP LÝ nếu tiền thật**

**Vì sao rủi ro:** Bán Xu là bán đơn vị ảo/điểm trả trước. Rủi ro phụ thuộc Xu dùng để làm gì:

- Nếu Xu đổi acc, random nick, quà thật, giảm giá, VIP hoặc tham gia Tài Xỉu/lì xì, Xu gắn trực tiếp với giá trị kinh tế và khuyến mại/cờ bạc.
- Nếu website là trò chơi điện tử trên mạng, Điều 57 Nghị định 147/2024 giới hạn khởi tạo/quản lý đơn vị ảo, cấm quy đổi ngược và mua bán giữa người chơi; việc phát hành phải khớp hồ sơ/quyết định phát hành game.
- Nếu là website bán hàng/dịch vụ, phát sinh nghĩa vụ TMĐT, thông tin người bán, giá, điều kiện giao/hoàn, khiếu nại, hóa đơn/thuế, thanh toán và bảo vệ người tiêu dùng.
- Nạp tiền cho trẻ vị thành niên, nạp qua thẻ cào/chuyển khoản không xác minh tuổi/chủ tài khoản làm tăng rủi ro tranh chấp, hoàn tiền, rửa tiền/gian lận thanh toán (cần đánh giá theo quy mô và phương thức).

**Bằng chứng cần kiểm chứng:** chủ thể bán và đăng ký kinh doanh; Xu có hết hạn/hoàn tiền không; tỷ giá; nơi tiêu; có chuyển/rút/đổi không; cổng thanh toán; chính sách chargeback; giới hạn tuổi/nạp; thông báo/đăng ký TMĐT; phân loại game hay dịch vụ số.

**Prototype an toàn:** Chỉ “Xu demo” cấp sẵn, ghi rõ **không mua, không rút, không quy đổi, không giá trị tiền**. Không cổng thanh toán, không QR, không thẻ cào, không số dư thật. Nếu sau này bán thật: tư vấn pháp lý + kế toán/thuế + thanh toán trước khi code.

### 4.3. Random Nick — **Rất cao / LOẠI BỎ dạng giao acc thật**

**Vì sao rủi ro:** “Random Nick” thường nghĩa trả Xu/tiền để nhận ngẫu nhiên một tài khoản game. Nó chồng ba vấn đề:

1. **Điều khoản Garena:** tài khoản không chuyển nhượng, chỉ dùng cá nhân; cho người khác truy cập/nhận acc có thể vi phạm ToS và bị khóa.
2. **May rủi + người tiêu dùng:** nếu không công bố pool, xác suất, giá trị tối thiểu, tình trạng acc, khả năng trùng/ban/không đăng nhập được, người mua dễ bị gây nhầm lẫn. Quảng cáo “nick ngon”, “tỷ lệ ra skin hiếm” mà không có số liệu kiểm chứng là rủi ro quảng cáo/tiêu dùng.
3. **Nguồn acc:** acc có thể bị hack, thu hồi, tranh chấp email/SĐT, liên kết thanh toán, hoặc người bán cũ lấy lại. Nhà vận hành khó chứng minh quyền chuyển giao hợp lệ nếu ToS cấm chuyển nhượng.

Nếu random chỉ là **phần thưởng trong game do nhà phát hành cấp phép** và không giao credential/acc của người khác, phân tích sẽ khác; ảnh tham chiếu không đủ dữ kiện để giả định điều đó.

**Bằng chứng cần kiểm chứng:** nguồn acc và quyền sở hữu; xác suất/pool; giá; bảo hành/hoàn; cách giao credential; tỷ lệ acc lỗi/ban; điều khoản Garena/Liên Quân hiện hành; độ tuổi người mua.

**Prototype:** Không giao acc, không credential, không pool acc thật. Có thể làm “mở hộp demo” nhận huy hiệu/avatar giả không giá trị, công bố xác suất và ghi rõ không phải acc Liên Quân. Không dùng hình ảnh/tên tướng/skin theo cách gây hiểu là phần thưởng thật nếu chưa có quyền sử dụng.

### 4.4. Đổi mật khẩu nick OTP / dịch vụ credential — **Rất cao / LOẠI BỎ**

**Vì sao rủi ro:** Dịch vụ yêu cầu người dùng đưa tài khoản, mật khẩu, OTP, email/SĐT liên kết hoặc quyền truy cập để bên thứ ba đổi mật khẩu là điểm rủi ro bảo mật và pháp lý cao nhất:

- OTP là yếu tố xác thực; chia sẻ OTP phá vỡ mục đích bảo mật và có thể bị dùng để chiếm acc, đổi email/SĐT, giao dịch hoặc lừa người khác.
- Nếu truy cập vượt quá quyền được chủ acc cho phép, hoặc acc không phải của người yêu cầu, có thể chạm xâm nhập trái phép/chiếm đoạt/lừa đảo. Sự “đồng ý” trên form không tự chứng minh người gửi là chủ acc.
- Lưu log credential/OTP, gửi qua chat/bot, nhân viên nhìn thấy, backup/rò rỉ đều tạo trách nhiệm dữ liệu và thiệt hại khó khắc phục.
- Điều khoản Garena cấm cho bên thứ ba truy cập/sử dụng tài khoản; hướng dẫn né kiểm tra bảo mật của Garena càng làm tăng rủi ro khóa acc và khiếu nại.

**Bằng chứng cần kiểm chứng:** quy trình xác minh chủ sở hữu; dữ liệu nào thu/lưu/xóa; ai truy cập; có tự động đăng nhập không; chính sách Garena; bảo hiểm/trách nhiệm khi mất acc. Ngay cả có các bằng chứng này, vẫn cần tư vấn pháp lý và đánh giá an ninh độc lập.

**Prototype:** Loại bỏ. Không form mật khẩu/OTP, không “check hộ”, không hướng dẫn gửi OTP. Chỉ có thể hiển thị trang hướng dẫn an toàn chung: tự đổi mật khẩu trên kênh chính thức của Garena, không chia sẻ OTP/mật khẩu với bất kỳ ai.

### 4.5. Chợ Buôn Bán (chợ acc/vật phẩm giữa người dùng) — **Rất cao / LOẠI BỎ**

**Vì sao rủi ro:**

- Nếu hàng hóa là acc Liên Quân/Garena, chợ tạo hạ tầng cho chuyển nhượng bị ToS cấm; acc có thể bị khóa/thu hồi và người mua không được Garena bảo vệ như chủ acc hợp lệ.
- Nếu chợ cho nhiều người bán đăng hàng/giao dịch, website có thể bị phân loại sàn TMĐT/nền tảng trung gian, kéo theo đăng ký, quy chế, quản lý người bán, xử lý khiếu nại, lưu trữ giao dịch và nghĩa vụ thuế/thông tin.
- Giao dịch acc dễ phát sinh lừa đảo: acc giả, acc hack, giao rồi lấy lại, trung gian giả, chuyển khoản ngoài sàn, rửa tiền qua Xu.
- Nếu vật phẩm/đơn vị ảo thuộc game trên mạng, Nghị định 147/2024 nêu không mua bán vật phẩm ảo/đơn vị ảo/điểm thưởng giữa người chơi.

**Bằng chứng cần kiểm chứng:** loại hàng; người bán là ai; sàn có giữ tiền/credential không; phí; KYC người bán; cơ chế escrow; xử lý tranh chấp; đăng ký TMĐT; quyền của Garena đối với acc/vật phẩm.

**Prototype:** Không chợ, không đăng bán, không escrow, không trung gian giao acc. Nếu cần minh họa bố cục, dùng danh mục sản phẩm giả không giao dịch và nhãn “demo — không mua bán”.

### 4.6. Check Acc — **Cao đến rất cao tùy dữ liệu nhập / LOẠI BỎ check credential**

Cần tách hai loại:

- **Check bằng credential (tài khoản/mật khẩu/OTP/cookie/token): Rất cao, loại bỏ.** Lý do như mục 4.4; thêm rủi ro credential stuffing, đăng nhập hàng loạt, khóa acc, lộ dữ liệu, gửi credential cho bot/bên thứ ba. Không có cách “check hộ an toàn” nếu phải nhận bí mật đăng nhập của người dùng.
- **Tra cứu thông tin công khai theo tên/ID trong game:** Rủi ro thấp hơn nhưng vẫn cần kiểm chứng API/nguồn dữ liệu có được Garena cho phép không, điều khoản scraping/API, độ chính xác, dữ liệu cá nhân của người chơi khác và khả năng dùng để định giá/mua bán acc.

**Bằng chứng cần kiểm chứng:** dữ liệu nhập; nguồn/API; có đăng nhập thay người dùng không; log lưu bao lâu; bên thứ ba nhận credential không; mục đích check là bảo hành/mua bán hay hỗ trợ chính chủ.

**Prototype:** Không check credential, không nhập mật khẩu/OTP/token. Tối đa là form demo tra cứu dữ liệu giả theo mã demo; ghi rõ không kết nối Garena, không kiểm tra ban/uy tín thật.

### 4.7. Mời bạn bè 10% (referral) — **Trung bình đến cao / CHỈ BẢN AN TOÀN, tiền thật cần tư vấn**

**Vì sao rủi ro:** “10%” chưa rõ 10% của nạp, doanh thu, Xu thắng, phí chợ hay giá acc. Nếu hoa hồng gắn với nạp tiền/cược/mua acc, referral trở thành kênh tuyển người vào hoạt động rủi ro cao và có thể bị xem là khuyến mại, môi giới, quảng cáo hoặc chia sẻ doanh thu tùy cấu trúc. Rủi ro khác:

- spam link mời, tạo acc giả, tự mời, vòng referral, rửa Xu;
- hứa “kiếm tiền” gây nhầm lẫn nếu điều kiện rút/đổi khó hoặc không có thật;
- thu thập quan hệ bạn bè, SĐT/email người được mời khi họ chưa đồng ý;
- trẻ vị thành niên mời bạn nạp/chơi.

**Bằng chứng cần kiểm chứng:** 10% tính trên gì; khi nào trả; rút/đổi được không; trần; chống gian lận; thể lệ; thuế/khấu trừ; cách lấy đồng ý liên hệ người được mời.

**Prototype an toàn:** Referral demo bằng điểm không giá trị, không % tiền nạp, không hứa thu nhập; chống tự mời; không gửi tin nhắn hàng loạt; không thu danh bạ. Nếu trả tiền/Xu quy đổi thật: tư vấn pháp lý/khuyến mại/thuế.

### 4.8. Lì xì giờ vàng, Quà Cuối Tuần, sự kiện thưởng — **Cao nếu thưởng thật / CHỈ BẢN AN TOÀN**

**Vì sao rủi ro:** Lì xì theo giờ và quà cuối tuần tạo FOMO, đông người tranh thưởng, bot săn quà. Phân loại pháp lý phụ thuộc:

- có phải mua/nạp/chơi mới được tham gia không;
- thưởng là Xu, acc, thẻ, tiền, vật phẩm thật hay điểm không giá trị;
- chọn ngẫu nhiên hay ai nhanh được;
- tổng giá trị thưởng và tần suất;
- có công bố thể lệ, xác suất, số lượng, thời gian, điều kiện nhận, hạn đổi không.

Nếu là khuyến mại, có thể phát sinh thông báo/đăng ký theo Luật Thương mại và Nghị định 81/2018 tùy hình thức/giá trị/kênh. Nếu gắn thưởng tiền/hiện vật thật vào game trên mạng, Điều 57 Nghị định 147/2024 là điểm cần luật sư phân tích. Nếu thưởng là Xu dùng cược/đổi acc, rủi ro quay lại mục 4.1–4.3.

**Bằng chứng cần kiểm chứng:** thể lệ; ngân sách thưởng; nguồn quỹ; xác suất; điều kiện nạp; giới hạn tuổi/lượt; công bố kết quả; xử lý gian lận/bot; thủ tục khuyến mại.

**Prototype an toàn:** Sự kiện demo, phần thưởng là huy hiệu/điểm không quy đổi; công bố rõ số lượng, thời gian, điều kiện, xác suất nếu ngẫu nhiên; không yêu cầu nạp; không đếm ngược gây áp lực mua. Thưởng thật: cần tư vấn và thủ tục khuyến mại trước khi công bố.

### 4.9. Phòng chat, online, typing — **Trung bình đến cao / CHỈ BẢN AN TOÀN CÓ MODERATION**

**Vì sao rủi ro:** Chat mở là bề mặt lạm dụng chính:

- spam referral/link rút gọn, quảng cáo shop lừa đảo, giả admin, dụ nạp/chuyển khoản;
- link độc, file độc, phishing lấy credential/OTP;
- mua bán acc, rủ cược, giao dịch ngoài hệ thống;
- quấy rối, nội dung tình dục, dụ dỗ trẻ vị thành niên, chia sẻ SĐT/địa chỉ/trường học;
- tin sai sự thật, nội dung vi phạm pháp luật; nhà vận hành có thể phải gỡ, lưu log, phối hợp cơ quan có thẩm quyền tùy vai trò/phân loại dịch vụ.

Nếu phòng chat đủ yếu tố mạng xã hội, Nghị định 147/2024 đặt yêu cầu xác thực tài khoản để đăng/bình luận/chia sẻ, quản lý trẻ dưới 16 tuổi, lưu trữ thông tin tài khoản/IP/nhật ký và điều kiện kỹ thuật/nhân sự. Không nên tự kết luận một chat nhỏ là hoặc không là mạng xã hội; cần phân loại theo tính năng: hồ sơ công khai, kết bạn/theo dõi, đăng bài, bình luận, chia sẻ, livestream, nhắn tin.

Số online/typing cũng có rủi ro niềm tin và riêng tư: số online giả tạo cảm giác đông đảo; typing/online status tiết lộ hành vi. Không hiển thị trạng thái chi tiết của trẻ em; cho phép ẩn trạng thái.

**Kiểm soát tối thiểu cho bản an toàn:**

- đăng nhập mới chat; rate limit, slow mode, chống spam/link; chặn từ khóa credential/OTP/chuyển khoản; cảnh báo link ngoài, không tự mở link rút gọn;
- nút báo cáo, chặn người dùng, mute/ban, hàng đợi moderation, log kiểm duyệt có thời hạn lưu rõ;
- cấm mua bán acc, cược, vay tiền, xin OTP/mật khẩu trong quy tắc và bộ lọc;
- không chat riêng với trẻ vị thành niên nếu chưa có cơ chế bảo vệ trẻ em; cân nhắc giới hạn 18+ cho prototype cộng đồng hoặc tắt DM;
- số online là số thật của phiên demo hoặc ghi “dữ liệu mẫu”; không bịa người dùng/typing.

**Bằng chứng cần kiểm chứng:** phân loại dịch vụ; độ tuổi; DM hay chỉ kênh chung; thời hạn lưu chat/IP; quy trình gỡ nội dung/khiếu nại; nhân sự moderation; xác thực tài khoản.

### 4.10. Hồ sơ & Cấp VIP, BXH Top tuần, Top Đại Gia — **Trung bình; cao nếu gắn nạp/cược / CHỈ BẢN AN TOÀN**

**Vì sao rủi ro:** VIP/BXH không tự nó bất hợp pháp, nhưng thiết kế trong ảnh (“Top Đại Gia”, cấp VIP) dễ thúc đẩy chi tiêu cạnh tranh, FOMO và khoe nạp tiền. Rủi ro tăng nếu:

- hạng dựa trên tiền nạp, Xu cược/thắng, mua acc; trẻ vị thành niên chạy đua nạp;
- quyền lợi VIP là giảm giá, tỷ lệ random tốt hơn, ưu tiên rút/đổi thưởng mà không công bố điều kiện;
- BXH hiển thị tên, avatar, số tiền nạp/thắng, lịch sử chơi gây lộ dữ liệu và bị quấy rối/dụ lừa;
- số liệu BXH/online giả, người dùng “mồi”, giải thưởng không trao như hứa — rủi ro quảng cáo/người tiêu dùng;
- VIP hết hạn, tự gia hạn, điều khoản hoàn tiền không rõ.

**Prototype an toàn:** BXH theo điểm nhiệm vụ demo không mua được; ẩn số tiền; dùng biệt danh, cho opt-out/ẩn hồ sơ; không “Đại Gia”, không xếp hạng nạp/cược; VIP chỉ là nhãn giao diện, không bán, không quyền lợi kinh tế. Nếu bán VIP thật: công bố giá, thời hạn, quyền lợi, hoàn/hủy, giới hạn tuổi và tư vấn TMĐT/người tiêu dùng.

### 4.11. Thu thập dữ liệu, hồ sơ, referral graph, lịch sử Xu/chat — **Cao nếu thu thừa / CHỈ THU TỐI THIỂU**

**Dữ liệu có thể phát sinh:** tên, email/SĐT, ngày sinh, avatar, IP, thiết bị, cookie, lịch sử đăng nhập, chat, bạn bè/referral, nạp/Xu, phần thưởng, VIP/BXH, báo cáo vi phạm. Một số dữ liệu có thể là dữ liệu cá nhân; dữ liệu tài chính, vị trí, định danh, sinh trắc học (nếu thu) có mức nhạy cảm/điều kiện chặt hơn.

**Nguyên tắc cần áp dụng:** mục đích cụ thể; đồng ý rõ ràng khi cần; chỉ thu tối thiểu; thông báo riêng tư dễ hiểu; bảo mật, phân quyền, mã hóa khi truyền/lưu phù hợp; thời hạn lưu và xóa; quyền truy cập/sửa/xóa/rút đồng ý; xử lý sự cố lộ dữ liệu; không bán/chia sẻ dữ liệu cho quảng cáo khi chưa có căn cứ. Với trẻ em, Nghị định 13/2023 yêu cầu lợi ích tốt nhất của trẻ, đồng ý của trẻ từ đủ 7 tuổi và cha mẹ/người giám hộ, xác minh tuổi.

Điểm mâu thuẫn cần luật sư gỡ: nghĩa vụ lưu trữ để quản lý mạng xã hội/an ninh (nếu áp dụng) với nguyên tắc tối thiểu/xóa dữ liệu cá nhân. Không tự chọn thời hạn lưu “càng lâu càng tốt”.

**Prototype an toàn:** tài khoản demo cục bộ; không SĐT/CCCD/ngày sinh thật; không analytics quảng cáo; không lưu chat thật; nút xóa dữ liệu demo; chính sách riêng tư mẫu ghi rõ dữ liệu giả. Không thu credential game trong bất kỳ form nào.

### 4.12. Rewarded ads / xem quảng cáo nhận thưởng (nếu prototype bổ sung) — **Trung bình đến cao / CHỈ ĐÚNG CHÍNH SÁCH PROVIDER**

Ảnh tham chiếu không cho thấy rewarded ads, nhưng prototype “random reward” có thể cân nhắc. Rủi ro chính là chính sách nhà cung cấp và giá trị phần thưởng:

- Google chỉ cho rewarded inventory trong điều kiện nhất định: người dùng chủ động opt-in từng quảng cáo; mô tả đúng phần thưởng; trao thưởng như hứa; phần thưởng ngẫu nhiên phải công bố xác suất.
- Không đặt rewarded ads trong flow hứa tiền hoặc khuyến khích quy đổi thành tiền (thẻ quà tặng, giảm giá hàng thật, crypto…); không kêu gọi click, không “ủng hộ chúng tôi bằng cách xem quảng cáo”, không tạo invalid traffic.
- Nếu phần thưởng là Xu đổi acc/tiền/quà, rewarded ads không làm mô hình an toàn hơn; nó chỉ thêm rủi ro khóa tài khoản quảng cáo và gian lận lượt xem.
- Quảng cáo cho trẻ em, quảng cáo cờ bạc/tài chính/game có nạp tiền cần kiểm tra chính sách provider và pháp luật quảng cáo Việt Nam.

**Prototype an toàn:** Nếu chưa có provider duyệt, dùng quảng cáo giả nội bộ (mock) không gọi mạng quảng cáo thật. Khi tích hợp thật: đọc chính sách hiện hành của provider, dùng test ads khi phát triển, phần thưởng không quy đổi tiền, công bố xác suất, giới hạn lượt/ngày, chống bot/replay.

### 4.13. Thương hiệu, hình ảnh Liên Quân/Garena và gây nhầm lẫn — **Trung bình đến cao**

Dùng tên, logo, hình tướng/skin, giao diện giống kênh chính thức có thể gây hiểu nhầm là Garena/Liên Quân bảo trợ, đồng thời chạm quyền sở hữu trí tuệ/điều khoản sử dụng tài sản thương hiệu. Rủi ro tăng khi bán acc/Xu, xin credential hoặc quảng cáo “uy tín/chính hãng”.

**Prototype an toàn:** Tên riêng, không logo Garena/Liên Quân, không tuyên bố liên kết/bảo trợ; ghi rõ “prototype không liên kết với Garena/Liên Quân” nếu nhắc đến game để phân tích. Trước khi dùng tài sản thương hiệu thật để kinh doanh, cần kiểm tra giấy phép/brand guidelines.

## 5. Bảng quyết định

| Tính năng trong ảnh | Mức rủi ro nếu làm thật giống ảnh | Quyết định |
|---|---:|---|
| Tài Xỉu ăn x1.9 | Rất cao | **LOẠI BỎ** |
| Đổi mật khẩu nick OTP | Rất cao | **LOẠI BỎ** |
| Chợ Buôn Bán acc/vật phẩm | Rất cao | **LOẠI BỎ** |
| Random Nick giao acc thật | Rất cao | **LOẠI BỎ**; chỉ hộp demo không acc/không giá trị |
| Check Acc bằng credential/OTP/token | Rất cao | **LOẠI BỎ** |
| Check thông tin công khai qua API chính thức | Trung bình | **CẦN TƯ VẤN PHÁP LÝ** + kiểm tra quyền API; prototype dùng dữ liệu giả |
| Mua Xu bằng tiền thật | Cao | **CẦN TƯ VẤN PHÁP LÝ**; prototype chỉ Xu demo không quy đổi |
| Xu rút/đổi tiền, thẻ, acc, quà thật | Cao–rất cao | **CẦN TƯ VẤN PHÁP LÝ**; mặc định không làm |
| Mời bạn bè 10% tiền nạp/doanh thu | Cao | **CẦN TƯ VẤN PHÁP LÝ**; prototype điểm demo, không % tiền |
| Lì xì giờ vàng/Quà Cuối Tuần thưởng thật | Cao | **CẦN TƯ VẤN PHÁP LÝ** + thủ tục khuyến mại nếu áp dụng; prototype thưởng demo |
| Phòng chat công khai | Trung bình–cao | **CHỈ LÀM BẢN AN TOÀN** có moderation, chống link/scam, bảo vệ trẻ em |
| Online/typing | Thấp–trung bình | **CHỈ LÀM BẢN AN TOÀN**: số thật/mẫu ghi rõ, cho ẩn trạng thái |
| Hồ sơ & Cấp VIP | Trung bình; cao nếu bán/gắn nạp | **CHỈ LÀM BẢN AN TOÀN**: nhãn demo, không bán/không quyền lợi kinh tế |
| BXH Top tuần | Trung bình | **CHỈ LÀM BẢN AN TOÀN**: điểm nhiệm vụ, opt-out, không xếp hạng nạp/cược |
| Top Đại Gia | Trung bình–cao | **LOẠI BỎ** tên/cơ chế xếp hạng chi tiêu; thay bằng BXH đóng góp/nhiệm vụ |
| Thu thập hồ sơ/lịch sử/chat/referral | Cao nếu thu thừa/trẻ em | **CHỈ LÀM BẢN AN TOÀN**: tối thiểu, dữ liệu giả, xóa được |
| Rewarded ads nhận Xu/quà | Trung bình–cao | **CHỈ LÀM BẢN AN TOÀN** theo policy provider; thưởng không quy đổi, công bố xác suất |
| Dùng thương hiệu/hình ảnh Garena/Liên Quân | Trung bình–cao | **CẦN TƯ VẤN PHÁP LÝ**/kiểm tra giấy phép; prototype không dùng logo/tài sản thật |

## 6. Phạm vi prototype an toàn đề xuất

**Được làm:**

- Giao diện sảnh/chat demo với người dùng giả, online/typing mẫu ghi rõ là mẫu.
- Điểm/Xu demo cấp sẵn, không mua/rút/chuyển/đổi; nhiệm vụ điểm danh/quiz; mở hộp demo nhận huy hiệu không giá trị, công bố xác suất.
- Lì xì/quà demo theo lịch, thể lệ ngắn, không yêu cầu nạp, không thưởng thật.
- Referral demo bằng mã mời và điểm không giá trị; chống tự mời/spam.
- BXH nhiệm vụ, hồ sơ biệt danh, VIP nhãn giao diện; opt-out/ẩn hồ sơ.
- Chat demo có bộ lọc link/từ khóa, báo cáo/chặn/mute, slow mode; quy tắc cấm cược, mua bán acc, xin OTP/mật khẩu, chuyển khoản.
- Trang an toàn tài khoản: nhắc không chia sẻ mật khẩu/OTP, tự thao tác trên kênh chính thức.
- Mock rewarded ad nội bộ; nếu tích hợp provider thật, tuân thủ policy và test ads.

**Không làm:**

- Tài Xỉu/cược, hệ số thắng, quỹ cược, lịch sử thắng thua.
- Mua/rút/đổi Xu, QR/thẻ cào/cổng thanh toán, số dư tiền thật.
- Random/giao acc, chợ acc, escrow, trung gian credential.
- Form mật khẩu/OTP/token/cookie; check acc bằng đăng nhập; bot/bên thứ ba nhận credential.
- Thưởng tiền/thẻ/acc/quà thật; hứa thu nhập referral; BXH nạp tiền/Top Đại Gia.
- Thu SĐT/CCCD/ngày sinh/danh bạ/vị trí thật; DM không kiểm soát với trẻ vị thành niên.
- Logo/tài sản Garena/Liên Quân hoặc tuyên bố liên kết chính thức.

## 7. Câu hỏi/bằng chứng phải có trước khi vượt prototype

1. Chủ thể vận hành là cá nhân, hộ kinh doanh hay doanh nghiệp? Đăng ký kinh doanh, thuế, thông báo/đăng ký TMĐT thuộc diện nào?
2. Sản phẩm phân loại là game điện tử trên mạng, website bán hàng, sàn TMĐT, mạng xã hội, khuyến mại hay dịch vụ số khác? Cần giấy phép/thông báo nào?
3. Xu mua bằng gì, tiêu ở đâu, có chuyển/rút/đổi/hết hạn/hoàn không? Ai giữ tiền và xử lý tranh chấp?
4. Phần thưởng có giá trị kinh tế không? Thể lệ, xác suất, ngân sách, thủ tục khuyến mại đã làm chưa?
5. Người dùng tối thiểu bao nhiêu tuổi? Xác minh tuổi/đồng ý phụ huynh/nạp tiền cho trẻ em xử lý thế nào?
6. Chat là kênh chung hay có DM/hồ sơ/kết bạn/đăng bài? Moderation, lưu log, gỡ nội dung, xác thực tài khoản ra sao?
7. Dữ liệu nào thu, vì sao, lưu bao lâu, ai truy cập, chia sẻ với provider nào, xóa thế nào, ứng phó lộ dữ liệu ra sao?
8. Có dùng API/tài sản thương hiệu Garena/Liên Quân không? Quyền sử dụng bằng văn bản ở đâu?
9. Rewarded ads provider nào, policy phiên bản nào, phần thưởng có quy đổi tiền không, chống invalid traffic thế nào?
10. Điều khoản người dùng, chính sách riêng tư, hoàn tiền, khiếu nại, chống gian lận đã được luật sư rà soát trên flow thật chưa?

**Chốt:** Prototype có thể học bố cục sảnh chat, sự kiện, BXH và cảm giác cộng đồng; không nên sao chép lõi kinh tế của ảnh tham chiếu (cược Xu + mua Xu + random/chợ/check acc + OTP). Lõi đó là nơi rủi ro pháp lý, điều khoản Garena, credential và lừa đảo tập trung.
