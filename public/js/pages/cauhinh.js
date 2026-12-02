// CẤU HÌNH & DANH MỤC (quản trị viên): lớp, hằng số thi đua, bảng điểm lỗi, tiêu chí GVCN. Mọi con số đều sửa được khi nhà trường đổi quy định.
import { api, get, post, put } from '../api.js';
import { S, napNoiBo } from '../app.js';
import { esc, lam, toast, tabs, bang, pill } from '../ui.js';

const HANG_SO = [
  ['diem_goc', 'Điểm gốc nề nếp / học tập mỗi tuần'], ['he_so_dai_tra', 'Hệ số học tập – lớp đại trà'], ['he_so_lop_chon', 'Hệ số học tập – lớp chọn'], ['nhan_hoc_tap', 'Nhân điểm học tập khi cộng vào tổng tuần'],
  ['diem_goc_ld', 'Điểm gốc lao động – vệ sinh'], ['top_tien_tien', 'Lớp tiên tiến: xếp hạng tối đa trong khối'], ['hk_tot_min', 'Tiên tiến: % hạnh kiểm Tốt tối thiểu'],
  ['hl_a_min', 'Tiên tiến: % HL Giỏi+Khá tối thiểu – nhóm A'], ['hl_b_min', 'Tiên tiến: % HL Giỏi+Khá tối thiểu – nhóm B'],
  ['xung_phong', 'Điểm lớp xung phong tổ chức / gửi bài'], ['khong_tham_gia', 'Điểm lớp không tham gia / đối phó (số âm)'],
  ['moc_hang_gvcn', 'GVCN: hạng chuẩn cho 0 điểm'], ['buoc_hang_gvcn', 'GVCN: điểm mỗi bậc tăng/giảm'], ['tien_bac_chat_luong', 'GVCN: điểm mỗi bậc tiến bộ chất lượng thi'],
  ['nguong_muon_phe_binh', 'Đi muộn/tháng → Phê bình (từ … lần)'], ['nguong_muon_kiem_diem', 'Đi muộn/tháng → Tự kiểm điểm (trên … lần)'], ['nguong_nghi_kp_phe_binh', 'Nghỉ không phép/tháng → Phê bình (từ … buổi)'],
];

