'use strict';
// Bộ máy tính toán: đọc dữ liệu từ CSDL rồi áp dụng các công thức trong scoring.js.
const db = require('./db');
const S = require('./scoring');

function layCauHinh() {
  const o = {};
  for (const r of db.all('SELECT khoa, gia_tri FROM cau_hinh')) o[r.khoa] = JSON.parse(r.gia_tri);
  return o;
}
function layQuyTac() {
  const m = {};
  for (const r of db.all('SELECT * FROM danh_muc_loi')) m[r.ma] = r;
  return m;
}
const dsLop = () => db.all('SELECT * FROM lop ORDER BY thu_tu');

/** Tổng hợp 1 tuần cho toàn bộ 33 lớp. */
function tinhTuan(tuanId, ctx = {}) {
  const cfg = ctx.cfg || layCauHinh();
  const rules = ctx.rules || layQuyTac();
  const lops = ctx.lops || dsLop();
  const tuan = db.get('SELECT * FROM tuan WHERE id = ?', tuanId);
  if (!tuan) return null;
  const ghi = db.all('SELECT * FROM ghi_nhan WHERE tuan_id = ? AND da_xoa = 0', tuanId);
  const gio = new Map(db.all('SELECT * FROM hoc_tap_tuan WHERE tuan_id = ?', tuanId).map((r) => [r.lop_id, r]));
  const de = new Map(db.all('SELECT * FROM ghi_de_tuan WHERE tuan_id = ?', tuanId).map((r) => [r.lop_id, r]));
  // 1.36.0: báo cáo lớp tự nhập tuần này chưa duyệt → Tổng hợp nhắc "chờ duyệt" thay vì chỉ ghi "chưa nhập" (web chỉ cộng số liệu ĐÃ DUYỆT)
  let bcTT = new Map();
  try { bcTT = new Map(db.all('SELECT lop_id, trang_thai FROM bao_cao_lop WHERE tuan_id = ?', tuanId).map((r) => [r.lop_id, r.trang_thai])); } catch { /* chưa có bảng báo cáo lớp */ }
  const rows = lops.map((l) => {
    const recs = ghi.filter((g) => g.lop_id === l.id);
    const nn = S.tinhNeNep({ rules, records: recs, goc: cfg.diem_goc });
    const ht = S.tinhHocTap({
      rules, records: recs, gio: gio.get(l.id), heSo: l.lop_chon ? cfg.he_so_lop_chon : cfg.he_so_dai_tra,
      goc: cfg.diem_goc, nhan: cfg.nhan_hoc_tap,
    });
    const g = de.get(l.id);
    const nenep = g && g.nenep != null ? g.nenep : nn.con_lai;
    const hoctap = g && g.hoctap != null ? g.hoctap : ht.diem_nhan;
    return {
      lop_id: l.id, khoi: l.khoi, ten: l.ten, lop_chon: l.lop_chon,
      nenep, hoctap, tong: S.lamTron(nenep + hoctap),
      nenep_ct: nn, hoctap_ct: ht, ghi_de: g ? { nenep: g.nenep, hoctap: g.hoctap, ly_do: g.ly_do } : null,
      chua_nhap: recs.length === 0 && !gio.has(l.id),
      bc_trang_thai: bcTT.get(l.id) || '', // nhap | cho_duyet | tra_lai | da_duyet | ''
      la_lop_truc: tuan.lop_truc === l.id,
    };
  });
  ganHang(rows, 'tong', 'hang_khoi', 'hang_truong');
  const hn = new Map(); const hh = new Map();
  for (const khoi of [10, 11, 12]) {
    const nhom = rows.filter((r) => r.khoi === khoi);
    S.xepHang(nhom, (x) => x.nenep, (x) => x.lop_id).forEach((v, k) => hn.set(k, v));
    S.xepHang(nhom, (x) => x.hoctap, (x) => x.lop_id).forEach((v, k) => hh.set(k, v));
  }
  rows.forEach((r) => { r.hang_nenep = hn.get(r.lop_id); r.hang_hoctap = hh.get(r.lop_id); });
  return { tuan, ds: rows };
}

