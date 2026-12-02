// QUẢN LÝ TUẦN (quản trị viên): tạo lịch cả năm, chọn lớp trực tuần, tuần nghỉ / học trực tuyến.
import { get, post, put, del } from '../api.js';
import { S, lamMoiTuan } from '../app.js';
import { esc, lam, toast, xacNhan, hopThoai, ngayVN, homNay, optionsLop, giaTri, pill } from '../ui.js';

export async function render(root) {
  await lamMoiTuan();
  const gy = await get('/tuan/goi-y').catch(() => ({})); // gợi ý ngày tuần 1 và khoảng nghỉ Tết
  const ve = () => {
    const thucHoc = S.tuans.filter((t) => t.tinh_diem).length;
    root.innerHTML = `<h1>Quản lý tuần học</h1>
      ${S.tuans.length ? '' : `<div class="card"><h2>Tạo lịch cả năm học</h2><p class="small muted">Chọn ngày thứ Hai của tuần 1 và số tuần. Năm học có 35 tuần thực học, kéo dài khoảng <b>37 tuần</b> từ khai giảng đến kết thúc (gồm tuần dự phòng và nghỉ Tết Nguyên đán). Hệ thống tạo sẵn các tuần (thứ Hai → Chủ nhật), sau đó sếp chỉnh tuần nghỉ lễ, nghỉ Tết ở bảng bên dưới.</p>
      <form id="tao"><div class="fgrid"><div><label>Thứ Hai tuần 1</label><input type="date" name="bat_dau" required></div><div><label>Tổng số tuần</label><input type="number" name="so_tuan" value="37" min="1" max="45" required></div>
      <div><label>Số tuần học kỳ I</label><input type="number" name="so_tuan_ky_1" value="18" min="1" required></div>
      <div><label>Nghỉ Tết từ ngày</label><input type="date" name="tet_tu" value="${esc(gy.tet_tu || '')}"></div><div><label>Nghỉ Tết đến ngày</label><input type="date" name="tet_den" value="${esc(gy.tet_den || '')}"></div>
      <div><label>Tuần dự phòng (số tuần, VD 36, 37)</label><input name="du_phong" placeholder="để trống nếu không có"></div><div><button class="btn">Tạo các tuần</button></div></div>
      <p class="small muted">Tuần có từ 3 ngày học (thứ Hai → thứ Bảy) trong khoảng nghỉ Tết, và các tuần dự phòng, sẽ tự <b>bỏ tính điểm</b>. Ngày nghỉ Tết điền sẵn chỉ là gợi ý, sếp sửa theo lịch của Sở.</p></form></div>`}
      ${S.tuans.length ? `<div class="card"><div class="row between"><h2 style="margin:0">Các tuần (${S.tuans.length})</h2><div class="row"><button class="btn sec sm" id="danhDauTet">🧧 Đánh dấu tuần nghỉ Tết</button><button class="btn sec sm" id="themTuan">➕ Thêm tuần nối tiếp</button><button class="btn sec sm" id="luanPhien">🔁 Xếp lớp trực luân phiên</button></div></div>
      <p class="small muted">Năm học: 35 tuần thực học, lịch kéo dài khoảng 37 tuần (gồm tuần dự phòng, nghỉ Tết Nguyên đán). Bỏ tick "Tính điểm" cho tuần nghỉ lễ/Tết/thi/dự phòng. Hiện có <b>${thucHoc}</b> tuần tính điểm${thucHoc === 35 ? ' ✅' : ' (khung của Bộ: 35 tuần thực học)'}. Chọn "Học trực tuyến" nếu cả trường học online: khi đó điểm tháng/học kỳ lấy trung bình theo số tuần thực học.</p>
      <div class="tw"><table class="table-in"><thead><tr><th>Tuần</th><th>HK</th><th>Từ ngày</th><th>Đến ngày</th><th>Lớp trực</th><th>Tính điểm</th><th>Chế độ</th><th>Trạng thái</th><th></th></tr></thead><tbody>
      ${S.tuans.map((t) => `<tr data-id="${t.id}"><td><b>${t.so_tuan}</b>${t.ghi_chu ? `<div class="small muted">${esc(t.ghi_chu)}</div>` : ''}</td>
        <td><select name="hoc_ky"><option value="1" ${t.hoc_ky === 1 ? 'selected' : ''}>I</option><option value="2" ${t.hoc_ky === 2 ? 'selected' : ''}>II</option></select></td>
        <td><input type="date" name="tu_ngay" value="${t.tu_ngay}"></td><td><input type="date" name="den_ngay" value="${t.den_ngay}"></td>
        <td><select name="lop_truc">${optionsLop(S.lops, t.lop_truc || '')}</select></td><td class="center"><input type="checkbox" name="tinh_diem" ${t.tinh_diem ? 'checked' : ''}></td>
        <td><select name="che_do"><option value="thuong" ${t.che_do === 'thuong' ? 'selected' : ''}>Bình thường</option><option value="online" ${t.che_do === 'online' ? 'selected' : ''}>Học trực tuyến</option></select></td>
        <td>${t.cong_bo ? pill('Công bố', 'ok') : ''}${t.khoa ? pill('Khoá', 'bad') : ''}</td>
        <td class="nowrap"><button class="btn sm" data-luu>Lưu</button> <button class="btn sm ghost" data-xoa>Xoá</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
    root.querySelector('#tao')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = giaTri(e.target);
      const r = await lam(e.submitter, () => post('/tuan/tao-hang-loat', { bat_dau: v.bat_dau, so_tuan: Number(v.so_tuan), so_tuan_ky_1: Number(v.so_tuan_ky_1), tet_tu: v.tet_tu, tet_den: v.tet_den, du_phong: v.du_phong }));
      if (r) { toast(`Đã tạo ${r.da_tao} tuần, ${r.thuc_hoc} tuần tính điểm`, 'ok'); for (const c of r.canh_bao || []) toast(c, 'bad'); await lamMoiTuan(); ve(); }
    });
    root.querySelectorAll('tr[data-id]').forEach((tr) => {
      const g = (n) => tr.querySelector(`[name=${n}]`);
      tr.querySelector('[data-luu]').addEventListener('click', async (e) => {
        const r = await lam(e.target, () => put(`/tuan/${tr.dataset.id}`, { hoc_ky: Number(g('hoc_ky').value), tu_ngay: g('tu_ngay').value, den_ngay: g('den_ngay').value, lop_truc: g('lop_truc').value, tinh_diem: g('tinh_diem').checked, che_do: g('che_do').value }), 'Đã lưu tuần');
        if (r) await lamMoiTuan();
      });
      tr.querySelector('[data-xoa]').addEventListener('click', async (e) => {
        if (!(await xacNhan('Xoá tuần này? Chỉ xoá được tuần chưa có số liệu.', 'Xoá'))) return;
        const r = await lam(e.target, () => del(`/tuan/${tr.dataset.id}`), 'Đã xoá tuần');
        if (r) { await lamMoiTuan(); ve(); }
      });
    });
    root.querySelector('#danhDauTet')?.addEventListener('click', () => {
      const tet = [gy.tet_tu || '', gy.tet_den || ''];
      hopThoai(`<h3 style="margin-top:0">Đánh dấu tuần nghỉ</h3><p class="small muted">Tuần có từ 3 ngày học (thứ Hai → thứ Bảy) nằm trong khoảng này sẽ được <b>bỏ tính điểm</b> và ghi chú lý do. Ngày điền sẵn chỉ là gợi ý, sếp sửa theo lịch nghỉ chính thức. Tuần đã khoá không đổi.</p>
        <div class="fgrid"><div><label>Nghỉ từ ngày</label><input type="date" id="nt" value="${esc(tet[0])}"></div><div><label>Nghỉ đến ngày</label><input type="date" id="nd" value="${esc(tet[1])}"></div>
        <div class="full" style="grid-column:span 2"><label>Lý do</label><input id="ld" value="Nghỉ Tết Nguyên đán" maxlength="80"></div></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn" id="ok">Đánh dấu</button></div>`, {
        onMo: (m, dong) => m.querySelector('#ok').addEventListener('click', async (ev) => {
          const r = await lam(ev.target, () => post('/tuan/danh-dau-nghi', { tu_ngay: m.querySelector('#nt').value, den_ngay: m.querySelector('#nd').value, ly_do: m.querySelector('#ld').value }));
          if (!r) return;
          toast(r.tuan.length ? `Đã bỏ tính điểm tuần ${r.tuan.join(', ')}. Còn ${r.thuc_hoc} tuần tính điểm.` : 'Không có tuần nào đủ 3 ngày nghỉ trong khoảng này', r.tuan.length ? 'ok' : 'bad');
          if (r.bo_qua.length) toast(`Tuần ${r.bo_qua.join(', ')} đã khoá nên không đổi`, 'bad');
          dong(null); await lamMoiTuan(); ve();
        }),
      });
    });
    root.querySelector('#themTuan')?.addEventListener('click', async (e) => {
      const cuoi = S.tuans[S.tuans.length - 1];
      const n = Math.max(1, 37 - S.tuans.length);
      if (!(await xacNhan(`Thêm ${n} tuần nối tiếp sau tuần ${cuoi.so_tuan} (học kỳ II)?`, 'Thêm tuần'))) return;
      const r = await lam(e.target, () => post('/tuan/them-noi-tiep', { so_tuan: n }));
      if (r) { toast(`Đã thêm ${r.da_tao} tuần`, 'ok'); await lamMoiTuan(); ve(); }
    });
    root.querySelector('#luanPhien')?.addEventListener('click', () => {
      hopThoai(`<h3 style="margin-top:0">Xếp lớp trực luân phiên</h3><p class="small muted">Lần lượt từng lớp (10A1 → 12A11) trực một tuần, chỉ với các tuần đang tính điểm. Sẽ ghi đè lớp trực hiện có của các tuần này.</p>
        <div><label>Bắt đầu từ lớp</label><select id="bd">${optionsLop(S.lops, S.lops[0].id)}</select></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn" id="ok">Xếp lớp trực</button></div>`, {
        onMo: (m, dong) => m.querySelector('#ok').addEventListener('click', async (e) => {
          let i = S.lops.findIndex((l) => l.id === m.querySelector('#bd').value); if (i < 0) i = 0;
          const tuans = S.tuans.filter((t) => t.tinh_diem && !t.khoa);
          await lam(e.target, async () => { for (const t of tuans) { await put(`/tuan/${t.id}`, { lop_truc: S.lops[i % S.lops.length].id }); i++; } }, `Đã xếp ${tuans.length} tuần`);
          dong(null); await lamMoiTuan(); ve();
        }),
      });
    });
  };
  ve();
}
