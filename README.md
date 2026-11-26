# Thi đua nề nếp — Trường THPT Nam Trực (2026–2027)

Web quản lý nề nếp, tính thi đua 33 lớp và 33 GVCN theo tuần, tháng, học kỳ, năm học. Học sinh xem xếp hạng và tra cứu lỗi của mình. Xem đầy đủ chức năng ở [docs/MO-TA-CHUC-NANG.md](docs/MO-TA-CHUC-NANG.md).

> ✅ **BẢN NHÁP — thầy/cô duyệt trước khi dùng.** Hãy chạy thử bản demo và đối chiếu với bảng thi đua cũ của trường trước khi dùng thật.

## Chạy thử trong 1 phút (bản DEMO, dữ liệu giả)

1. Cài **Node.js bản LTS (22 trở lên)** từ https://nodejs.org (chỉ cài một lần).
2. Bấm đúp **`chay-demo.bat`**, mở trình duyệt vào **http://localhost:3001**.
3. Tài khoản demo: `admin`, `bch1`, `bgh1`, `gvcn10a1`… — mật khẩu `Demo12345`. Học sinh tra cứu thử: Mã `10A1-01`, mã tra cứu `123456`.

## Dùng thật

1. Bấm đúp **`chay-web.bat`** (để cửa sổ đen mở suốt thời gian dùng web).
2. Lần đầu, mật khẩu `admin` nằm trong **`du-lieu\TAI-KHOAN-ADMIN-LAN-DAU.txt`**. Đăng nhập, đổi mật khẩu, xoá file đó.
3. Làm theo mục **Hướng dẫn → Quản trị viên** (đổi tên GVCN/nhóm lớp → tạo lịch tuần → tạo tài khoản → GVCN nhập danh sách lớp và phát mã tra cứu).
4. Các máy khác trong mạng trường mở địa chỉ `https://IP-máy-chủ:3443` (IP in trong cửa sổ đen; địa chỉ cũ http…:3000 tự chuyển sang). Lần đầu trình duyệt báo "không an toàn" vì chứng chỉ tự ký: bấm Nâng cao → Tiếp tục (hoặc cài file `du-lieu/chung-chi/cai-vao-may-tin-cay.crt` vào máy để hết cảnh báo). Cần mở thêm cổng 3443 trong tường lửa Windows. Nếu Windows hỏi tường lửa, chọn *Cho phép* mạng riêng.

## Ảnh chụp bảng kết quả hội thi — máy tự đọc (miễn phí, không cần Internet)

Trang **Hội thi** → "Tải ảnh kết quả hội thi" → chọn ảnh chụp hoặc ảnh chụp màn hình bảng thông báo kết quả (có kẻ ô, cột Lớp và Xếp thứ) → máy đọc từng ô bằng **Tesseract.js** chạy ngay trên trình duyệt (thư viện nằm sẵn trong `public/vendor/tesseract`, nguồn và mã kiểm tra ghi ở `NGUON.txt`). Xếp thứ 1/2/3/4 → giải nhất/nhì/ba/khuyến khích, thứ khác không có giải (sửa được khi duyệt). Ô máy chưa chắc hoặc phá thứ tự tăng dần trong khối được đánh dấu ⚠. Đã thử: ảnh thông báo kết quả hội thi phòng chống ma tuý 2026 đọc đúng 33/33 lớp. Ảnh nhoè hoặc quá nhỏ (dưới khoảng 1000 px chiều ngang) sẽ đọc kém, máy báo để chụp lại hoặc dán bảng chữ.

## Duyệt số liệu các lớp (học sinh cán sự nhập, BCH Đoàn duyệt) — từ bản 1.10.0

1. **GVCN** → menu **Duyệt số liệu các lớp** → chọn mã học sinh → *Giao & cấp mã nhập liệu* (mã 8 ký tự, chỉ hiện một lần; mỗi lớp tối đa 3 em).
2. **Học sinh** → mục **Lớp nhập số liệu (cán sự)** → Mã HS + mã nhập liệu → tải ảnh sổ theo dõi nề nếp / sổ đầu bài (bắt buộc) → nhập lỗi, việc tốt (gõ số thứ tự HS), giờ học → *Lưu & gửi BCH Đoàn*.
3. **BCH Đoàn** → **Duyệt số liệu các lớp** → *Đối chiếu & duyệt*: ảnh bên trái, số liệu bên phải → bỏ tick / sửa dòng sai → *Duyệt & ghi điểm*; hoặc *Trả lại* kèm lý do; duyệt nhầm thì *Hoàn tác duyệt*; phát hiện sai sót sau khi duyệt thì *✏️ Sửa sau duyệt* (chỉ BCH Đoàn trường và admin, bắt buộc ghi lý do). **Chưa duyệt thì không tính điểm.**
4. Ảnh sổ giữ suốt năm học, chỉ BCH, BGH, quản trị, GVCN lớp đó và cán sự lớp đó xem được.


### Mã tra cứu có số 0 ở đầu — từ bản 1.14.2

Mã tra cứu luôn **6 chữ số**; Excel tự xoá số 0 ở đầu khi mở file CSV (VD `001234` hiện thành `1234`). Từ bản này: file mã tải từ web ghi dạng `="001234"` để Excel giữ đủ số; trang tra cứu **tự thêm số 0** nếu học sinh gõ thiếu. Ba file cũ đã có bản Excel giữ đủ số 0: `du-lieu\MA-TRA-CUU-1xA1-1xA11.xlsx` (mỗi lớp 1 trang tính) — in từ các file .xlsx này.