export async function render(root) {
  const st = { tab: 'hs' };
  root.innerHTML = '<h1>Cấu hình & danh mục</h1><div id="tb"></div><div id="nd"></div>';
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['hs', 'Hằng số thi đua'], ['lop', 'Lớp học'], ['loi', 'Điểm lỗi nề nếp & học tập'], ['gvcn', 'Tiêu chí GVCN']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
  };
  const tai = () => ({ hs: veHs, lop: veLop, loi: veLoi, gvcn: veGvcn })[st.tab]().catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });

  async function veHs() {
    const c = S.cfg;
    const bangGiai = (k, nhan) => `<h3>${nhan}</h3><div class="grid g4">${['nhat', 'nhi', 'ba', 'kk', 'nam', 'tren_tb'].map((g) => `<div><label>${{ nhat: 'Nhất', nhi: 'Nhì', ba: 'Ba', kk: 'Tư', nam: 'Năm', tren_tb: 'Trên TB khối' }[g]}</label><input name="${k}.${g}" type="number" step="0.5" value="${c[k][g] ?? (g === 'nam' ? (k === 'giai_lop' ? 3 : 0.5) : '')}"></div>`).join('')}</div>`;
    nd.innerHTML = `<form id="f" class="card"><h2>Thông tin chung</h2><div class="fgrid"><div><label>Tên trường</label><input name="truong" value="${esc(c.truong)}"></div><div><label>Năm học</label><input name="nam_hoc" value="${esc(c.nam_hoc)}"></div></div>
      <h3>Hạn nhập và hạn duyệt hằng tuần</h3><div class="fgrid">
        <div><label>Ngày hạn trong tuần</label><select name="han_nhap_thu">${[2, 3, 4, 5, 6, 7, 8].map((t) => `<option value="${t}" ${Number(c.han_nhap_thu ?? 6) === t ? 'selected' : ''}>${t === 8 ? 'Chủ nhật' : 'Thứ ' + ['', '', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy'][t]}</option>`).join('')}</select></div>
        <div><label>Giờ hạn nhập (học tập của các lớp, nề nếp của lớp trực)</label><input name="han_nhap_gio" type="time" value="${esc(c.han_nhap_gio || '17:00')}"></div>
        <div><label>Giờ hạn duyệt thi đua (đồng chí được giao duyệt)</label><input name="han_duyet_gio" type="time" value="${esc(c.han_duyet_gio || '21:00')}"></div></div>
      <div class="hint">Quá giờ hạn nhập: cán sự các lớp và lớp trực không sửa được nữa (lớp bị trả lại được sửa đến giờ hạn duyệt); BCH Đoàn và quản trị viên vẫn sửa được. Giờ hạn duyệt dùng để nhắc và đánh dấu quá hạn.</div>
      <h3>Hằng số</h3><div class="fgrid">${HANG_SO.map(([k, t]) => `<div><label>${t}</label><input name="${k}" type="number" step="any" value="${c[k]}"></div>`).join('')}</div>
      ${bangGiai('giai_lop', 'Điểm cộng giải của LỚP (mỗi nội dung / học kỳ)')}${bangGiai('giai_gvcn', 'Điểm cộng giải của GVCN')}
      <h3>Quy đổi điểm GVCN theo thứ hạng toàn trường (đủ điều kiện)</h3><div class="grid g4">${c.quy_doi_gvcn.map((b, i) => `<div><label>Đến hạng</label><input name="qd${i}.den" type="number" value="${b.den}"><label style="margin-top:6px">Quy đổi thành điểm</label><input name="qd${i}.diem" type="number" step="any" value="${b.diem}"></div>`).join('')}</div>
      <div class="note warn small" style="margin-top:14px">Đổi hằng số sẽ làm điểm <b>tính lại ngay cho mọi tuần</b> (kể cả tuần đã công bố). Chỉ đổi khi nhà trường ban hành quy định mới; nên tạo bản sao lưu trước.</div>
      <div style="margin-top:10px"><button class="btn">Lưu cấu hình</button></div></form>`;
    nd.querySelector('#f').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target; const v = (n) => f.elements[n].value;
      const body = { truong: v('truong'), nam_hoc: v('nam_hoc'), han_nhap_thu: v('han_nhap_thu'), han_nhap_gio: v('han_nhap_gio'), han_duyet_gio: v('han_duyet_gio') };
      for (const [k] of HANG_SO) body[k] = v(k);
      for (const k of ['giai_lop', 'giai_gvcn']) { body[k] = {}; for (const g of ['nhat', 'nhi', 'ba', 'kk', 'nam', 'tren_tb']) body[k][g] = v(`${k}.${g}`); }
      body.quy_doi_gvcn = c.quy_doi_gvcn.map((_, i) => ({ den: v(`qd${i}.den`), diem: v(`qd${i}.diem`) }));
      const r = await lam(e.submitter, () => put('/cau-hinh', body), 'Đã lưu cấu hình');
      if (r) { await napNoiBo(); document.getElementById('brandTruong').textContent = S.cfg.truong; document.getElementById('brandNam').textContent = `Năm học ${S.cfg.nam_hoc}`; tai(); }
    });
  }

  async function veLop() {
    nd.innerHTML = `<div class="card"><h2>Thêm lớp mới</h2>
      <form id="fThem" class="fgrid" autocomplete="off"><div><label for="tenMoi">Tên lớp</label><input id="tenMoi" name="ten" required maxlength="12" placeholder="Ví dụ: 10A12"></div>
        <div><label for="khoiMoi">Khối</label><select id="khoiMoi" name="khoi"><option>10</option><option>11</option><option>12</option></select></div>
        <div style="align-self:end"><button class="btn">Thêm lớp</button></div></form>
      <p class="small muted">Đổi tên chỉ đổi tên hiển thị; mã học sinh và dữ liệu cũ của lớp giữ nguyên. Sau khi thêm lớp, vào mục <b>Học sinh → Tạo mã cả trường</b> để tạo mã cho lớp mới và <b>Quản trị → Tài khoản</b> để tạo tài khoản GVCN.</p></div>
      <div class="card"><p class="small muted">Nhóm A / B dùng để xét tiêu chuẩn học lực của lớp tiên tiến (A ≥ ${S.cfg.hl_a_min}%, B ≥ ${S.cfg.hl_b_min}% HS Giỏi+Khá). <b>Tiêu chí không nêu lớp nào thuộc nhóm nào, nên cả 3 khối cần nhà trường chọn</b> (chưa chọn thì tiêu chuẩn học lực báo thiếu). Lớp chọn: hệ số học tập ${S.cfg.he_so_lop_chon} (đại trà ${S.cfg.he_so_dai_tra}).</p>
      <div class="tw"><table class="table-in"><thead><tr><th>Lớp</th><th>Nhóm</th><th>Lớp chọn</th><th>GVCN</th><th>Sĩ số</th><th></th></tr></thead><tbody>
      ${S.lops.map((l) => `<tr data-id="${l.id}" data-ten="${esc(l.ten)}"><td><input name="ten" value="${esc(l.ten)}" maxlength="12" style="width:90px;font-weight:700"></td><td><select name="nhom"><option value="">— chưa rõ —</option><option value="A" ${l.nhom === 'A' ? 'selected' : ''}>A</option><option value="B" ${l.nhom === 'B' ? 'selected' : ''}>B</option></select></td>
        <td class="center"><input type="checkbox" name="lop_chon" ${l.lop_chon ? 'checked' : ''}></td><td><input name="gvcn" value="${esc(l.gvcn)}" maxlength="80"></td><td><input name="si_so" type="number" min="0" max="100" value="${l.si_so}" style="width:80px"></td><td style="white-space:nowrap"><button class="btn sm" data-viec="luu">Lưu</button> <button class="btn sm bad" data-viec="xoa">Xoá</button></td></tr>`).join('')}</tbody></table></div></div>`;
    nd.querySelector('#fThem').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await lam(e.submitter, () => post('/lop', { ten: e.target.ten.value, khoi: e.target.khoi.value }), 'Đã thêm lớp');
      if (r) { await napNoiBo(); veLop(); }
    });
    nd.querySelectorAll('tr[data-id]').forEach((tr) => {
      const g = (n) => tr.querySelector(`[name=${n}]`);
      tr.querySelector('[data-viec=luu]').addEventListener('click', async (e) => {
        const r = await lam(e.target, async () => {
          if (g('ten').value.trim().toUpperCase().replace(/\s+/g, '') !== tr.dataset.ten) await put(`/lop/${tr.dataset.id}/doi-ten`, { ten: g('ten').value });
          return put(`/lop/${tr.dataset.id}`, { nhom: g('nhom').value, lop_chon: g('lop_chon').checked, gvcn: g('gvcn').value, si_so: Number(g('si_so').value) || 0 });
        }, 'Đã lưu lớp');
        if (r) { await napNoiBo(); veLop(); }
      });
      tr.querySelector('[data-viec=xoa]').addEventListener('click', async () => {
        const d = await get(`/lop/${tr.dataset.id}/du-lieu`).catch((er) => { toast(er.message, 'bad'); });
        if (!d) return;
        const nhap = window.prompt(`XOÁ LỚP ${d.lop}: sẽ mất ${d.so_hs} mã học sinh, ${d.so_ghi_nhan} lượt ghi nhận lỗi/điểm tốt, ${d.so_dong_khac} dòng dữ liệu khác và tài khoản GVCN của lớp.\nHệ thống tự sao lưu trước khi xoá.\n\nĐể xác nhận, gõ đúng tên lớp: ${d.lop}`);
        if (nhap === null) return;
        const r = await lam(null, () => api(`/lop/${tr.dataset.id}`, { method: 'DELETE', body: { xac_nhan: nhap } }), `Đã xoá lớp ${d.lop}`);
        if (r) { await napNoiBo(); veLop(); }
      });
    });
  }

  async function veLoi() {
    const ds = await get('/danh-muc-loi');
    const nhom = { nenep_tru: 'Nề nếp – điểm trừ', nenep_cong: 'Nề nếp – điểm cộng', hoctap_tru: 'Học tập – điểm trừ', hoctap_cong: 'Học tập – điểm cộng' };
    nd.innerHTML = `<div class="note small">Sửa điểm khi nhà trường điều chỉnh. Mục "theo bậc" tính theo tổng số HS trong tuần (dưới 5 HS / 5–10 HS / từ 11 HS). Cột <b>KL</b>: tính vào "HS bị kỷ luật từ cảnh cáo"; <b>ĐT</b>: dùng điện thoại; <b>PL</b>: giao thông/pháp luật bị công an xử lý — 3 cột này phục vụ xét lớp tiên tiến. Cột <b>Trực ghi</b>: lỗi chỉ <b>lớp trực tuần / BCH Đoàn</b> ghi (ở Nhập số liệu tuần), cán sự lớp không thấy và không tự nhập — tránh một lỗi bị ghi hai lần.</div>` +
      Object.entries(nhom).map(([k, t]) => `<h3>${t}</h3><div class="tw"><table class="table-in"><thead><tr><th>Nội dung</th><th>Điểm</th><th>Theo bậc (dưới 5 / 5–10 / từ 11)</th><th>KL</th><th>ĐT</th><th>PL</th><th title="Chỉ lớp trực tuần / BCH ghi">Trực ghi</th><th>Dùng</th><th></th></tr></thead><tbody>
      ${ds.filter((l) => l.nhom === k).map((l) => { const ts = l.tham_so ? JSON.parse(l.tham_so) : null; return `<tr data-ma="${l.ma}" data-kieu="${l.kieu}"><td style="min-width:260px"><input name="ten" value="${esc(l.ten)}"><div class="hint">${esc(l.ghi_chu || '')} · ${l.don_vi === 'lop' ? 'tính theo lớp' : l.don_vi === 'hs' ? 'tính theo HS' : l.don_vi === 'nv' ? 'theo nhiệm vụ' : 'theo giờ'}${l.kieu === 'tu_dong' ? ' · tự động' : ''}</div></td>
        <td><input name="diem" type="number" step="0.5" min="0" value="${l.diem}" style="width:80px"></td>
        <td>${ts ? `<div class="row" style="flex-wrap:nowrap"><input name="b1" type="number" step="0.5" min="0" value="${ts.duoi5}" style="width:64px"><input name="b2" type="number" step="0.5" min="0" value="${ts.tu5}" style="width:64px">${l.nhom.endsWith('_tru') ? `<input name="b3" type="number" step="0.5" min="0" value="${ts.tu11 ?? ts.tu5}" style="width:64px">` : ''}</div>` : '—'}</td>
        <td class="center"><input type="checkbox" name="ky_luat" ${l.ky_luat ? 'checked' : ''}></td><td class="center"><input type="checkbox" name="dien_thoai" ${l.dien_thoai ? 'checked' : ''}></td><td class="center"><input type="checkbox" name="phap_luat" ${l.phap_luat ? 'checked' : ''}></td>
        <td class="center">${l.kieu === 'tu_dong' || l.kieu === 'gio' || l.don_vi === 'nv' ? '—' : `<input type="checkbox" name="chi_truc" ${l.chi_truc ? 'checked' : ''}>`}</td>
        <td class="center"><input type="checkbox" name="hoat_dong" ${l.hoat_dong ? 'checked' : ''}></td><td><button class="btn sm">Lưu</button></td></tr>`; }).join('')}</tbody></table></div>`).join('');
    nd.querySelectorAll('tr[data-ma]').forEach((tr) => tr.querySelector('button').addEventListener('click', async (e) => {
      const g = (n) => tr.querySelector(`[name=${n}]`);
      const body = { ten: g('ten').value, diem: g('diem').value, ky_luat: g('ky_luat').checked, dien_thoai: g('dien_thoai').checked, phap_luat: g('phap_luat').checked, hoat_dong: g('hoat_dong').checked };
      if (g('chi_truc')) body.chi_truc = g('chi_truc').checked;
      if (tr.dataset.kieu === 'bac') body.tham_so = { duoi5: g('b1').value, tu5: g('b2').value, tu11: g('b3') ? g('b3').value : '' };
      const r = await lam(e.target, () => put(`/danh-muc-loi/${tr.dataset.ma}`, body), 'Đã lưu');
      if (r) await napNoiBo();
    }));
  }

  async function veGvcn() {
    const ds = await get('/tieu-chi-gvcn');
    nd.innerHTML = `<div class="note small">Điểm âm = trừ, dương = cộng. Mục <span class="pill ok">tự động</span> có công thức riêng nên chỉ sửa được mức điểm đơn vị (VD điểm mỗi lần lao động không đạt).</div><div class="tw"><table class="table-in"><thead><tr><th>Mã</th><th>Nội dung</th><th>Điểm</th><th>Theo dõi</th><th>Dùng</th><th></th></tr></thead><tbody>
      ${ds.map((t) => `<tr data-ma="${t.ma}"><td><b>${t.ma}</b></td><td style="min-width:320px"><input name="ten" value="${esc(t.ten)}">${t.tu_dong ? ' <span class="pill ok">tự động</span>' : ''}</td><td><input name="diem" type="number" step="0.5" value="${t.diem}" style="width:90px"></td><td>${esc(t.theo_doi)}</td><td class="center"><input type="checkbox" name="hoat_dong" ${t.hoat_dong ? 'checked' : ''}></td><td><button class="btn sm">Lưu</button></td></tr>`).join('')}</tbody></table></div>`;
    nd.querySelectorAll('tr[data-ma]').forEach((tr) => tr.querySelector('button').addEventListener('click', async (e) => {
      const g = (n) => tr.querySelector(`[name=${n}]`);
      const r = await lam(e.target, () => put(`/tieu-chi-gvcn/${tr.dataset.ma}`, { ten: g('ten').value, diem: g('diem').value, hoat_dong: g('hoat_dong').checked }), 'Đã lưu');
      if (r) await napNoiBo();
    }));
  }
  veTabs(); await tai();
}
