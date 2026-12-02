'use strict';
// MODULE TỔNG HỢP & XẾP HẠNG (nội bộ, đầy đủ chi tiết): tuần – tháng – học kỳ – năm học, GVCN, lớp tiên tiến, xuất CSV.
const db = require('../db');
const E = require('../engine');
const { HttpError, csv } = require('../http');
const { bat, layTuan, batSo } = require('../tienich');

const hk = (v) => batSo(v, 'Học kỳ', { min: 1, max: 2 });

function register(r) {
  r.get('/api/tong-hop/tuan/:id', ({ params }) => E.tinhTuan(bat(layTuan(params.id), params.id).id));

  r.get('/api/tong-hop/thang', ({ query }) => {
    if (!/^\d{4}-\d{2}$/.test(query.thang || '')) throw new HttpError(400, 'Tháng không hợp lệ (năm-tháng, ví dụ 2026-11)');
    return E.tinhThang(query.thang);
  });
  r.get('/api/tong-hop/ky/:hk', ({ params }) => E.tinhKy(hk(params.hk)));
  r.get('/api/tong-hop/nam', () => E.tinhNam());
  r.get('/api/tong-hop/ld-vs/:hk', ({ params }) => E.tinhLaoDongVeSinh(hk(params.hk)));
  r.get('/api/tong-hop/chat-luong', () => E.tinhChatLuong());
  r.get('/api/tong-hop/danh-hieu/:hk', ({ params }) => E.tinhDanhHieu(hk(params.hk)));

  r.get('/api/tong-hop/danh-hieu-nam', () => {
    const a = E.tinhDanhHieu(1), b = E.tinhDanhHieu(2);
    const m1 = new Map(a.ds.map((x) => [x.lop_id, x]));
    return {
      ds: b.ds.map((x) => ({ lop_id: x.lop_id, ten: x.ten, khoi: x.khoi, hk1: m1.get(x.lop_id).dat, hk2: x.dat, xuat_sac: m1.get(x.lop_id).dat && x.dat, tien_tien_nam: x.dat })),
    };
  });

  // Điểm GVCN: BGH/BCH/admin xem tất cả; GVCN chỉ xem dòng của lớp mình.
  r.get('/api/tong-hop/gvcn/:hk', ({ user, params }) => {
    const kq = E.tinhGvcn(hk(params.hk));
    if (user.vai_tro === 'gvcn') kq.ds = kq.ds.filter((x) => x.lop_id === user.lop_id);
    return kq;
  });

  // ---- Xuất CSV (mở được bằng Excel)
  r.get('/api/xuat/tuan/:id', ({ params }) => {
    const t = bat(layTuan(params.id), params.id);
    const kq = E.tinhTuan(t.id);
    const dong = [[`BẢNG TỔNG HỢP THI ĐUA TUẦN ${t.so_tuan} (${t.tu_ngay} đến ${t.den_ngay})`], [`Lớp trực tuần: ${t.lop_truc || ''}`],
      ['Lớp', 'Khối', 'Nề nếp: điểm gốc', 'Nề nếp: điểm trừ', 'Nề nếp: điểm cộng', 'Nề nếp: còn lại', 'Xếp loại nề nếp', 'Học tập', 'Xếp loại học tập', 'Tổng', 'Xếp loại chung (khối)']];
    for (const x of kq.ds) dong.push([x.ten, x.khoi, x.nenep_ct.goc, x.nenep_ct.tru, x.nenep_ct.cong, x.nenep, x.hang_nenep, x.hoctap, x.hang_hoctap, x.tong, x.hang_khoi]);
    return { __raw: { type: 'text/csv; charset=utf-8', body: csv(dong), filename: `thi-dua-tuan-${t.so_tuan}.csv` } };
  });

  r.get('/api/xuat/ky/:hk', ({ params }) => {
    const kq = E.tinhKy(hk(params.hk));
    const dong = [[`XẾP LOẠI THI ĐUA HỌC KỲ ${kq.hoc_ky} (${kq.so_tuan} tuần tính điểm)`], ['Hạng trong khối', 'Lớp', 'Khối', ...kq.cac_tuan.map((n) => `Tuần ${n}`), 'Tổng điểm các tuần', 'Hội thi, hoạt động', 'Vi phạm quy chế thi', 'Tổng học kỳ', 'Xếp hạng trong khối']];
    for (const x of [...kq.ds].sort((p, q) => p.khoi - q.khoi || (p.hang_khoi ?? 99) - (q.hang_khoi ?? 99))) dong.push([x.hang_khoi, x.ten, x.khoi, ...kq.cac_tuan.map((n) => x.tuan_diem[n] ?? ''), x.diem_tuan, x.diem_hoat_dong, x.diem_vi_pham_thi, x.tong, x.hang_khoi]);
    return { __raw: { type: 'text/csv; charset=utf-8', body: csv(dong), filename: `thi-dua-hoc-ky-${kq.hoc_ky}.csv` } };
  });

  r.get('/api/xuat/gvcn/:hk', { roles: ['bgh', 'bch'] }, ({ params }) => {
    const kq = E.tinhGvcn(hk(params.hk));
    const dong = [[`XẾP LOẠI THI ĐUA GIÁO VIÊN CHỦ NHIỆM HỌC KỲ ${kq.hoc_ky}`], ['Lớp', 'Họ tên GVCN', 'Tổng điểm', 'Thứ hạng', 'Điểm quy đổi', 'Ghi chú']];
    for (const x of kq.ds) dong.push([x.ten, x.gvcn, x.tong, x.hang, x.quy_doi, x.ly_do_quy_doi]);
    return { __raw: { type: 'text/csv; charset=utf-8', body: csv(dong), filename: `thi-dua-gvcn-hk${kq.hoc_ky}.csv` } };
  });
}

module.exports = { register };
