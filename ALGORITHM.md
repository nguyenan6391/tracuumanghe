# Thuật Toán Đánh Mã Tự Động (Auto-Coding Algorithm)

Tài liệu này tóm tắt chiến lược và các bước xử lý kỹ thuật được sử dụng trong module **Đánh mã tự động** của hệ thống Tra Cứu Mã Ngành Nghề.

---

## 🚀 1. Luồng xử lý tổng quan
Hệ thống sử dụng phương pháp **Hybrid Scoring** (Kết hợp nhiều nguồn điểm) dựa trên dữ liệu lịch sử và danh mục chuẩn, kết hợp với các luật logic nghiệp vụ (Context-Aware Boosting).

---

## 🛠 2. Các thành phần chính

### 2.1. Chuẩn hóa văn bản (Normalization)
- **Chuyển đổi:** Toàn bộ chữ hoa thành chữ thường, loại bỏ dấu tiếng Việt để tăng khả năng khớp.
- **Xử lý từ viết tắt:** Sử dụng bộ từ điển `tu_viet_tat.js` để bung các từ như "cccd" -> "căn cước công dân", "ubnd" -> "ủy ban nhân dân".
- **Tokenization:** Tách câu thành các cụm từ (unigrams, bigrams, trigrams). Cụm từ dài hơn sẽ có trọng số cao hơn vì tính đặc thù cao.

### 2.2. Cơ chế chỉ mục (Inverted Index)
Hệ thống xây dựng bộ chỉ mục từ dữ liệu lịch sử:
- **Index Nghề:** Gắn các từ khóa từ P39, P40 vào mã nghề tương ứng.
- **Index Ngành:** Gắn từ khóa từ P42 và các từ khóa ngữ nghĩa từ P41 (như "trường", "bệnh viện") vào mã ngành.
- **Nén Logarit (Logarithmic Scaling):** Sử dụng `1 + log2(count)` để xử lý mất cân bằng dữ liệu, ngăn việc một mã có quá nhiều mẫu lấn át các mã khác.

---

## 🧠 3. Thuật toán chấm điểm Hybrid (Weighted Scoring)

Điểm cuối cùng của một mã được tổng hợp từ 3 nguồn:

1.  **Inverted Index Lookup (Trọng số 60%):** Tra cứu từ khóa nhanh. Đây là nguồn điểm chính dựa trên tần suất xuất hiện trong lịch sử.
2.  **Fuzzy History Search (Trọng số 30%):** Sử dụng hệ số **Bigram Dice Coefficient** để so sánh độ tương đồng giữa toàn bộ chuỗi mô tả mới và mô tả trong quá khứ.
3.  **Standard Catalog Fuzzy (Trọng số 10%):** So khớp trực tiếp với danh mục chuẩn GSO/VSIC để đảm bảo không bỏ sót các mã ít xuất hiện trong lịch sử.

---

## ⚡ 4. Tăng cường ngữ cảnh (Context Boosting)

Đây là phần "thông minh" của thuật toán giúp mô phỏng tư duy của quản lý viên:

- **Học vấn (P16):** Nếu trình độ là "Tiến sĩ/Thạc sĩ", hệ thống sẽ nhân hệ số ưu tiên (boost) cho các mã nghề thuộc nhóm 1, 2, 3 (Lãnh đạo, Chuyên môn kỹ thuật bậc cao).
- **Loại hình cơ sở (P43):**
    - "NLTS" (Nông lâm thủy sản) -> Ưu tiên các mã ngành từ 01-03.
    - "SNCL" (Sự nghiệp công lập) -> Ưu tiên nhóm Giáo dục, Y tế, Quản lý nhà nước.
- **Tên cơ sở (P41):** Trích lọc các từ khóa ngành nghề (Keywords signals) để loại bỏ nhiễu từ tên riêng. Ví dụ: "Công ty TNHH **May mặc** ABC" -> Lấy từ khóa "May mặc" để định hướng VSIC.

---

## 🤖 5. Cơ chế Tự học (Self-Learning)

- **Trọng số ưu tiên (Custom Training):** Các mẫu dữ liệu được người dùng sửa lại (Correction) sẽ được lưu vào `custom_data.js`.
- Khi nạp dữ liệu, các mẫu "sửa sai" này được hệ thống gán **trọng số gấp 10 lần** so với dữ liệu lịch sử thông thường, giúp máy "nhớ" ngay lập tức các lỗi vừa được khắc phục.

---

## 📊 6. Đánh giá độ tin cậy (Confidence Score)

- **Cao (>75%):** Hệ thống tin tưởng và tự động gán mã.
- **Trung bình (50-75%):** Hiển thị cảnh báo màu vàng, cần kiểm tra lại.
- **Thấp (<50%):** Tô đỏ, bắt buộc kiểm tra thủ công.

---
*Tài liệu được biên soạn cho hệ thống Tra cứu Mã ngành nghề - 2026.*
