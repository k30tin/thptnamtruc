'use strict';
// MODULE HỌC SINH: danh sách theo MÃ, mã tra cứu (PIN), cảnh báo xử lý vi phạm theo Quy định xử lý HS (QĐ 174).
// HỌ TÊN: từ bản 1.14.0 (05/11/2026, sếp cho phép) lưu họ tên kèm mã để hiện ở bảng tích, phiếu thống kê. Chỉ người đăng nhập
// (admin, BCH, BGH, GVCN lớp đó) và cán sự của chính lớp đó thấy; trang tra cứu công khai KHÔNG bao giờ trả họ tên.
const db = require('../db');
const A = require('../auth');
const E = require('../engine');
const { HttpError, csv, docCsv } = require('../http');
const { ghiNhatKy, batLop, chuoi } = require('../tienich');
const { goiYXuLy } = require('../goiyxuly');

const monthKey = (ngay) => ngay.slice(0, 7);


/** Mã tra cứu trong file tải về: ghi dạng ="001234" để Excel không xoá số 0 ở đầu. */
const pinX = (p) => (p ? `="${p}"` : '');

const quyenLop = (user, lopId) => {
  if (user.vai_tro === 'gvcn' && user.lop_id !== lopId) throw new HttpError(403, 'GVCN chỉ quản lý học sinh lớp mình');
};

