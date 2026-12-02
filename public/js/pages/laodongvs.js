// LAO ĐỘNG – VỆ SINH: biên bản vệ sinh/CSVC và kế hoạch lao động. Tải ảnh → máy đọc ra từng lớp → duyệt → lưu và tính điểm.
import { get, post, put, del } from '../api.js';
import { S } from '../app.js';
import { esc, so, lam, toast, xacNhan, hopThoai, ngayVN, homNay, optionsLop, giaTri, tabs, pill, bang, hangHtml } from '../ui.js';
import { khungDocAnh, khungChonAnh, xemAnh } from './_anh.js';

const LD = { chua: 'Chưa thực hiện', dat: 'Đạt', khong_dat: 'Không đạt' };
const truNenep = () => S.loi.find((l) => l.ma === 'TRUC_NHAT')?.diem ?? 5;

export async function render(root) {
  const st = { tab: 've', hk: 1 };
  const giaoLd = (S.user.giao?.ldvs_cl || []).join(', ');
  root.innerHTML = `<h1>Lao động – vệ sinh</h1>${!S.user.quyen?.ldvs_cl ? `<div class="note small">Việc nhập lao động – vệ sinh ${giaoLd ? `đã giao cho đ/c <b>${esc(giaoLd)}</b>` : 'do BCH Đoàn trường làm'}. Tài khoản của thầy cô xem được, không nhập / sửa được.</div>` : ''}<div id="dk"></div>
    <div class="row between"><div id="tb"></div><div class="seg" style="margin-bottom:14px"><button data-hk="1">Học kỳ I</button><button data-hk="2">Học kỳ II</button></div></div><div id="nd"></div>`;
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['ve', 'Biên bản vệ sinh – CSVC'], ['ld', 'Kế hoạch & kết quả lao động']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
    root.querySelectorAll('[data-hk]').forEach((b) => { b.classList.toggle('on', Number(b.dataset.hk) === st.hk); b.onclick = () => { st.hk = Number(b.dataset.hk); veTabs(); tai(); }; });
  };
  const tai = () => (st.tab === 've' ? veVeSinh() : veLaoDong()).catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });
  const ketQuaLuu = (r, cot) => `<div class="card"><h2>Đã lưu và tính điểm</h2>${bang(cot, r.da_luu)}${r.bo_qua.length ? `<div class="note warn small"><b>Bỏ qua ${r.bo_qua.length} dòng:</b> ${r.bo_qua.map((b) => `${b.lop_id} (${esc(b.ly_do)})`).join('; ')}</div>` : ''}</div>`;

  // ====================================================== BIÊN BẢN VỆ SINH (mỗi biên bản = một lần kiểm tra)
  async function veVeSinh() {
    nd.innerHTML = `<div class="card" id="tai"></div><div id="duyet"></div>
      <div class="card"><h2>Các lần kiểm tra đã lưu – học kỳ ${st.hk}</h2><p class="small muted">Mỗi biên bản là một lần kiểm tra; một ngày kiểm tra nhiều lần thì lưu nhiều lần. Huỷ một lần sẽ gỡ toàn bộ điểm trừ của lần đó.</p><div id="dsLan"></div></div>
      <div id="bxh"></div>`;
    const q = (s) => nd.querySelector(s);
    nd.insertAdjacentHTML('afterbegin', '<div id="chuaLuu"></div>');
    // Ảnh đã tải lên nhưng chưa lưu thành lần kiểm tra (đóng trang giữa chừng, bấm "Bỏ bản này"…) vẫn nằm trên web, mở lại được.
    async function taiChuaLuu() {
      let ds = []; try { ds = await get('/anh-chua-luu?loai=ve_sinh'); } catch { /* không bắt buộc */ }
      q('#chuaLuu').innerHTML = ds.length ? `<div class="card"><h2>Ảnh biên bản đã tải lên, chưa lưu thành lần kiểm tra (${ds.length})</h2><p class="small muted">Ảnh vẫn được giữ trên web. Bấm <b>Mở lại</b> để xem ảnh và nhập hoặc duyệt tiếp.</p>${ds.map((a) => `<div class="row" style="gap:8px;margin:4px 0"><span class="small">Ảnh #${a.id} · ${esc(String(a.tao_luc || '').slice(0, 16))}${a.so_dong ? ` · máy thấy ${a.so_dong} lớp` : ' · nhập tay'}</span><button class="btn sm sec" data-mo="${a.id}">Mở lại</button><button class="btn sm ghost" data-xa="${a.id}">Xem ảnh</button><button class="btn sm ghost" data-xoa="${a.id}" style="color:var(--bad,#b3261e)">Xoá</button></div>`).join('')}</div>` : '';
      q('#chuaLuu').querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan(`Xoá hẳn ảnh #${b.dataset.xoa}? Ảnh sẽ mất khỏi web, không khôi phục được.`, 'Xoá ảnh')) { await lam(b, () => del('/anh-nhap/' + b.dataset.xoa), 'Đã xoá ảnh'); taiChuaLuu(); } }));
      q('#chuaLuu').querySelectorAll('[data-xa]').forEach((b) => b.addEventListener('click', () => xemAnh(b.dataset.xa)));
      q('#chuaLuu').querySelectorAll('[data-mo]').forEach((b) => b.addEventListener('click', async () => { try { duyet(await get('/anh-nhap/' + b.dataset.mo), {}); q('#duyet').scrollIntoView({ behavior: 'smooth' }); } catch (e) { toast(e.message, 'bad'); } }));
    }
    taiChuaLuu();
    khungChonAnh(q('#tai'), {
      tieuDe: 'Tải ảnh biên bản kiểm tra vệ sinh, bảo vệ CSVC', loai: 've_sinh', coBang: true,
      goiY: 'Chụp biên bản mẫu của trường (33 lớp, người kiểm tra ghi tay vào lớp vi phạm) rồi tải lên. Máy tự tìm các dòng <b>có ghi</b> trong cột "Nội dung vi phạm" và điền sẵn lớp vi phạm để trừ điểm. Chữ viết tay không cần đọc: máy cắt hình từng ô để sếp liếc qua.',
      onXong: (dl, phu) => { duyet(dl, phu || {}); taiChuaLuu(); },
      onNhapTay: () => { duyet({ anh_id: null, ban_nhap: { ds: [], bo_qua: [] }, tu_dong: null, canh_bao: 'Nhập tay, không có ảnh: bấm "+ Thêm lớp" để chọn lớp vi phạm rồi lưu.' }, {}); q('#duyet').scrollIntoView({ behavior: 'smooth' }); },
    });
    const homNayTrongTuan = () => (S.tuans.some((t) => t.tu_ngay <= homNay() && homNay() <= t.den_ngay) ? homNay() : '');
    const doanLoi = (txt) => { const s = (txt || '').toLowerCase(); if (/quạt|điện|đèn|khoá|khóa|cửa/.test(s)) return 'KHONG_TAT_DIEN'; if (/vẽ|viết bậy|khoan|đục/.test(s)) return 'VE_BAY'; if (/hỏng|vỡ|gãy/.test(s)) return 'HONG_TAI_SAN'; if (/bàn ghế|kê|trang trí/.test(s)) return 'KE_BAN_GHE'; if (/cây|cỏ|vườn/.test(s)) return 'CAY_VUON'; return 'TRUC_NHAT'; };
    const LOI = [['TRUC_NHAT', 'Trực nhật bẩn / không trực nhật / rác'], ['KHONG_TAT_DIEN', 'Không tắt điện, quạt, khoá cửa'], ['HONG_TAI_SAN', 'Làm hỏng tài sản'], ['VE_BAY', 'Vẽ, viết bậy, khoan đục'], ['KE_BAN_GHE', 'Kê bàn ghế, trang trí sai'], ['CAY_VUON', 'Cây, vườn được giao'], ['', 'Không trừ nề nếp']];
    function duyet(dl, phu) {
      const bn = dl.ban_nhap; const anhO = phu.anhO || {}; const nghi = (phu.nghi || []).filter((l) => !bn.ds.some((x) => x.lop_id === l));
      const dong = (x, giu = true, canhBao = false) => `<tr><td><input type="checkbox" class="giu" ${giu ? 'checked' : ''}></td>
        <td><select class="lop" style="min-width:92px">${optionsLop(S.lops, x.lop_id)}</select>${canhBao || x.chac_chan === false ? ' <span class="pill warn">⚠ xem</span>' : ''}</td>
        <td style="min-width:200px">${anhO[x.lop_id] ? `<img src="${anhO[x.lop_id]}" alt="Ô ghi tay lớp ${esc(x.lop_id)}" style="max-width:280px;width:100%;border:1px solid var(--line);border-radius:6px">` : '<span class="muted small">—</span>'}</td>
        <td style="min-width:170px"><input class="nd" value="${esc(x.noi_dung_tay || '')}" maxlength="300" placeholder="Không bắt buộc"></td>
        <td><select class="nn" style="min-width:150px">${LOI.map(([v, t]) => `<option value="${v}" ${v === doanLoi(x.noi_dung_tay) ? 'selected' : ''}>${t}${v ? ` (−${S.loi.find((l) => l.ma === v)?.diem ?? 5})` : ''}</option>`).join('')}</select></td></tr>`;
      q('#duyet').innerHTML = `<div class="card"><h2>Kiểm tra lại rồi lưu lần kiểm tra</h2>
        ${dl.canh_bao ? `<div class="note ${dl.tu_dong ? 'warn' : ''} small">${esc(dl.canh_bao)}</div>` : ''}
        ${dl.tu_dong === false ? '<div class="note warn small">Máy không đọc được ảnh (ảnh mờ hoặc nghiêng quá). Bấm <b>Xem ảnh biên bản</b>, rồi bấm <b>+ Thêm lớp</b> để nhập tay các lớp vi phạm.</div>' : ''}<div class="note ok small" ${dl.tu_dong === false ? 'style="display:none"' : ''}>Máy tìm thấy <b>${bn.ds.length}</b> lớp có ghi vi phạm${nghi.length ? ` và <b>${nghi.length}</b> dòng có vết mờ (chưa tick, sếp xem hình rồi tick nếu đúng)` : ''}. Các lớp để trống trên biên bản coi như không vi phạm.</div>
        <div class="fgrid"><div><label for="ngay">Ngày kiểm tra</label><input id="ngay" type="date" value="${bn.ngay || homNayTrongTuan()}" required></div>
          <div><label for="buoi">Buổi</label><select id="buoi"><option value="">—</option><option>Sáng</option><option>Chiều</option></select></div>
          <div><label for="nkt">Người kiểm tra</label><input id="nkt" maxlength="80" value="${esc(bn.nguoi_kiem_tra || '')}"></div>
          ${dl.anh_id ? '<div><button class="btn sec sm" id="xemAnh" type="button">🔍 Xem ảnh biên bản</button></div>' : ''}</div>
        <div class="tw" style="margin-top:10px"><table class="table-in"><thead><tr><th>Trừ</th><th>Lớp</th><th>Hình ô ghi tay</th><th>Nội dung (gõ nếu muốn)</th><th>Lỗi nề nếp tuần</th></tr></thead>
          <tbody id="tbd">${bn.ds.map((x) => dong(x)).join('')}${nghi.map((l) => dong({ lop_id: l, chac_chan: false }, false, true)).join('')}</tbody></table></div>
        <div class="row" style="margin-top:10px"><button class="btn sec sm" id="them" type="button">+ Thêm lớp</button></div>
        <div class="hint">Biên bản vệ sinh chỉ trừ điểm nề nếp. "Lỗi nề nếp tuần" trừ vào điểm nề nếp của lớp trong tuần (các lỗi tính cho cả lớp đều 5 điểm/lần theo tiêu chí); máy đoán sẵn theo nội dung, mặc định là trực nhật bẩn.</div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" id="huy">Bỏ bản này</button><button class="btn" id="luu">Lưu lần kiểm tra & trừ điểm</button></div></div>`;
      const tb = q('#tbd');
      q('#xemAnh')?.addEventListener('click', () => xemAnh(dl.anh_id));
      q('#them').addEventListener('click', () => tb.insertAdjacentHTML('beforeend', dong({ lop_id: '' })));
      q('#huy').addEventListener('click', () => { q('#duyet').innerHTML = ''; taiChuaLuu(); });
      q('#luu').addEventListener('click', async (e) => {
        const ds = [...tb.querySelectorAll('tr')].filter((tr) => tr.querySelector('.giu').checked).map((tr) => ({ lop_id: tr.querySelector('.lop').value, noi_dung: tr.querySelector('.nd').value, ma_loi_nenep: tr.querySelector('.nn').value }));
        if (ds.some((x) => !x.lop_id)) return toast('Có dòng chưa chọn lớp', 'bad');
        if (!q('#ngay').value) return toast('Cần chọn ngày kiểm tra', 'bad');
        if (!ds.length && !(await xacNhan('Không có lớp nào được tick. Vẫn lưu lần kiểm tra này (không lớp nào vi phạm)?', 'Lưu'))) return;
        // Chống trừ trùng: cùng ngày đã có lần kiểm tra chứa các lớp này (ví dụ tải lại cùng một biên bản)
        try {
          const cu = (await get(`/ve-sinh/lan?hoc_ky=${st.hk}`)).filter((l) => l.ngay === q('#ngay').value && (!q('#buoi').value || !l.buoi || l.buoi === q('#buoi').value));
          const trung = cu.filter((l) => ds.some((x) => (l.ds_lop || '').split(', ').includes(x.lop_id)));
          if (trung.length && !(await xacNhan(`Ngày này đã có lần kiểm tra ${trung.map((l) => `#${l.id} (${l.ds_lop})`).join(', ')}. Nếu đây là cùng một biên bản thì lưu nữa sẽ trừ điểm hai lần. Vẫn lưu thành lần kiểm tra mới?`, 'Vẫn lưu'))) return;
        } catch { /* không lấy được lịch sử thì vẫn cho lưu */ }
        const r = await lam(e.target, () => post('/ve-sinh/luu-tu-anh', { anh_id: dl.anh_id, ngay: q('#ngay').value, buoi: q('#buoi').value, nguoi_kt: q('#nkt').value, ds }));
        if (!r) return;
        toast(`Đã lưu lần kiểm tra #${r.lan_id} (tuần ${r.tuan}): ${r.da_luu.length} lớp bị trừ điểm`, 'ok');
        q('#duyet').innerHTML = ketQuaLuu(r, [{ t: 'Lớp', k: 'lop_id' }, { t: 'Tuần', k: 'tuan', num: true }, { t: 'Trừ nề nếp tuần', k: (x) => (x.tru_ne_nep ? `<span class="neg">−${so(x.tru_ne_nep)}</span>` : '0'), num: true }]);
        taiLan(); taiBangDiem(); taiChuaLuu();
      });
    }
    async function taiLan() {
      const ds = await get(`/ve-sinh/dong?hoc_ky=${st.hk}`);
      const dau = new Set(); ds.forEach((x, i) => { if (i === 0 || ds[i - 1].lan_id !== x.lan_id) dau.add(i); });
      ds.forEach((x, i) => { x.dau = dau.has(i); x.stt = i + 1; });
      q('#dsLan').innerHTML = bang([{ t: 'STT', k: 'stt', num: true }, { t: 'Ngày', k: (x) => `${ngayVN(x.ngay)}${x.buoi ? ' · ' + esc(x.buoi) : ''}` }, { t: 'Tuần', k: 'so_tuan', num: true }, { t: 'Người kiểm tra', k: 'nguoi_kt' },
        { t: 'Lớp vi phạm', k: (x) => (x.lop_id ? `<b>${esc(x.lop_id)}</b>` : '<span class="muted">không có</span>') },
        { t: 'Lỗi vi phạm', k: (x) => (x.loi ? esc(x.loi) : '<span class="muted">—</span>') },
        { t: 'Điểm trừ', k: (x) => (x.diem_tru ? `<span class="neg">−${so(x.diem_tru)}</span>` : '0'), num: true },
        { t: '', k: (x) => `${x.anh_id ? `<button class="btn sm ghost" data-anh="${x.anh_id}">Ảnh</button> ` : ''}${x.dong_id ? `<button class="btn sm ghost" data-sua="${x.dong_id}">Sửa dòng này</button> ` : ''}<button class="btn sm ghost" data-huy="${x.lan_id}">Huỷ cả lần này</button>` }], ds, { trong: 'Chưa có lần kiểm tra nào trong học kỳ này.' });
      q('#dsLan').querySelectorAll('[data-sua]').forEach((b) => b.addEventListener('click', async () => {
        const x = ds.find((d) => String(d.dong_id) === b.dataset.sua);
        const MA = ['TRUC_NHAT', 'KHONG_TAT_DIEN', 'HONG_TAI_SAN', 'VE_BAY', 'KE_BAN_GHE', 'CAY_VUON', 'LAY_TROM'];
        let luu = null;
        const ok = await hopThoai(`<h3 style="margin-top:0">Sửa dòng – ${ngayVN(x.ngay)}</h3>
          <div class="fgrid"><div><label for="sLop">Lớp vi phạm</label><select id="sLop">${optionsLop(S.lops, x.lop_id)}</select></div>
            <div><label for="sLoi">Lỗi vi phạm</label><select id="sLoi" style="min-width:260px">${MA.map((m) => { const l = S.loi.find((y) => y.ma === m); return `<option value="${m}" ${m === x.ma_loi ? 'selected' : ''}>${esc(l?.ten || m)} (−${l?.diem ?? 5})</option>`; }).join('')}<option value="" ${x.ma_loi ? '' : 'selected'}>Không trừ nề nếp</option></select></div></div>
          <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-dong="no">Thôi</button><button class="btn" data-dong="ok">Lưu</button></div>`, {
          onMo: (m) => { luu = () => ({ lop_id: m.querySelector('#sLop').value, ma_loi_nenep: m.querySelector('#sLoi').value }); } });
        if (!ok) return;
        try { await put(`/ve-sinh/dong/${x.dong_id}`, luu()); toast('Đã sửa dòng', 'ok'); } catch (e) { return toast(e.message || 'Không sửa được', 'bad'); }
        taiLan(); taiBangDiem();
      }));
      q('#dsLan').querySelectorAll('[data-anh]').forEach((b) => b.addEventListener('click', () => xemAnh(b.dataset.anh)));
      q('#dsLan').querySelectorAll('[data-huy]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Huỷ lần kiểm tra này và gỡ toàn bộ điểm trừ của nó?', 'Huỷ lần')) { await lam(b, () => del(`/ve-sinh/lan/${b.dataset.huy}`), 'Đã huỷ lần kiểm tra'); taiLan(); taiBangDiem(); } }));
    }
    async function taiBangDiem() {
      const kq = await get(`/tong-hop/ld-vs/${st.hk}`);
      q('#bxh').innerHTML = `<div class="card"><h2>Xếp hạng lao động – vệ sinh học kỳ ${st.hk}</h2><p class="small muted">Xếp hạng theo số lần bị ghi trong các biên bản kiểm tra đã lưu: càng nhiều lần bị ghi thì xếp càng cuối. Xếp hạng trong khối.</p><div class="grid g3">${[10, 11, 12].map((k) => `<div><h3>Khối ${k}</h3>${bang([{ t: 'Hạng', k: (x) => hangHtml(x.hang), num: true }, { t: 'Lớp', k: 'ten' }, { t: 'Lần bị ghi', k: 'so_lan', num: true }], kq.ds.filter((x) => x.khoi === k).sort((a, b) => a.hang - b.hang || a.ten.localeCompare(b.ten, 'vi', { numeric: true })))}</div>`).join('')}</div></div>`;
    }
    await Promise.all([taiLan(), taiBangDiem()]);
  }

  // ====================================================== KẾ HOẠCH & KẾT QUẢ LAO ĐỘNG
  async function veLaoDong() {
    nd.innerHTML = `<div class="card" id="tai"></div><div id="duyet"></div>
      <div class="card"><h2>Lịch & kết quả – học kỳ ${st.hk}</h2><p class="small muted">Mỗi lần "Không đạt" trừ GVCN ${Math.abs(S.tc.find((t) => t.ma === 'V.1')?.diem ?? 3)} điểm (mục V.1, tự động).</p><div id="dsl"></div></div>
      <details class="card"><summary>Thêm buổi lao động bằng tay</summary><form id="fl" style="margin-top:12px"><div class="fgrid">
        <div><label>Ngày</label><input name="ngay" type="date" value="${homNay()}" required></div><div><label>Lớp</label><select name="lop_id" required>${optionsLop(S.lops)}</select></div>
        <div class="full" style="grid-column:span 2"><label>Nội dung công việc</label><input name="noi_dung" required maxlength="300"></div>
        <div><label>Dụng cụ</label><input name="dung_cu" maxlength="200"></div><div><label>Người phụ trách</label><input name="phu_trach" maxlength="100"></div><div><button class="btn">Thêm</button></div></div></form></details>`;
    const q = (s) => nd.querySelector(s);
    const aiBat = (await get('/trich-xuat/trang-thai')).bat;
    q('#tai').innerHTML = `<h2>1. Nhập kế hoạch lao động</h2><p class="small muted">Kế hoạch lao động do nhà trường lập sẵn (không phải phiếu tô ô), nên cách nhanh nhất là <b>dán bảng từ Excel hoặc Word</b>: mỗi dòng gồm Ngày · Lớp · Nội dung · Dụng cụ · Người phụ trách (cách nhau bằng phím Tab khi dán từ bảng). Dòng giao nhiều lớp ghi "11A2, 11A3" ở cột Lớp.</p>
      <textarea id="dan" placeholder="16/05/2026&#9;10A8&#9;Vệ sinh khu phòng học bộ môn&#9;Chổi rơm, giẻ lau&#9;Đ/c Tiến&#10;21/05/2026&#9;11A2, 11A3&#9;Lau bàn ghế các lớp&#9;Giẻ lau&#9;GVCN" style="min-height:120px"></textarea>
      <div style="margin-top:10px"><button class="btn" id="btnDan">Đọc bảng đã dán</button></div>${aiBat ? '<div id="khungAnhAi" style="margin-top:14px"></div>' : '<div class="hint" style="margin-top:8px">Muốn tải ảnh kế hoạch viết tay: quản trị viên cần bật đọc ảnh bằng AI (không bắt buộc).</div>'}`;
    q('#btnDan').addEventListener('click', () => {
      const dong = q('#dan').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (!dong.length) return toast('Hãy dán bảng kế hoạch vào ô trên', 'bad');
      const ngay = (v) => { const m = String(v).trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); if (m) return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; return /^\d{4}-\d{2}-\d{2}$/.test(String(v).trim()) ? String(v).trim() : ''; };
      const ds = []; const boQua = [];
      for (const l of dong) {
        const c = l.includes('\t') ? l.split('\t') : l.split(';'); const nd = (c[2] || '').trim();
        const lops = String(c[1] || '').split(/[,;&]/).map((x) => x.replace(/\s+/g, '').toUpperCase()).filter((x) => S.lops.some((o) => o.id === x));
        if (!nd) { boQua.push(`Dòng "${l.slice(0, 30)}…" thiếu nội dung`); continue; }
        if (!lops.length) { boQua.push(`Dòng "${nd.slice(0, 30)}…" không có lớp hợp lệ`); continue; }
        for (const lop of lops) ds.push({ ngay: ngay(c[0] || ''), lop_id: lop, noi_dung: nd, dung_cu: (c[3] || '').trim(), phu_trach: (c[4] || '').trim(), chac_chan: !!ngay(c[0] || '') });
      }
      duyet({ anh_id: null, ban_nhap: { ds, bo_qua: boQua }, canh_bao: '', tu_dong: true });
    });
    if (aiBat) khungChonAnh(q('#khungAnhAi'), { tieuDe: 'Hoặc tải ảnh kế hoạch viết tay (đọc bằng AI)', loai: 'lao_dong', coPhieu: false, goiY: 'Ảnh bảng kế hoạch lao động (lớp – thời gian – nội dung – dụng cụ – người phụ trách).', onXong: (dl) => duyet(dl) });
    function duyet(dl) {
      const bn = dl.ban_nhap;
      const dong = (x) => `<tr><td><input type="checkbox" class="giu" checked></td><td><input class="ng" type="date" value="${x.ngay || ''}"></td><td><select class="lop">${optionsLop(S.lops, x.lop_id)}</select>${x.chac_chan === false ? ' <span class="pill warn">⚠ kiểm tra</span>' : ''}</td>
        <td style="min-width:220px"><input class="nd" value="${esc(x.noi_dung || '')}" maxlength="300"></td><td><input class="dc" value="${esc(x.dung_cu || '')}" maxlength="200"></td><td><input class="pt" value="${esc(x.phu_trach || '')}" maxlength="100"></td></tr>`;
      q('#duyet').innerHTML = `<div class="card"><h2>2. Duyệt kế hoạch trước khi lưu</h2>
        ${dl.canh_bao ? `<div class="note ${dl.tu_dong ? 'warn' : ''} small">${esc(dl.canh_bao)}</div>` : ''}${bn.bo_qua?.length ? `<div class="note warn small">Máy bỏ qua: ${bn.bo_qua.map(esc).join('; ')}</div>` : ''}
        <div class="grid ${dl.anh_id ? 'g2' : ''}" style="align-items:start">${dl.anh_id ? `<div><img src="/api/anh/${dl.anh_id}" alt="Ảnh kế hoạch" style="width:100%;border:1px solid var(--line);border-radius:10px;cursor:zoom-in" id="anhXem"><div class="hint">Bấm để phóng to. Dòng thiếu ngày hoặc ngày chưa chắc đã được đánh dấu, hãy điền.</div></div>` : '<div class="hint" style="grid-column:1/-1">Dòng thiếu ngày đã được đánh dấu, hãy điền.</div>'}
        <div class="tw" style="max-height:480px;overflow:auto"><table class="table-in"><thead><tr><th>Lưu</th><th>Ngày</th><th>Lớp</th><th>Nội dung</th><th>Dụng cụ</th><th>Phụ trách</th></tr></thead><tbody id="tbd">${bn.ds.map(dong).join('')}</tbody></table></div></div>
        <div class="row" style="margin-top:10px"><button class="btn sec sm" id="them">+ Thêm dòng</button></div>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" id="huy">Bỏ bản này</button><button class="btn" id="luu">Lưu kế hoạch</button></div></div>`;
      const tb = q('#tbd');
      q('#anhXem')?.addEventListener('click', () => xemAnh(dl.anh_id));
      q('#them').addEventListener('click', () => tb.insertAdjacentHTML('beforeend', dong({ lop_id: '', noi_dung: '' })));
      q('#huy').addEventListener('click', () => { q('#duyet').innerHTML = ''; });
      q('#luu').addEventListener('click', async (e) => {
        const ds = [...tb.querySelectorAll('tr')].filter((tr) => tr.querySelector('.giu').checked).map((tr) => ({ ngay: tr.querySelector('.ng').value, lop_id: tr.querySelector('.lop').value, noi_dung: tr.querySelector('.nd').value, dung_cu: tr.querySelector('.dc').value, phu_trach: tr.querySelector('.pt').value }));
        if (!ds.length) return toast('Chưa có dòng nào được tick lưu', 'bad');
        if (ds.some((x) => !x.lop_id)) return toast('Có dòng chưa chọn lớp', 'bad');
        const r = await lam(e.target, () => post('/lao-dong/luu-tu-anh', { anh_id: dl.anh_id, hoc_ky: st.hk, ds }));
        if (!r) return;
        toast(`Đã lưu ${r.da_luu.length} buổi${r.bo_qua.length ? `, bỏ qua ${r.bo_qua.length}` : ''}`, 'ok');
        q('#duyet').innerHTML = ketQuaLuu(r, [{ t: 'Lớp', k: 'lop_id' }, { t: 'Ngày', k: (x) => ngayVN(x.ngay) }]);
        taiDs();
      });
    }
    async function taiDs() {
      const ds = await get(`/lao-dong?hoc_ky=${st.hk}`);
      q('#dsl').innerHTML = bang([{ t: 'Ngày', k: (x) => ngayVN(x.ngay) }, { t: 'Lớp', k: 'lop_id' }, { t: 'Nội dung', k: 'noi_dung' }, { t: 'Dụng cụ', k: 'dung_cu' }, { t: 'Phụ trách', k: 'phu_trach' },
        { t: 'Kết quả', k: (x) => `<select data-kq="${x.id}" style="min-width:140px">${Object.entries(LD).map(([v, t]) => `<option value="${v}" ${x.ket_qua === v ? 'selected' : ''}>${t}</option>`).join('')}</select>` },
        { t: '', k: (x) => `${x.anh_id ? `<button class="btn sm ghost" data-anh="${x.anh_id}">Ảnh</button> ` : ''}<button class="btn sm ghost" data-x="${x.id}">Xoá</button>` }], ds, { trong: 'Chưa có lịch lao động.' });
      q('#dsl').querySelectorAll('[data-kq]').forEach((s) => s.addEventListener('change', () => lam(s, () => put(`/lao-dong/${s.dataset.kq}`, { ket_qua: s.value }), 'Đã cập nhật')));
      q('#dsl').querySelectorAll('[data-anh]').forEach((b) => b.addEventListener('click', () => xemAnh(b.dataset.anh)));
      q('#dsl').querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá buổi lao động này?', 'Xoá')) { await lam(b, () => del(`/lao-dong/${b.dataset.x}`), 'Đã xoá'); taiDs(); } }));
    }
    q('#fl').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await lam(e.submitter, () => post('/lao-dong', { ...giaTri(e.target), hoc_ky: st.hk }), 'Đã thêm');
      if (r) { e.target.noi_dung.value = ''; taiDs(); }
    });
    await taiDs();
  }

  veTabs(); await Promise.all([khungDocAnh(root.querySelector('#dk')), tai()]);
}
