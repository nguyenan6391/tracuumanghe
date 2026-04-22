# Kế hoạch triển khai: Chuyển đổi sang Hệ thống Trực tuyến (Online Multi-tenant)

Đây là bản kế hoạch chi tiết để chuyển đổi từ công cụ cục bộ sang hệ thống web máy chủ Node.js + MongoDB.

## 1. Cấu hình Máy chủ (Server) dự kiến
- **Phần cứng:** Core i5-4590, 20GB RAM (Windows 10).
- **Phần mềm:** Node.js, MongoDB (Sẽ cài đặt bằng `winget`).

## 2. Các giai đoạn thực hiện

### Giai đoạn 1: Thiết lập hạ tầng (Cài đặt Node.js & MongoDB)
- Cài đặt môi trường máy chủ.
- Di chuyển logic đánh mã từ `auto.js` (Frontend) sang `server.js` (Backend Node.js).
- Import dữ liệu hiện có (`custom_data.js`, `tu_viet_tat.js`) vào MongoDB.

### Giai đoạn 2: Quản lý 34 Tỉnh/Thành (Multi-tenant)
- Thiết lập hệ thống người dùng theo 34 mã tỉnh/thành phố.
- Tùy biến Engine đánh mã: Ưu tiên nạp dữ liệu lịch sử của riêng tỉnh đó.
- Quyền Admin: Có chế độ "Global" để nạp dữ liệu toàn quốc.

### Giai đoạn 3: Hoàn thiện tính năng Online
- Hệ thống Đăng nhập / Bảo mật.
- Giao diện Dashboard quản trị tổng thể.

## 3. Các bước di chuyển sang máy mới
1. Copy thư mục `TraCuuMaNghe` này sang máy Server.
2. Cài đặt Antigravity trên server.
3. Liên hệ với AI (Antigravity) để bắt đầu thực thi Giai đoạn 1.