/** Gán hạng trong khối (hang_khoi) và toàn trường (hang_truong) cho danh sách theo trường `khoa`. */
function ganHang(rows, khoa, tenKhoi = 'hang_khoi', tenTruong = 'hang_truong') {
  const theoKhoi = new Map();
  for (const khoi of [10, 11, 12]) {
    S.xepHang(rows.filter((r) => r.khoi === khoi), (x) => x[khoa], (x) => x.lop_id).forEach((v, k) => theoKhoi.set(k, v));
  }
  const toanTruong = S.xepHang(rows, (x) => x[khoa], (x) => x.lop_id);
  rows.forEach((r) => { r[tenKhoi] = theoKhoi.get(r.lop_id); if (tenTruong) r[tenTruong] = toanTruong.get(r.lop_id); });
}

/** Cộng điểm các tuần (đã chọn) cho từng lớp. Nếu có tuần học trực tuyến thì lấy điểm trung bình theo số tuần thực học. */
function congTuan(dsTuan, ctx) {
  const lops = ctx.lops;
  const tong = new Map(lops.map((l) => [l.id, 0]));
  const tungTuan = [];
  for (const t of dsTuan) {
    const kq = tinhTuan(t.id, ctx);
    tungTuan.push({ tuan: t, ds: kq.ds });
    for (const r of kq.ds) tong.set(r.lop_id, tong.get(r.lop_id) + r.tong);
  }
  const trungBinh = dsTuan.some((t) => t.che_do === 'online');
  const chia = trungBinh && dsTuan.length ? dsTuan.length : 1;
  return { tong, tungTuan, trungBinh, soTuan: dsTuan.length, chia };
}

/** Chỉ cộng các tuần đã có số liệu hoặc đã công bố; tuần tương lai chưa nhập không làm sai tổng. */
function dsTuanTinh(dieuKien, params, chiCongBo) {
  const coSoLieu = `(cong_bo = 1 OR EXISTS (SELECT 1 FROM hoc_tap_tuan h WHERE h.tuan_id = tuan.id)
    OR EXISTS (SELECT 1 FROM ghi_nhan g WHERE g.tuan_id = tuan.id AND g.da_xoa = 0))`;
  return db.all(`SELECT * FROM tuan WHERE tinh_diem = 1 AND ${coSoLieu} AND ${dieuKien}${chiCongBo ? ' AND cong_bo = 1' : ''} ORDER BY so_tuan`, ...params);
}

/** Mỗi học sinh vi phạm quy chế thi / thái độ sai trong kỳ thi chung, mỗi lần: trừ 30 điểm vào tổng học kỳ của lớp (nhà trường chốt 15/11/2026). */
const DIEM_TRU_VI_PHAM_THI = 30;

/** Xếp loại học kỳ: Σ điểm các tuần + điểm hoạt động tập thể (giải hội thi, xung phong, không tham gia). */
function tinhKy(hocKy, chiCongBo = false, ctx = {}) {
  ctx.cfg = ctx.cfg || layCauHinh(); ctx.rules = ctx.rules || layQuyTac(); ctx.lops = ctx.lops || dsLop();
  const dsTuan = dsTuanTinh('hoc_ky = ?', [hocKy], chiCongBo);
  const ct = congTuan(dsTuan, ctx);
  const hd = diemHoatDongLop(hocKy, ctx.cfg);
  // 1.53.0: học sinh vi phạm quy chế thi / thái độ sai trong kỳ thi chung bị trừ thẳng vào TỔNG ĐIỂM HỌC KỲ của lớp (HK I: thi giữa kỳ I + học kỳ I; HK II: giữa kỳ II + học kỳ II)
  const viPhamThi = new Map(db.all(`SELECT lop_id, COUNT(*) n FROM vi_pham_thi WHERE ky_thi IN (${hocKy === 1 ? "'gk1','hk1'" : "'gk2','hk2'"}) AND da_xoa = 0 GROUP BY lop_id`).map((r) => [r.lop_id, r.n]));
  // điểm từng tuần của học kỳ (1.54.0): cột tuần của bảng Tổng hợp → Học kỳ; tuần chưa có số liệu thì để null
  const cacTuan = db.all('SELECT so_tuan FROM tuan WHERE hoc_ky = ? AND tinh_diem = 1 ORDER BY so_tuan', hocKy).map((t) => t.so_tuan);
  const diemTungTuan = new Map(); // so_tuan → Map(lop_id → điểm tuần)
  for (const t of ct.tungTuan) diemTungTuan.set(t.tuan.so_tuan, new Map(t.ds.map((r) => [r.lop_id, r.tong])));
  const rows = ctx.lops.map((l) => {
    const tuan = S.lamTron(ct.tong.get(l.id) / ct.chia);
    const hoatDong = hd.get(l.id) || 0;
    const soVp = viPhamThi.get(l.id) || 0; const truThi = soVp * DIEM_TRU_VI_PHAM_THI;
    const tuanDiem = {}; for (const n of cacTuan) tuanDiem[n] = diemTungTuan.has(n) ? S.lamTron(diemTungTuan.get(n).get(l.id) ?? 0) : null;
    return { lop_id: l.id, khoi: l.khoi, ten: l.ten, tuan_diem: tuanDiem, diem_tuan: tuan, diem_hoat_dong: hoatDong, so_vi_pham_thi: soVp, diem_vi_pham_thi: -truThi, tong: S.lamTron(tuan + hoatDong - truThi) };
  });
  ganHang(rows, 'tong');
  return { hoc_ky: hocKy, so_tuan: ct.soTuan, trung_binh: ct.trungBinh, cac_tuan: cacTuan, ds: rows };
}

