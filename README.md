# 🎡 Lucky Draw Dashboard – Vòng quay may mắn

Ứng dụng web **quay thưởng cho sự kiện** (tất niên, year-end party, hội nghị khách hàng, khai trương, livestream…): nhập danh sách người tham dự, tạo giải thưởng, quay trên màn hình lớn, công bố người trúng kèm hình giải, gửi email thông báo và đồng bộ kết quả lên Google Sheet. Kèm **chế độ Party** để chơi nhanh trên điện thoại trong các buổi tiệc.

Chạy trên **Cloudflare Workers** (gói Free là đủ). Dữ liệu lưu trên máy chủ nên **nhiều máy dùng cùng lúc**: admin chỉnh trên laptop, máy chiếu tự cập nhật. Mỗi người / mỗi sự kiện có thể có **vòng quay riêng** theo link, hoặc quản lý nhiều vòng quay bằng **tài khoản**.

---

## Mục lục

1. [Tính năng](#1-tính-năng)
2. [Các trang](#2-các-trang)
3. [Đưa lên Cloudflare (khuyên dùng)](#3-đưa-lên-cloudflare-khuyên-dùng)
4. [Mật khẩu & biến môi trường](#4-mật-khẩu--biến-môi-trường)
5. [Vòng quay riêng & tài khoản](#5-vòng-quay-riêng--tài-khoản)
6. [Chạy trên máy / máy chủ riêng](#6-chạy-trên-máy--máy-chủ-riêng)
7. [Hướng dẫn sử dụng trong sự kiện](#7-hướng-dẫn-sử-dụng-trong-sự-kiện)
8. [Danh sách người tham dự (Excel / CSV)](#8-danh-sách-người-tham-dự-excel--csv)
9. [Giải thưởng](#9-giải-thưởng)
10. [Người trúng & email](#10-người-trúng--email)
11. [Kết nối Google: gửi email & Google Sheet](#11-kết-nối-google-gửi-email--google-sheet)
12. [Giao diện & chủ đề có sẵn](#12-giao-diện--chủ-đề-có-sẵn)
13. [Thương hiệu (favicon, logo, ảnh chia sẻ)](#13-thương-hiệu-favicon-logo-ảnh-chia-sẻ)
14. [Chế độ Party](#14-chế-độ-party)
15. [Dữ liệu, sao lưu & khôi phục](#15-dữ-liệu-sao-lưu--khôi-phục)
16. [Đăng nhập bằng Google (tuỳ chọn)](#16-đăng-nhập-bằng-google-tuỳ-chọn)
17. [Checklist trước ngày sự kiện](#17-checklist-trước-ngày-sự-kiện)
18. [Xử lý sự cố](#18-xử-lý-sự-cố)
19. [Cấu trúc thư mục & API](#19-cấu-trúc-thư-mục--api)
20. [Ủng hộ tác giả](#20-ủng-hộ-tác-giả)

---

## 1. Tính năng

- **Vòng quay** vẽ theo số người tham dự, chuyển động mượt bằng GSAP, âm thanh, sao, pháo giấy, chữ chúc mừng động.
- **Công bằng**: người trúng do **máy chủ chọn ngẫu nhiên** (mọi người có xác suất như nhau), người đã trúng tự bị loại ở lượt sau.
- **Nhiều giải, có số lượng** (Giải Ba ×5, Giải Nhì ×3…). Mỗi giải là **hiện vật** (tên + hình) hoặc **mã giảm giá** (mã riêng cho từng người theo tiền tố, hoặc 1 mã chung). Hình + tên giải hiện ngay khi công bố.
- **Bảng danh sách công khai** để chiếu / gửi link: tự cập nhật, không lộ email và mã giảm giá; người trúng chỉ hiện **sau khi** vòng quay dừng.
- **Email** qua Gmail của bạn: thông báo trúng thưởng, thư huỷ & xin lỗi; mẫu email chỉnh được, xem trước, gửi thử; tuỳ chọn tự gửi khi xác nhận người trúng.
- **Import Excel (.xlsx) / CSV** có cột email, file mẫu tải ngay trong Dashboard. **Đồng bộ Google Sheet**, xuất CSV người trúng.
- **Giao diện**: 5 **chủ đề có sẵn** (Tết, Tất niên, Khai trương, Gala, Giáng sinh) đổi bằng 1 cú bấm, hoặc tự tải ảnh nền / tiêu đề / nút mũi tên / vành và chỉnh 6 màu.
- **Thương hiệu**: tên website, mô tả, favicon, logo, ảnh chia sẻ khi gửi link qua Zalo / Facebook.
- **Chế độ Party** (`/party/`): gõ tên là có vòng quay pastel, tuỳ chỉnh thời gian / tốc độ xoay / chữ nút / tốc độ chớp tên trúng, âm thanh & hình nền do admin cài sẵn, **lưu lên mây bằng mã 6 ký tự**.
- **Vòng quay riêng theo link** (`/v/<mã>/`) với mật khẩu riêng, **tài khoản** (email + mật khẩu, Google tuỳ chọn) để quản lý nhiều vòng quay trên mọi thiết bị.
- **Sao lưu & khôi phục**: xuất toàn bộ cấu hình (kèm ảnh, âm thanh, tuỳ chọn kèm danh sách) ra 1 file, nhập lại ở vòng quay khác.
- Giao diện **Material Design 3**, dùng tốt trên máy tính, máy tính bảng và điện thoại.

## 2. Các trang

**Vòng quay chính** (đường dẫn gốc):

| Đường dẫn | Ai dùng | Nội dung |
|---|---|---|
| `/login` | Admin | Đăng nhập (xong tự vào Dashboard). Có nút *Đăng nhập bằng tài khoản* |
| `/` | Admin | **Vòng quay** – chiếu lên màn hình chính. Góc trái chọn giải đang quay, góc phải xem danh sách trúng thưởng |
| `/dashboard` | Admin | Quản trị: người tham dự & trúng thưởng, giải thưởng, email & Google Sheet, giao diện, Party, thương hiệu, dữ liệu, ủng hộ |
| `/bang-danh-sach/` | **Mọi người** | Người tham dự + người trúng theo từng giải. Chiếu màn hình phụ hoặc gửi link cho khách |
| `/party/` | **Mọi người** | Vòng quay Party chơi nhanh trên điện thoại |

**Trang chung:**

| Đường dẫn | Nội dung |
|---|---|
| `/tao-vong-quay/` | Tạo vòng quay riêng: nhập tên sự kiện + mật khẩu → nhận link `/v/<mã>/` |
| `/tai-khoan/` | Đăng ký / đăng nhập tài khoản, quên mật khẩu, danh sách vòng quay của tôi |

**Vòng quay riêng:** `/v/<mã>/`, `/v/<mã>/dashboard`, `/v/<mã>/login`, `/v/<mã>/bang-danh-sach/`, `/v/<mã>/party/` – giống hệt các trang trên nhưng **dữ liệu tách biệt hoàn toàn**.

---

## 3. Đưa lên Cloudflare (khuyên dùng)

Cần: tài khoản [GitHub](https://github.com) và [Cloudflare](https://dash.cloudflare.com/sign-up). Không cần tạo database – dữ liệu lưu trong Durable Object (SQLite) được tạo tự động.

1. **Fork** repo này về GitHub của bạn.
2. Cloudflare → **Workers & Pages** → **Create** → **Import a repository** → kết nối GitHub, chọn repo vừa fork.
3. Điền:

   | Ô | Giá trị |
   |---|---|
   | Project name | `lucky-draw-dashboard` (phải trùng `"name"` trong `wrangler.jsonc`) |
   | Build command | *để trống* |
   | Deploy command | `npx wrangler deploy` |

4. Bấm **Deploy**. Sau 1–2 phút web chạy tại `https://lucky-draw-dashboard.<tài-khoản>.workers.dev`.
5. Mở `/login`, đăng nhập bằng mật khẩu mặc định **`12345678`**, rồi [đổi mật khẩu](#4-mật-khẩu--biến-môi-trường).

**Tự cập nhật:** mỗi lần push lên nhánh `main`, Cloudflare tự build và deploy lại (xem ở tab *Deployments* của Worker). Dữ liệu không bị mất khi deploy.

**Tên miền riêng** (không bắt buộc): Worker → *Settings → Domains & Routes → Add → Custom domain*.

## 4. Mật khẩu & biến môi trường

Đặt tại Worker → **Settings → Variables and Secrets → Add** (Type: **Secret**) → **Deploy**. Khi chạy trên máy: ghi vào file `.dev.vars` (mỗi dòng `TÊN=giá-trị`, xem `.dev.vars.example`).

| Biến | Bắt buộc | Tác dụng |
|---|---|---|
| `ADMIN_PASSWORD` | Nên đặt | Mật khẩu **vòng quay chính**. Chưa đặt thì dùng `12345678` (trang đăng nhập có ghi). Đổi mật khẩu → mọi phiên đăng nhập cũ của vòng quay chính bị đăng xuất |
| `SESSION_SECRET` | Không | Khoá ký phiên đăng nhập tài khoản / vòng quay riêng. Không đặt thì máy chủ tự sinh và tự lưu |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Không | Bật nút **Tiếp tục với Google** ở trang tài khoản ([mục 16](#16-đăng-nhập-bằng-google-tuỳ-chọn)) |
| `MAIL_SCRIPT_URL`, `MAIL_SCRIPT_SECRET` | Không | Apps Script riêng để gửi email **quên mật khẩu tài khoản**. Không đặt thì dùng Apps Script đã kết nối ở **vòng quay chính** |

- Mật khẩu **vòng quay riêng** do người tạo đặt, đổi trong Dashboard của vòng quay đó (tab **Dữ liệu → Vòng quay này**).
- Sai mật khẩu 10 lần liên tiếp → khoá đăng nhập từ IP đó 10 phút (áp dụng cho cả tài khoản).

> ⚠️ Admin có thể quay thưởng, xoá dữ liệu và gửi email từ Gmail đã kết nối. Trước sự kiện thật nên đặt mật khẩu riêng.

## 5. Vòng quay riêng & tài khoản

Vòng quay chính (đường dẫn gốc) dùng chung 1 bộ dữ liệu. Khi nhiều người / nhiều sự kiện cùng dùng trang, mỗi người nên có **vòng quay riêng**: người chơi, giải, người trúng, giao diện, thương hiệu, email, Party… đều tách biệt.

### Cách 1 – Vòng quay riêng bằng link + mật khẩu (không cần email)

1. Mở `/tao-vong-quay/` (hoặc nút *Tạo vòng quay mới* ở trang đăng nhập / Dashboard → Dữ liệu).
2. Nhập **tên sự kiện** và **mật khẩu quản trị** (≥ 6 ký tự) → **Tạo vòng quay**.
3. Nhận link dạng `https://<tên-miền>/v/abcd1234/` → **lưu lại link và mật khẩu**. Máy nào mở link rồi nhập mật khẩu là vào quản trị được.

Trình duyệt đã tạo vòng quay sẽ nhớ link ở mục *Vòng quay đã tạo trên máy này* (trang `/tao-vong-quay/`), nhưng đổi máy thì chỉ còn cách dùng link đã lưu – vì vậy nên dùng thêm tài khoản.

### Cách 2 – Tài khoản (đăng nhập máy nào cũng thấy đủ)

1. Mở `/tai-khoan/` → **Đăng ký** bằng email + mật khẩu (≥ 8 ký tự), hoặc **Tiếp tục với Google** nếu đã bật.
2. **Vòng quay của tôi**: nhập tên sự kiện → **Tạo vòng quay** (không cần mật khẩu vòng quay; chủ tài khoản vào thẳng Dashboard).
3. **Thêm vòng quay có sẵn**: dán link `/v/<mã>/` + mật khẩu của vòng quay đó để đưa vào tài khoản. Hoặc trong Dashboard của vòng quay → **Dữ liệu → Lưu vào tài khoản của tôi** (khi đang đăng nhập tài khoản).
4. Menu **⋮** trên từng vòng quay: sao chép link, mở bảng danh sách / Party, **Bỏ khỏi tài khoản** (dữ liệu vẫn giữ, vào lại bằng link + mật khẩu – cần đặt mật khẩu vòng quay trước).
5. **Quên mật khẩu**: nhập email → nhận link đặt lại (hiệu lực 60 phút). Cần vòng quay chính đã kết nối Apps Script gửi email, hoặc đặt `MAIL_SCRIPT_URL`.

### Dashboard → Dữ liệu → Vòng quay này

- Xem và **sao chép link** vòng quay.
- **Đổi / đặt mật khẩu** vòng quay (chủ tài khoản không cần nhập mật khẩu cũ). Đổi mật khẩu → các máy đang đăng nhập bằng mật khẩu cũ phải đăng nhập lại.
- **Lưu vào tài khoản của tôi**.
- Ở vòng quay chính, mục này chỉ có nút tạo vòng quay riêng / mở trang tài khoản (mật khẩu đặt bằng `ADMIN_PASSWORD`).

## 6. Chạy trên máy / máy chủ riêng

Cần **Node.js 20 trở lên** ([tải bản LTS](https://nodejs.org)). Máy chạy giả lập Cloudflare bằng `wrangler dev`; dữ liệu lưu trong thư mục `.wrangler/` của dự án. Chỉ cần Internet ở lần cài đặt đầu (và khi gửi email / đồng bộ Google Sheet).

| Hệ điều hành | Cách chạy |
|---|---|
| **Windows** | Nhấp đúp `start-windows.bat` |
| **macOS / Linux** | `./start.sh` (lần đầu có thể cần `chmod +x start.sh`) |
| **Mọi HĐH** | `npm install` (lần đầu) rồi `npm start` |
| **Docker** | `docker compose up -d` |

- Lần đầu chạy `start-windows.bat` / `start.sh` sẽ hỏi mật khẩu admin và lưu vào `.dev.vars`. Chạy bằng `npm start` / Docker mà không có `.dev.vars` thì dùng mật khẩu mặc định `12345678`.
- Mở `http://localhost:8080/dashboard`. Máy khác trong cùng mạng LAN mở `http://<IP-máy-chạy>:8080/bang-danh-sach/`.
- Tắt: đóng cửa sổ dòng lệnh (hoặc `Ctrl + C`; Docker: `docker compose down`).
- **Lưu ý:** dữ liệu bản chạy trên máy nằm trong `.wrangler/` **của máy đó**, không liên quan tới bản trên Cloudflare. Muốn mang cấu hình qua lại, dùng [Xuất / Nhập cấu hình](#15-dữ-liệu-sao-lưu--khôi-phục).

---

## 7. Hướng dẫn sử dụng trong sự kiện

**Chuẩn bị (trước sự kiện)**

1. Đăng nhập Dashboard (vòng quay chính `/dashboard` hoặc vòng quay riêng `/v/<mã>/dashboard`).
2. Tab **Người tham dự & trúng thưởng**: import danh sách ([mục 8](#8-danh-sách-người-tham-dự-excel--csv)).
3. Tab **Giải thưởng**: tạo các giải, sắp xếp thứ tự (nút ↑ ↓).
4. Tab **Email & Google Sheet**: nhập tên sự kiện, kết nối Google, gửi thử email ([mục 11](#11-kết-nối-google-gửi-email--google-sheet)).
5. Tab **Giao diện**: chọn chủ đề có sẵn hoặc đổi ảnh / màu theo nhận diện sự kiện. Tab **Thương hiệu**: tên website, logo, ảnh chia sẻ.

**Trong sự kiện**

1. Máy chiếu chính: bấm **Mở vòng quay** trên Dashboard, bấm **F11** để toàn màn hình.
2. (Tuỳ chọn) Màn hình phụ / điện thoại khách: mở bảng danh sách (nút 🔗 cạnh *Bảng danh sách* trên Dashboard để sao chép link).
3. Mỗi lượt: chọn **giải đang quay** ở góc trái màn hình vòng quay → bấm nút giữa vòng quay → chờ ~20 giây → màn hình chúc mừng hiện tên người trúng + giải.
4. Bấm **Quay tiếp** cho lượt sau, hoặc **Xem danh sách trúng thưởng**.
5. Người trúng vào hàng **Chờ xác nhận** trên Dashboard. Người có mặt nhận giải → bấm **Xác nhận** (tự gửi email nếu đã bật). Người vắng mặt → **⋯ → Trả về danh sách tham dự** hoặc **Huỷ kết quả** rồi quay lại giải đó.

> Bấm vào trang vòng quay một lần trước khi bắt đầu để trình duyệt cho phép phát âm thanh.

## 8. Danh sách người tham dự (Excel / CSV)

- **Cột A: Họ tên** (bắt buộc), **cột B: Email** (để gửi thông báo, có thể để trống). Các cột sau bị bỏ qua. Dòng tiêu đề (`Họ và tên`, `Tên`, `Name`…) tự được bỏ qua.
- File mẫu: tab **Người tham dự** → *File mẫu: Excel · CSV* (hoặc `html/samples/` trong repo).
- Chấp nhận `.xlsx` và `.csv` (phân cách `,` `;` hoặc tab, UTF-8). File `.xls` cũ: mở bằng Excel và lưu lại dạng `.xlsx`.
- Excel lưu CSV: chọn **CSV UTF-8 (Comma delimited)** để không lỗi dấu tiếng Việt. Google Sheets: *Tệp → Tải xuống → Microsoft Excel (.xlsx)*.
- Chống trùng: người có email → trùng **email** bị bỏ qua; người không email → trùng **tên** bị bỏ qua. Import lại file có email cho những người đã có tên nhưng chưa có email → **tự bổ sung email**.
- Sửa / xoá từng người bằng biểu tượng ✏️ / 🗑; **Xoá tất cả** chỉ xoá người **chưa trúng**.

## 9. Giải thưởng

Tab **Giải thưởng → Thêm giải**:

| Trường | Ý nghĩa |
|---|---|
| Tên giải | Hiện trên màn hình công bố, bảng danh sách, email (`{giai}`) |
| Số lượng | Số người được trúng giải này; `0` = không giới hạn. Hết giải → không quay được giải đó nữa |
| Hình | Hiện khi công bố người trúng, trên bảng danh sách và trong email |
| Mô tả | Dùng trong email qua biến `{mo_ta}` |
| Loại: Hiện vật | Chỉ tên + hình |
| Loại: Mã giảm giá | **Mức ưu đãi** (`{uu_dai}`, vd `10%`), và cách tạo mã: **mã riêng** = tiền tố + N ký tự ngẫu nhiên (vd `EZVPS10-K7M2QX`), hoặc **mã chung** cho tất cả |

- **Quay giải này** để chọn giải đang quay (cũng chọn được ngay trên màn hình vòng quay).
- Mã giảm giá **không hiện trên màn hình chiếu** – chỉ có trong Dashboard, email và Google Sheet.
- Chưa tạo giải nào → vòng quay chỉ công bố tên người trúng.

## 10. Người trúng & email

Mỗi người trúng có trạng thái: **Chờ xác nhận** → **Đã xác nhận** hoặc **Đã huỷ**.

| Thao tác | Kết quả |
|---|---|
| **Xác nhận** (hoặc *Xác nhận tất cả* ở thanh vàng phía trên) | Chuyển *Đã xác nhận*; nếu bật **Tự động gửi email** thì gửi luôn thông báo trúng thưởng |
| **Gửi email ▾ → Thông báo trúng thưởng** | Gửi email chúc mừng (kèm hình giải, mã giảm giá nếu có) |
| **Gửi email ▾ → Thông báo huỷ và xin lỗi** | Gửi thư xin lỗi, kết quả chuyển *Đã huỷ*, giải được trả lại để quay tiếp |
| **Gửi email ▾ → Xem trước** | Xem nội dung email trước khi gửi |
| **⋯ → Huỷ kết quả** | Huỷ, không gửi mail; người này không tham gia lượt sau |
| **⋯ → Trả về danh sách tham dự** | Xoá kết quả, người này được quay lại ở các lượt sau |
| **⋯ → Xoá hẳn** | Xoá khỏi cả danh sách trúng và danh sách tham dự |
| Nút ⬇ (góc phải khung) | Tải danh sách trúng thưởng `.csv` |

Huy hiệu email cho biết đã gửi gì, lúc nào, hay bị lỗi (rê chuột vào để xem lỗi).

**Mẫu email** (tab *Email & Google Sheet → Mẫu email*): sửa tiêu đề / nội dung cho cả 2 loại thư. Biến dùng được:

| Biến | Giá trị |
|---|---|
| `{ten}` | Tên người trúng |
| `{giai}` | Tên giải |
| `{ma}` | Mã giảm giá |
| `{uu_dai}` | Mức ưu đãi |
| `{mo_ta}` | Mô tả giải |
| `{su_kien}` | Tên sự kiện |

Dòng nào chứa biến không có giá trị (vd `{ma}` với giải hiện vật) tự bị bỏ. Bấm **Xem trước** để kiểm tra, **Khôi phục mẫu mặc định** để quay lại nội dung gốc.

## 11. Kết nối Google: gửi email & Google Sheet

Email được gửi từ **Gmail của bạn** qua Google Apps Script (Gmail thường ~100 email/ngày, Google Workspace ~1.500/ngày). Mỗi vòng quay kết nối riêng. Làm **1 lần**, theo đúng hướng dẫn trong tab **Email & Google Sheet**:

1. Tạo Google Sheet mới ([sheets.new](https://sheets.new)) → menu **Tiện ích mở rộng → Apps Script**.
2. Trong Dashboard bấm **Sao chép code** (code đã có sẵn **mã bí mật** của bạn). Trong Apps Script, mở file có sẵn (`Code.gs` / `Mã.gs`), **xoá hết code cũ**, dán vào, bấm **Lưu**.
   ⚠️ **Không tạo thêm file mới** – 2 file cùng chứa code sẽ báo lỗi *"Identifier 'SECRET' has already been declared"*.
3. **Cấp quyền:** ở ô chọn hàm trên thanh công cụ (cạnh nút *Gỡ lỗi*) chọn **`capQuyen`** → **▷ Chạy** → **Xem xét quyền** → chọn tài khoản → nếu Google cảnh báo chọn *Advanced → Go to … (unsafe)* → **Cho phép**.
4. **Triển khai → Tùy chọn triển khai mới** → bánh răng → **Ứng dụng web**; *Thực thi dưới dạng*: **Tôi**; *Người có quyền truy cập*: **Bất kỳ ai** → **Triển khai** → sao chép **URL ứng dụng web** (kết thúc bằng `/exec`).
5. Dán URL vào Dashboard → **Lưu** → **Kiểm tra** → nhập email của bạn → **Gửi thử**.

**Khi sửa code Apps Script** (hoặc bấm *Đổi mã bí mật*): dán lại code → chạy lại `capQuyen` → **Triển khai → Quản lý các bản triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai** (URL giữ nguyên).

**Đồng bộ Google Sheet:** bấm **Đồng bộ lên Google Sheet** → ghi đè 2 trang tính `Nguoi tham du` và `Trung thuong` (tự tạo nếu chưa có) bằng dữ liệu mới nhất.

Cài đặt chung cùng tab: **Tên sự kiện** (biến `{su_kien}`), **Tên người gửi email**, và **Tự động gửi email trúng thưởng khi bấm Xác nhận**.

> Apps Script của **vòng quay chính** cũng được dùng để gửi email **quên mật khẩu tài khoản** (trừ khi đặt `MAIL_SCRIPT_URL`).

## 12. Giao diện & chủ đề có sẵn

Tab **Giao diện** – áp dụng ngay cho vòng quay và bảng danh sách trên mọi máy đang mở.

**Chủ đề có sẵn** – bấm 1 lần đổi cùng lúc ảnh nền, ảnh tiêu đề, nút mũi tên, vành vòng quay và bảng màu đi kèm:

| Chủ đề | Bảng màu | Điểm nhấn |
|---|---|---|
| Mặc định EZtech | Xanh lá | Giao diện gốc |
| Tết Nguyên Đán | Đỏ Tết | Cành mai, cành đào, câu đối, bao lì xì, ruy băng "Chúc mừng năm mới" |
| Tất niên | Vàng đen | Pháo hoa vàng, đèn sân khấu, vành bóng đèn |
| Khai trương | Cam | Tia nắng, bóng bay, ruy băng "Khai trương hồng phát", nút có nơ |
| Gala / Vinh danh | Tím | Rèm nhung, đèn chiếu, nguyệt quế, nút vương miện |
| Giáng sinh | Xanh lá | Cành thông, quả châu, tuyết, vành kẹo gậy |

Ảnh chủ đề nằm sẵn trong `html/images/themes/<chủ-đề>/` (không tốn dung lượng lưu trữ). Sau khi chọn chủ đề vẫn đổi lẻ từng ảnh / màu được.

**Tự tải ảnh:**

| Ảnh | Gợi ý |
|---|---|
| Ảnh nền | 1920×1080, JPG/PNG |
| Ảnh tiêu đề | PNG nền trong suốt, khung ngang (vd 3000×1000) |
| Nút mũi tên (giữa vòng quay) | PNG vuông nền trong suốt, mũi tên ở chính giữa cạnh trên, cùng kích thước ảnh vành |
| Vành vòng quay | PNG vuông nền trong suốt, giữa trong suốt |

Ảnh được tự thu nhỏ trước khi tải lên. Nút ↺ cạnh mỗi ảnh để về ảnh mặc định.
**Màu vòng quay:** 6 bảng màu có sẵn hoặc chỉnh 6 màu (ô lẻ / chẵn, chữ, tâm) với hình xem trước.

Muốn đổi mặc định ngay trong code: ảnh ở `html/images/`, âm thanh ở `html/sound/`, thời gian quay ở `CONFIG.TIMING` đầu file `html/script.js` (`SPIN_DURATION` mặc định 20 giây).

## 13. Thương hiệu (favicon, logo, ảnh chia sẻ)

Tab **Thương hiệu** – áp dụng cho mọi trang của vòng quay (vòng quay, bảng danh sách, Party, đăng nhập, Dashboard):

- **Tên website** (tiêu đề tab trình duyệt), **mô tả** (meta description), **màu thanh trình duyệt** trên điện thoại.
- **Favicon**, **logo** (hiện ở đăng nhập, Dashboard, bảng danh sách, Party), **ảnh chia sẻ** (hiện khi gửi link qua Zalo / Facebook / Messenger, nên 1200×630).
- Có khung **xem trước trên Google** và **xem trước khi chia sẻ link**. Nút **Mặc định** để quay về ban đầu.

## 14. Chế độ Party

Trang `/party/` (hoặc `/v/<mã>/party/`) để chơi nhanh trong buổi tiệc bằng điện thoại – **không cần đăng nhập**:

- Gõ tên (mỗi dòng 1 ô) là có vòng quay, mỗi ô 1 màu pastel. Mẫu nhanh: **Tên**, **Trò chơi tiệc** (uống 1 ly, oẳn tù tì, 50/50 người bên cạnh, hát 2 câu chữ B…), **Có/Không**.
- Nút **Trộn** đổi vị trí các ô; chọn **âm thanh** và **hình nền** do admin cài sẵn; tắt tiếng; toàn màn hình.
- Quay xong: thẻ tên hiện lên và **chớp ngay**; nút **Xoá tên** để bỏ ô vừa trúng.
- **⚙ Tuỳ chỉnh** (thanh kéo kèm ô nhập số): tiêu đề (mặc định *Vòng Quay May Mắn*), chữ trên nút quay, **thời gian xoay** (2–30 giây), **tốc độ xoay** (1–10), **tốc độ chớp tên trúng** (0–10), tự xoá tên vừa trúng.
- **Lưu lên mây**: bấm **Lưu & lấy mã** → nhận **mã 6 ký tự**. Trên máy khác: mở Party → Tuỳ chỉnh → nhập mã → **Mở**, hoặc mở link `…/party/?ma=<MÃ>`. Lưu lại lần nữa trên cùng máy sẽ **cập nhật đúng mã đó**.
- Danh sách tên và tuỳ chỉnh lưu trên từng máy; muốn mang sang máy khác thì dùng *Lưu lên mây*.

**Admin cài sẵn** trong Dashboard → tab **Party**: tải **âm thanh** (âm khi quay + âm khi có kết quả, MP3/M4A/OGG/WAV ≤ 8MB), **hình nền**, **nút quay** (PNG vuông nền trong suốt), chọn mặc định; nút **Mở trang Party** / **Sao chép link**.

## 15. Dữ liệu, sao lưu & khôi phục

- Dữ liệu mỗi vòng quay (người tham dự, giải, người trúng, cài đặt, ảnh, âm thanh) lưu trên máy chủ Cloudflare (hoặc `.wrangler/` khi chạy trên máy). Đổi máy / trình duyệt không mất dữ liệu – chỉ cần mở đúng link.
- Tab **Dữ liệu**:
  - **Vòng quay này** – link, mật khẩu, lưu vào tài khoản ([mục 5](#5-vòng-quay-riêng--tài-khoản)).
  - **Sao lưu & khôi phục**:
    - **Xuất cấu hình** → tải file `.json` gồm giao diện, thương hiệu, giải thưởng, mẫu email & cài đặt, âm thanh / hình nền / nút Party, **kèm toàn bộ ảnh và âm thanh**. Bật **Kèm danh sách người tham dự & người trúng thưởng** để xuất cả dữ liệu người chơi.
    - **Nhập cấu hình** → chọn file đã xuất để khôi phục vào vòng quay hiện tại (hoặc vòng quay khác). Tên sự kiện của vòng quay đích được giữ nguyên; danh sách người chơi chỉ được nhập khi file có kèm và công tắc đang bật. Mã bí mật Apps Script không nằm trong file.
  - **Nhập dữ liệu từ bản cũ** – hiện ra nếu trình duyệt còn danh sách của phiên bản cũ.
  - **Xoá toàn bộ người tham dự & trúng thưởng** (gõ `XOA` để xác nhận) – giữ lại giải thưởng, cài đặt email và giao diện.
- Ngoài ra: **Đồng bộ lên Google Sheet**, tải **CSV người trúng**.

## 16. Đăng nhập bằng Google (tuỳ chọn)

1. Vào [Google Cloud Console](https://console.cloud.google.com/) → tạo (hoặc chọn) project.
2. **APIs & Services → OAuth consent screen**: chọn *External*, điền tên ứng dụng, email hỗ trợ → lưu. Bấm **Publish app** khi muốn mọi người dùng được (lúc *Testing* chỉ tài khoản test đăng nhập được).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → *Web application*:
   - **Authorized redirect URIs**: `https://<tên-miền-của-bạn>/api/account/google/callback`
     (vd `https://lucky-draw-dashboard.<tài-khoản>.workers.dev/api/account/google/callback`; dùng tên miền riêng thì điền tên miền đó).
4. Sao chép **Client ID** và **Client secret** → Cloudflare Worker → **Settings → Variables and Secrets** → thêm 2 Secret `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` → **Deploy**.
5. Mở `/tai-khoan/` → nút **Tiếp tục với Google** xuất hiện. Email Google trùng với tài khoản email đã có thì được gộp chung 1 tài khoản.

## 17. Checklist trước ngày sự kiện

- [ ] Đã đặt mật khẩu admin riêng (hoặc dùng vòng quay riêng / tài khoản).
- [ ] Import danh sách, kiểm tra số lượng và email.
- [ ] Tạo đủ giải, đúng số lượng, có hình.
- [ ] Kết nối Google, **Gửi thử** email tới chính mình, xem trước cả 2 mẫu email.
- [ ] Chọn chủ đề / thương hiệu, kiểm tra trên máy chiếu và điện thoại.
- [ ] Quay thử vài lượt → **Xoá tất cả → Trả tất cả về danh sách tham dự** để reset.
- [ ] **Xuất cấu hình** 1 bản sao lưu.
- [ ] Thử âm thanh qua loa hội trường, bật F11, tắt chế độ ngủ của máy chiếu.
- [ ] Kiểm tra Internet tại địa điểm (bản Cloudflare cần Internet).

## 18. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Không đăng nhập được bằng `12345678` | Đã đặt `ADMIN_PASSWORD` (Cloudflare Secret hoặc `.dev.vars`) – dùng mật khẩu đó |
| Quên mật khẩu vòng quay riêng | Nếu vòng quay nằm trong tài khoản: đăng nhập tài khoản → vào Dashboard → Dữ liệu → đặt mật khẩu mới. Không có tài khoản thì không khôi phục được – hãy lưu mật khẩu cẩn thận |
| Đổi máy thấy mất ảnh / dữ liệu | Đang mở link khác (vòng quay chính ↔ vòng quay riêng, hoặc bản chạy trên máy ↔ bản Cloudflare). Mở đúng link, hoặc dùng *Xuất / Nhập cấu hình* |
| Mở `/v/<mã>/` báo "Không tìm thấy vòng quay" | Link sai mã – kiểm tra lại, hoặc xem danh sách trong `/tai-khoan/` / `/tao-vong-quay/` |
| "Sai mật khẩu quá nhiều lần" | Chờ 10 phút rồi thử lại |
| Quên mật khẩu tài khoản báo *"Máy chủ chưa gửi được email"* | Vòng quay chính chưa kết nối Apps Script gửi email (mục 11), hoặc đặt `MAIL_SCRIPT_URL` / `MAIL_SCRIPT_SECRET` |
| Không thấy nút *Tiếp tục với Google* | Chưa đặt `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` ([mục 16](#16-đăng-nhập-bằng-google-tuỳ-chọn)) |
| Google báo *redirect_uri_mismatch* | Redirect URI trong Google Cloud phải đúng `https://<tên-miền>/api/account/google/callback` |
| Mã Party báo "Không tìm thấy mã này" | Nhập sai mã (6 ký tự chữ + số), hoặc mã không được cập nhật quá 1 năm |
| Gửi email lỗi *"…permission to call MailApp.sendEmail…"* | Chạy hàm `capQuyen` trong Apps Script ([mục 11](#11-kết-nối-google-gửi-email--google-sheet), bước 3) rồi triển khai **phiên bản mới** |
| Apps Script báo *"Identifier 'SECRET' has already been declared"* | Có nhiều file chứa code – xoá file thừa, chỉ giữ 1 file |
| *"Sai mã bí mật"* | Code trong Apps Script cũ hoặc vừa đổi mã bí mật – sao chép lại code từ Dashboard, triển khai phiên bản mới |
| *"Apps Script trả về trang HTML"* | Web App chưa để quyền **Bất kỳ ai**, hoặc dán nhầm URL (phải kết thúc bằng `/exec`) |
| *"Đã hết hạn mức gửi email hôm nay"* | Gmail giới hạn ~100 email/ngày – chờ hôm sau hoặc dùng Google Workspace |
| "Giải … đã hết" | Chọn giải khác, hoặc tăng số lượng trong tab Giải thưởng |
| Màn hình không tự cập nhật | Kiểm tra Internet; trang tự kết nối lại và tải dữ liệu mỗi 20 giây. Bấm `F5` nếu cần |
| Không có tiếng | Bấm vào trang một lần trước khi quay; kiểm tra tab không bị tắt tiếng |
| Import Excel ra chữ lỗi | Lưu lại dạng `.xlsx` hoặc **CSV UTF-8** |
| Sửa code / ảnh mà giao diện không đổi | Chờ Cloudflare deploy xong (tab *Deployments*), rồi `Ctrl + F5` |
| Cloudflare build lỗi "name mismatch" | Project name trên Cloudflare phải trùng `"name"` trong `wrangler.jsonc` |

## 19. Cấu trúc thư mục & API

```
lucky-draw-dashboard/
├── src/                          # Máy chủ (Cloudflare Worker)
│   ├── worker.js                 # Định tuyến (vòng quay chính, /v/<mã>), đăng nhập, tài khoản, API, chèn thương hiệu
│   ├── store.js                  # Durable Object LuckyDrawStore: dữ liệu 1 vòng quay, quay thưởng, giải, email, sao lưu
│   ├── directory.js              # Durable Object DirectoryStore: tài khoản, danh sách vòng quay riêng, mã Party
│   ├── auth.js                   # Băm mật khẩu (PBKDF2), ký phiên (HMAC)
│   └── email.js                  # Mẫu email + gọi Google Apps Script
├── html/                         # Giao diện (web tĩnh)
│   ├── index.html, script.js, style.css            # Vòng quay (/)
│   ├── dashboard.html, dashboard.js, dashboard.css # Quản trị (/dashboard)
│   ├── login.html                # Đăng nhập (/login)
│   ├── bang-danh-sach/           # Bảng danh sách công khai
│   ├── party/                    # Chế độ Party
│   ├── tai-khoan/                # Trang tài khoản (+ CSS/JS dùng chung với trang tạo vòng quay)
│   ├── tao-vong-quay/            # Trang tạo vòng quay riêng
│   ├── js/api.js                 # Gọi API (tự thêm tiền tố /v/<mã>), cập nhật trực tiếp, áp dụng giao diện
│   ├── apps-script/Code.gs       # Code Google Apps Script (Dashboard tự điền mã bí mật)
│   ├── samples/                  # File mẫu danh sách (.xlsx, .csv)
│   ├── images/                   # Ảnh mặc định, hiệu ứng; images/themes/ = 5 bộ chủ đề có sẵn
│   ├── sound/                    # Âm thanh mặc định
│   └── libs/                     # jQuery, Bootstrap, GSAP, Lottie, Lucide, read-excel-file, font Baloo 2 & Roboto, md3.css
├── wrangler.jsonc                # Cấu hình Cloudflare Workers (2 Durable Object: STORE, DIRECTORY)
├── package.json                  # npm start = chạy trên máy (wrangler dev)
├── start-windows.bat, start.sh, docker-compose.yml
└── .dev.vars.example             # Mẫu file biến môi trường khi chạy trên máy
```

**API** (dùng nội bộ; với vòng quay riêng thêm tiền tố `/v/<mã>`):

| Nhóm | Đường dẫn |
|---|---|
| Công khai | `GET /api/state`, `GET /api/party`, `GET /api/live` (WebSocket), `GET /api/image/:id`, `GET /api/audio/:id` |
| Đăng nhập vòng quay | `GET /api/session`, `POST /api/login`, `POST /api/logout` |
| Quản trị (cần đăng nhập + header `X-LD-Admin: 1`) | `GET /api/admin/state`, `POST /api/admin/<thao-tác>`, `POST /api/admin/image`, `POST /api/admin/audio`, `GET /api/admin/workspace`, `POST /api/admin/workspace-password`, `POST /api/admin/workspace-claim`, `GET /api/admin/export?data=1`, `POST /api/admin/import` |
| Chung toàn trang | `POST /api/workspaces` (tạo vòng quay riêng), `POST /api/party-cloud`, `GET /api/party-cloud/:mã` |
| Tài khoản | `GET /api/account/me`, `POST /api/account/{register,login,logout,forgot,reset,password,profile,add-wheel,remove-wheel}`, `GET /api/account/google` (+ `/callback`) |

Thư viện: [jQuery](https://jquery.com), [Bootstrap 5](https://getbootstrap.com), [GSAP](https://gsap.com), [Lottie-web](https://github.com/airbnb/lottie-web), [Lucide](https://lucide.dev) (ISC), [read-excel-file](https://gitlab.com/catamphetamine/read-excel-file) (MIT), font [Baloo 2](https://fonts.google.com/specimen/Baloo+2) & [Roboto](https://fonts.google.com/specimen/Roboto) (OFL), [Wrangler](https://developers.cloudflare.com/workers/wrangler/).

## 20. Ủng hộ tác giả

Ứng dụng miễn phí cho mọi người. Nếu app giúp sự kiện của bạn vui và công bằng hơn, bạn có thể ủng hộ để tác giả duy trì máy chủ và phát triển thêm tính năng – mở Dashboard → tab **Ủng hộ** để quét mã VietQR, hoặc chuyển khoản:

| | |
|---|---|
| Ngân hàng | MB |
| Số tài khoản | `6006101991` |
| Chủ tài khoản | THAI DUY KHANG |
| Nội dung | Ung ho tac gia |

Cảm ơn bạn! ☕
