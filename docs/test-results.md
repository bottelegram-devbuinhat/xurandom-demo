# Kết quả test tự động — Random Reward Prototype (demo)

- Thời điểm chạy: 2026-12-23T12:40:27.868Z
- Môi trường: Node v24.22.1, SQLite tích hợp (node:sqlite), DB tạm, server HTTP thật trên cổng ngẫu nhiên
- Tổng: 87 Passed / 0 Failed / 3 Not Run (trên 90 mục)

| # | Test | Trạng thái | Chi tiết |
|---|---|---|---|
| 1 | Đăng ký tài khoản demo nhận Xu chào mừng | Passed |  |
| 2 | Cookie session HttpOnly + SameSite=Lax, có CSRF cookie | Passed |  |
| 3 | Đăng ký trùng tên bị chặn | Passed |  |
| 4 | Đăng nhập sai mật khẩu bị chặn | Passed |  |
| 5 | Đăng nhập đúng mật khẩu | Passed |  |
| 6 | Mật khẩu lưu băm scrypt, không plaintext | Passed |  |
| 7 | CSRF: mutation thiếu token bị chặn 403 | Passed |  |
| 8 | Điểm danh lần đầu cộng Xu | Passed |  |
| 9 | Điểm danh trùng trong ngày bị chặn | Passed |  |
| 10 | Streak điểm danh 2 ngày liên tiếp | Passed | streak=2 |
| 11 | Tạo task session mock có expiry + minSeconds | Passed |  |
| 12 | Callback sai chữ ký HMAC bị chặn | Passed |  |
| 13 | Callback timestamp cũ (replay) bị chặn | Passed |  |
| 14 | Callback hoàn thành quá nhanh bị chặn TOO_FAST | Passed |  |
| 15 | Callback đúng HMAC+timestamp cộng Xu | Passed | balance=135 |
| 16 | Callback trùng providerEventId không cộng lần hai | Passed |  |
| 17 | Callback sự kiện mới cho phiên đã completed vẫn không cộng trùng | Passed |  |
| 18 | Số dư không đổi sau callback trùng | Passed |  |
| 19 | Ledger append-only: UPDATE bị trigger chặn | Passed |  |
| 20 | Ledger double-entry-lite có from/to account + amount dương | Passed |  |
| 21 | users.version tăng theo mỗi biến động Xu | Passed | version=3 |
| 22 | Tổng ledger khớp số dư ví | Passed |  |
| 23 | Adblock/no-callback: đóng phiên, không cộng Xu, có hướng dẫn hợp lệ | Passed |  |
| 24 | Task session hết hạn: không cộng Xu | Passed |  |
| 25 | Session đăng nhập hết hạn bị coi như chưa đăng nhập | Passed |  |
| 26 | Mở gói random nhận mã demo, trừ Xu đúng giá | Passed |  |
| 27 | Double-spend: cùng Idempotency-Key trả cùng đơn, không trừ lần hai | Passed |  |
| 28 | Không đủ Xu bị chặn 402 | Passed |  |
| 29 | Weighted random chọn theo trọng số | Passed |  |
| 30 | Đăng nhập admin demo seed | Passed |  |
| 31 | Race mã cuối: mở đồng thời không bán trùng, đúng tồn kho | Passed | won=3 |
| 32 | Hết kho trả OUT_OF_STOCK | Passed |  |
| 33 | User thường bị chặn khỏi admin overview | Passed |  |
| 34 | Moderator xem được overview | Passed |  |
| 35 | Moderator thiếu quyền sửa cấu hình bị chặn 403 | Passed |  |
| 36 | Admin sửa giá gói demo | Passed |  |
| 37 | Admin không được đặt mật khẩu user | Passed |  |
| 38 | Admin thường không đổi được vai trò (cần superadmin) | Passed |  |
| 39 | Admin nạp mã demo có trọng số | Passed |  |
| 40 | Admin KPI + reconciliation + audit từ dữ liệu prototype | Passed |  |
| 41 | Export ledger CSV không chứa secret/hash mật khẩu | Passed |  |
| 42 | Kill switch tắt mở gói -> 503 | Passed |  |
| 43 | Referral khác IP: người giới thiệu nhận thưởng sau điểm danh đầu | Passed |  |
| 44 | Referral trùng IP (tự mời) không cộng thưởng | Passed |  |
| 45 | Giới hạn nhiệm vụ/ngày bị chặn | Passed |  |
| 46 | Hoàn thành quá nhanh 3 lần -> tài khoản bị hold | Passed |  |
| 47 | Tài khoản held không mở được gói | Passed |  |
| 48 | Moderator duyệt anomaly mở hold | Passed |  |
| 49 | Cập nhật hồ sơ demo | Passed |  |
| 50 | Thông báo demo được tạo (thưởng/mở gói) | Passed |  |
| 51 | Gửi phiếu hỗ trợ/khiếu nại demo | Passed |  |
| 52 | Lịch sử có phân trang limit/offset | Passed |  |
| 53 | Xác minh email qua hộp thư mock | Passed |  |
| 54 | Quên mật khẩu: phản hồi chung chung, không lộ tồn tại, không chứa token | Passed |  |
| 55 | Token reset chỉ nằm trong hộp thư mock, DB chỉ lưu hash | Passed |  |
| 56 | Reset bằng token sai bị chặn | Passed |  |
| 57 | Reset mật khẩu thành công | Passed |  |
| 58 | Session cũ bị thu hồi sau reset | Passed |  |
| 59 | Token reset dùng lại lần hai bị chặn | Passed |  |
| 60 | Đăng nhập bằng mật khẩu mới sau reset | Passed |  |
| 61 | Token reset hết hạn bị chặn | Passed |  |
| 62 | Rate limit quên mật khẩu theo account+IP | Passed |  |
| 63 | Admin gửi link reset qua hộp thư mock, không lộ mật khẩu | Passed |  |
| 64 | Đổi mật khẩu sai mật khẩu hiện tại bị chặn | Passed |  |
| 65 | Đổi mật khẩu + đăng xuất thiết bị khác | Passed |  |
| 66 | Provider retry/backoff thành công sau lỗi tạm thời | Passed |  |
| 67 | Provider timeout bị cắt đúng hạn | Passed |  |
| 68 | Circuit breaker mở sau ngưỡng lỗi provider | Passed |  |
| 69 | SSRF guard chặn localhost/IP nội bộ/http | Passed |  |
| 70 | Minh bạch ghi rõ demo, không lộ mã thưởng công khai | Passed |  |
| 71 | Landing tiếng Việt có hero/FAQ/demo rõ ràng | Passed |  |
| 72 | Asset tĩnh có cache + ETag | Passed |  |
| 73 | Hình minh họa SVG tự tạo, ghi rõ demo | Passed |  |
| 74 | Rate limit token bucket cho đăng nhập | Passed |  |
| 75 | Chat demo gửi tin hợp lệ | Passed |  |
| 76 | Chat lọc link chống spam | Passed |  |
| 77 | Chat lọc từ cấm mua bán tài khoản | Passed |  |
| 78 | Chat rate limit chống spam 5 tin/phút | Passed |  |
| 79 | Báo cáo tin nhắn chat demo | Passed |  |
| 80 | Chặn người dùng ẩn tin của họ trong chat | Passed |  |
| 81 | Moderator ẩn tin chat + ghi audit | Passed |  |
| 82 | Referral 10% mô phỏng ghi held, chưa cộng ngay | Passed | amount=1 status=held |
| 83 | Admin mở hold hoa hồng giới thiệu demo | Passed |  |
| 84 | Referral tự mời trùng IP không sinh hoa hồng 10% | Passed |  |
| 85 | BXH tuần từ ledger demo thật, có cấp thành viên | Passed |  |
| 86 | Sự kiện/lì xì demo cố định nhận 1 lần, không đặt cược | Passed |  |
| 87 | Cấp thành viên demo theo tổng Xu đã kiếm | Passed |  |
| 88 | Screenshot desktop/mobile kiểm overlap/cắt chữ | Not Run | Subagent không có live browser; cần parent/Anh mở local kiểm tra trực quan. |
| 89 | Lighthouse / đo hiệu năng thật | Not Run | Chưa chạy công cụ đo; không bịa điểm số. Chỉ ghi kích thước asset thật trong README. |
| 90 | Provider thật (shortlink/ads/CAPTCHA/email) | Not Run | Prototype chỉ dùng mock/outbox local; chưa có key/hợp đồng provider thật. |

Chạy lại: `npm test` (hoặc `node tests/run.js`) trong thư mục prototype.
Mục Not Run là giới hạn thật của môi trường test, không tính là đạt.