### Cấp mã tra cứu cả lớp (GVCN tự làm) — từ bản 1.14.1

Nhập lại danh sách: học sinh **đã có mã tra cứu** được giữ nguyên và web báo rõ *"mã tra cứu đã tạo từ trước"* (web chỉ lưu dạng mã hoá nên không in lại được). Lớp **chưa phát** mã hoặc mất file in: **Học sinh → Danh sách → Cấp mã tra cứu cả lớp & tải file in** (mã cũ hết hiệu lực; file có cột Họ tên nếu đã nạp tên).

### Họ tên học sinh — từ bản 1.14.0

**Học sinh** → **Nhập danh sách từ Excel** → file 2 cột `Mã HS,Họ tên` (tải *file mẫu*). Lớp đã có mã thì nạp lại file có tên để bổ sung — **mã tra cứu cũ giữ nguyên**. Sửa lẻ: tab *Danh sách* → **Sửa tên**. Tên chỉ hiện cho BCH, BGH, quản trị, GVCN lớp đó và cán sự của chính lớp; trang tra cứu học sinh không hiện tên.

### Sửa sau duyệt — bản 1.37.0 (08/11/2026)
- Báo cáo lớp **đã duyệt** có nút **✏️ Sửa sau duyệt**: sửa bảng tích, lỗi cả lớp, giờ học rồi *Lưu chỉnh sửa & cập nhật điểm* (không cần hoàn tác trước). **Chỉ BCH Đoàn trường và quản trị viên** (GVCN, cán sự, lớp trực không có). Bắt buộc ghi lý do; nhật ký lưu lý do và số dòng trước → sau. Tuần đã khoá thì chỉ admin. API: `POST /api/bao-cao-lop/:id/sua-sau-duyet`.

### Tổng hợp nhắc "chờ BCH duyệt" — bản 1.36.0 (07/11/2026)
- Tổng hợp & xếp hạng chỉ cộng số liệu **đã duyệt** (sếp chọn giữ cách này). Lớp đã lưu báo cáo tuần mà BCH chưa bấm **Duyệt** nay hiện nhãn **“chờ BCH duyệt”** (hoặc “đang soạn, chưa duyệt”, “bị trả lại”) thay vì chỉ “chưa nhập”, để khỏi tưởng số liệu bị mất. Bấm **Duyệt** ở *Duyệt số liệu các lớp* thì học tập, nề nếp, giờ học của lớp mới vào Tổng hợp.

### Mục 3 Giờ học chỉ cắt ảnh, không đọc số — bản 1.35.0 (07/11/2026)
- Nút ở mục 3 đổi thành **📷 Xem ô Tổng hợp chung**: máy chỉ **cắt và phóng to** ô (đủ 7 dòng, ảnh màu rõ nét, bấm để xem cả màn hình), **không điền số** nữa; em nhìn ảnh và tự gõ số rồi bấm *Lưu mục 3*. Trang BCH duyệt cũng vậy (không tự tick ghi giờ học).

### Bỏ "Đọc ảnh sổ đầu bài → tự tích theo ngày" — bản 1.34.0 (07/11/2026)
- Máy đọc chữ viết tay chưa chuẩn, tích linh tinh nên **bỏ hẳn nút này ở mọi trang** (trang cán sự và trang BCH duyệt) cùng hai đường gọi đọc ở máy chủ. Mục 2 chỉ còn **ảnh cắt theo ngày** ngay trên bảng tích (bấm tab Thứ Hai… thấy ảnh ngày đó) để người nhập tự tích bằng tay. Mục 3 vẫn tự điền giờ học từ ô Tổng hợp chung (ô tô vàng là chỗ cần soát).

### Không lưu tên tệp ảnh, tự nhận trang Tổng hợp theo nội dung — bản 1.33.0 (07/11/2026)
- Mỗi lớp, mỗi đồng chí đặt tên tệp một kiểu (1, 2, A, B, C…) nên web **không lưu và không dựa vào tên tệp** nữa (đã xoá tên tệp ở các ảnh cũ). Chỉ lấy dữ liệu trong ảnh.
- Máy tự nhận ảnh nào là **trang Tổng hợp chung** (ô số tiết Tốt/Khá/Đạt/CĐ) và ảnh nào là **trang ngày** (Thứ Hai … Thứ Bảy) **theo nội dung**: đọc chữ in "Thứ …" hoặc dòng tiêu đề "Tên học sinh nghỉ" của trang ngày; trang tổng hợp thì không cắt ngày. Tải ảnh theo thứ tự nào cũng được. Thử 45 ảnh: nhận đúng 45/45. Kết quả lưu ở cột `anh_bao_cao.loai`; ảnh cũ chưa nhận thì nhận lần đầu khi mở mục ảnh theo ngày.
- Chỗ tải ảnh có dòng nhắc: tải lên xong có thể xoá ảnh gốc trên điện thoại / máy tính.

