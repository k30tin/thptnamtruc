// DÙNG CHUNG cho trang Tổng hợp và trang Nhập tuần (tách riêng 1.67.0: hai trang độc lập, trang này hỏng không kéo trang kia).
import { put } from '../api.js';
import { S } from '../app.js';
import { esc, so, hangHtml, hopThoai, lam, giaTri, dau, bang } from '../ui.js';
// 1.36.0: lớp đã lưu báo cáo tuần nhưng BCH chưa bấm Duyệt thì số liệu chưa được cộng — nhắc rõ để khỏi tưởng lớp chưa nhập
const NHAN_BC = { cho_duyet: ['warn', 'chờ BCH duyệt', 'Lớp đã gửi báo cáo, BCH bấm Duyệt ở mục “Duyệt số liệu các lớp” thì số liệu mới được cộng vào đây'], nhap: ['warn', 'đang soạn, chưa duyệt', 'Báo cáo lớp đang soạn / BCH mới lưu nháp, chưa bấm Duyệt nên chưa được cộng vào đây'], tra_lai: ['warn', 'bị trả lại', 'Báo cáo bị trả lại, lớp sửa và gửi lại'] };
export const choDuyet = (x) => { const n = NHAN_BC[x.bc_trang_thai]; return n ? ` <span class="pill ${n[0]}" title="${n[2]}">${n[1]}</span>` : ''; };

export const KHOI = [10, 11, 12];

/** Bảng xếp hạng CHUNG cả trường (1.61.0): mọi lớp xếp một danh sách theo điểm giảm dần; điểm bằng nhau thì đồng hạng. Đặt dưới ba bảng theo khối. */
export function bangChung(ds, tenDiem = 'Tổng điểm') {
  const diem = (x) => x.tong ?? 0;
  const dong = [...ds].sort((a, b) => diem(b) - diem(a) || a.khoi - b.khoi || a.ten.localeCompare(b.ten, 'vi', { numeric: true }));
  const hang = (x) => 1 + dong.filter((y) => diem(y) > diem(x)).length;
  return `<h3>Xếp hạng chung toàn trường (${ds.length} lớp)</h3><p class="muted small">Xếp theo ${esc(tenDiem.toLowerCase())} từ cao xuống thấp; điểm bằng nhau thì đồng hạng. Lớp đầu bảng đứng nhất trường, lớp cuối bảng đứng cuối.</p>${bang([
    { t: 'Hạng chung', k: (x) => hangHtml(hang(x)), num: true },
    { t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b>` },
    { t: 'Khối', k: (x) => x.khoi, num: true },
    { t: tenDiem, k: (x) => `<b>${so(diem(x), 1)}</b>`, num: true },
    { t: 'Hạng trong khối', k: (x) => hangHtml(x.hang_khoi), num: true },
  ], dong)}`;
}

/** Bảng tổng hợp tuần theo mẫu "Bảng tổng hợp thi đua tuần" của nhà trường. */
export function bangTuanHtml(kq, { goiY = false } = {}) {
  const t = kq.tuan;
  return `
    <div class="printonly center"><b>${esc(S.cfg.truong || '')}</b><br><b style="font-size:14pt">BẢNG TỔNG HỢP THI ĐUA TUẦN ${t.so_tuan}</b><br>Lớp trực tuần: ${esc(t.lop_truc || '')} · Năm học ${esc(S.cfg.nam_hoc || '')}</div>
    ${KHOI.map((k) => {
    const ds = kq.ds.filter((x) => x.khoi === k).sort((a, b) => (a.hang_khoi ?? 99) - (b.hang_khoi ?? 99) || a.ten.localeCompare(b.ten, 'vi', { numeric: true }));
    return `<h3>Khối ${k}</h3>${bang([
      { t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b>${x.la_lop_truc ? ' <span class="pill warn">trực</span>' : ''}${choDuyet(x) || (x.chua_nhap ? ' <span class="pill gray">chưa nhập</span>' : '')}${x.ghi_de ? ' <span class="pill bad" title="Điểm đã được ghi đè">ghi đè</span>' : ''}` },
      { t: 'Học tập', k: (x) => so(x.hoctap, 1), num: true }, { t: 'XL học tập', k: (x) => hangHtml(x.hang_hoctap), num: true },
      { t: 'Nề nếp gốc', k: (x) => so(x.nenep_ct.goc, 0), num: true }, { t: 'Trừ', k: (x) => `<span class="neg">${x.nenep_ct.tru ? '-' + so(x.nenep_ct.tru) : '0'}</span>`, num: true },
      { t: 'Cộng', k: (x) => (x.nenep_ct.cong ? `<span class="pos">+${so(x.nenep_ct.cong)}</span>` : '0'), num: true }, { t: 'Nề nếp còn lại', k: (x) => so(x.nenep, 1), num: true },
      { t: 'XL nề nếp', k: (x) => hangHtml(x.hang_nenep), num: true },
      { t: 'Tổng', k: (x) => `<b>${so(x.tong, 1)}</b>`, num: true }, { t: 'XL chung', k: (x) => hangHtml(x.hang_khoi), num: true },
      { t: '<span class="noprint">Chi tiết</span>', k: (x) => `<button class="btn sm ghost noprint" data-ct="${x.lop_id}">Xem</button>` },
    ], ds)}`;
  }).join('')}
    ${bangChung(kq.ds, 'Tổng')}
    <div class="printonly" style="display:none;margin-top:30px"><div class="row between" style="padding:0 40px"><b>Đại diện lớp trực tuần</b><b>Người thống kê</b></div></div>`;
}