function diemHoatDongLop(hocKy, cfg) {
  const m = new Map();
  for (const r of db.all('SELECT * FROM hoat_dong WHERE hoc_ky = ? AND da_xoa = 0', hocKy)) {
    m.set(r.lop_id, (m.get(r.lop_id) || 0) + S.diemHoatDong(r.ket_qua, cfg, 'lop'));
  }
  return m;
}

function tinhThang(thang /* YYYY-MM */, chiCongBo = false, ctx = {}) {
  ctx.cfg = ctx.cfg || layCauHinh(); ctx.rules = ctx.rules || layQuyTac(); ctx.lops = ctx.lops || dsLop();
  const dsTuan = dsTuanTinh("substr(tu_ngay,1,7) = ?", [thang], chiCongBo);
  const ct = congTuan(dsTuan, ctx);
  // 1.62.0: liệt kê các tuần của tháng (tuần có ngày bắt đầu trong tháng, có tính điểm) và điểm từng tuần để hiện cột Tuần n trước cột Tổng điểm
  const tuanThang = db.all("SELECT so_tuan, tu_ngay, den_ngay FROM tuan WHERE tinh_diem = 1 AND substr(tu_ngay,1,7) = ? ORDER BY so_tuan", thang);
  const cacTuan = tuanThang.map((t) => t.so_tuan);
  const diemTungTuan = new Map();
  for (const t of ct.tungTuan) diemTungTuan.set(t.tuan.so_tuan, new Map(t.ds.map((r) => [r.lop_id, r.tong])));
  const rows = ctx.lops.map((l) => {
    const tuanDiem = {}; for (const n of cacTuan) tuanDiem[n] = diemTungTuan.has(n) ? S.lamTron(diemTungTuan.get(n).get(l.id) ?? 0) : null;
    return { lop_id: l.id, khoi: l.khoi, ten: l.ten, tuan_diem: tuanDiem, tong: S.lamTron(ct.tong.get(l.id) / ct.chia) };
  });
  ganHang(rows, 'tong');
  return { thang, so_tuan: ct.soTuan, trung_binh: ct.trungBinh, cac_tuan: cacTuan, cac_tuan_ngay: Object.fromEntries(tuanThang.map((t) => [t.so_tuan, [t.tu_ngay, t.den_ngay]])), ds: rows };
}

function tinhNam(chiCongBo = false, ctx = {}) {
  ctx.cfg = ctx.cfg || layCauHinh(); ctx.rules = ctx.rules || layQuyTac(); ctx.lops = ctx.lops || dsLop();
  const k1 = tinhKy(1, chiCongBo, ctx), k2 = tinhKy(2, chiCongBo, ctx);
  const m2 = new Map(k2.ds.map((r) => [r.lop_id, r]));
  const rows = k1.ds.map((r) => ({
    lop_id: r.lop_id, khoi: r.khoi, ten: r.ten, hk1: r.tong, hk2: m2.get(r.lop_id).tong,
    tong: S.lamTron(r.tong + m2.get(r.lop_id).tong),
  }));
  ganHang(rows, 'tong');
  return { ds: rows, hk1: k1, hk2: k2 };
}