### Cắt ảnh sổ đầu bài chuẩn hơn: ảnh lẹm mép trái, ô Tổng hợp chung — bản 1.32.0 (07/11/2026)
- **Ảnh theo ngày (mục 2):** trước đây ảnh chụp lẹm mép trái (khung bảng ra ngoài ảnh, cột Thứ mất một phần hoặc mất hẳn) bị báo "không nhận ra các cột bên trái" — 8 trong 30 trang sổ đã tải bị vậy; nay chỉ cần thấy cột *Tên học sinh nghỉ*. Ngày cuối bị bóng đổ làm đứt đường kẻ cột Thứ (10A1 tuần 2 mất Thứ Tư) nay vẫn có. Ảnh cắt được **nắn thẳng theo bốn góc** nên không còn lẹm sang dòng ngày bên cạnh hay lộ nửa tiêu đề khi chụp nghiêng.
- **Ảnh mất cả cột Thứ:** máy chia ngày theo bề cao (mỗi ngày 8 dòng tiết) và suy Thứ theo trang còn lại của tuần (trang kia có Hai–Tư thì trang này là Năm–Bảy).
- **Ô Tổng hợp chung (mục 3):** khung mở **đủ 7 dòng** (Số tiết dạy … Số tiết dạy thay) thay vì chỉ ôm 2–3 dòng máy nhận ra; chữ nhỏ / ảnh chụp xa thì phóng riêng cột Tổng hợp lên rồi đọc lại; ảnh cắt lấy từ **ảnh màu gốc**, trải đều bóng đổ, làm đậm nét mực (trước là ảnh xám xịt); bấm ảnh để phóng to.
- Thử 30 trang sổ (10A1, 10A10 tuần 1–9): cả 30 ra đủ 3 ngày; 15 ảnh Tổng hợp: 14 ra khung đủ dòng, 1 (ảnh chụp rất xa) vẫn lấy khung mặc định góc phải trang. **Chưa đổi** cách máy đọc chữ số viết tay (vẫn hay nhầm, ô tô vàng là chỗ cần soát).

### Cắt ảnh theo ngày cho ảnh chụp nghiêng, chụp thiếu mép — bản 1.31.1 (07/11/2026)
- Sửa lỗi 10A1 tuần 1: ảnh chụp nghiêng nhiều không cắt được, ảnh chụp sát mép trái chỉ ra Thứ Hai. Nay nhận được đường kẻ nghiêng, khung bảng chạy ra ngoài mép ảnh, ngày cuối trang bị ảnh cắt ngang (vẫn lấy phần còn thấy); đọc chữ in "Thứ…" chắc hơn nên ảnh nộp theo thứ tự nào cũng ra đúng ngày. Thử lại cả 18 ảnh trang sổ đã có (10A1, 10A10 tuần 1–9): đúng ngày hết.

### Có lại tab Thứ Bảy — bản 1.31.0 (07/11/2026)
- Bảng tích học tập (và 2b, 2c) có tab **Thứ Bảy** cho những tuần trường dạy bù; tuần không học Thứ Bảy để trống. Ảnh sổ đầu bài có ngày Thứ Bảy thì tab đó cũng có ảnh cắt.
- Tuần có Thứ Bảy: quản trị viên dời **Hạn nhập** sang Thứ Bảy ở *Cấu hình & danh mục* để cán sự kịp nhập.

### Ảnh cắt theo ngày đúng và rõ hơn — bản 1.30.2 (07/11/2026)
- Sửa lỗi ảnh chụp sát mép bàn bị cắt lệch ngày (mất dòng điểm), không lẫn trang bên, ảnh tăng tương phản và làm nét; bấm vào ảnh để phóng to cả màn hình.

### Phiếu tự tính lại khi sửa số — bản 1.30.1 (07/11/2026)
- Phiếu thống kê giờ học (mục 4) đã hiện mà sửa số ở mục 2, 3 thì phiếu tự tính lại theo số mới (trước đây giữ số cũ, VD máy đọc 28 giờ Tốt, sửa 29 mà phiếu vẫn 28).

### Giải hội thi nhất–nhì–ba–tư–năm — bản 1.41.0 (09/11/2026)
Bỏ “khuyến khích”/“tham gia không điểm”; thêm Giải năm (mã `nam`, mặc định +3 lớp / +0,5 GVCN). Giải tư dùng mã cũ `kk` nên dữ liệu đã lưu giữ nguyên. Sửa thêm lỗi nhận chữ “ba” khi dán bảng.

### Kết quả hội thi theo khối — bản 1.40.0 (09/11/2026)
Bước duyệt ở `public/js/pages/hoithi.js` hiện đủ 33 lớp theo cột Khối · Lớp · Giải, có lọc theo khối và nút nhập tay theo khối.

### Bảng tổng hợp theo ngày — bản 1.39.0 (09/11/2026)
Dưới bảng tích mỗi ngày có bảng liệt kê các học sinh vừa tích (họ tên, nội dung, số lượt), cập nhật ngay khi gõ. Sửa trong `public/js/bang-tich.js` (`veTomTat`).

### Chỉ nhập ngày đã đến — bản 1.38.1 (09/11/2026)
Tuần mở từ thứ Hai; từng dòng chỉ nhập được cho ngày đã đến (hôm nay trở về trước), kể cả admin nhập thử. Đã xoá báo cáo tuần 10 lớp 12A9 nhập sớm.

### Tìm bằng giọng nói — bản 1.38.0 (08/11/2026)
- Cạnh ô **🔍 Tìm tên học sinh** có nút **🎤**: nói tên gọi hoặc "số mười hai" → chữ tự điền vào ô, bộ lọc chạy như khi gõ. Dùng nhận giọng của Chrome/Edge (miễn phí, không khoá API; cần https hoặc localhost).
- **Module độc lập** `public/js/tim-giong-noi.js` (`ganGiongNoi(oNhap)`): không phụ thuộc module khác, gắn được vào ô tìm bất kỳ; bang-tich.js nạp bằng `import()` có bắt lỗi nên module hỏng/không hỗ trợ cũng không ảnh hưởng bảng. Chữ trơn như "Nam", "Tám" luôn hiểu là TÊN; chỉ đổi thành số khi có chữ "số" hoặc đọc kiểu mười/hai mươi lăm.

