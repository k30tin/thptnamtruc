'use strict';
// Nạp dữ liệu khởi tạo từ các quy định đã nạp: Quyết định 174/QĐ-THPT NT ngày 27/8/2026.
// Chỉ chạy khi CSDL còn trống; mọi con số đều sửa được ở mục "Cấu hình & danh mục".
const db = require('./db');

const CAU_HINH = {
  truong: 'Trường THPT Nam Trực',
  nam_hoc: '2026-2027',
  diem_goc: 100,
  he_so_dai_tra: 1.1,
  he_so_lop_chon: 1,
  nhan_hoc_tap: 10,
  diem_goc_ld: 10,
  top_tien_tien: 7,
  hk_tot_min: 90,
  hl_a_min: 80,
  hl_b_min: 40,
  xung_phong: 10,
  khong_tham_gia: -50,
  giai_lop: { nhat: 20, nhi: 15, ba: 10, kk: 5, nam: 3, tren_tb: 3 },
  giai_gvcn: { nhat: 2.5, nhi: 2, ba: 1.5, kk: 1, nam: 0.5, tren_tb: 0.5 },
  quy_doi_gvcn: [{ den: 10, diem: 130 }, { den: 20, diem: 125 }, { den: 25, diem: 115 }, { den: 30, diem: 110 }, { den: 33, diem: 100 }],
  moc_hang_gvcn: 6,
  buoc_hang_gvcn: 0.5,
  tien_bac_chat_luong: 2,
  nguong_muon_phe_binh: 3,
  nguong_muon_kiem_diem: 5,
  nguong_nghi_kp_phe_binh: 3,
};

