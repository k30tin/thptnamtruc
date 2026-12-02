'use strict';
// Các công thức thi đua THUẦN (không đụng CSDL) — dễ kiểm thử, tách riêng để tránh sai sót.
// Căn cứ: Tiêu chí đánh giá – xếp loại thi đua các lớp và GVCN năm học 2026-2027 (QĐ 174/QĐ-THPT NT).

const lamTron = (x, n = 2) => (x == null || Number.isNaN(x)) ? null : Math.round((x + Number.EPSILON) * 10 ** n) / 10 ** n;

/** Điểm của 1 dòng ghi nhận theo quy tắc `rule` với số lượng n. Mọi kết quả ≥ 0 (dấu trừ/cộng do nhóm quyết định). */
function diemMuc(rule, n) {
  n = Number(n) || 0;
  if (n <= 0 || !rule) return 0;
  if (rule.kieu === 'tu_dong') return 0;
  if (rule.kieu === 'bac') {
    const t = typeof rule.tham_so === 'string' ? JSON.parse(rule.tham_so) : (rule.tham_so || {});
    if (n < 5) return n * t.duoi5;
    if (n <= 10) return t.tu5;
    return t.tu11 ?? t.tu5;
  }
  return rule.diem * n;
}

/** Cộng dồn số lượng theo mã lỗi rồi mới tính (để các mức "bậc" tính trên tổng số HS trong tuần). */
function gomTheoMa(records) {
  const m = new Map();
  for (const r of records) m.set(r.ma_loi, (m.get(r.ma_loi) || 0) + (Number(r.so_luong) || 0));
  return m;
}

/** ĐIỂM NỀ NẾP TUẦN = (A) − (B) + (C). */
function tinhNeNep({ rules, records, goc = 100 }) {
  let B = 0, C = 0;
  const chiTiet = [];
  let coHsViPham = false;
  for (const [ma, n] of gomTheoMa(records)) {
    const rule = rules[ma];
    if (!rule) continue;
    const d = diemMuc(rule, n);
    if (rule.nhom === 'nenep_tru') { B += d; chiTiet.push({ ma, ten: rule.ten, so_luong: n, diem: -d }); if (rule.don_vi === 'hs') coHsViPham = true; }
    else if (rule.nhom === 'nenep_cong') { C += d; chiTiet.push({ ma, ten: rule.ten, so_luong: n, diem: d }); }
  }
  const auto = rules.CA_TUAN_KHONG_VP;
  if (auto && !coHsViPham) { C += auto.diem; chiTiet.push({ ma: auto.ma, ten: auto.ten, so_luong: 1, diem: auto.diem, tu_dong: true }); }
  return { goc, tru: lamTron(B), cong: lamTron(C), con_lai: lamTron(goc - B + C), chi_tiet: chiTiet };
}

/** ĐIỂM HỌC TẬP TUẦN = hệ số × [(A) − (B) + (C)] / tổng số giờ thực học; (A) = 100.
 *  Sổ tự quản nộp muộn hoặc kê khai không chính xác → 0 điểm. */
function tinhHocTap({ rules, records, gio, heSo, goc = 100, nhan = 10 }) {
  let B = 0, C = 0;
  const chiTiet = [];
  for (const [ma, n] of gomTheoMa(records)) {
    const rule = rules[ma];
    if (!rule) continue;
    const d = diemMuc(rule, n);
    if (rule.nhom === 'hoctap_tru') { B += d; chiTiet.push({ ma, ten: rule.ten, so_luong: n, diem: -d }); }
    else if (rule.nhom === 'hoctap_cong') { C += d; chiTiet.push({ ma, ten: rule.ten, so_luong: n, diem: d }); }
  }
  const g = gio || { tong_gio: 0, gio_tot: 0, gio_kha: 0, gio_tb: 0, gio_yeu: 0, nop_so_dung_han: 1, ke_khai_sai: 0 };
  const them = (ma, soGio, dau) => {
    const rule = rules[ma];
    if (!rule || !soGio) return;
    const d = rule.diem * soGio;
    if (dau < 0) B += d; else C += d;
    chiTiet.push({ ma, ten: rule.ten, so_luong: soGio, diem: dau * d });
  };
  them('GIO_TB', g.gio_tb, -1); them('GIO_YEU', g.gio_yeu, -1);
  them('GIO_TOT', g.gio_tot, 1); them('GIO_KHA', g.gio_kha, 1);
  const auto = rules.GIO_TOT_100;
  if (auto && g.tong_gio > 0 && g.gio_tot >= g.tong_gio) { C += auto.diem; chiTiet.push({ ma: auto.ma, ten: auto.ten, so_luong: 1, diem: auto.diem, tu_dong: true }); }

  const tongTho = goc - B + C;
  let diemHocTap = 0, canhBao = null;
  if (g.nop_so_dung_han === 0 || g.ke_khai_sai === 1) canhBao = 'Nộp sổ tự quản muộn hoặc kê khai sai → học tập tuần = 0';
  else if (!(g.tong_gio > 0)) canhBao = 'Chưa nhập tổng số giờ thực học trong tuần';
  else diemHocTap = heSo * tongTho / g.tong_gio;
  return {
    goc, tru: lamTron(B), cong: lamTron(C), tong_tho: lamTron(tongTho), tong_gio: g.tong_gio, he_so: heSo,
    diem: lamTron(diemHocTap), diem_nhan: lamTron(diemHocTap * nhan), canh_bao: canhBao, chi_tiet: chiTiet,
  };
}