### Tìm theo tên trong bảng tích — bản 1.30.0 (07/11/2026)
- Ô **🔍 Tìm tên học sinh** trên mọi bảng tích: gõ tên gọi (không dấu cũng được, có dấu thì so đúng dấu) hoặc số thứ tự → chỉ còn các bạn khớp; **Enter** nhảy vào ô để gõ số lượt; **Esc** hiện lại cả lớp.

### Ảnh sổ đầu bài theo từng ngày ngay trên bảng tích — bản 1.29.0 (07/11/2026)
- Mục 2 (học tập tích theo ngày): bấm tab **Thứ Hai** thấy ngay ảnh cắt cột *Tên học sinh nghỉ* + *Kiểm tra, đánh giá* của Thứ Hai phía trên bảng; Thứ Ba, Thứ Tư… tương tự (như mục 3 cắt ô Tổng hợp). Bấm ảnh để phóng to. Máy chỉ cắt ảnh, không đọc chữ nên nhanh (vài giây) và miễn phí.

### Soát kết quả đọc sổ đầu bài theo từng dòng — bản 1.28.0 (07/11/2026)
- Đọc xong, mỗi dòng ghi điểm trong sổ hiện **ảnh cắt của dòng đó** và ngay dưới là bạn + điểm máy đã điền; chỗ máy chưa chắc **tô vàng**. Sai tên thì chọn lại bạn (máy gợi ý 3 tên giống nhất lên đầu), sai điểm thì gõ lại, sót bạn thì **+ Thêm bạn** — bảng tích tự đổi theo.
- Máy đọc kỹ hơn: mỗi dòng đọc 3 cách cắt và giữ cách khớp nhất; nhận chữ viết tắt tên đệm (“H. Hạnh”) để phân biệt bạn trùng tên.
- Vẫn là **bản nháp**: chữ số viết tay máy trường còn hay nhầm — người nhập so với ảnh dòng trước khi bấm *Lưu mục 2*.

### Đọc sổ đầu bài MIỄN PHÍ ngay trên máy trường — từ bản 1.27.0 (sếp chọn 07/11/2026)
- Nút **📷 Đọc ảnh sổ đầu bài → tự tích theo ngày** chạy được **không cần khoá API**: máy chủ đọc chữ viết tay bằng **VietOCR** (mã nguồn mở, chạy trên CPU), ảnh **không gửi ra ngoài**. Có khoá API thì vẫn ưu tiên dịch vụ đọc ảnh (chính xác hơn).
- Cách đọc: tìm khung bảng → cột Tên HS nghỉ, cột Kiểm tra, từng ngày → tách từng dòng viết (mực xanh) → đọc **theo khuôn** “Tên điểm, Tên điểm…” / “V1: Tên, Tên (P)” với tên lấy từ **danh sách lớp** → chấm lại từng tên, từng điểm theo cả dòng. Mỗi trang khoảng 20–60 giây (lần đầu nạp bộ đọc thêm ~20 giây).
- **Độ chính xác còn hạn chế** (thử 2 ảnh 10A10 tuần 1): tên đọc khá, **chữ số viết tay hay nhầm** (9 → 1, 3, 7). Vì vậy: **điểm kém không bao giờ tự tích** khi đọc bằng máy trường (chỉ nhắc kèm nút bấm), mọi ô đã tích được liệt kê để đối chiếu, tên trùng vẫn nhắc như bản 1.26.0.
- **Cài một lần** trên máy chủ (đã cài sẵn trên máy này): thư mục `D:\THI-DUA-NAM-TRUC-OCR` gồm `venv` (Python 3.12 + torch CPU + vietocr + opencv-python-headless), `vgg_transformer.pth` và `configase.yml`, `configgg-transformer.yml` tải từ vocr.vn. Lệnh: `python -m venv venv` → `venv\Scripts\python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu` → `pip install vietocr --no-deps` → `pip install einops pyyaml pillow opencv-python-headless requests gdown prefetch_generator`. Đổi chỗ cài: biến môi trường `OCR_GOC`, `OCR_PYTHON`. **Khi chuyển lên máy chủ có tên miền phải cài lại bộ này** (khoảng 1 GB); thư mục này không nằm trong bản nén mã nguồn.
- Chạy thử riêng bộ đọc: `venv\Scripts\python server\ocr\doc_sdb.py --thu anh.jpg "Tài,Uyên,Huy,…"`.

### Mục 2 Học tập tự tích theo ngày từ ảnh sổ đầu bài — từ bản 1.26.0 (sếp yêu cầu 07/11/2026)
- Mục 2 (trang cán sự) và mục 2a (BCH đối chiếu) có nút **📷 Đọc ảnh sổ đầu bài → tự tích theo ngày**. Máy chọn sẵn các ảnh trang ngày (ảnh 1, 2), bỏ ảnh tổng hợp. Lớp vừa tải ảnh lên mà bảng tích còn trống thì máy tự chạy.
- Máy đọc cột **Tên học sinh nghỉ** và **Kiểm tra, đánh giá** của từng ngày Thứ Hai – Thứ Bảy, ghép **tên gọi** với danh sách lớp (cần GVCN đã nạp họ tên), rồi tích:
  **điểm 10** → Đạt điểm 10 · **8 đến dưới 10** → Đạt điểm 8–9 · **dưới 5** → Điểm kém · 5–7 không tích · phê bình, bỏ giờ, điện thoại, thiếu sách vở, thái độ sai trong KT → cột cùng tên.