/** Kết quả lao động – vệ sinh – bảo vệ CSVC theo học kỳ (xếp hạng theo số lần bị ghi trong biên bản: càng nhiều lần càng xếp cuối). */
function tinhLaoDongVeSinh(hocKy, ctx = {}) {
  const cfg = ctx.cfg || layCauHinh(); const lops = ctx.lops || dsLop();
  const tru = new Map();
  for (const r of db.all(`SELECT v.lop_id, SUM(COALESCE(m.diem, v.diem_tru)) t, COUNT(*) n FROM ve_sinh v JOIN tuan t ON t.id = v.tuan_id
                          LEFT JOIN ghi_nhan g ON g.id = v.ghi_nhan_id AND g.da_xoa = 0 LEFT JOIN danh_muc_loi m ON m.ma = g.ma_loi
                          WHERE t.hoc_ky = ? AND v.da_xoa = 0 GROUP BY v.lop_id`, hocKy)) tru.set(r.lop_id, r);
  const rows = lops.map((l) => {
    const t = tru.get(l.id);
    const diemTru = t ? t.t : 0;
    return { lop_id: l.id, khoi: l.khoi, ten: l.ten, diem_goc: cfg.diem_goc_ld, so_lan: t ? t.n : 0, diem_tru: diemTru, tong: Math.max(0, S.lamTron(cfg.diem_goc_ld - diemTru)) };
  });
  rows.forEach((r) => { r.xep = -r.so_lan; }); // càng nhiều lần bị ghi càng xếp cuối
  ganHang(rows, 'xep', 'hang', null);
  return { hoc_ky: hocKy, ds: rows };
}

/** Các môn của bảng "Thống kê điểm trung bình môn" (mốc bàn giao, học kỳ). Khối 12 có Tin, CN thay cho GDCD ở mẫu của trường, nhưng cho nhập đủ cả. */
const MON = ['TOAN', 'VAN', 'ANH', 'LI', 'HOA', 'SINH', 'SU', 'DIA', 'GDCD', 'TIN', 'CN'];

/** Chất lượng thi: xếp hạng trong khối theo điểm TB, tính bậc tăng/giảm so với mốc (bàn giao/đầu vào).
 *  Điểm TB lớp = trung bình các môn có điểm (bảng diem_mon, từ 1.52.0); lớp chưa có điểm môn thì dùng điểm TB nhập thẳng (chat_luong). */
function tinhChatLuong(ctx = {}) {
  const lops = ctx.lops || dsLop();
  const dl = {};
  for (const r of db.all('SELECT * FROM chat_luong')) (dl[r.loai] = dl[r.loai] || {})[r.lop_id] = r.diem_tb;
  const dm = {}; // loai → lop → mon → diem
  for (const r of db.all('SELECT * FROM diem_mon')) (((dm[r.loai] = dm[r.loai] || {})[r.lop_id] = dm[r.loai][r.lop_id] || {})[r.mon] = r.diem);
  const tbMon = (loai, lopId) => { const v = Object.values(dm[loai]?.[lopId] || {}); return v.length ? S.lamTron(v.reduce((a, b) => a + b, 0) / v.length, 3) : null; };
  const diemLop = (loai, lopId) => tbMon(loai, lopId) ?? dl[loai]?.[lopId] ?? null;
  const hangLoai = {}; const hangMon = {}; // hangMon[loai][mon] = Map lớp → hạng trong khối
  for (const loai of ['moc', 'hk1', 'hk2']) {
    hangLoai[loai] = new Map(); hangMon[loai] = {};
    for (const khoi of [10, 11, 12]) {
      const nhom = lops.filter((l) => l.khoi === khoi);
      S.xepHang(nhom.map((l) => ({ id: l.id, v: diemLop(loai, l.id) })), (x) => x.v, (x) => x.id).forEach((v, k) => hangLoai[loai].set(k, v));
      for (const m of MON) {
        hangMon[loai][m] = hangMon[loai][m] || new Map();
        S.xepHang(nhom.map((l) => ({ id: l.id, v: dm[loai]?.[l.id]?.[m] ?? null })), (x) => x.v, (x) => x.id).forEach((v, k) => hangMon[loai][m].set(k, v));
      }
    }
  }
  const rows = lops.map((l) => {
    const mon = {};
    for (const loai of ['moc', 'hk1', 'hk2']) { mon[loai] = {}; for (const m of MON) { const d = dm[loai]?.[l.id]?.[m]; if (d != null) mon[loai][m] = { d, hang: hangMon[loai][m].get(l.id) ?? null }; } }
    return {
      lop_id: l.id, khoi: l.khoi, ten: l.ten,
      moc: diemLop('moc', l.id), hang_moc: hangLoai.moc.get(l.id) ?? null,
      hk1: diemLop('hk1', l.id), hang_hk1: hangLoai.hk1.get(l.id) ?? null,
      hk2: diemLop('hk2', l.id), hang_hk2: hangLoai.hk2.get(l.id) ?? null,
      bac_hk1: S.bacTangGiam(hangLoai.moc.get(l.id), hangLoai.hk1.get(l.id)),
      bac_hk2: S.bacTangGiam(hangLoai.moc.get(l.id), hangLoai.hk2.get(l.id)),
      mon,
    };
  });
  return { ds: rows, mon: MON };
}

