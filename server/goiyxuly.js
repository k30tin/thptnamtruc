'use strict';
// DÙNG CHUNG (tách riêng 1.67.0): gợi ý biện pháp xử lý học sinh vi phạm. Module Học sinh và trang công khai cùng dùng, không phụ thuộc nhau.
const db = require('./db');
const E = require('./engine');

const monthKey = (ngay) => ngay.slice(0, 7);

/**
 * Gợi ý biện pháp theo Quy định xử lý HS vi phạm (Điều 3, 5, 6, 7…): chỉ có 3 biện pháp Nhắc nhở → Phê bình → Yêu cầu viết bản tự kiểm điểm.
 * Đây là GỢI Ý để GVCN xem xét; người có thẩm quyền quyết định.
 */
function goiYXuLy(hsMa, choHs = false) {
  const cfg = E.layCauHinh();
  const ds = db.all(`SELECT g.ngay, g.ma_loi, d.ten, d.muc_do FROM ghi_nhan g JOIN danh_muc_loi d ON d.ma = g.ma_loi
    WHERE g.hs_ma = ? AND g.da_xoa = 0 AND d.nhom LIKE '%_tru'`, hsMa);
  const out = [];
  const theoThang = new Map();
  for (const g of ds) { const k = monthKey(g.ngay); (theoThang.get(k) || theoThang.set(k, []).get(k)).push(g); }
  for (const [thang, arr] of theoThang) {
    const muon = arr.filter((g) => g.ma_loi === 'MUON_KP' || g.ma_loi === 'MUON_CP').length;
    const nghi = arr.filter((g) => g.ma_loi === 'NGHI_KP').length;
    if (muon > cfg.nguong_muon_kiem_diem) out.push({ thang, noi_dung: `Đi muộn ${muon} lần/tháng`, bien_phap: 'Mời cha mẹ đến trường trao đổi; yêu cầu viết bản tự kiểm điểm có xác nhận của gia đình', muc: 3 });
    else if (muon >= cfg.nguong_muon_phe_binh) out.push({ thang, noi_dung: `Đi muộn ${muon} lần/tháng`, bien_phap: 'Phê bình trong giờ sinh hoạt lớp; thông báo cho phụ huynh', muc: 2 });
    if (nghi >= cfg.nguong_nghi_kp_phe_binh) out.push({ thang, noi_dung: `Nghỉ không phép ${nghi} buổi/tháng`, bien_phap: 'Phê bình trước lớp; mời cha mẹ làm việc; yêu cầu viết bản tự kiểm điểm', muc: 3 });
    const nang = arr.filter((g) => g.muc_do === 3);
    if (nang.length) out.push({ thang, noi_dung: [...new Set(nang.map((g) => g.ten))].join('; '), bien_phap: 'Vi phạm mức độ 3: yêu cầu viết bản tự kiểm điểm có cam kết của cha mẹ; Hiệu trưởng quyết định việc áp dụng biện pháp', muc: 3 });
  }
  return choHs ? out.map(({ thang, noi_dung, bien_phap }) => ({ thang, noi_dung, bien_phap })) : out;
}

module.exports = { goiYXuLy };