- **Tên trùng** (lớp có nhiều bạn cùng tên, sổ không ghi chữ viết tắt họ đệm): máy **không tích**, hiện lời nhắc “tên học sinh trùng nhau — kiểm tra lại” kèm nút tích nhanh cho từng bạn. Tên không có trong danh sách, chữ máy đọc chưa chắc cũng có lời nhắc. Có chữ viết tắt (VD “BQ Anh”) thì máy lọc theo chữ đầu họ đệm.
- **Học sinh vắng** (có phép / không phép) chỉ liệt kê để đối chiếu, không tích (nghỉ học do lớp trực tuần ghi ở nề nếp). Đọc lại thì máy gỡ các ô lần trước đã tích rồi tích lại, không cộng hai lần.
- Đọc tên **viết tay tiếng Việt** cần bật **đọc ảnh tự động** (khoá API, có phí theo ảnh, ảnh có tên gọi học sinh được gửi tới dịch vụ đọc ảnh của Claude — nhà trường tick đồng ý trong *Cài đặt AI*). Chưa bật: nút báo cần bật, lớp tích tay như cũ.

### Mục 3 Giờ học TỰ ĐIỀN từ ảnh sổ đầu bài, không cần khoá API — từ bản 1.25.0 (sếp yêu cầu 07/11/2026)
- Máy **tự đọc số viết tay** trong ô Tổng hợp chung ngay trên trình duyệt (không cần Internet, không cần khoá API) và **điền luôn** vào Tổng số giờ thực học (= số sau "Tuần …/"), Tốt, Khá, Đạt, CĐ. Tự chạy khi mở trang mà mục 3 còn trống và đã có ảnh tổng hợp, hoặc khi vừa tải ảnh ".3" lên.
- Ô máy chưa chắc **tô vàng**; sửa ô là hết vàng. Tổng số tiết đọc ra mà nhỏ hơn Tốt + Khá + Đạt + CĐ hoặc lệch quá 10 thì máy tạm lấy tổng 4 loại và nhắc xem lại (VD số "29" viết dính nét).
- Điền xong máy **tự tính lại phiếu** (mục 4). Ở trang BCH đối chiếu, máy **tự tick "Ghi bảng giờ học này vào số liệu tuần"** để khi bấm Duyệt thì giờ học được ghi vào điểm.
- Sửa xong bấm **💾 Lưu mục 3** (hoặc Lưu & gửi).
- Bộ nhận dạng: `public/js/chu-so-viet-tay.js` + 400 mẫu `public/js/mau-chu-so.json` (tạo lại bằng `tools/tao-mau-chu-so.html`, cách chạy ghi trong tệp).

### Mục 3 Giờ học lấy số từ ảnh sổ đầu bài — từ bản 1.24.0 (sếp yêu cầu 07/11/2026)
- Ảnh **thứ 3** của tuần (đặt tên kiểu **"tuần 1.3"**, **"5.3"**) là trang có ô **Tổng hợp chung**: Số tiết dạy (Tuần …/…), số tiết Tốt, Khá, Đạt, CĐ.
- Trang cán sự, mục 3 có nút **📷 Lấy số từ ảnh sổ đầu bài**. Tải ảnh tên ".3" (hoặc vừa đủ 3 ảnh) mà mục 3 còn trống thì máy **tự chạy**. Máy chọn sẵn ảnh tên ".3"; không có tên thì lấy ảnh thứ 3, đổi được ở ô chọn ảnh.
- **Đã bật đọc ảnh tự động** (quản trị viên bấm *Cài đặt AI* ở trang Kết quả hội thi, nhập khoá API): máy đọc số viết tay → điền **Tổng số giờ thực học** (= số tiết dạy), **Tốt, Khá, Đạt, CĐ**; báo ⚠ nếu Tốt + Khá + Đạt + CĐ khác tổng. Đây là **bản nháp**, cán sự so lại rồi mới lưu.
- **Chưa bật**: máy tự cắt ô Tổng hợp chung, phóng to ngay trên các ô giờ học để gõ theo (máy đọc offline chữ số viết tay chưa đủ chính xác nên không tự điền).
- BCH Đoàn khi đối chiếu báo cáo (chưa duyệt) cũng có nút này ở mục 3.

### Chia việc nhập – kiểm tra – duyệt, hạn thứ Sáu — từ bản 1.23.0 (Đoàn trường chốt 07/11/2026)
1. **Mỗi lớp** (cán sự) nhập **học tập** + giờ học từ sổ đầu bài, tải **ảnh sổ đầu bài** (bắt buộc), gửi **trước 17h thứ Sáu**. Cán sự không nhập nề nếp nữa.
2. **Lớp trực tuần** (GVCN hoặc **cán sự của lớp trực** — vào từ trang cán sự, không cần tài khoản) nhập **nề nếp** các lớp, tải **ảnh bảng tổng hợp nề nếp** của tuần, và bấm **Kiểm tra** báo cáo học tập của từng lớp (✓ khớp với ảnh / ⚠ có sai sót kèm ghi chú). Lớp sửa lại thì phải kiểm tra lại.
3. Quá **17h thứ Sáu**: cán sự và lớp trực không sửa được (lớp bị trả lại được sửa đến giờ hạn duyệt); BCH Đoàn, admin vẫn sửa.
4. **Một đồng chí BCH** được giao **Duyệt thi đua tuần** duyệt trước **21h thứ Sáu**; BCH khác chỉ xem. Trang Duyệt có khung **Tiến độ tuần** (hạn còn bao lâu, số lớp đã gửi / đã kiểm tra / đã duyệt, ảnh nề nếp của lớp trực).
5. **Lao động – vệ sinh, chất lượng thi**: một đồng chí BCH được giao nhập (nhận số liệu từ BGH).
- Giao nhiệm vụ: Quản trị → Tài khoản → *Giao nhiệm vụ cho BCH Đoàn*. Chưa giao thì mọi BCH làm như cũ. Giờ hạn: Cấu hình & danh mục → Hằng số thi đua.

