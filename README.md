# 🚀 Quick Login Switcher - Tài liệu Tiện ích & Hướng dẫn sử dụng

**Quick Login Switcher** là một tiện ích mở rộng (Chrome Extension - Manifest V3) được phát triển nhằm tối ưu hóa năng suất làm việc cho Developer, Tester và Quản trị viên hệ thống. Tiện ích hỗ trợ quản lý tài khoản, chuyển đổi đăng nhập tức thì, xóa cache chuyên sâu, bảo mật mã hóa và tự động chèn mẫu bình luận (Add comment template) qua Context Menu.

---

## 📌 Bảng tổng hợp các tiện ích chính

| Nhóm tính năng | Chi tiết tiện ích | Cơ chế kỹ thuật |
| :--- | :--- | :--- |
| **1. Quản lý & Chuyển đổi tài khoản** | • Chuyển nhanh giữa nhiều tài khoản/môi trường<br>• Tự động điền form và submit<br>• Hiển thị thông tin User đang đăng nhập | `chrome.storage.local`, DOM Query, Native Value Setter (hỗ trợ React/Vue) |
| **2. Tự động Đăng xuất & Đăng nhập lại (Re-login)** | • 1-click để thoát tài khoản cũ và tự login vào tài khoản mới chọn<br>• Tự gọi hàm API Logout hệ thống | `$.invoke('Logout')`, Flag Auto-login có timeout bảo mật 2 phút trong `content.js` |
| **3. Bảo mật mật khẩu (AES Encryption)** | • Mã hóa toàn bộ mật khẩu trước khi lưu vào Storage<br>• Chống đọc trộm password qua F12 DevTools | Thư viện `CryptoJS` (chuẩn AES 256-bit) |
| **4. Xóa bộ đệm ngầm (Clear Cache)** | • Xóa cache client & server, tự reload trang<br>• Hỗ trợ nút bấm trên popup & **Phím tắt `Alt + R`** | `background.js` Service Worker + `chrome.commands` + API `ClearCacheServer` |
| **5. Chèn mẫu bình luận (Add Comment)** | • Click chuột phải chọn chèn template: Danh mục, Chứng từ, Report<br>• Dialog nhập liệu động (Dynamic Placeholders)<br>• Tương thích hoàn hảo React/Angular/Vue | Context Menu phân cấp, **Shadow DOM (cách ly CSS 100%)**, `document.execCommand('insertText')` |
| **6. Sao lưu & Đồng bộ cấu hình** | • Xuất danh sách tài khoản ra `config.json`<br>• Khôi phục cấu hình từ file gốc | Blob API, JSON Schema |

---

## 🔍 Chi tiết từng tính năng

### 1. Đăng nhập nhanh & Quản lý tài khoản (Quick Login)
- **Tự động nhận diện trường nhập:** Thuật toán thông minh quét tìm các ô Username, Email, Tài khoản, Mật khẩu và Nút Đăng nhập trên nhiều nền tảng web khác nhau.
- **Tương thích Single Page App (SPA):** Sử dụng Native Property Descriptor Setter để kích hoạt trực tiếp các sự kiện `input` và `change`, đảm bảo các framework như **React, Angular, Vue** nhận diện dữ liệu mà không bị mất giá trị khi submit.
- **Nhận diện phiên làm việc:** Đọc tự động `window.$.userinfo` trên trang để hiển thị thông tin người dùng đang online (User ID, Tên, Biệt danh) ngay trên đầu Popup.

### 2. Chu trình Re-login (Đăng xuất & Tự động đăng nhập lại)
- Khi ấn nút **Re-login**:
  1. Extension lưu tài khoản đích vào hàng đợi tự động (kèm timestamp).
  2. Kích hoạt API Logout gốc của hệ thống (`$.invoke('Logout')`) kết hợp xóa client cache và user info.
  3. Khi trang chuyển hướng về màn hình Login, `content.js` tự động phát hiện form, điền tài khoản mới và bấm đăng nhập ngay lập tức.
  4. Cơ chế tự hủy cờ sau 2 phút nhằm đảm bảo tính an toàn.