/** Xếp hạng kiểu thể thao (1,2,2,4…), điểm cao hơn → hạng nhỏ hơn. Trả về Map id→hạng. */
function xepHang(items, laySo, laId = (x) => x.id) {
  const ds = items.filter((x) => laySo(x) != null).sort((a, b) => laySo(b) - laySo(a));
  const out = new Map();
  ds.forEach((x, i) => {
    out.set(laId(x), i > 0 && laySo(x) === laySo(ds[i - 1]) ? out.get(laId(ds[i - 1])) : i + 1);
  });
  return out;
}

/** Điểm lớp từ giải hội thi/hoạt động. Mỗi nội dung chỉ tính giải cao nhất (mỗi dòng đã là 1 nội dung). */
function diemHoatDong(ketQua, cfg, loai /* 'lop' | 'gvcn' */) {
  const bang = loai === 'lop' ? cfg.giai_lop : cfg.giai_gvcn;
  if (bang[ketQua] != null) return bang[ketQua];
  if (ketQua === 'tham_gia') return loai === 'lop' ? 3 : 0; // Không có giải (1.42.0): lớp có tham gia nhưng xếp thấp vẫn +3 như bậc thấp nhất; GVCN không cộng
  if (ketQua === 'nam') return loai === 'lop' ? 3 : 0.5; // Giải năm (1.41.0): mặc định như bậc thấp nhất, sếp chỉnh ở Cấu hình
  if (ketQua === 'xung_phong') return loai === 'lop' ? cfg.xung_phong : 2;
  if (ketQua === 'khong_tham_gia') return loai === 'lop' ? cfg.khong_tham_gia : 0;
  return 0;
}

/** Điểm GVCN theo thứ tự lớp trong khối: hạng 6 = 0; mỗi bậc tăng +0,5, giảm −0,5. */
function diemTheoHang(hang, cfg) {
  if (hang == null) return 0;
  return (cfg.moc_hang_gvcn - hang) * cfg.buoc_hang_gvcn;
}

/** Quy đổi điểm GVCN theo thứ hạng toàn trường (điều kiện: ≥100 điểm và không vi phạm I.1, I.3, II.1). */
function quyDoiGvcn(tong, hang, biCam, cfg) {
  if (biCam) return { diem: tong, ly_do: 'Vi phạm mục I.1 / I.3 / II.1 – không được quy đổi' };
  if (tong < 100) return { diem: tong, ly_do: 'Dưới 100 điểm – giữ điểm thực' };
  const bac = cfg.quy_doi_gvcn.find((b) => hang <= b.den);
  return { diem: bac ? bac.diem : 100, ly_do: '' };
}

/** Bậc tăng/giảm chất lượng thi: hạng mốc − hạng hiện tại (dương = tăng bậc). */
function bacTangGiam(hangMoc, hangNay) {
  if (hangMoc == null || hangNay == null) return null;
  return hangMoc - hangNay;
}

/** Điều kiện lớp tiên tiến (Mục C). Trả về từng tiêu chuẩn + kết luận. */
function xetTienTien(x, cfg) {
  const ts = [];
  const them = (so, ten, dat, chiTiet) => ts.push({ so, ten, dat, chi_tiet: chiTiet });
  them(1, `Điểm thi đua xếp từ hạng 1 đến ${cfg.top_tien_tien} trong khối`, x.hang != null && x.hang <= cfg.top_tien_tien, x.hang == null ? 'chưa có hạng' : `hạng ${x.hang}`);
  const loiNang = x.so_hs_ky_luat + x.so_hs_dien_thoai + x.so_hs_phap_luat;
  them(2, 'Không HS bị kỷ luật từ cảnh cáo trở lên, không dùng điện thoại trong giờ, không vi phạm giao thông/pháp luật bị công an xử lý', loiNang === 0,
    `kỷ luật: ${x.so_hs_ky_luat} · điện thoại: ${x.so_hs_dien_thoai} · giao thông/pháp luật: ${x.so_hs_phap_luat}`);
  them(3, 'Công tác Đoàn xếp loại A', x.cong_tac_doan === 'A', x.cong_tac_doan || 'chưa nhập');
  them(4, `HS hạnh kiểm Tốt từ ${cfg.hk_tot_min}% và không có HS Chưa đạt`,
    x.tl_hk_tot != null && x.tl_hk_tot >= cfg.hk_tot_min && (x.tl_hk_cd === 0),
    x.tl_hk_tot == null ? 'chưa nhập' : `Tốt ${x.tl_hk_tot}% · Chưa đạt ${x.tl_hk_cd ?? '—'}%`);
  const nguong = x.nhom === 'A' ? cfg.hl_a_min : x.nhom === 'B' ? cfg.hl_b_min : null;
  them(5, `HS học lực Giỏi + Khá từ ${cfg.hl_a_min}% (nhóm A) / ${cfg.hl_b_min}% (nhóm B)`,
    nguong != null && x.tl_hl_tot_kha != null && x.tl_hl_tot_kha >= nguong,
    nguong == null ? 'lớp chưa xác định nhóm A/B' : (x.tl_hl_tot_kha == null ? 'chưa nhập' : `${x.tl_hl_tot_kha}% (ngưỡng ${nguong}%)`));
  them(6, 'Chất lượng thi giữ bậc hoặc tăng bậc', x.bac_chat_luong != null && x.bac_chat_luong >= 0,
    x.bac_chat_luong == null ? 'chưa nhập' : (x.bac_chat_luong >= 0 ? `+${x.bac_chat_luong} bậc` : `${x.bac_chat_luong} bậc`));
  const thieuSoLieu = ts.some((t) => /chưa/.test(t.chi_tiet));
  return { tieu_chuan: ts, dat: ts.every((t) => t.dat), thieu_so_lieu: thieuSoLieu };
}

module.exports = { lamTron, diemMuc, gomTheoMa, tinhNeNep, tinhHocTap, xepHang, diemHoatDong, diemTheoHang, quyDoiGvcn, bacTangGiam, xetTienTien };