### Nút con mắt hiện/ẩn mật khẩu — từ bản 1.22.0
Mọi ô mật khẩu (đăng nhập GVCN/BCH/BGH/admin, đổi mật khẩu, mật khẩu quản trị ở Sao lưu), **mã nhập liệu** của cán sự và **mã tra cứu** của học sinh có nút **con mắt** ở cuối ô: bấm để xem lại điều vừa gõ, bấm lần nữa để ẩn. Bấm gửi thì ô tự ẩn lại. Mã tra cứu học sinh nay hiện dạng dấu chấm (trước hiện chữ số).

### Lưu từng mục, xem tuần đã nhập — từ bản 1.21.0

- Trang nhập của lớp (và trang BCH đối chiếu): mỗi mục **1, 2a, 2b, 2c, 2d, 3, 4** có nút **💾 Lưu mục**. Lưu chưa phải là gửi; báo cáo đã gửi bấm lưu vẫn giữ *chờ duyệt*. BCH lưu phần đã sửa mà chưa duyệt, chưa tính điểm.
- **2c Việc làm tốt** = việc tốt của từng học sinh (từ 1.21.1 bỏ phần việc tốt tính cho cả lớp — mỗi bạn làm việc tốt đã cộng điểm cho lớp). **2d** chỉ còn **lỗi tính cho cả lớp** (hỏng tài sản, vẽ bậy, kê bàn ghế sai, không tắt điện…).
- Đầu trang nhập: **Lớp đã nhập: ✓ Tuần 1 · ✓ Tuần 2…** (bấm để mở tuần). Mục *Duyệt số liệu các lớp*: cột **Đã nhập tuần** (T1, T2… — xanh đã duyệt, vàng chờ duyệt, đỏ trả lại, xám đang soạn).

### Chọn nhiều ảnh một lượt ở mọi nơi — từ bản 1.20.0

| Nơi tải ảnh | Chọn nhiều ảnh thì máy làm gì |
|---|---|
| Lớp nhập số liệu (cán sự) — ảnh sổ | tải lần lượt (tối đa 6 ảnh/tuần) |
| Giáo viên chủ nhiệm — ảnh danh sách | đọc lần lượt, gộp, mỗi lớp một dòng; không thấy khung bảng thì đọc theo dòng chữ |
| Nhập số liệu tuần → Nề nếp — ảnh bảng tổng hợp | chọn cùng lúc tờ khối 10, 11, 12: máy tự nhận khối của từng tờ; Lưu thì mỗi khối một lô gắn với ảnh của khối đó (hoàn tác riêng từng tờ); ô ⚠ chưa chắc không tự điền số |
| Kết quả hội thi · Lao động – vệ sinh | đọc hết các ảnh, rồi duyệt **lần lượt** (lưu ảnh 1 → *Duyệt ảnh tiếp theo*) |
| Tài khoản → BCH Đoàn / BGH | đọc lần lượt, gộp, bỏ người trùng |

Sửa kèm: bộ đọc chữ dùng chung luôn được trả về chế độ đọc cả trang (trước đây đọc từng ô xong để lại chế độ 1 dòng → ảnh sau không đọc được).

### Tạo tài khoản BCH Đoàn / BGH từ file Excel hoặc ảnh — từ bản 1.19.0

Admin → **Quản trị → Tài khoản → Tạo tài khoản BCH Đoàn / BGH** → chọn vai trò → nạp một trong ba: **file Excel (.xlsx/.csv)** có cột *Họ tên* (và *Chức vụ*), **ảnh chụp danh sách** (chọn được **nhiều ảnh** cùng lúc — từ bản 1.19.1; bản 1.19.2 sửa lỗi ảnh thứ hai trở đi không đọc được, đọc được cả danh sách không kẻ ô, ảnh nhỏ, bảng mất đường kẻ; bảng kẻ ô hoặc chữ thường; đọc ngay trên trình duyệt; người trùng giữa các ảnh chỉ giữ một), hoặc **dán / gõ** (mỗi dòng `Họ tên, Chức vụ`). Máy hiện bảng xem trước: họ tên, chức vụ (chuẩn hoá: Bí thư, Phó Bí thư, Ủy viên Ban Thường vụ, Ủy viên BCH…), tên đăng nhập gợi ý `bch.<tên><chữ đầu họ đệm>` (không trùng); người đã có tài khoản cùng vai trò tự bỏ tick. Bấm **Tạo tài khoản** → tải bảng mật khẩu tạm (chỉ hiện một lần). Họ tên lưu kèm chức vụ, VD *Nguyễn Văn An (Bí thư)*.

### Tự đánh dấu trùng khi duyệt · đổi tên menu — từ bản 1.18.0