/** Gắn nút "Chi tiết" mở hộp thoại giải trình từng khoản điểm của một lớp. */
export function ganChiTiet(root, kq, sauSua) {
  const laAdmin = S.user.vai_tro === 'admin';
  root.querySelectorAll('[data-ct]').forEach((b) => b.addEventListener('click', () => {
    const x = kq.ds.find((d) => d.lop_id === b.dataset.ct);
    const dong = (c) => `<tr><td>${esc(c.ten)}${c.tu_dong ? ' <span class="pill ok">tự động</span>' : ''}</td><td class="num">${so(c.so_luong)}</td><td class="num">${dau(c.diem)}</td></tr>`;
    const h = x.hoctap_ct;
    hopThoai(`<h3 style="margin-top:0">Lớp ${esc(x.ten)} · Tuần ${kq.tuan.so_tuan}</h3>
      <h4>Nề nếp: ${x.nenep_ct.goc} − ${so(x.nenep_ct.tru)} + ${so(x.nenep_ct.cong)} = <b>${so(x.nenep_ct.con_lai, 1)}</b></h4>
      <div class="tw"><table><tbody>${x.nenep_ct.chi_tiet.map(dong).join('') || '<tr><td class="muted">Không có khoản nào.</td></tr>'}</tbody></table></div>
      <h4>Học tập: hệ số ${h.he_so} × (${h.goc} − ${so(h.tru)} + ${so(h.cong)}) ÷ ${so(h.tong_gio, 1)} giờ × ${S.cfg.nhan_hoc_tap} = <b>${so(h.diem_nhan, 1)}</b></h4>
      ${h.canh_bao ? `<div class="note warn small">${esc(h.canh_bao)}</div>` : ''}
      <div class="tw"><table><tbody>${h.chi_tiet.map(dong).join('') || '<tr><td class="muted">Không có khoản nào.</td></tr>'}</tbody></table></div>
      ${laAdmin ? `<details><summary>Ghi đè điểm tuần (quản trị viên)</summary><p class="small muted">Dùng khi nhà trường đã chấm bằng bảng Excel riêng. Để trống cả hai ô = bỏ ghi đè. Bắt buộc ghi lý do.</p>
        <form id="gd"><div class="fgrid"><div><label>Nề nếp (còn lại)</label><input name="nenep" type="number" step="0.01" value="${x.ghi_de?.nenep ?? ''}"></div>
        <div><label>Học tập (đã nhân ${S.cfg.nhan_hoc_tap})</label><input name="hoctap" type="number" step="0.01" value="${x.ghi_de?.hoctap ?? ''}"></div>
        <div class="full"><label>Lý do</label><input name="ly_do" maxlength="200" value="${esc(x.ghi_de?.ly_do || '')}"></div><div><button class="btn sm">Lưu ghi đè</button></div></div></form></details>` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-dong="no">Đóng</button></div>`, {
      rong: true,
      onMo: (m, dong2) => m.querySelector('#gd')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await lam(e.submitter, () => put('/ghi-de-tuan', { ...giaTri(e.target), tuan_id: kq.tuan.id, lop_id: x.lop_id }), 'Đã lưu');
        if (r) { dong2(null); sauSua?.(); }
      }),
    });
  }));
}