/** Điểm thi đua GVCN theo học kỳ (100 điểm gốc), tự tính các mục có công thức. */
function tinhGvcn(hocKy, ctx = {}) {
  const cfg = ctx.cfg || layCauHinh(); const lops = ctx.lops || dsLop();
  const tc = new Map(db.all('SELECT * FROM tieu_chi_gvcn').map((t) => [t.ma, t]));
  const ky = tinhKy(hocKy, false, { cfg, lops, rules: ctx.rules });
  const hangKhoi = new Map(ky.ds.map((r) => [r.lop_id, ky.so_tuan > 0 ? r.hang_khoi : null]));
  const cl = new Map(tinhChatLuong({ lops }).ds.map((r) => [r.lop_id, hocKy === 1 ? r.bac_hk1 : r.bac_hk2]));
  const ghi = db.all('SELECT * FROM gvcn_ghi WHERE hoc_ky = ? AND da_xoa = 0', hocKy);
  const hd = db.all('SELECT * FROM hoat_dong WHERE hoc_ky = ? AND da_xoa = 0', hocKy);
  const ld = db.all("SELECT lop_id, COUNT(*) n FROM lao_dong WHERE hoc_ky = ? AND ket_qua = 'khong_dat' AND da_xoa = 0 GROUP BY lop_id", hocKy);
  const ldMap = new Map(ld.map((r) => [r.lop_id, r.n]));

  const rows = lops.map((l) => {
    const ct = [];
    const them = (ma, soLan, diem, ghiChu = '', tuDong = false) => {
      if (!diem) return;
      ct.push({ ma, ten: tc.get(ma)?.ten || ma, so_lan: soLan, diem: S.lamTron(diem), tu_dong: tuDong, ghi_chu: ghiChu });
    };
    for (const g of ghi.filter((x) => x.lop_id === l.id)) {
      const t = tc.get(g.ma_tieu_chi);
      if (t && !t.tu_dong) them(t.ma, g.so_lan, t.diem * g.so_lan, g.ghi_chu);
    }
    const hl = hd.filter((x) => x.lop_id === l.id);
    them('IV.4', hl.filter((x) => x.ket_qua === 'khong_tham_gia').length, tc.get('IV.4').diem * hl.filter((x) => x.ket_qua === 'khong_tham_gia').length, '', true);
    const GIAI_TT = ['nhat', 'nhi', 'ba', 'kk', 'nam', 'tren_tb']; // VI.2b: chỉ các giải theo khối (xung phong đã tính ở VI.3)
    them('VI.2b', hl.filter((x) => GIAI_TT.includes(x.ket_qua)).length, hl.reduce((s, x) => s + (GIAI_TT.includes(x.ket_qua) ? S.diemHoatDong(x.ket_qua, cfg, 'gvcn') : 0), 0), '', true);
    them('VI.3', hl.filter((x) => x.ket_qua === 'xung_phong').length, tc.get('VI.3').diem * hl.filter((x) => x.ket_qua === 'xung_phong').length, '', true);
    them('V.1', ldMap.get(l.id) || 0, tc.get('V.1').diem * (ldMap.get(l.id) || 0), '', true);
    const bac = cl.get(l.id);
    if (bac != null && bac > 0) them('VI.1', bac, tc.get('VI.1').diem * bac, `Tiến bộ ${bac} bậc`, true);
    const hk = hangKhoi.get(l.id);
    them('VI.6', hk, S.diemTheoHang(hk, cfg), hk ? `Hạng ${hk}/khối` : '', true);
    const tong = S.lamTron(cfg.diem_goc + ct.reduce((s, x) => s + x.diem, 0));
    const biCam = ct.some((x) => tc.get(x.ma)?.cam_quy_doi);
    // Điểm cộng từ hội thi (giải theo khối VI.2b + xung phong VI.3), kèm ảnh kết quả để đối chiếu.
    const hoiThi = hl.filter((x) => [...GIAI_TT, 'xung_phong'].includes(x.ket_qua))
      .map((x) => ({ noi_dung: x.noi_dung, ket_qua: x.ket_qua, diem: S.lamTron(x.ket_qua === 'xung_phong' ? tc.get('VI.3').diem : S.diemHoatDong(x.ket_qua, cfg, 'gvcn')), anh_id: x.anh_id || null }))
      .filter((x) => x.diem);
    const diemHoiThi = S.lamTron(hoiThi.reduce((s, x) => s + x.diem, 0));
    return { lop_id: l.id, khoi: l.khoi, ten: l.ten, gvcn: l.gvcn, tong, bi_cam_quy_doi: biCam, chi_tiet: ct, hoi_thi: hoiThi, diem_hoi_thi: diemHoiThi };
  });
  const hangTruong = S.xepHang(rows, (x) => x.tong, (x) => x.lop_id);
  rows.forEach((r) => {
    r.hang = hangTruong.get(r.lop_id);
    const q = S.quyDoiGvcn(r.tong, r.hang, r.bi_cam_quy_doi, cfg);
    r.quy_doi = q.diem; r.ly_do_quy_doi = q.ly_do;
  });
  return { hoc_ky: hocKy, ds: rows };
}