- Menu: **Lớp nhập số liệu (cán sự)** (trước là "Cán sự lớp nhập") và **Duyệt số liệu các lớp** (trước là "Lớp tự nhập").
- BCH mở báo cáo để duyệt: ô trùng với số liệu chính thức đã có (cùng ngày, học sinh, lỗi) **viền đỏ, ghi "đã có"**, tab ngày hiện "trùng n"; ô *Khi duyệt, không ghi lại phần trùng* tích sẵn → chỉ ghi phần chưa có. Dòng lỗi tập thể trùng ngày + nội dung được bỏ tick sẵn.

### Ai ghi lỗi nào — từ bản 1.17.0

Lỗi **ở cổng trường, lúc tập trung, vệ sinh** (đi muộn có/không phép, trang phục – đầu tóc, mũ bảo hiểm, đi xe trong sân, mất trật tự khi tập trung cá nhân/tập thể, lớp vào muộn, trực nhật, khu cây vườn) **chỉ lớp trực tuần và BCH Đoàn ghi** ở *Nhập số liệu tuần*. Trang cán sự lớp không hiện và máy chủ không nhận các lỗi này → không bị trừ hai lần. Đổi danh sách: admin → *Cấu hình & danh mục* → tab danh mục lỗi → cột **Trực ghi**.

### Lỗi nề nếp, việc làm tốt: bảng riêng theo học sinh — từ bản 1.16.0

Trang nhập của lớp chia: **2a** Học tập · **2b Lỗi nề nếp** (bảng STT · Mã HS · Họ tên × các lỗi tính cho từng học sinh trong danh mục điểm trừ, mỗi cột ghi số điểm trừ; gõ số lượt theo ngày Thứ Hai – Thứ Bảy) · **2c Việc làm tốt** (bảng riêng, điểm cộng, theo từng học sinh) · **2d Lỗi tính cho cả lớp** (làm hỏng tài sản, vẽ bậy… — các mục danh mục tính cho tập thể, nhập theo dòng). Thêm lỗi mới vào danh mục (đơn vị “học sinh”) thì cột tự hiện. BCH duyệt cũng thấy đúng 4 phần này.

### Bảng tích: Thứ Hai – Thứ Bảy, gõ số lượt — từ bản 1.15.0 (Thứ Bảy có lại từ 1.31.0)

Bảng tích có **Thứ Hai → Thứ Bảy** (từ 1.31.0 có lại Thứ Bảy vì một số tuần trường dạy bù; tuần không học Thứ Bảy thì để trống; CN chỉ hiện nếu đã có số liệu cũ). Tuần có dạy Thứ Bảy: quản trị viên dời *Hạn nhập* sang Thứ Bảy ở *Cấu hình & danh mục* để cán sự kịp nhập. Mỗi ô **gõ số lượt** (0–50) thay cho bấm ✓/2/3, VD một em bị ghi tên SĐB 5 lượt thì gõ 5; Enter / mũi tên lên xuống để sang bạn khác cùng cột. Khi duyệt, mỗi lượt ghi thành một lần vi phạm của học sinh.

### Bảng tích theo ngày (học tập) — từ bản 1.13.0

Trang nhập của lớp → mục **2a. Học tập — tích theo từng ngày**: chọn tab ngày (Thứ Hai… CN) → cả danh sách lớp hiện ra với các cột theo mẫu BCH (Bỏ giờ, Ghi tên PB trong SĐB, SD ĐTDĐ, Thái độ sai trong KT, Thái độ sai trong kì thi chung, Điểm kém, Thiếu sách vở/ĐDHT, Điểm 10, Điểm 8–9) → **bấm vào ô của học sinh để tích** (bấm tiếp = 2, 3 lượt, bấm lần 4 = xoá). Tab **Tổng cả tuần** cộng số lượt từng em; **Tính phiếu** ra phiếu thống kê giờ học. BCH khi đối chiếu cũng thấy và sửa được bảng này.

### Admin nhập thử thay lớp (giai đoạn chạy thử) — từ bản 1.12.0

Đăng nhập **admin** → **Duyệt số liệu các lớp** → ô *Nhập thử thay lớp* → chọn lớp → *Mở trang nhập của lớp* → nhập lỗi, việc tốt (theo STT học sinh), giờ học → *Tính phiếu* → *Lưu & gửi* (không bắt buộc ảnh) → *Thoát* → duyệt ở danh sách. Người gửi hiện `ADMIN-THU`. Khi có tên miền và giao cho lớp trưởng nhập thì không dùng ô này nữa.

### Phiếu thống kê giờ học tuần (mẫu BCH Đoàn) — từ bản 1.11.0

- **Cán sự**: ở trang nhập, mục 4 → *Tính phiếu* → ra phiếu tạm tính đúng mẫu BCH (A = 100, B, C, D = tổng giờ có xếp loại, **điểm thi đua = 1,1 × (A − B + C) / D × 10**, lớp chọn hệ số 1, làm tròn 0,0) → đối chiếu với phiếu giấy của lớp rồi mới gửi. *In phiếu* để in A4.
- **BCH Đoàn**: khi *Đối chiếu & duyệt* → *Tính phiếu theo số liệu đang xem* (tính lại theo các dòng còn tick).
- **BCH / BGH / GVCN**: danh sách lớp trong tuần → nút **Phiếu** → phiếu **chính thức** (số liệu đã ghi của tuần) → *In phiếu*.

## Phiếu in có ô tô — máy tự đọc ảnh chụp (miễn phí, không cần Internet)

