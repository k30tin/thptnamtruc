'use strict';
// PHIẾU THỐNG KÊ GIỜ HỌC TUẦN của một lớp — đúng bố cục mẫu của BCH Đoàn trường:
// (A) điểm gốc · (B) điểm trừ · (C) điểm cộng · (D) tổng số giờ có xếp loại · ĐIỂM THI ĐUA = hệ số × (A − B + C) / D × 10, làm tròn 0,0.
// Hàm thuần (không đụng CSDL): dùng chung cho phiếu chính thức, phiếu tạm tính của cán sự và phiếu BCH xem khi duyệt.
const S = require('./scoring');

const lamTron1 = (x) => (x == null ? null : Math.round((x + Number.EPSILON) * 10) / 10);
const COT_GIO = { GIO_TOT: 'gio_tot', GIO_KHA: 'gio_kha', GIO_TB: 'gio_tb', GIO_YEU: 'gio_yeu' };

/** records: [{ ma_loi, so_luong, hs_ma? }] · gio: { tong_gio, gio_tot, gio_kha, gio_tb, gio_yeu } | null */
function phieuHocTap({ rules, records, gio, heSo, goc = 100, nhan = 10 }) {
  const ht = S.tinhHocTap({ rules, records, gio, heSo, goc, nhan });
  const diemCt = new Map(ht.chi_tiet.map((c) => [c.ma, c]));
  const soLuot = S.gomTheoMa(records);
  const dsRule = Object.values(rules).filter((r) => (r.hoat_dong ?? 1) && (r.nhom === 'hoctap_tru' || r.nhom === 'hoctap_cong'))
    .sort((a, b) => (a.thu_tu || 0) - (b.thu_tu || 0));
  const dong = (r) => {
    const ct = diemCt.get(r.ma);
    let luot = r.kieu === 'gio' ? (gio ? Number(gio[COT_GIO[r.ma]] || 0) : 0) : (soLuot.get(r.ma) || 0);
    if (r.kieu === 'tu_dong') luot = ct ? 1 : 0;
    return { ma: r.ma, ten: r.ten, dien_giai: r.ghi_chu || '', so_luot: luot, thanh_diem: ct ? Math.abs(ct.diem) : 0, tu_dong: r.kieu === 'tu_dong' };
  };
  const tru = dsRule.filter((r) => r.nhom === 'hoctap_tru').map(dong);
  const cong = dsRule.filter((r) => r.nhom === 'hoctap_cong').map(dong);

  // 02 học sinh vi phạm nhiều nhất / được tuyên dương nhiều nhất (theo số lượt có ghi mã học sinh)
  const top = (nhom) => {
    const m = new Map();
    for (const x of records) {
      const r = rules[x.ma_loi];
      if (!x.hs_ma || !r || r.nhom !== nhom) continue;
      m.set(x.hs_ma, (m.get(x.hs_ma) || 0) + (Number(x.so_luong) || 1));
    }
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([ma, n]) => ({ ma, so_luot: n }));
  };

  const D = gio ? Number(gio.tong_gio) || 0 : 0;
  return {
    A: goc, B: ht.tru, C: ht.cong, D, he_so: heSo, nhan,
    tong_tho: ht.tong_tho,
    diem: ht.canh_bao ? null : lamTron1(heSo * ht.tong_tho / D * nhan),
    canh_bao: ht.canh_bao,
    tru, cong, hs_vi_pham: top('hoctap_tru'), hs_tuyen_duong: top('hoctap_cong'),
  };
}

module.exports = { phieuHocTap, lamTron1 };