### 3. Bảo mật dữ liệu với mã hóa AES (CryptoJS)
- Toàn bộ mật khẩu lưu trong `chrome.storage.local` đều được mã hóa tự động trước khi ghi vào đĩa.
- Nếu có ai đó mở DevTools kiểm tra Local Storage của extension hoặc trích xuất file profile trình duyệt, mật khẩu chỉ hiển thị dưới dạng chuỗi hash salt `U2Fsd...`.
- Mật khẩu chỉ được giải mã tức thời trong bộ nhớ RAM khi thực hiện thao tác đăng nhập hoặc khi người dùng mở form chỉnh sửa.

### 4. Xóa Cache ngầm & Phím tắt nhanh (Clear Cache)
- Xóa sạch dữ liệu tạm trên client (`$.clearClientCache()`), xóa session config (`$.sessionVal0("$USERCONFIGDATA", null)`) và phát lệnh gọi `$.invoke('ClearCacheServer')` tới máy chủ ERP.
- **Phím tắt toàn cục:** Bấm **`Alt + R`** trên bàn phím tại bất kỳ tab nào để thực hiện xóa cache và tải lại trang ngay lập tức mà không cần mở giao diện Popup.

### 5. Chèn mẫu bình luận thông minh (Add Comment Context Menu)
Hỗ trợ tạo ghi chú công việc, mô tả tác vụ và kiểm soát script hệ thống nhanh chóng:
- **Thao tác:** Click chuột phải vào ô nhập liệu (`<textarea>`, `<input>` hoặc editor `contenteditable`) ➔ Di chuột vào menu **Add comment** ➔ Chọn 1 trong 3 danh mục:
  1. **Danh mục** (`tpl_danh_muc`): Chèn kịch bản sysmenu, bảng dữ liệu và các file cấu hình Filter/Dir/Grid/Lookup.
  2. **Chứng từ** (`tpl_chung_tu`): Chèn kịch bản dmct, dmngv, dmgd, voucherpostinginfo,...
  3. **Report** (`tpl_report`): Chèn kịch bản báo cáo, mẫu báo cáo, pivot và stored procedure.
- **Modal nhập liệu động (Dynamic Placeholders):**
  - Tự động bóc tách các biến `[$tên_biến]` (ví dụ: `[$menu_id]`, `[$controller]`, `[$table]`, `[$voucherCode]`, `[$stored procedure]`) thành các ô input tương ứng.
  - Sử dụng **Shadow DOM** giúp giao diện popup không bao giờ bị méo mó hay xung đột màu sắc/font chữ bởi CSS của website bên ngoài.
  - Hỗ trợ thao tác phím: Tự động focus ô đầu tiên, nhấn **Enter** để chèn ngay, nhấn **Esc** để hủy.
- **Text Injection đa tầng:**
  - Tầng 1: `document.execCommand('insertText')` để giữ lịch sử Undo/Redo (`Ctrl + Z`).
  - Tầng 2: Fallback cho Textarea/Input thông qua prototype setter và event dispatching.
  - Tầng 3: Fallback cho các trình soạn thảo phong phú (`contenteditable`) bằng Selection & Range API.

---

## 📂 Cấu trúc thư mục mã nguồn

```text
QuickLoginExtension/
├── manifest.json         # Cấu hình quyền, background worker, context menus, content scripts
├── background.js         # Service Worker: lắng nghe phím tắt Alt+R, khởi tạo Context Menu phân cấp
├── content.js            # Content script: theo dõi DOM, auto-login, modal Shadow DOM & chèn template
├── popup.html            # Giao diện Popup điều khiển chính
├── popup.js              # Logic giao diện: quản lý tài khoản, mã hóa/giải mã AES, gửi message
├── config.json           # Danh sách cấu hình tài khoản mẫu ban đầu
├── crypto-js.min.js      # Thư viện mã hóa AES
├── icon.png              # Biểu tượng của Extension
└── README.md             # Tài liệu tiện ích và hướng dẫn sử dụng
```

---

## 🛠️ Hướng dẫn cài đặt & Cập nhật

1. Mở trình duyệt Google Chrome hoặc Microsoft Edge.
2. Truy cập đường dẫn: `chrome://extensions/`
3. Bật chế độ dành cho nhà phát triển (**Developer mode**) ở góc trên bên phải.
4. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục:  
   `G:\My Drive\Tools_Source\QuickLoginExtension`
5. Khi có bất kỳ thay đổi nào trong mã nguồn:
   - Nhấn nút **Reload 🔄** tại thẻ của Extension trong `chrome://extensions/`.
   - F5 lại trang web đang làm việc để tải lại Content Script mới.
