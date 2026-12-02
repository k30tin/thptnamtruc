// Khung ứng dụng: trạng thái dùng chung, bộ định tuyến theo "#/", menu theo vai trò.
import { get, post } from './api.js';
import { esc, toast, VAI_TRO } from './ui.js';

// Mã bản do máy chủ ghi vào thẻ <meta name="ban-dung">: đổi mỗi khi có tệp giao diện/máy chủ được cập nhật. Dùng để tự tải lại trang khi có bản mới.
// KHÔNG gắn mã bản vào địa chỉ app.js: các trang con nhập '../app.js' (không có ?v=), hai địa chỉ khác nhau thành hai bản app.js chạy song song, mọi tab trắng trang.
const BAN = document.querySelector('meta[name="ban-dung"]')?.content || '';

export const S = { user: null, lops: [], cfg: {}, loi: [], tc: [], tuans: [], thongTin: null };

/** Mỗi module là một tệp trong js/pages/. nhom: 'cong-khai' | 'nhan-vien' | 'quan-tri'. */
const TRANG = [
  { p: '', m: 'trangchu', ten: 'Xếp hạng', nhom: 'cong-khai' },
  { p: 'tra-cuu', m: 'tracuu', ten: 'Tra cứu của em', nhom: 'cong-khai' },
  { p: 'huong-dan', m: 'huongdan', ten: 'Hướng dẫn', nhom: 'cong-khai' },
  { p: 'can-su', m: 'cansu', ten: 'Lớp nhập số liệu (cán sự)', nhom: 'cong-khai' },
  { p: 'lop', m: 'lop', ten: 'Lớp', an: true },
  { p: 'dang-nhap', m: 'dangnhap', ten: 'Đăng nhập', an: true },
  { p: 'doi-mat-khau', m: 'doimatkhau', ten: 'Đổi mật khẩu', an: true, dangNhap: true },
  { p: 'quan-tri', m: 'tongquan', ten: 'Tổng quan', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch', 'gvcn'] },
  { p: 'nhap-tuan', m: 'nhaptuan', ten: 'Nhập số liệu tuần', nhom: 'nhan-vien', vt: ['admin', 'bch', 'gvcn'] },
  { p: 'lop-tu-nhap', m: 'baocaolop', ten: 'Duyệt số liệu các lớp', nhom: 'nhan-vien', vt: ['admin', 'bch', 'bgh', 'gvcn'] },
  { p: 'tong-hop', m: 'tonghop', ten: 'Tổng hợp', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch', 'gvcn'] },
  { p: 'hoi-thi', m: 'hoithi', ten: 'Kết quả hội thi', nhom: 'nhan-vien', vt: ['admin', 'bch', 'bgh'] },
  { p: 'lao-dong-ve-sinh', m: 'laodongvs', ten: 'Lao động – vệ sinh', nhom: 'nhan-vien', vt: ['admin', 'bch', 'bgh'] },
  { p: 'bieu-mau', m: 'bieumau', ten: 'Biểu mẫu in', an: true, vt: ['admin', 'bch', 'bgh', 'gvcn'] }, // ẩn khỏi menu từ 1.53.3 (sếp chốt 15/11/2026); trang vẫn mở được bằng địa chỉ #/bieu-mau
  { p: 'hoat-dong', m: 'hoithi', ten: 'Kết quả hội thi', an: true, vt: ['admin', 'bch', 'bgh'] },
  { p: 'gvcn', m: 'gvcn', ten: 'Thi đua GVCN', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch', 'gvcn'] },
  { p: 'chat-luong', m: 'chatluong', ten: 'Chất lượng thi', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch'] },
  { p: 'vi-pham-thi', m: 'viphamthi', ten: 'Vi phạm quy chế thi', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch'] },
  { p: 'danh-hieu', m: 'danhhieu', ten: 'Lớp tiên tiến', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch', 'gvcn'] },
  { p: 'hoc-sinh', m: 'hocsinh', ten: 'Học sinh', nhom: 'nhan-vien', vt: ['admin', 'bch', 'gvcn', 'bgh'] },
  { p: 'ban-chap-hanh', m: 'dsbch', ten: 'Ban chấp hành Đoàn trường', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch'] },
  { p: 'giao-vien-chu-nhiem', m: 'dsgvcn', ten: 'Giáo viên chủ nhiệm', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch'] },
  { p: 'khieu-nai', m: 'khieunai', ten: 'Phản hồi', nhom: 'nhan-vien', vt: ['admin', 'bgh', 'bch', 'gvcn'] },
  { p: 'tuan', m: 'quanlytuan', ten: 'Quản lý tuần', nhom: 'quan-tri', vt: ['admin'] },
  { p: 'nguoi-dung', m: 'nguoidung', ten: 'Tài khoản', nhom: 'quan-tri', vt: ['admin'] },
  { p: 'cau-hinh', m: 'cauhinh', ten: 'Cấu hình & danh mục', nhom: 'quan-tri', vt: ['admin'] },
  { p: 'he-thong', m: 'hethong', ten: 'Nhật ký & sao lưu', nhom: 'quan-tri', vt: ['admin'] },
];

const root = document.getElementById('app');
const cache = {};
let idLanTai = 0;

async function napDungChung() {
  const [lops, cfg] = await Promise.all([get('/cong-khai/lop-ds'), get('/cong-khai/cau-hinh')]);
  S.lops = lops; S.cfg = cfg;
  document.getElementById('brandTruong').textContent = cfg.truong || 'Thi đua nề nếp';
  document.getElementById('brandNam').textContent = cfg.nam_hoc ? `Năm học ${cfg.nam_hoc}` : '';
  document.getElementById('footTruong').textContent = cfg.truong || '';
  document.title = `Thi đua nề nếp${cfg.truong ? ' · ' + cfg.truong : ''}`;
}

/** Sau khi đăng nhập: nạp danh mục đầy đủ (lớp có GVCN, danh mục lỗi, tuần…). */
export async function napNoiBo() {
  const [lops, cfg, loi, tc, tuans] = await Promise.all([get('/lop'), get('/cau-hinh'), get('/danh-muc-loi'), get('/tieu-chi-gvcn'), get('/tuan')]);
  S.lops = lops; S.cfg = cfg; S.loi = loi; S.tc = tc; S.tuans = tuans;
}
export async function lamMoiTuan() { S.tuans = await get('/tuan'); }

// Cán sự lớp trực tuần chỉ vào được hai trang này (máy chủ cũng chỉ mở đúng các chức năng của lớp trực)
const TRANG_TRUC = ['nhap-tuan', 'lop-tu-nhap'];
const TEN_TRUC = { 'nhap-tuan': 'Nhập nề nếp các lớp (lớp trực)', 'lop-tu-nhap': 'Duyệt học tập các lớp' };
export function thoatTruc() { try { sessionStorage.removeItem('canSuTruc'); } catch { /* bỏ qua */ } if (S.user?.can_su) S.user = null; veMenu(); }

export async function napNguoiDung() {
  const { nguoi_dung } = await get('/toi');
  S.user = nguoi_dung;
  if (S.user && !S.user.doi_mat_khau) await napNoiBo();
  veMenu();
}

export function veMenu() {
  const hash = location.hash.replace(/^#\//, '').split('/')[0];
  const link = (t) => `<a href="#/${t.p}" class="${t.p === hash ? 'on' : ''}">${esc(t.ten)}</a>`;
  // Từ 14/11/2026: tab "Lớp nhập số liệu (cán sự)" nằm trong Nhập số liệu tuần → thầy cô / BCH đã đăng nhập không cần mục riêng ở menu (học sinh cán sự chưa đăng nhập vẫn thấy)
  const nhanVienDangNhap = !!S.user && !S.user.can_su && !S.user.doi_mat_khau;
  let h = TRANG.filter((t) => t.nhom === 'cong-khai' && !(nhanVienDangNhap && t.p === 'can-su')).map(link).join('');
  if (S.user && S.user.can_su) {
    // Cán sự lớp trực tuần (1.23.0): chỉ hai việc của lớp trực
    h += '<span class="sep"></span>' + TRANG_TRUC.map((p) => link({ ...TRANG.find((t) => t.p === p), ten: TEN_TRUC[p] })).join('');
  } else if (S.user && !S.user.doi_mat_khau) {
    // Từ 1.56.0 (16/11/2026): menu nhân viên gom theo quy trình làm việc — Tổng quan · Nhập liệu · Kết quả & thi đua · Danh sách · Phản hồi · Quản trị
    h += '<span class="sep"></span>';
    const vt = S.user.vai_tro;
    const duoc = (p) => TRANG.find((t) => t.p === p && t.vt && t.vt.includes(vt));
    const ddOn = (ps) => ps.some((p) => p === hash);
    const nhom = (ten, ps, canPhai) => {
      const ds = ps.map(duoc).filter(Boolean);
      if (!ds.length) return '';
      return `<details class="dd${canPhai ? ' dd-r' : ''}"><summary class="${ddOn(ps) ? 'on' : ''}">${esc(ten)} ▾</summary><div class="dd-in">${ds.map(link).join('')}</div></details>`;
    };
    h += ['quan-tri'].map(duoc).filter(Boolean).map(link).join('');
    h += nhom('Nhập liệu', ['nhap-tuan', 'lop-tu-nhap', 'lao-dong-ve-sinh', 'hoi-thi', 'chat-luong', 'vi-pham-thi']);
    h += nhom('Kết quả & thi đua', ['tong-hop', 'gvcn', 'danh-hieu']);
    h += nhom('Danh sách', ['hoc-sinh', 'giao-vien-chu-nhiem', 'ban-chap-hanh']);
    h += ['khieu-nai'].map(duoc).filter(Boolean).map(link).join('');
    h += nhom('Quản trị', ['tuan', 'nguoi-dung', 'cau-hinh', 'he-thong'], true);
  }
  h += '<span class="sep"></span>';
  if (S.user && S.user.can_su) h += `<span class="muted small" style="align-self:center">${esc(S.user.ho_ten)}</span><button id="btnThoatTruc">Thoát lớp trực</button>`;
  else if (S.user) h += `<details class="dd dd-r"><summary class="${hash === 'doi-mat-khau' ? 'on' : ''}" title="${esc(VAI_TRO[S.user.vai_tro])}">${esc(S.user.ho_ten)} ▾</summary><div class="dd-in"><a href="#/doi-mat-khau" class="${hash === 'doi-mat-khau' ? 'on' : ''}">Đổi mật khẩu</a><button id="btnThoat">Đăng xuất</button></div></details>`;
  else h += '<a href="#/dang-nhap">Đăng nhập</a>';
  document.getElementById('nav').innerHTML = h;
  // Menu Quản trị: chọn một mục (kể cả mục đang mở) thì đóng danh sách lại
  document.querySelectorAll('#nav .dd-in a').forEach((a) => a.addEventListener('click', () => a.closest('details')?.removeAttribute('open')));
  document.getElementById('btnThoatTruc')?.addEventListener('click', () => { thoatTruc(); location.hash = '#/can-su'; });
  document.getElementById('btnThoat')?.addEventListener('click', async () => {
    await post('/dang-xuat'); S.user = null; location.hash = '#/'; veMenu(); toast('Đã đăng xuất', 'ok');
  });
}

/** Tự cập nhật: hỏi máy chủ mã bản (khi chuyển trang và mỗi 20 giây). Có bản mới thì tự tải lại trang; đang gõ dở thì chờ đến lúc chuyển trang để không mất chữ. */
let choCapNhat = false;
const dangGo = () => { const e = document.activeElement; return !!e && /^(INPUT|TEXTAREA)$/.test(e.tagName) && String(e.value || '').length > 0 && e.type !== 'checkbox'; };
function tuTaiLai() {
  try { const t = Number(sessionStorage.getItem('lanTaiLai') || 0); if (Date.now() - t < 15000) return; sessionStorage.setItem('lanTaiLai', String(Date.now())); } catch { /* bỏ qua */ }
  toast('Có bản mới, đang tự cập nhật…', 'ok');
  setTimeout(() => location.reload(), 900);
}
async function kiemTraPhienBan(chuyenTrang = false) {
  if (chuyenTrang && choCapNhat) { tuTaiLai(); return; }
  try {
    const cfg = await get('/cong-khai/cau-hinh');
    if (BAN && cfg.ban_dung && cfg.ban_dung !== BAN) { if (dangGo() && !chuyenTrang) choCapNhat = true; else tuTaiLai(); }
  } catch { /* máy chủ đang tự khởi động lại hoặc mất mạng tạm thời: lần sau kiểm tra lại */ }
}
setInterval(() => { if (!document.hidden) kiemTraPhienBan(false); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) kiemTraPhienBan(false); });

async function dieuHuong() {
  kiemTraPhienBan(true);
  const parts = location.hash.replace(/^#\//, '').split('/').filter(Boolean);
  const trang = TRANG.find((t) => t.p === (parts[0] || ''));
  document.getElementById('nav').classList.remove('open');
  document.getElementById('burger').setAttribute('aria-expanded', 'false');
  if (!trang) { root.innerHTML = '<div class="card"><h1>Không tìm thấy trang</h1><p><a href="#/">Về trang chủ</a></p></div>'; return; }
  if (trang.vt || trang.dangNhap) {
    if (!S.user) { location.hash = '#/dang-nhap'; return; }
    if (S.user.doi_mat_khau && trang.m !== 'doimatkhau') { location.hash = '#/doi-mat-khau'; return; }
    if (trang.vt && !trang.vt.includes(S.user.vai_tro)) { root.innerHTML = '<div class="card"><h1>Bạn chưa có quyền xem trang này</h1></div>'; return; }
    if (S.user.can_su && !TRANG_TRUC.includes(trang.p)) { root.innerHTML = '<div class="card"><h1>Trang này dành cho thầy cô và BCH Đoàn</h1><p>Em đang ở chế độ lớp trực tuần. <a href="#/nhap-tuan">Nhập nề nếp các lớp</a> · <a href="#/lop-tu-nhap">Duyệt học tập các lớp</a> · <a href="#/can-su">Về trang cán sự</a></p></div>'; return; }
  }
  veMenu();
  const lan = ++idLanTai;
  root.innerHTML = '<p class="muted pad">Đang tải…</p>';
  try {
    cache[trang.m] = cache[trang.m] || (await import(`./pages/${trang.m}.js?v=${BAN}`));
    if (lan !== idLanTai) return;
    root.innerHTML = '';
    await cache[trang.m].render(root, parts.slice(1));
  } catch (e) {
    if (lan !== idLanTai) return;
    if (e.status === 401) { S.user = null; veMenu(); location.hash = '#/dang-nhap'; return; }
    const cu = e.status === 404 ? '<p class="note warn">Thường do máy chủ (cửa sổ đen) chưa được bật lại sau khi cập nhật: đóng cửa sổ đen, bấm đúp lại <b>chay-web.bat</b>, rồi tải lại trang.</p>' : '';
    root.innerHTML = `<div class="card"><h1>Chưa mở được trang này</h1><p class="note bad">${esc(e.message)}</p>${cu}<p><button class="btn" onclick="location.reload()">Tải lại</button></p></div>`;
    console.error(e);
  }
  window.scrollTo(0, 0);
}

document.getElementById('burger').addEventListener('click', (e) => {
  const nav = document.getElementById('nav'); const mo = nav.classList.toggle('open');
  e.currentTarget.setAttribute('aria-expanded', String(mo));
});
window.addEventListener('hashchange', dieuHuong);
// Bấm ra ngoài menu Quản trị thì danh sách tự đóng
document.addEventListener('click', (e) => { const dd = document.querySelector('#nav details.dd[open]'); if (dd && !dd.contains(e.target)) dd.removeAttribute('open'); });
// Phiên đăng nhập hết hạn (máy chủ giữ 24 giờ): xoá trạng thái đăng nhập cũ, báo và đưa về màn hình đăng nhập
window.addEventListener('phien-het-han', () => {
  if (!S.user) return;
  if (S.user.can_su) {
    // cán sự lớp trực gọi nhầm một chức năng không dành cho lớp trực cũng nhận 401: hỏi lại máy chủ, phiên còn thì bỏ qua
    get('/toi').then(({ nguoi_dung: u }) => { if (u && u.can_su) return; thoatTruc(); toast('Phiên nhập liệu đã hết, em đăng nhập lại ở trang cán sự nhé', 'bad'); location.hash = '#/can-su'; }).catch(() => {});
    return;
  }
  S.user = null; veMenu(); toast('Phiên đăng nhập đã hết hạn, mời sếp đăng nhập lại', 'bad');
  if (location.hash === '#/dang-nhap') dieuHuong(); else location.hash = '#/dang-nhap';
});

// Nút "con mắt" hiện/ẩn mật khẩu (sếp yêu cầu 06/11/2026): tự gắn vào mọi ô type="password" của mọi trang
// (đăng nhập, đổi mật khẩu, mã nhập liệu cán sự, mã tra cứu học sinh, mật khẩu quản trị…).
const MAT_MO = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const MAT_DONG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.1 10.1 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 7 11 7a18.6 18.6 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>';
function ganMat(goc) {
  goc.querySelectorAll?.('input[type="password"]:not([data-mat])').forEach((o) => {
    o.dataset.mat = '1';
    const bao = document.createElement('span'); bao.className = 'o-mk';
    o.replaceWith(bao); bao.appendChild(o);
    const nut = document.createElement('button');
    nut.type = 'button'; nut.className = 'nut-mat'; nut.tabIndex = 0;
    const dat = (hien) => { o.type = hien ? 'text' : 'password'; nut.innerHTML = hien ? MAT_DONG : MAT_MO; nut.title = hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'; nut.setAttribute('aria-label', nut.title); nut.setAttribute('aria-pressed', hien ? 'true' : 'false'); };
    dat(false);
    nut.addEventListener('click', () => { dat(o.type === 'password'); o.focus(); });
    o.form?.addEventListener('submit', () => dat(false));
    bao.appendChild(nut);
  });
}
ganMat(document);
new MutationObserver((ds) => { for (const d of ds) d.addedNodes.forEach((n) => n.nodeType === 1 && ganMat(n.matches?.('input') ? n.parentNode || n : n)); })
  .observe(document.body, { childList: true, subtree: true });

(async () => {
  try { await napDungChung(); await napNguoiDung(); }
  catch (e) { root.innerHTML = `<div class="card"><h1>Không kết nối được máy chủ</h1><p class="note bad">${esc(e.message)}</p></div>`; return; }
  await dieuHuong();
})();