function register(r) {
  r.get('/api/hoc-sinh', { truc: true }, ({ user, query }) => {
    const lopId = user.vai_tro === 'gvcn' ? user.lop_id : chuoi(query.lop_id, 10);
    if (!lopId) throw new HttpError(400, 'Cần chọn lớp');
    return db.all(`SELECT h.ma, h.lop_id, h.ho_ten, h.hoat_dong, (h.pin IS NOT NULL) AS co_pin,
      (SELECT COUNT(*) FROM ghi_nhan g JOIN danh_muc_loi d ON d.ma = g.ma_loi WHERE g.hs_ma = h.ma AND g.da_xoa = 0 AND d.nhom LIKE '%_tru') AS so_loi
      FROM hs h WHERE h.lop_id = ? ORDER BY h.ma`, lopId);
  });

  /** Lịch sử vi phạm của học sinh một lớp theo từng tuần (liên kết bằng MÃ học sinh). GVCN chỉ xem lớp mình. */
  const hienTenChoVaiTro = (user) => ['admin', 'bch', 'gvcn'].includes(user.vai_tro);
  function viPhamLop(lopId) {
    const rows = db.all(`SELECT g.hs_ma, g.tuan_id, CASE WHEN g.ngay_chua_ro = 1 THEN '' ELSE g.ngay END AS ngay, g.ma_loi, g.so_luong, d.ten, d.diem, d.kieu, t.so_tuan, h.ho_ten
      FROM ghi_nhan g JOIN danh_muc_loi d ON d.ma = g.ma_loi JOIN tuan t ON t.id = g.tuan_id LEFT JOIN hs h ON h.ma = g.hs_ma
      WHERE g.lop_id = ? AND g.hs_ma IS NOT NULL AND g.da_xoa = 0 AND d.nhom LIKE '%_tru' ORDER BY g.hs_ma, t.so_tuan, g.ngay, g.id`, lopId);
    const tuans = [...new Map(rows.map((x) => [x.tuan_id, x.so_tuan])).entries()].map(([id, so_tuan]) => ({ id, so_tuan })).sort((a, b) => a.so_tuan - b.so_tuan);
    const theo = new Map();
    for (const x of rows) {
      const h = theo.get(x.hs_ma) || theo.set(x.hs_ma, { ma: x.hs_ma, ho_ten: x.ho_ten || '', tong_lan: 0, tong_diem_tru: 0, co_muc_bac: false, chi_tiet: [] }).get(x.hs_ma);
      const dt = x.kieu === 'bac' ? null : x.diem * x.so_luong;
      h.tong_lan += x.so_luong; if (dt == null) h.co_muc_bac = true; else h.tong_diem_tru += dt;
      h.chi_tiet.push({ tuan_id: x.tuan_id, so_tuan: x.so_tuan, ngay: x.ngay, ma_loi: x.ma_loi, ten: x.ten, ten_ngan: x.ten.replace(/\s*\(.*$/, '').replace(/,.*$/, '').trim(), diem_tru: dt });
    }
    return { tuans, hs: [...theo.values()].sort((a, b) => b.tong_lan - a.tong_lan || a.ma.localeCompare(b.ma)) };
  }
  const oTuan = (h, t) => { const m = new Map(); for (const c of h.chi_tiet.filter((x) => x.tuan_id === t.id)) m.set(c.ten_ngan, (m.get(c.ten_ngan) || 0) + 1); return [...m].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join('; '); };

  r.get('/api/hoc-sinh/vi-pham', ({ user, query }) => {
    const lopId = user.vai_tro === 'gvcn' ? user.lop_id : chuoi(query.lop_id, 10);
    if (!lopId) throw new HttpError(400, 'Cần chọn lớp');
    batLop(lopId);
    const kq = viPhamLop(lopId);
    if (!hienTenChoVaiTro(user)) for (const h of kq.hs) h.ho_ten = '';
    return kq;
  });

  /**
   * 1.46.0 — TỔNG HỢP THEO HỌC SINH: mỗi học sinh có những lần ĐIỂM TỐT (cộng) và VI PHẠM (trừ), chia theo tuần / tháng / học kỳ.
   * Chỉ tính số liệu ĐÃ GHI vào điểm (lớp nhập xong, BCH đã duyệt) và có gắn mã học sinh. GVCN chỉ xem lớp mình.
   * Trả dữ liệu thô từng lần (ghi[]), trang tự gom theo cách xem để mọi bảng, bản tải về cùng một số liệu.
   */
  function tongHopLop(lopId) {
    const dsHs = db.all('SELECT ma, ho_ten, hoat_dong FROM hs WHERE lop_id = ? ORDER BY ma', lopId);
    const rows = db.all(`SELECT g.hs_ma, g.tuan_id, CASE WHEN g.ngay_chua_ro = 1 THEN '' ELSE g.ngay END AS ngay, g.ngay AS ngay_that, g.ma_loi, g.so_luong, d.ten, d.nhom, t.so_tuan, t.hoc_ky
      FROM ghi_nhan g JOIN danh_muc_loi d ON d.ma = g.ma_loi JOIN tuan t ON t.id = g.tuan_id
      WHERE g.lop_id = ? AND g.hs_ma IS NOT NULL AND g.da_xoa = 0 ORDER BY t.so_tuan, g.ngay, g.id`, lopId);
    const theo = new Map(dsHs.map((h) => [h.ma, { ma: h.ma, ho_ten: h.ho_ten || '', hoat_dong: h.hoat_dong, ghi: [] }]));
    for (const x of rows) {
      const h = theo.get(x.hs_ma) || theo.set(x.hs_ma, { ma: x.hs_ma, ho_ten: '', hoat_dong: 0, ghi: [] }).get(x.hs_ma);
      h.ghi.push({
        so_tuan: x.so_tuan, hoc_ky: x.hoc_ky, ngay: x.ngay, thang: monthKey(x.ngay_that), ma_loi: x.ma_loi, n: x.so_luong,
        ten: x.ten, ten_ngan: x.ten.replace(/\s*\(.*$/, '').replace(/,.*$/, '').trim(),
        loai: x.nhom.endsWith('_cong') ? 'tot' : 'vp', mang: x.nhom.startsWith('hoctap') ? 'hoc_tap' : 'nen_nep',
      });
    }
    const tuans = [...new Map(rows.map((x) => [x.so_tuan, { so_tuan: x.so_tuan, hoc_ky: x.hoc_ky, tu_ngay: null }])).values()];
    return { lop_id: lopId, tuans, hs: [...theo.values()] };
  }
  r.get('/api/hoc-sinh/tong-hop', ({ user, query }) => {
    const hien = hienTenChoVaiTro(user);
    const loc = (kq) => { if (!hien) for (const h of kq.hs) h.ho_ten = ''; return kq; };
    if (query.lop_id === 'tat-ca') {
      if (user.vai_tro === 'gvcn') throw new HttpError(403, 'GVCN chỉ xem lớp mình');
      ghiNhatKy(user, 'Xem tổng hợp tốt – vi phạm học sinh', 'cả trường', '');
      return { cac_lop: db.all('SELECT id FROM lop ORDER BY thu_tu').map((l) => loc(tongHopLop(l.id))) };
    }
    const lopId = user.vai_tro === 'gvcn' ? user.lop_id : chuoi(query.lop_id, 10);
    if (!lopId) throw new HttpError(400, 'Cần chọn lớp');
    batLop(lopId);
    return loc(tongHopLop(lopId));
  });

  /** Xuất CSV (mở bằng Excel): kieu=tuan (mỗi học sinh một dòng, mỗi tuần một cột) hoặc kieu=chi-tiet (mỗi lần vi phạm một dòng). Họ tên chỉ khi kem_ten=1. */
  r.get('/api/xuat/hoc-sinh-vi-pham', ({ user, query }) => {
    let lopIds;
    if (user.vai_tro === 'gvcn') lopIds = [user.lop_id];
    else if (query.lop_id === 'tat-ca') lopIds = db.all('SELECT id FROM lop ORDER BY thu_tu').map((l) => l.id);
    else { const l = chuoi(query.lop_id, 10); if (!l) throw new HttpError(400, 'Cần chọn lớp'); batLop(l); lopIds = [l]; }
    const kemTen = query.kem_ten === '1' && hienTenChoVaiTro(user);
    const chiTiet = query.kieu === 'chi-tiet';
    const kqs = lopIds.map((l) => ({ l, kq: viPhamLop(l) }));
    const tuans = [...new Map(kqs.flatMap((x) => x.kq.tuans).map((t) => [t.id, t])).values()].sort((a, b) => a.so_tuan - b.so_tuan);
    const dong = [];
    if (chiTiet) {
      dong.push(['Lớp', 'Mã HS', ...(kemTen ? ['Họ tên'] : []), 'Tuần', 'Ngày', 'Lỗi vi phạm', 'Điểm trừ (để trống = tính theo bậc)']);
      for (const { l, kq } of kqs) for (const h of kq.hs) for (const c of h.chi_tiet) dong.push([l, h.ma, ...(kemTen ? [h.ho_ten] : []), c.so_tuan, c.ngay, c.ten, c.diem_tru ?? '']);
    } else {
      dong.push(['Lớp', 'Mã HS', ...(kemTen ? ['Họ tên'] : []), ...tuans.map((t) => `Tuần ${t.so_tuan}`), 'Tổng số lần', 'Tổng điểm trừ (không gồm mục tính theo bậc)']);
      for (const { l, kq } of kqs) for (const h of kq.hs) dong.push([l, h.ma, ...(kemTen ? [h.ho_ten] : []), ...tuans.map((t) => oTuan(h, t)), h.tong_lan, h.tong_diem_tru]);
    }
    ghiNhatKy(user, 'Xuất vi phạm học sinh', lopIds.length === 1 ? lopIds[0] : 'cả trường', `${chiTiet ? 'chi tiết' : 'theo tuần'}${kemTen ? ', kèm họ tên' : ''}`);
    return { __raw: { type: 'text/csv; charset=utf-8', body: csv(dong), filename: `vi-pham-hoc-sinh-${lopIds.length === 1 ? lopIds[0] : 'ca-truong'}-${chiTiet ? 'chi-tiet' : 'theo-tuan'}.csv` } };
  });

  r.get('/api/hoc-sinh/thong-ke', () => db.all('SELECT lop_id, COUNT(*) so_hs FROM hs WHERE hoat_dong = 1 GROUP BY lop_id'));

  /**
   * Nhập danh sách lớp từ CSV: cột "Mã HS" (bắt buộc) và "Họ tên" (không bắt buộc), lớp lấy từ ô chọn.
   * Hệ thống tạo mã tra cứu 6 số và trả về MỘT LẦN để GVCN in/phát cho học sinh.
   */
  r.post('/api/hoc-sinh/nhap-csv', { roles: ['bch', 'gvcn'] }, ({ user, body }) => {
    const lop = batLop(body.lop_id);
    quyenLop(user, lop.id);
    const rows = docCsv(String(body.csv || ''));
    if (rows.length < 2) throw new HttpError(400, 'File cần có dòng tiêu đề và ít nhất 1 học sinh');
    let [tieuDe, ...dong] = rows;
    const bo = (c) => String(c).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9?]/g, '');
    let iMa = tieuDe.findIndex((c) => /^(ma|m\?)(hs|hocsinh|h\?csinh)?$/.test(bo(c)) || /^mahs|^mahocsinh/.test(bo(c)));
    let iTen = tieuDe.findIndex((c) => /^h[o?]{0,2}(va)?ten/.test(bo(c)));
    if (iMa < 0) {
      // tiêu đề bị mất dấu/lệch: nếu dòng đầu đã là mã học sinh thì không có tiêu đề; nếu không, lấy cột đầu có dạng mã ở các dòng dưới
      const laMa = (c) => /^[A-Za-z0-9]{2,6}-\d{1,3}$/.test(String(c).trim());
      const cot = tieuDe.map((_, i) => i).find((i) => dong.slice(0, 5).some((d) => laMa(d[i])));
      if (cot === undefined) throw new HttpError(400, `Không thấy cột "Mã HS" ở dòng tiêu đề (đọc được: ${tieuDe.map((c) => `"${c}"`).join(', ')}). Cột đầu tiên cần ghi Mã HS, cột thứ hai Họ tên.`);
      iMa = cot; if (iTen < 0 && tieuDe.length > 1) iTen = cot === 0 ? 1 : -1;
    }
    const ketQua = [];
    db.tx(() => {
      for (const d of dong) {
        const ma = chuoi(d[iMa], 30).toUpperCase();
        if (!ma) continue;
        if (!/^[A-Z0-9._-]{3,30}$/.test(ma)) { ketQua.push({ ma, loi: 'Mã chỉ gồm chữ không dấu, số, . _ -' }); continue; }
        const cu = db.get('SELECT lop_id FROM hs WHERE ma = ?', ma);
        if (cu && cu.lop_id !== lop.id) { ketQua.push({ ma, loi: `Mã đã thuộc lớp ${cu.lop_id}` }); continue; }
        const pin = A.taoPin();
        const ten = iTen >= 0 ? chuoi(d[iTen], 80) : '';
        if (cu) db.run('UPDATE hs SET ho_ten = CASE WHEN ? <> \'\' THEN ? ELSE ho_ten END, hoat_dong = 1, pin = COALESCE(pin, ?) WHERE ma = ?', ten, ten, A.bamMatKhau(pin), ma);
        else db.run('INSERT INTO hs (ma, lop_id, ho_ten, pin) VALUES (?,?,?,?)', ma, lop.id, ten, A.bamMatKhau(pin));
        ketQua.push({ ma, ho_ten: ten, pin: cu ? null : pin, ghi_chu: cu ? 'mã tra cứu đã tạo từ trước, giữ nguyên (chưa phát thì bấm "Cấp mã tra cứu cả lớp")' : 'mới' });
      }
      db.run('UPDATE lop SET si_so = (SELECT COUNT(*) FROM hs WHERE lop_id = ? AND hoat_dong = 1) WHERE id = ?', lop.id, lop.id);
    });
    ghiNhatKy(user, 'Nhập danh sách học sinh', lop.id, `${ketQua.length} dòng`);
    return { ket_qua: ketQua, csv: csv([['Mã HS', 'Họ tên', 'Lớp', 'Mã tra cứu', 'Ghi chú'], ...ketQua.map((k) => [k.ma, k.ho_ten || '', lop.id, pinX(k.pin), k.loi || k.ghi_chu || ''])]) };
  });

  /** Thêm LẺ một học sinh (HS chuyển đến giữa năm). Trả mã tra cứu 6 số MỘT LẦN. */
  r.post('/api/hoc-sinh', { roles: ['bch', 'gvcn'] }, ({ user, body }) => {
    const lop = batLop(body.lop_id);
    quyenLop(user, lop.id);
    const ma = chuoi(body.ma, 30).toUpperCase();
    if (!/^[A-Z0-9._-]{3,30}$/.test(ma)) throw new HttpError(400, 'Mã HS chỉ gồm chữ không dấu, số, . _ - (3–30 ký tự), ví dụ 10A1-45');
    if (db.get('SELECT 1 FROM hs WHERE ma = ?', ma)) throw new HttpError(400, `Mã ${ma} đã có trong hệ thống. Nếu là học sinh cũ, vào danh sách bấm "Theo dõi lại".`);
    const ten = chuoi(body.ho_ten, 80);
    const pin = A.taoPin();
    db.tx(() => {
      db.run('INSERT INTO hs (ma, lop_id, ho_ten, pin) VALUES (?,?,?,?)', ma, lop.id, ten, A.bamMatKhau(pin));
      db.run('UPDATE lop SET si_so = (SELECT COUNT(*) FROM hs WHERE lop_id = ? AND hoat_dong = 1) WHERE id = ?', lop.id, lop.id);
    });
    ghiNhatKy(user, 'Thêm học sinh', ma, `lớp ${lop.id}`);
    return { ma, ho_ten: ten, pin, csv: csv([['Mã HS', 'Họ tên', 'Lớp', 'Mã tra cứu'], [ma, ten, lop.id, pinX(pin)]]) };
  });

  /**
   * Học sinh chuyển đi: xoá hẳn khỏi danh sách. Các ghi nhận nề nếp cũ GIỮ NGUYÊN (không xoá, không trừ điểm),
   * nên điểm thi đua của các tuần đã tính không đổi.
   */
  r.del('/api/hoc-sinh/:ma', { roles: ['bch', 'gvcn'] }, ({ user, params }) => {
    const h = db.get('SELECT * FROM hs WHERE ma = ?', params.ma);
    if (!h) throw new HttpError(404, 'Không tìm thấy học sinh');
    quyenLop(user, h.lop_id);
    db.tx(() => {
      db.run('DELETE FROM hs WHERE ma = ?', h.ma);
      db.run('UPDATE lop SET si_so = (SELECT COUNT(*) FROM hs WHERE lop_id = ? AND hoat_dong = 1) WHERE id = ?', h.lop_id, h.lop_id);
    });
    ghiNhatKy(user, 'Học sinh chuyển đi', h.ma, 'xoá khỏi danh sách, giữ nguyên ghi nhận cũ');
    return { ok: true, kieu: 'xoa' };
  });

  r.post('/api/hoc-sinh/:ma/cap-lai-pin', { roles: ['bch', 'gvcn'] }, ({ user, params }) => {
    const h = db.get('SELECT * FROM hs WHERE ma = ?', params.ma);
    if (!h) throw new HttpError(404, 'Không tìm thấy học sinh');
    quyenLop(user, h.lop_id);
    const pin = A.taoPin();
    db.run('UPDATE hs SET pin = ? WHERE ma = ?', A.bamMatKhau(pin), h.ma);
    ghiNhatKy(user, 'Cấp lại mã tra cứu', h.ma);
    return { ma: h.ma, pin };
  });

  r.put('/api/hoc-sinh/:ma', { roles: ['bch', 'gvcn'] }, ({ user, params, body }) => {
    const h = db.get('SELECT * FROM hs WHERE ma = ?', params.ma);
    if (!h) throw new HttpError(404, 'Không tìm thấy học sinh');
    quyenLop(user, h.lop_id);
    const ten = body.ho_ten === undefined ? h.ho_ten : chuoi(body.ho_ten, 80);
    db.run('UPDATE hs SET ho_ten = ?, hoat_dong = ? WHERE ma = ?', ten, body.hoat_dong === undefined ? h.hoat_dong : (body.hoat_dong ? 1 : 0), h.ma);
    db.run('UPDATE lop SET si_so = (SELECT COUNT(*) FROM hs WHERE lop_id = ? AND hoat_dong = 1) WHERE id = ?', h.lop_id, h.lop_id);
    ghiNhatKy(user, 'Sửa học sinh', h.ma, body.hoat_dong === 0 ? 'ngừng theo dõi' : body.ho_ten !== undefined ? 'sửa họ tên' : 'cập nhật');
    return { ok: true };
  });


  /**
   * Tạo mã cho CẢ TRƯỜNG theo sĩ số: body.ds = [{lop_id, si_so}]. Mã dạng 10A1-01…10A1-NN.
   * Chỉ BỔ SUNG mã còn thiếu, không xoá, không đổi mã đã có (kể cả khi sĩ số mới nhỏ hơn). Mã tra cứu 6 số trả về MỘT LẦN.
   * File tải về có cột "Họ tên" để trống cho GVCN tự điền ở máy mình (không đưa lên web).
   */
  r.post('/api/hoc-sinh/tao-theo-si-so', { roles: ['bch'] }, ({ user, body }) => {
    const ds = Array.isArray(body.ds) ? body.ds : [];
    if (!ds.length) throw new HttpError(400, 'Cần danh sách lớp và sĩ số');
    const ketQua = []; const tomTat = [];
    db.tx(() => {
      for (const it of ds) {
        const lop = batLop(chuoi(it.lop_id, 10));
        const n = Number(it.si_so);
        if (!Number.isInteger(n) || n < 0 || n > 99) throw new HttpError(400, `Sĩ số lớp ${lop.id} không hợp lệ (0–99)`);
        const co = new Set(db.all('SELECT ma FROM hs WHERE lop_id = ?', lop.id).map((x) => x.ma));
        let them = 0;
        for (let i = 1; i <= n; i++) {
          const ma = `${lop.id}-${String(i).padStart(2, '0')}`;
          if (co.has(ma)) continue;
          if (db.get('SELECT 1 FROM hs WHERE ma = ?', ma)) throw new HttpError(400, `Mã ${ma} đã thuộc lớp khác`);
          const pin = A.taoPin();
          db.run('INSERT INTO hs (ma, lop_id, ho_ten, pin) VALUES (?,?,?,?)', ma, lop.id, '', A.bamMatKhau(pin));
          ketQua.push({ lop: lop.id, ma, pin }); them++;
        }
        db.run('UPDATE lop SET si_so = (SELECT COUNT(*) FROM hs WHERE lop_id = ? AND hoat_dong = 1) WHERE id = ?', lop.id, lop.id);
        tomTat.push({ lop_id: lop.id, yeu_cau: n, da_co: co.size, them, thua: Math.max(0, co.size - n) });
      }
    });
    ghiNhatKy(user, 'Tạo mã học sinh theo sĩ số', 'cả trường', `${ketQua.length} mã mới / ${ds.length} lớp`);
    return { tom_tat: tomTat, so_moi: ketQua.length, csv: csv([['Lớp', 'Mã HS', 'Mã tra cứu', 'Họ tên'], ...ketQua.map((k) => [k.lop, k.ma, pinX(k.pin), ''])]) };
  });

  /** Cấp lại mã tra cứu cho CẢ LỚP (khi cần in lại bảng mã). Mã cũ mất hiệu lực. */
  r.post('/api/hoc-sinh/cap-lai-pin-lop', { roles: ['bch', 'gvcn'] }, ({ user, body }) => {
    const lop = batLop(chuoi(body.lop_id, 10));
    quyenLop(user, lop.id);
    const ds = db.all('SELECT ma, ho_ten FROM hs WHERE lop_id = ? AND hoat_dong = 1 ORDER BY ma', lop.id);
    const kq = ds.map((h) => { const pin = A.taoPin(); return { ma: h.ma, ho_ten: h.ho_ten || '', pin }; });
    db.tx(() => { for (const k of kq) db.run('UPDATE hs SET pin = ? WHERE ma = ?', A.bamMatKhau(k.pin), k.ma); });
    ghiNhatKy(user, 'Cấp lại mã tra cứu cả lớp', lop.id, `${kq.length} học sinh`);
    return { so: kq.length, csv: csv([['Lớp', 'Mã HS', 'Mã tra cứu', 'Họ tên'], ...kq.map((k) => [lop.id, k.ma, pinX(k.pin), k.ho_ten])]) };
  });

  /**
   * Gỡ toàn bộ họ tên học sinh khỏi hệ thống. Trả về file Mã ↔ Họ tên để người quản trị CẤT RIÊNG trước khi xoá.
   * Chỉ admin; phải gửi xac_nhan = 'GO TEN'.
   */
  r.post('/api/hoc-sinh/go-ho-ten', { roles: [] }, ({ user, body }) => {
    if (body.xac_nhan !== 'GO TEN') throw new HttpError(400, 'Gõ đúng chữ GO TEN để xác nhận');
    const co = db.all("SELECT ma, lop_id, ho_ten FROM hs WHERE ho_ten <> '' ORDER BY lop_id, ma");
    db.run("UPDATE hs SET ho_ten = ''");
    ghiNhatKy(user, 'Gỡ họ tên học sinh', 'cả trường', `${co.length} học sinh`);
    return { so: co.length, csv: csv([['Lớp', 'Mã HS', 'Họ tên'], ...co.map((x) => [x.lop_id, x.ma, x.ho_ten])]) };
  });

  /** Cảnh báo cho GVCN: học sinh trong lớp mình đã tới ngưỡng cần Phê bình / tự kiểm điểm. */
  r.get('/api/canh-bao-ky-luat', ({ user, query }) => {
    const lopId = user.vai_tro === 'gvcn' ? user.lop_id : chuoi(query.lop_id, 10);
    if (!lopId) throw new HttpError(400, 'Cần chọn lớp');
    const out = [];
    for (const h of db.all('SELECT ma, ho_ten FROM hs WHERE lop_id = ? AND hoat_dong = 1', lopId)) {
      for (const g of goiYXuLy(h.ma)) out.push({ ma: h.ma, ho_ten: user.vai_tro === 'gvcn' || user.vai_tro === 'admin' || user.vai_tro === 'bch' ? h.ho_ten : '', ...g });
    }
    return out.sort((a, b) => b.thang.localeCompare(a.thang) || b.muc - a.muc);
  });
}

module.exports = { register, goiYXuLy };