/** Xét danh hiệu tập thể tiên tiến theo học kỳ; HK2 đồng thời là danh hiệu cả năm. */
function tinhDanhHieu(hocKy, ctx = {}) {
  const cfg = ctx.cfg || layCauHinh(); const lops = ctx.lops || dsLop();
  const ky = tinhKy(hocKy, false, { cfg, lops, rules: ctx.rules });
  const kyMap = new Map(ky.ds.map((r) => [r.lop_id, r]));
  const cl = new Map(tinhChatLuong({ lops }).ds.map((r) => [r.lop_id, hocKy === 1 ? r.bac_hk1 : r.bac_hk2]));
  const kq = new Map(db.all('SELECT * FROM ket_qua_hk WHERE hoc_ky = ?', hocKy).map((r) => [r.lop_id, r]));
  const dem = new Map();
  for (const r of db.all(`SELECT g.lop_id, SUM(CASE WHEN d.ky_luat=1 THEN g.so_luong ELSE 0 END) kl,
        SUM(CASE WHEN d.dien_thoai=1 THEN g.so_luong ELSE 0 END) dt, SUM(CASE WHEN d.phap_luat=1 THEN g.so_luong ELSE 0 END) pl
      FROM ghi_nhan g JOIN tuan t ON t.id = g.tuan_id JOIN danh_muc_loi d ON d.ma = g.ma_loi
      WHERE t.hoc_ky = ? AND g.da_xoa = 0 GROUP BY g.lop_id`, hocKy)) dem.set(r.lop_id, r);
  const rows = lops.map((l) => {
    const k = kq.get(l.id) || {}; const d = dem.get(l.id) || {};
    const x = {
      hang: kyMap.get(l.id)?.hang_khoi ?? null, nhom: l.nhom,
      so_hs_ky_luat: (d.kl || 0) + (k.hs_ky_luat_them || 0), so_hs_dien_thoai: d.dt || 0, so_hs_phap_luat: d.pl || 0,
      cong_tac_doan: k.cong_tac_doan || '', tl_hk_tot: k.tl_hk_tot ?? null, tl_hk_cd: k.tl_hk_cd ?? null,
      tl_hl_tot_kha: k.tl_hl_tot_kha ?? null, bac_chat_luong: cl.get(l.id) ?? null,
    };
    return { lop_id: l.id, khoi: l.khoi, ten: l.ten, nhom: l.nhom, hang: x.hang, diem: kyMap.get(l.id)?.tong, ...S.xetTienTien(x, cfg) };
  });
  return { hoc_ky: hocKy, ds: rows };
}

module.exports = { layCauHinh, layQuyTac, dsLop, tinhTuan, tinhKy, tinhThang, tinhNam, tinhLaoDongVeSinh, tinhChatLuong, tinhGvcn, tinhDanhHieu, ganHang };
