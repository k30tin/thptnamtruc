'use strict';
// LỊCH NĂM HỌC: tạo các tuần (thứ Hai → Chủ nhật), tự đánh dấu tuần nghỉ Tết và tuần dự phòng (không tính điểm).
// Năm học có 35 tuần thực học; lịch từ khai giảng đến kết thúc kéo dài khoảng 37 tuần (gồm dự phòng, nghỉ Tết).
const { HttpError } = require('./http');

const TUAN_THUC_HOC = 35;
const TONG_TUAN_GOI_Y = 37;

// Mùng 1 Tết Nguyên đán các năm tới (để gợi ý khoảng nghỉ Tết; sếp vẫn sửa theo lịch của Sở).
const MUNG_1_TET = { 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03', 2031: '2031-01-23', 2032: '2032-02-11', 2033: '2033-01-31', 2034: '2034-02-19', 2035: '2035-02-08' };

const ngay = (s) => new Date(s + 'T00:00:00');
const chuoiNgay = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const congNgay = (s, n) => { const d = ngay(s); d.setDate(d.getDate() + n); return chuoiNgay(d); };

/** Gợi ý cho năm học bắt đầu năm `nam` (VD 2027 → 2027-2028): thứ Hai tuần 1 và khoảng nghỉ Tết. */
function goiY(nam) {
  const d = ngay(`${nam}-09-05`); // khai giảng 5/9: tuần 1 bắt đầu từ thứ Hai gần nhất (từ 5/9 trở đi)
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  const tet = MUNG_1_TET[nam + 1];
  return {
    nam_hoc: `${nam}-${nam + 1}`, bat_dau: chuoiNgay(d), so_tuan: TONG_TUAN_GOI_Y, so_tuan_ky_1: 18,
    tet_tu: tet ? congNgay(tet, -5) : '', tet_den: tet ? congNgay(tet, 8) : '', mung_1_tet: tet || '',
  };
}

/**
 * Tính trước danh sách tuần (chưa ghi CSDL).
 * Tuần có từ 3 ngày học (thứ Hai → thứ Bảy) rơi vào khoảng nghỉ Tết thì không tính điểm.
 * du_phong: các số tuần dự phòng (không tính điểm).
 */
function lapLich({ bat_dau, so_tuan, so_tuan_ky_1, tet_tu, tet_den, du_phong = [] }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(bat_dau || ''))) throw new HttpError(400, 'Cần chọn ngày thứ Hai của tuần 1');
  if (ngay(bat_dau).getDay() !== 1) throw new HttpError(400, 'Ngày bắt đầu tuần 1 phải là thứ Hai');
  const n = Number(so_tuan); const k1 = Number(so_tuan_ky_1);
  if (!Number.isInteger(n) || n < 1 || n > 45) throw new HttpError(400, 'Tổng số tuần từ 1 đến 45');
  if (!Number.isInteger(k1) || k1 < 1 || k1 > n) throw new HttpError(400, 'Số tuần học kỳ I không hợp lệ');
  const coTet = tet_tu && tet_den;
  if (coTet && tet_den < tet_tu) throw new HttpError(400, 'Ngày kết thúc nghỉ Tết phải sau ngày bắt đầu');
  const dp = new Set((Array.isArray(du_phong) ? du_phong : String(du_phong || '').split(/[,;\s]+/)).map(Number).filter((x) => Number.isInteger(x) && x > 0));
  const tuans = [];
  for (let i = 0; i < n; i++) {
    const tu = congNgay(bat_dau, i * 7); const den = congNgay(tu, 6);
    let ngayTet = 0;
    if (coTet) for (let j = 0; j < 6; j++) { const d = congNgay(tu, j); if (d >= tet_tu && d <= tet_den) ngayTet++; }
    const t = { so_tuan: i + 1, hoc_ky: i < k1 ? 1 : 2, tu_ngay: tu, den_ngay: den, tinh_diem: 1, ghi_chu: '' };
    if (ngayTet >= 3) { t.tinh_diem = 0; t.ghi_chu = 'Nghỉ Tết Nguyên đán'; } else if (ngayTet) t.ghi_chu = `Có ${ngayTet} ngày nghỉ Tết`;
    if (dp.has(t.so_tuan)) { t.tinh_diem = 0; t.ghi_chu = t.ghi_chu ? `${t.ghi_chu}; tuần dự phòng` : 'Tuần dự phòng'; }
    tuans.push(t);
  }
  const thucHoc = tuans.filter((t) => t.tinh_diem).length;
  const canhBao = [];
  if (thucHoc !== TUAN_THUC_HOC) canhBao.push(`Lịch có ${thucHoc} tuần tính điểm (thực học), khác ${TUAN_THUC_HOC} tuần theo khung của Bộ. Sếp kiểm tra lại khoảng nghỉ Tết, tuần dự phòng hoặc tổng số tuần.`);
  if (!coTet) canhBao.push('Chưa nhập khoảng nghỉ Tết: các tuần nghỉ Tết vẫn đang được tính điểm.');
  return { tuans, thuc_hoc: thucHoc, ket_thuc: tuans[tuans.length - 1].den_ngay, canh_bao: canhBao };
}

/** Ghi lịch vào CSDL (bảng tuần phải đang trống). Gọi bên trong db.tx. */
function ghiLich(db, lich) {
  if (db.get('SELECT COUNT(*) n FROM tuan').n) throw new HttpError(400, 'Đã có lịch tuần, không tạo chồng lên được');
  for (const t of lich.tuans) db.run('INSERT INTO tuan (so_tuan,hoc_ky,tu_ngay,den_ngay,tinh_diem,ghi_chu) VALUES (?,?,?,?,?,?)', t.so_tuan, t.hoc_ky, t.tu_ngay, t.den_ngay, t.tinh_diem, t.ghi_chu);
}

module.exports = { goiY, lapLich, ghiLich, TUAN_THUC_HOC, TONG_TUAN_GOI_Y };