const T_TRU_BAC = JSON.stringify({ duoi5: 1, tu5: 5, tu11: 10 });
// [ma, nhom, ten, diem, don_vi, kieu, tham_so, ghi_chu, muc_do, ky_luat, dien_thoai, phap_luat]
const LOI = [
  // ---- NỀ NẾP: điểm trừ
  ['NGHI_KP', 'nenep_tru', 'Nghỉ học không phép', 5, 'hs', 'don', null, '5 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['TRUC_NHAT', 'nenep_tru', 'Trực nhật bẩn / không trực nhật / đổ rác không đúng quy định', 5, 'lop', 'don', null, 'Bổ sung từ năm học 2026-2027', 1, 0, 0, 0],
  ['MUON_KP', 'nenep_tru', 'Đi muộn không phép', 2, 'hs', 'don', null, '2 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['MUON_CP', 'nenep_tru', 'Đi muộn có phép (GVCN báo Ban quản sinh)', 1, 'hs', 'don', null, '1 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['TRANG_PHUC', 'nenep_tru', 'Trang phục, đầu tóc (không đồng phục, không sơ vin, không phù hiệu, dép lê, tóc nhuộm…)', 2, 'hs', 'don', null, '2 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['MU_BH', 'nenep_tru', 'Mũ bảo hiểm không đúng quy định (không đội, đội sai)', 10, 'hs', 'don', null, '10 điểm/1 HS/1 lần (theo tiêu chí vi phạm luật giao thông; Đoàn trường bổ sung tuần 7, 2026-2027)', 1, 0, 0, 0],
  ['DI_XE_SAN', 'nenep_tru', 'Đi xe trong sân trường', 5, 'hs', 'don', null, '5 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['DANH_NHAU', 'nenep_tru', 'Đánh nhau', 30, 'hs', 'don', null, 'Hạ ít nhất 1 bậc hạnh kiểm', 3, 1, 0, 0],
  ['THAI_DO', 'nenep_tru', 'Thái độ không đúng với CB-GV-CNV, bộ phận trực nề nếp', 20, 'hs', 'don', null, '20 điểm/1 HS/1 lần', 3, 0, 0, 0],
  ['GIAO_THONG', 'nenep_tru', 'Vi phạm luật giao thông (Ban nề nếp theo dõi)', 10, 'hs', 'don', null, 'Nếu bị cơ quan chức năng xử phạt gửi về trường: hạ ít nhất 1 bậc hạnh kiểm', 2, 0, 0, 1],
  ['HUT_THUOC', 'nenep_tru', 'Hút thuốc lá trong trường', 20, 'hs', 'don', null, '20 điểm/1 HS/1 lần', 3, 1, 0, 0],
  ['HONG_TAI_SAN', 'nenep_tru', 'Làm hỏng tài sản trong lớp, phòng thực hành, khuôn viên trường', 5, 'lop', 'don', null, 'Phụ huynh HS hoặc lớp phải đền tài sản', 2, 0, 0, 0],
  ['VE_BAY', 'nenep_tru', 'Tự ý khoan, đục, viết, vẽ bậy lên tường, bàn ghế', 5, 'lop', 'don', null, 'Phải khắc phục lại hiện trạng ban đầu', 2, 0, 0, 0],
  ['KE_BAN_GHE', 'nenep_tru', 'Kê bàn ghế, để tài sản, trang trí lớp không đúng quy định', 5, 'lop', 'don', null, '', 1, 0, 0, 0],
  ['KHONG_TAT_DIEN', 'nenep_tru', 'Không tắt điện, đóng cài khoá cửa lớp khi kết thúc buổi học', 5, 'lop', 'don', null, '', 1, 0, 0, 0],
  ['LAY_TROM', 'nenep_tru', 'Lớp có hành vi lấy trộm tài sản riêng của nhau', 5, 'lop', 'don', null, '', 3, 0, 0, 0],
  ['CAY_VUON', 'nenep_tru', 'Khu vực cây, vườn được phân công (cây chết, cỏ mọc nhiều)', 5, 'lop', 'don', null, '', 1, 0, 0, 0],
  ['PHAP_LUAT_KHAC', 'nenep_tru', 'Vi phạm pháp luật khác (chất kích thích, đánh bạc, chất gây nổ…)', 30, 'hs', 'don', null, 'Ngoài trừ điểm, xử lý kỷ luật theo quy định của trường', 3, 1, 0, 1],
  ['DT_TRONG_GIO', 'nenep_tru', 'Sử dụng điện thoại trong giờ mà không được sự đồng ý của giáo viên', 10, 'hs', 'don', null, '10 điểm/1 HS/1 lần (bổ sung 15/11/2026; Đoàn trường chỉnh điểm ở Cấu hình & danh mục)', 2, 0, 1, 0],
  ['LOP_VAO_MUON', 'nenep_tru', 'Tập thể lớp vào lớp muộn (sau hồi trống 1 phút)', 10, 'lop', 'don', null, '10 điểm/1 lần', 1, 0, 0, 0],
  ['KHONG_HT_TRUC', 'nenep_tru', 'Lớp trực tuần không hoàn thành nhiệm vụ', 5, 'nv', 'don', null, '5 điểm/1 nhiệm vụ/1 lần (5 nhiệm vụ). Ghi sai thông tin từ 3 lượt/tuần = không hoàn thành', 1, 0, 0, 0],
  ['TT_CA_NHAN', 'nenep_tru', 'Tập trung toàn trường — cá nhân (mất trật tự, bỏ ra khỏi hàng)', 2, 'hs', 'don', null, '2 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['TT_TAP_THE', 'nenep_tru', 'Tập trung toàn trường — tập thể (muộn, từ 5 HS không có ghế, mất trật tự tập thể)', 10, 'lop', 'don', null, '10 điểm/1 lớp/1 lần', 1, 0, 0, 0],
  // ---- NỀ NẾP: điểm cộng
  ['CA_TUAN_KHONG_VP', 'nenep_cong', 'Cả tuần không có HS vi phạm nề nếp (hệ thống tự cộng)', 5, 'lop', 'tu_dong', null, '5 điểm/1 lớp/1 tuần', 1, 0, 0, 0],
  ['VIEC_TOT', 'nenep_cong', 'Có việc làm tốt (nhặt của rơi trả lại, báo cáo hiện tượng bất thường…)', 5, 'hs', 'don', null, '5 điểm/1 HS/1 lần', 1, 0, 0, 0],
  // ---- HỌC TẬP: điểm trừ
  ['BO_GIO', 'hoctap_tru', 'Bỏ giờ (chính khoá và ngoài giờ)', 10, 'hs', 'don', null, '10 điểm/1 HS/1 lần', 2, 0, 0, 0],
  ['PHE_BINH_SDB', 'hoctap_tru', 'Bị ghi tên phê bình trong Sổ đầu bài (nói chuyện, làm việc riêng, ngủ gật…)', 1, 'hs', 'bac', T_TRU_BAC, 'Dưới 5 HS: 1 điểm/HS · 5–10 HS: 5 điểm · từ 11 HS: 10 điểm', 1, 0, 0, 0],
  ['DIEN_THOAI', 'hoctap_tru', 'Sử dụng điện thoại, máy nghe nhạc trong giờ', 10, 'hs', 'don', null, '10 điểm/1 HS/1 lần', 2, 0, 1, 0],
  ['THAI_DO_KT', 'hoctap_tru', 'Thái độ sai trong kiểm tra của GV bộ môn', 10, 'hs', 'don', null, '10 điểm/1 HS/1 lần', 2, 0, 0, 0],
  ['QUY_CHE_THI', 'hoctap_tru', 'Vi phạm quy chế thi', 30, 'hs', 'don', null, 'Hạ ít nhất 1 bậc hạnh kiểm của học kỳ', 3, 1, 0, 0],
  ['DIEM_KEM', 'hoctap_tru', 'Bị điểm kém (từ 0 đến 4 điểm)', 1, 'hs', 'don', null, '1 điểm/1 HS/1 lần', 1, 0, 0, 0],
  ['THIEU_SACH', 'hoctap_tru', 'Thiếu sách, vở, đồ dùng học tập', 1, 'hs', 'bac', T_TRU_BAC, 'Dưới 5 HS: 1 điểm/HS · 5–10 HS: 5 điểm · từ 11 HS: 10 điểm', 1, 0, 0, 0],
  ['GIO_TB', 'hoctap_tru', 'Giờ học xếp loại Đạt - Đ (nhập ở bảng giờ học)', 0.5, 'gio', 'gio', null, '0,5 điểm/1 giờ', 1, 0, 0, 0],
  ['GIO_YEU', 'hoctap_tru', 'Giờ học xếp loại Chưa đạt - CĐ (nhập ở bảng giờ học)', 1, 'gio', 'gio', null, '1 điểm/1 giờ', 1, 0, 0, 0],
  // ---- HỌC TẬP: điểm cộng
  ['DIEM_10', 'hoctap_cong', 'Đạt điểm 10', 1, 'hs', 'bac', JSON.stringify({ duoi5: 1, tu5: 6 }), 'Dưới 5 HS: 1 điểm/HS · từ 5 HS: 6 điểm', 1, 0, 0, 0],
  ['DIEM_8_9', 'hoctap_cong', 'Đạt điểm 8 – 9', 0.5, 'hs', 'bac', JSON.stringify({ duoi5: 0.5, tu5: 3 }), 'Dưới 5 HS: 0,5 điểm/HS · từ 5 HS: 3 điểm', 1, 0, 0, 0],
  ['GIO_TOT', 'hoctap_cong', 'Giờ học xếp loại Tốt (nhập ở bảng giờ học)', 3, 'gio', 'gio', null, '3 điểm/1 giờ', 1, 0, 0, 0],
  ['GIO_KHA', 'hoctap_cong', 'Giờ học xếp loại Khá (nhập ở bảng giờ học)', 2, 'gio', 'gio', null, '2 điểm/1 giờ', 1, 0, 0, 0],
  ['GIO_TOT_100', 'hoctap_cong', '100% giờ học Tốt trong tuần (hệ thống tự cộng)', 5, 'lop', 'tu_dong', null, '5 điểm/1 tuần', 1, 0, 0, 0],
];

// [ma, muc, ten, diem, theo_doi, cam_quy_doi, tu_dong]   (điểm âm = trừ, dương = cộng)
const GVCN = [
  ['I.1', 'I. Hồ sơ, sổ sách', 'Không có sổ kế hoạch chủ nhiệm', -50, 'BGH', 1, 0],
  ['I.2', 'I. Hồ sơ, sổ sách', 'Có sổ kế hoạch chủ nhiệm nhưng lập không chi tiết, không đầy đủ', -10, 'BGH', 0, 0],
  ['I.3', 'I. Hồ sơ, sổ sách', 'Không có KH tổ chức hoạt động NGLL, TN và Hướng nghiệp theo quy định', -30, 'BGH', 1, 0],
  ['I.4', 'I. Hồ sơ, sổ sách', 'Cập nhật thông tin học sinh trên Vnedu không đúng quy định / thời gian / lần nhắc', -5, 'BGH', 0, 0],
  ['I.5', 'I. Hồ sơ, sổ sách', 'Không kiểm diện học sinh trên Vnedu theo quy định / 1 lần nhắc', -5, 'BGH', 0, 0],
  ['I.6', 'I. Hồ sơ, sổ sách', 'Không có đầy đủ hồ sơ kỷ luật, khen thưởng học sinh', -5, 'BGH', 0, 0],
  ['I.7', 'I. Hồ sơ, sổ sách', 'Lớp đánh mất sổ ghi đầu bài', -20, 'BGH', 0, 0],
  ['I.8', 'I. Hồ sơ, sổ sách', 'Nộp hồ sơ chủ nhiệm, kế hoạch, giấy xác nhận chế độ ưu tiên không đúng hạn', -5, 'BGH', 0, 0],
  ['II.1', 'II. Nề nếp, kiêm nhiệm', 'Bỏ việc tổ chức họp phụ huynh tại lớp, không báo lãnh đạo / 1 lần', -50, 'BGH', 1, 0],
  ['II.2', 'II. Nề nếp, kiêm nhiệm', 'Nghỉ họp phụ huynh được Hiệu trưởng đồng ý (họp bù)', -1, 'BGH', 0, 0],
  ['II.3', 'II. Nề nếp, kiêm nhiệm', 'Vắng họp chủ nhiệm không phép / lần', -5, 'BGH', 0, 0],
  ['II.4', 'II. Nề nếp, kiêm nhiệm', 'Vắng họp chủ nhiệm được BGH đồng ý / lần', -1, 'BGH', 0, 0],
  ['II.5', 'II. Nề nếp, kiêm nhiệm', 'Vắng mặt chỉ đạo hoạt động tập thể, lao động của lớp (không phép)', -5, 'BGH', 0, 0],
  ['II.6', 'II. Nề nếp, kiêm nhiệm', 'Vắng mặt chỉ đạo hoạt động tập thể, lao động của lớp (được BGH đồng ý)', -1, 'BGH', 0, 0],
  ['III.1', 'III. Giáo dục HS thực hiện nề nếp', 'Không phổ biến nội quy, thông đạt của nhà trường đến HS / lần', -5, 'BGH', 0, 0],
  ['III.2', 'III. Giáo dục HS thực hiện nề nếp', 'Không nắm chính xác thông tin bỏ học, nghỉ học khi BGH kiểm tra / lần', -3, 'BGH', 0, 0],
  ['III.3', 'III. Giáo dục HS thực hiện nề nếp', 'Không làm việc với PHHS khi HS vi phạm lỗi hệ thống hoặc nghiêm trọng / lần', -5, 'BGH', 0, 0],
  ['III.4', 'III. Giáo dục HS thực hiện nề nếp', 'Lớp chủ nhiệm tập trung muộn', -1, 'Đoàn trường', 0, 0],
  ['IV.1', 'IV. Hoạt động ngoại khoá', 'Không chỉ đạo HS tổ chức HĐNK (NGLL và HN) / lần', -5, 'Đoàn trường', 0, 0],
  ['IV.2', 'IV. Hoạt động ngoại khoá', 'Lớp chủ nhiệm không tham gia HĐNGLL do Đoàn trường chỉ đạo / lần', -5, 'Đoàn trường', 0, 0],
  ['IV.3', 'IV. Hoạt động ngoại khoá', 'Nội dung HĐNGLL không đạt yêu cầu / lần', -2, 'Đoàn trường', 0, 0],
  ['IV.4', 'IV. Hoạt động ngoại khoá', 'Lớp chủ nhiệm không tham gia hội thi, phong trào do Đoàn trường, nhà trường phát động / đợt (tự tính từ module Hoạt động & hội thi)', -5, 'Đoàn trường', 0, 1],
  ['V.1', 'V. Kết quả công tác chủ nhiệm', 'Lao động không đạt / 1 lần (phụ trách lao động) (tự tính từ module Lao động)', -3, 'Ban LĐ', 0, 1],
  ['VI.1', 'VI. Điểm cộng', 'Thi chất lượng chung: tiến bộ 1 bậc +2, 2 bậc +4, 3 bậc +6… (tự tính từ module Chất lượng thi)', 2, 'Chuyên môn', 0, 1],
  ['VI.2a', 'VI. Điểm cộng', 'Tham gia công tác Đoàn đầy đủ trong học kỳ', 1, 'Đoàn trường', 0, 0],
  ['VI.2b', 'VI. Điểm cộng', 'Giải một nội dung theo khối: nhất 2,5 · nhì 2 · ba 1,5 · KK 1 · trên TB khối 0,5 (tự tính từ module Hoạt động & hội thi)', 0, 'Đoàn trường', 0, 1],
  ['VI.3', 'VI. Điểm cộng', 'Xung phong tổ chức/tham gia ngoại khoá đạt loại tốt / lần (tự tính từ module Hoạt động & hội thi)', 2, 'Đoàn trường', 0, 1],
  ['VI.4', 'VI. Điểm cộng', 'Hồ sơ chủ nhiệm tốt / đợt kiểm tra', 5, 'BGH', 0, 0],
  ['VI.5', 'VI. Điểm cộng', 'Làm tốt công tác xã hội hoá (theo kế hoạch của nhà trường)', 5, 'BGH', 0, 0],
  ['VI.6', 'VI. Điểm cộng', 'Thứ tự lớp chủ nhiệm theo khối: xếp thứ 6 = 0; mỗi bậc tăng +0,5, mỗi bậc giảm −0,5 (tự tính từ xếp hạng học kỳ)', 0, 'Đoàn trường', 0, 1],
];

const SQL_LOI = 'INSERT INTO danh_muc_loi (ma,nhom,ten,diem,don_vi,kieu,tham_so,ghi_chu,muc_do,ky_luat,dien_thoai,phap_luat,thu_tu) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)';

// CSDL đã có từ trước: chỉ thêm các lỗi mới của danh mục (không đụng vào lỗi cũ, kể cả khi Đoàn đã chỉnh điểm).
function boSungLoiMoi() {
  // đổi tên hiển thị hai loại giờ học theo cách gọi mới (Đạt / Chưa đạt); chỉ đổi nếu chưa ai sửa tên
  db.run("UPDATE danh_muc_loi SET ten = ? WHERE ma = 'GIO_TB' AND ten = ?", 'Giờ học xếp loại Đạt - Đ (nhập ở bảng giờ học)', 'Giờ học xếp loại Trung bình (nhập ở bảng giờ học)');
  db.run("UPDATE danh_muc_loi SET ten = ? WHERE ma = 'GIO_YEU' AND ten = ?", 'Giờ học xếp loại Chưa đạt - CĐ (nhập ở bảng giờ học)', 'Giờ học xếp loại Yếu (nhập ở bảng giờ học)');
  // sếp chốt 15/11/2026: mũ bảo hiểm trừ 10 điểm (không phải 2); chỉ đổi nếu Đoàn chưa tự chỉnh khác 2
  db.run("UPDATE danh_muc_loi SET diem = 10, ghi_chu = ? WHERE ma = 'MU_BH' AND diem = 2", '10 điểm/1 HS/1 lần (theo tiêu chí vi phạm luật giao thông; Đoàn trường bổ sung tuần 7, 2026-2027)');
  const co = new Set(db.all('SELECT ma FROM danh_muc_loi').map((r) => r.ma));
  const moi = LOI.filter((r) => !co.has(r[0]));
  if (!moi.length) return;
  let tt = db.get('SELECT MAX(thu_tu) n FROM danh_muc_loi').n || 0;
  db.tx(() => moi.forEach((r) => db.run(SQL_LOI, ...r, ++tt)));
}

/** Một lần duy nhất: đánh dấu các lỗi ở cổng trường, tập trung, vệ sinh là "chỉ lớp trực tuần / BCH ghi" (sếp chốt 05/11/2026).
 *  Sau đó admin tự bật/tắt ở Cấu hình & danh mục (cột Trực ghi), không ghi đè nữa. */
function datMacDinhChiTruc() {
  if (!db.all('PRAGMA table_info(danh_muc_loi)').some((c) => c.name === 'chi_truc')) db.exec('ALTER TABLE danh_muc_loi ADD COLUMN chi_truc INTEGER NOT NULL DEFAULT 0');
  if (db.get("SELECT 1 FROM cau_hinh WHERE khoa = 'da_dat_chi_truc'")) return;
  db.run("UPDATE danh_muc_loi SET chi_truc = 1 WHERE ma IN ('MUON_KP','MUON_CP','TRANG_PHUC','MU_BH','DI_XE_SAN','TT_CA_NHAN','TT_TAP_THE','LOP_VAO_MUON','TRUC_NHAT','CAY_VUON')");
  db.run("INSERT INTO cau_hinh VALUES ('da_dat_chi_truc', 'true')");
}

function seed() {
  if (db.get('SELECT COUNT(*) n FROM cau_hinh').n > 0) { boSungLoiMoi(); datMacDinhChiTruc(); return false; }
  db.tx(() => {
    for (const [k, v] of Object.entries(CAU_HINH)) db.run('INSERT INTO cau_hinh VALUES (?,?)', k, JSON.stringify(v));
    LOI.forEach((r, i) => db.run(SQL_LOI, ...r, i + 1));
    GVCN.forEach((r, i) => db.run(
      'INSERT INTO tieu_chi_gvcn (ma,muc,ten,diem,theo_doi,cam_quy_doi,tu_dong,thu_tu) VALUES (?,?,?,?,?,?,?,?)', ...r, i + 1));
    // 33 lớp: 10A1–A11, 11A1–A11, 12A1–A11. Lớp chọn theo Tiêu chí HS 2026-2027 (phần học tập).
    const chon = { 10: [1, 2, 5, 6, 11], 11: [1, 2, 6], 12: [1, 2, 11] };
    // Tiêu chí HS chỉ nói "nhóm A / nhóm B" mà không nêu tên lớp; để trống cho cả 3 khối, nhà trường tự chọn.
    let tt = 0;
    for (const khoi of [10, 11, 12]) for (let i = 1; i <= 11; i++) {
      const nhom = '';
      db.run('INSERT INTO lop (id,khoi,ten,nhom,lop_chon,thu_tu) VALUES (?,?,?,?,?,?)',
        `${khoi}A${i}`, khoi, `${khoi}A${i}`, nhom, chon[khoi].includes(i) ? 1 : 0, ++tt);
    }
  });
  datMacDinhChiTruc();
  return true;
}

module.exports = { seed, CAU_HINH };
