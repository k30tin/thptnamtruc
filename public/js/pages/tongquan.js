// TỔNG QUAN: việc cần làm trong tuần, lối tắt theo vai trò, đăng thông báo.
import { get, post, del } from '../api.js';
import { S } from '../app.js';
import { esc, so, VAI_TRO, ngayVN, lam, toast, giaTri, hangHtml, xacNhan } from '../ui.js';

export async function render(root) {
  const q = await get('/tong-quan');
  const vt = S.user.vai_tro;
  const t = q.tuan_hien_tai;
  const cho = (p, ten, mo) => `<a class="card" href="#/${p}" style="display:block;text-decoration:none;color:inherit;margin:0"><b>${ten}</b><div class="muted small">${mo}</div></a>`;

  const loiTat = [];
  if (!q.so_tuan) loiTat.push('Chưa có tuần học nào. ' + (vt === 'admin' ? 'Vào <a href="#/tuan">Quản lý tuần</a> để tạo cả năm học một lần.' : 'Nhờ quản trị viên tạo lịch tuần.'));
  if (q.so_khieu_nai_moi && vt !== 'gvcn') loiTat.push(`Có <b>${q.so_khieu_nai_moi}</b> phản hồi mới chờ xử lý → <a href="#/khieu-nai">xem ngay</a>`);
  if (t && !t.lop_truc && vt !== 'gvcn') loiTat.push(`Tuần ${t.so_tuan} chưa chọn lớp trực tuần → <a href="#/tuan">chọn lớp trực</a>`);
  if (t && q.lop_chua_nhap_gio?.length && ['admin', 'bch'].includes(vt)) loiTat.push(`Tuần ${t.so_tuan}: <b>${q.lop_chua_nhap_gio.length}</b> lớp chưa nhập giờ học (${q.lop_chua_nhap_gio.slice(0, 8).join(', ')}${q.lop_chua_nhap_gio.length > 8 ? '…' : ''})`);
  if (t && !t.cong_bo && ['admin', 'bch'].includes(vt) && q.ghi_nhan_tuan) loiTat.push(`Tuần ${t.so_tuan} đã có ${q.ghi_nhan_tuan} dòng ghi nhận, chưa công bố cho học sinh`);

  root.innerHTML = `
    <h1>Xin chào, ${esc(q.nguoi_dung)}</h1>
    <p class="muted">${VAI_TRO[vt]}${S.user.lop_id ? ' · lớp ' + esc(S.user.lop_id) : ''}${t ? ` · Hôm nay thuộc <b>tuần ${t.so_tuan}</b> (${ngayVN(t.tu_ngay)} – ${ngayVN(t.den_ngay)})` : ''}</p>
    ${vt === 'gvcn' && q.lop_toi_tuan ? `<div class="card"><h2>Lớp ${esc(q.lop_cua_toi)} tuần ${t.so_tuan}</h2><div class="grid g3"><div class="stat"><b>${hangHtml(q.lop_toi_tuan.hang_khoi)}</b><span>Hạng trong khối (tạm tính)</span></div><div class="stat"><b>${so(q.lop_toi_tuan.tong, 1)}</b><span>Điểm tuần tạm tính</span></div>${q.lop_toi_tuan.la_lop_truc ? '<div class="stat"><b>🚩</b><span>Lớp em là LỚP TRỰC TUẦN này — có quyền nhập số liệu</span></div>' : ''}</div></div>` : ''}
    <div class="grid g4" style="margin-bottom:16px">
      <div class="stat"><b>${q.so_tuan_cong_bo}/${q.so_tuan}</b><span>Tuần đã công bố</span></div>
      <div class="stat"><b>${q.ghi_nhan_tuan ?? 0}</b><span>Dòng ghi nhận tuần này</span></div>
      <div class="stat"><b>${q.so_hs}</b><span>Học sinh trong hệ thống</span></div>
      <div class="stat"><b>${q.so_khieu_nai_moi}</b><span>Phản hồi chờ xử lý</span></div></div>
    <div class="card"><h2>✅ Việc cần làm</h2>${loiTat.length ? `<ul>${loiTat.map((x) => `<li>${x}</li>`).join('')}</ul>` : '<p class="muted">Hiện chưa có việc nào tồn đọng. 🎉</p>'}</div>
    <h2>Lối tắt</h2>
    <div class="grid g3">
      ${['admin', 'bch', 'gvcn'].includes(vt) ? cho('nhap-tuan', '✏️ Nhập số liệu tuần', vt === 'gvcn' ? 'Chỉ mở khi lớp em là lớp trực tuần' : 'Lỗi nề nếp, giờ học, biên bản vệ sinh') : ''}
      ${cho('tong-hop', '📊 Tổng hợp & xếp hạng', 'Tuần – tháng – học kỳ – năm học, xuất Excel, in bảng ký')}
      ${['admin', 'bch', 'bgh'].includes(vt) ? cho('hoi-thi', '🏆 Kết quả hội thi', 'Tải ảnh kết quả, máy đọc ra từng lớp, tính điểm học kỳ') + cho('lao-dong-ve-sinh', '🧹 Lao động – vệ sinh', 'Tải ảnh biên bản vệ sinh, kế hoạch lao động') : ''}
      ${cho('gvcn', '👩‍🏫 Thi đua GVCN', 'Điểm 100 gốc, xếp thứ, quy đổi')}
      ${cho('danh-hieu', '🌟 Lớp tiên tiến', 'Xét đủ 6 tiêu chuẩn')}
      ${cho('hoc-sinh', '🧑‍🎓 Học sinh', 'Danh sách theo mã, mã tra cứu, cảnh báo xử lý')}
      ${cho('huong-dan', '📖 Hướng dẫn sử dụng', 'Từng bước theo vai trò')}
    </div>
    ${['bch', 'bgh', 'admin'].includes(vt) ? `<h2>📢 Đăng thông báo cho học sinh</h2><div class="card"><form id="tb"><div class="fgrid">
      <div class="full"><label for="tbT">Tiêu đề</label><input id="tbT" name="tieu_de" required maxlength="150"></div>
      <div class="full"><label for="tbN">Nội dung</label><textarea id="tbN" name="noi_dung" maxlength="1500"></textarea></div>
      <div><label class="chk"><input type="checkbox" name="ghim"> Ghim lên đầu</label></div><div><button class="btn">Đăng thông báo</button></div></div></form>
      <div id="dsTb"></div></div>` : ''}`;

  const ve = async () => {
    const el = root.querySelector('#dsTb'); if (!el) return;
    const tt = await get('/cong-khai/thong-tin');
    el.innerHTML = tt.thong_bao.length ? `<h3>Đang hiển thị</h3>${tt.thong_bao.map((x) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${x.ghim ? '📌 ' : ''}${esc(x.tieu_de)}</span><button class="btn sm ghost" data-xoa="${x.id}">Gỡ</button></div>`).join('')}` : '';
    el.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Gỡ thông báo này?', 'Gỡ')) { await lam(b, () => del(`/thong-bao/${b.dataset.xoa}`), 'Đã gỡ'); ve(); } }));
  };
  root.querySelector('#tb')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await lam(e.submitter, () => post('/thong-bao', giaTri(e.target)), 'Đã đăng thông báo');
    if (r) { e.target.reset(); ve(); }
  });
  ve();
}