1. Vào menu **Biểu mẫu in**, bấm **In / Lưu PDF** (lề Không, tỉ lệ 100%, khổ A4). Hoặc dùng file PDF dựng sẵn trong thư mục `bieu-mau\` (phieu-hoi-thi.pdf, phieu-ve-sinh.pdf).
2. Người chấm **tô kín** ô tròn bằng bút đậm, chụp ảnh thẳng góc, thấy đủ **4 ô vuông đen** ở góc.
3. Tải ảnh lên trang **Kết quả hội thi** hoặc **Lao động – vệ sinh**: máy đọc ô đã tô ngay trên trình duyệt, điền vào bảng cạnh ảnh để duyệt rồi lưu.
4. Muốn đổi mẫu phiếu (thêm loại lỗi, đổi cột): sửa `public/js/mau-phieu.js`, chạy `node tools/tao-bieu-mau.js` rồi `python tools/svg-sang-pdf.py` để dựng lại SVG/PDF; việc in và việc đọc dùng chung một bản mô tả nên luôn khớp nhau.

## (Tuỳ chọn) Đọc ảnh biên bản viết tay bằng AI

Không bắt buộc. Chỉ cần khi sau này nhà trường muốn tải ảnh viết tay thay vì phiếu in. Cần mã khoá API (có phí):
1. Nhà trường đăng ký mã khoá API tại console.anthropic.com (có tính phí theo số ảnh, cần Internet ở máy chủ).
2. Đăng nhập admin → trang **Kết quả hội thi** (hoặc **Lao động – vệ sinh**) → nút **Cài đặt** → dán mã khoá, tick đồng ý, Lưu.
3. Mã khoá lưu ở `du-lieu\bi-mat.json` (không vào CSDL, không vào bản sao lưu). Chỉ tải ảnh không có tên học sinh.
4. Kết quả đọc luôn là **bản nháp**: người duyệt đối chiếu với ảnh rồi mới lưu; lưu nhầm thì "Hoàn tác cả lô".

## Muốn học sinh vào từ nhà

Cần đặt chương trình trên một máy chủ luôn bật có tên miền và **HTTPS** (ví dụ VPS + Caddy/Nginx làm proxy tới cổng 3000). Không nên mở thẳng cổng ra Internet không có HTTPS vì mật khẩu GVCN sẽ đi không mã hoá. Khi cần, em hướng dẫn riêng từng bước.

## Dữ liệu và sao lưu

- Toàn bộ dữ liệu ở **một file** `du-lieu\thi-dua.sqlite`. Sao lưu tự động hằng ngày vào `du-lieu\sao-luu` (giữ 30 bản). Nên chép định kỳ ra USB.
- **Khôi phục:** vào *Quản trị → Nhật ký & sao lưu*, bấm **Khôi phục** ở bản cần dùng, gõ `KHOI PHUC` để xác nhận. Hệ thống tự cất dữ liệu hiện tại thành bản `truoc-khoi-phuc` để quay lại được. Có thể **tải bản sao lưu từ máy tính lên** (khi chuyển máy hoặc sau sự cố) rồi khôi phục. Cách thủ công: tắt chương trình, chép đè file sao lưu lên `du-lieu\thi-dua.sqlite`, chạy lại.
- Chuyển sang máy khác: chép cả thư mục này (hoặc chỉ file `.sqlite`).

## Cấu trúc (mỗi module một tệp)

```
server.js                 điểm khởi chạy
server/
  scoring.js              CÔNG THỨC điểm (thuần, có kiểm thử)
  engine.js               đọc dữ liệu → tổng hợp tuần/tháng/kỳ/năm, GVCN, danh hiệu
  db.js, seed.js          CSDL SQLite, nạp 33 lớp + danh mục theo QĐ 174
  auth.js, http.js        đăng nhập/phiên, máy chủ + bộ định tuyến (không thư viện ngoài)
  trichxuat.js            kiểm tra kết quả đọc ảnh; (tuỳ chọn) đọc ảnh viết tay bằng AI
  modules/                taikhoan · danhmuc · tuan · nhaplieu · baocaolop (lớp tự nhập, BCH duyệt) · hoithi · laodongvs · anh · hosolop · tonghop
                          hocsinh · khieunai · congkhai · hethong
bieu-mau/                phiếu A4 để in (SVG, PDF)
public/js/mau-phieu.js    bản mô tả phiếu (vị trí ô) · omr.js bộ đọc ô tô trên ảnh chụp
public/                   giao diện (index.html, css, js/pages/*.js — mỗi trang một module,
                          huongdan.js là mục Hướng dẫn sử dụng)
tests/                    scoring.test.js (công thức), smoke.js (toàn bộ API trên bản demo)
tools/du-lieu-mau.js      tạo dữ liệu demo giả
docs/MO-TA-CHUC-NANG.md   mô tả chức năng, đề xuất, điểm cần xác nhận
```

## Kiểm thử

```
node --test tests/scoring.test.js tests/trichxuat.test.js tests/omr.test.js   # 23 phép: công thức, kiểm tra kết quả đọc, đọc phiếu tô ô trên ảnh chụp giả lập
node tests/smoke-anh.js               # 32 phép: ảnh → đọc → duyệt → lưu → tính điểm → hoàn tác (dùng máy đọc AI GIẢ, không tốn tiền)
node tests/smoke.js                   # (khi bản demo đang chạy ở cổng 3001) 64 phép kiểm API và phân quyền
```

## Quyền riêng tư

Học sinh chỉ được định danh bằng **mã**; họ tên là tuỳ chọn. Trang công khai không nêu tên học sinh hay GVCN. Mật khẩu được băm (scrypt). Đăng nhập sai hoặc tra cứu sai nhiều lần bị tạm khoá. Mọi thao tác sửa số liệu có nhật ký.
