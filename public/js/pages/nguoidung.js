// TÀI KHOẢN (quản trị viên): tạo hàng loạt cho GVCN 33 lớp, BCH Đoàn, BGH; khoá, đặt lại mật khẩu.
import { get, post, put, luuChuoi } from '../api.js';
import { S, napNoiBo } from '../app.js';
import { esc, lam, toast, xacNhan, hienKetQuaBiMat, VAI_TRO, bang, pill, tabs } from '../ui.js';

export async function render(root) {
  const st = { tab: 'ds' };
  root.innerHTML = '<h1>Tài khoản</h1><div id="tb"></div><div id="nd"></div>';
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['ds', 'Danh sách tài khoản'], ['gvcn', 'Tạo tài khoản GVCN'], ['bch', 'Tạo tài khoản BCH Đoàn / BGH']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
  };
  const tai = () => ({ ds: veDs, gvcn: veGvcn, bch: veBch })[st.tab]().catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });

  async function veDs() {
    const ds = await get('/nguoi-dung');
    // NHIỆM VỤ (1.23.0, sếp chốt 07/11/2026): 1 đồng chí BCH duyệt thi đua tuần (trước 21h thứ Sáu); 1 đồng chí nhập lao động – vệ sinh, chất lượng thi (nhận số liệu từ BGH)
    const NV = [['duyet', 'Duyệt thi đua tuần'], ['ldvs_cl', 'Nhập lao động – vệ sinh, chất lượng thi']];
    const coNv = (u, k) => String(u.nhiem_vu || '').split(',').includes(k);
    const ai = (k) => ds.filter((u) => u.hoat_dong && coNv(u, k)).map((u) => u.ho_ten);
    const bchDs = ds.filter((u) => u.vai_tro === 'bch' && u.hoat_dong);
    nd.innerHTML = `<div class="card"><h2 style="margin-top:0">Giao nhiệm vụ cho BCH Đoàn</h2>
      <p class="small muted">Chọn <b>một đồng chí</b> cho mỗi việc (có thể chọn thêm người dự phòng). Người được giao mới làm được việc đó; các đồng chí BCH khác chỉ xem. Chưa giao thì mọi BCH làm được như trước. Quản trị viên luôn làm được.</p>
      <div class="fgrid">${NV.map(([k, t]) => `<div><label>${t}</label><div class="small" style="margin:4px 0">Đang giao: <b>${esc(ai(k).join(', ') || 'chưa giao')}</b></div>
        <div style="max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px 10px">${bchDs.map((u) => `<label class="chk"><input type="checkbox" data-nv="${k}" data-id="${u.id}" ${coNv(u, k) ? 'checked' : ''}> ${esc(u.ho_ten)} <span class="muted small">(${esc(u.ten_dang_nhap)})</span></label>`).join('') || '<span class="muted small">Chưa có tài khoản BCH Đoàn.</span>'}</div></div>`).join('')}</div>
      <div style="margin-top:10px"><button class="btn" id="luuNv">Lưu giao nhiệm vụ</button></div></div>
      <div class="card">${bang([{ t: 'Tên đăng nhập', k: (u) => `<span class="code">${esc(u.ten_dang_nhap)}</span>` }, { t: 'Họ tên', k: 'ho_ten' }, { t: 'Vai trò', k: (u) => VAI_TRO[u.vai_tro] + (u.lop_id ? ` · ${esc(u.lop_id)}` : '') },
      { t: 'Nhiệm vụ', k: (u) => NV.filter(([k]) => coNv(u, k)).map(([, t]) => pill(t, 'ok')).join(' ') },
      { t: 'Trạng thái', k: (u) => (u.hoat_dong ? pill('Đang dùng', 'ok') : pill('Đã khoá', 'bad')) },
      { t: '', k: (u) => `<button class="btn sm sec" data-mk="${u.id}">Đặt lại mật khẩu</button> <button class="btn sm ghost" data-kh="${u.id}" data-v="${u.hoat_dong ? 0 : 1}">${u.hoat_dong ? 'Khoá' : 'Mở khoá'}</button>` }], ds)}</div>`;
    nd.querySelector('#luuNv').addEventListener('click', async (e) => {
      const chon = (id, k) => !!nd.querySelector(`[data-nv="${k}"][data-id="${id}"]`)?.checked;
      const doi = bchDs.filter((u) => NV.some(([k]) => chon(u.id, k) !== coNv(u, k)));
      if (!doi.length) return toast('Chưa thay đổi gì', '');
      for (const [k, t] of NV) if (bchDs.filter((u) => chon(u.id, k)).length > 1 && !(await xacNhan(`Việc "${t}" đang chọn ${bchDs.filter((u) => chon(u.id, k)).length} người. Giữ như vậy (người dự phòng)?`, 'Giữ'))) return;
      const r = await lam(e.target, async () => { for (const u of doi) await put(`/nguoi-dung/${u.id}`, { nhiem_vu: NV.filter(([k]) => chon(u.id, k)).map(([k]) => k) }); return true; }, 'Đã lưu giao nhiệm vụ');
      if (r) tai();
    });
    nd.querySelectorAll('[data-mk]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await xacNhan('Đặt lại mật khẩu cho tài khoản này? Người dùng sẽ bị đăng xuất.', 'Đặt lại'))) return;
      const r = await lam(b, () => post(`/nguoi-dung/${b.dataset.mk}/dat-lai-mat-khau`));
      if (r) hienKetQuaBiMat('Mật khẩu mới', `<p>Tên đăng nhập: <b class="code">${esc(r.ten_dang_nhap)}</b><br>Mật khẩu tạm: <b class="code" style="font-size:1.3rem">${esc(r.mat_khau)}</b></p><p class="small muted">Người dùng sẽ được yêu cầu đổi mật khẩu khi đăng nhập.</p>`, null, '', luuChuoi);
    }));
    nd.querySelectorAll('[data-kh]').forEach((b) => b.addEventListener('click', async () => { await lam(b, () => put(`/nguoi-dung/${b.dataset.kh}`, { hoat_dong: Number(b.dataset.v) }), 'Đã cập nhật'); tai(); }));
  }

  async function veGvcn() {
    const mau = S.lops.map((l) => `${l.id}, ${l.gvcn || ''}`).join('\n');
    nd.innerHTML = `<div class="card"><h2>Tạo tài khoản cho giáo viên chủ nhiệm</h2>
      <p class="small muted">Mỗi dòng: <b>Mã lớp, Họ tên GVCN</b>. Tên đăng nhập tự đặt theo lớp (ví dụ gvcn10a1), mật khẩu tạm ngẫu nhiên. Bảng mật khẩu chỉ hiện <b>một lần</b>: tải về và phát riêng cho từng thầy cô.</p>
      <textarea id="ta" style="min-height:300px;font-family:ui-monospace,Consolas,monospace" spellcheck="false">${esc(mau)}</textarea>
      <div style="margin-top:12px"><button class="btn" id="go">Tạo tài khoản</button></div></div>`;
    nd.querySelector('#go').addEventListener('click', async (e) => {
      const ds = nd.querySelector('#ta').value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(','); return { lop_id: l.slice(0, i).trim(), ho_ten: l.slice(i + 1).trim() }; }).filter((x) => x.ho_ten);
      if (!ds.length) return toast('Cần có ít nhất một dòng đủ "Mã lớp, Họ tên"', 'bad');
      const r = await lam(e.target, () => post('/nguoi-dung/tao-hang-loat', { vai_tro: 'gvcn', danh_sach: ds }));
      if (r) { await show(r, 'tai-khoan-gvcn.csv'); await napNoiBo(); }
    });
  }
  async function veBch() {
    nd.innerHTML = `<div class="card"><h2>Tạo tài khoản Ban chấp hành Đoàn trường / Ban giám hiệu</h2>
      <div class="fgrid"><div><label for="vt">Vai trò cho cả danh sách</label><select id="vt"><option value="bch">BCH Đoàn trường (nhập số liệu, duyệt, xử lý phản hồi)</option><option value="bgh">Ban giám hiệu (nhập hồ sơ GVCN, chất lượng thi)</option><option value="admin">Quản trị viên</option></select></div></div>
      <p class="small muted" style="margin-top:10px">Nạp danh sách bằng <b>một trong ba cách</b>, máy đọc ra họ tên và chức vụ để sếp xem lại trước khi tạo:</p>
      <div class="fgrid">
        <div><label for="fx">1. File Excel (.xlsx) hoặc .csv</label><input id="fx" type="file" accept=".xlsx,.csv,.txt,.tsv"><div class="hint">Có cột <b>Họ tên</b> (và <b>Chức vụ</b> nếu có). Không có dòng tiêu đề máy vẫn tự nhận cột họ tên.</div></div>
        <div><label for="fa">2. Ảnh chụp danh sách (chọn được nhiều ảnh)</label><input id="fa" type="file" accept="image/*" multiple><div class="hint">Danh sách dài chụp thành nhiều ảnh thì chọn cùng lúc tất cả (giữ Ctrl khi bấm chọn). Chụp thẳng, rõ nét. Máy đọc chữ ngay trên máy này, ảnh không gửi đi đâu.</div></div>
        <div class="full"><label for="ta">3. Hoặc dán / gõ: mỗi dòng một người (có thể thêm chức vụ sau dấu phẩy)</label><textarea id="ta" style="min-height:140px" placeholder="Nguyễn Văn An, Bí thư&#10;Trần Thị Bình, Phó Bí thư&#10;Lê Văn Cường, Ủy viên"></textarea>
          <button class="btn sec sm" id="docTa" type="button" style="margin-top:6px">Đọc danh sách đã dán</button></div></div>
      <div class="hint" id="tienDo"></div><div id="xem"></div></div>`;
    const { docXlsx, docTepChu, tachDong } = await import('../doc-ds-gvcn.js');
    const { phanTichDsBch, goiYTenDangNhap } = await import('../doc-ds-bch.js');
    const daCo = await get('/nguoi-dung');
    const bao = (t) => { nd.querySelector('#tienDo').textContent = t || ''; };
    const xemTruoc = (ds, nguon) => {
      const kv = nd.querySelector('#xem');
      if (!ds.length) { kv.innerHTML = '<div class="note warn small" style="margin-top:10px">Chưa tìm thấy họ tên nào. Sếp kiểm tra lại file / ảnh, hoặc dán danh sách vào ô số 3.</div>'; return; }
      const vt = nd.querySelector('#vt').value;
      const dung = new Set(daCo.map((u) => u.ten_dang_nhap));
      const trungTen = (t) => daCo.find((u) => u.vai_tro === vt && u.ho_ten.toLowerCase().startsWith(t.toLowerCase()));
      kv.innerHTML = `<div style="margin-top:12px"><div class="note ok small">Máy đọc được <b>${ds.length}</b> người từ ${esc(nguon)}. Sếp sửa họ tên, chức vụ, tên đăng nhập nếu sai; bỏ tick người không cần tạo, rồi bấm <b>Tạo tài khoản</b>.</div>
        <div class="tw" style="margin-top:8px"><table class="table-in"><thead><tr><th>Tạo</th><th>Họ tên</th><th>Chức vụ</th><th>Tên đăng nhập</th><th></th></tr></thead><tbody>
        ${ds.map((x) => { const tr = trungTen(x.ten); return `<tr><td><input type="checkbox" class="giu" ${tr ? '' : 'checked'}></td><td><input class="ten" maxlength="60" value="${esc(x.ten)}" style="min-width:200px"></td>
          <td><input class="cv" maxlength="40" value="${esc(x.chuc_vu || '')}" list="dlCv" style="min-width:150px"></td><td><input class="tdn" maxlength="40" value="${esc(goiYTenDangNhap(x.ten, vt, dung))}" style="min-width:150px"></td>
          <td class="small">${tr ? `<span class="pill warn">đã có tài khoản: ${esc(tr.ten_dang_nhap)}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
        <datalist id="dlCv"><option>Bí thư</option><option>Phó Bí thư</option><option>Ủy viên Ban Thường vụ</option><option>Ủy viên BCH</option><option>Hiệu trưởng</option><option>Phó Hiệu trưởng</option></datalist>
        <div class="row" style="margin-top:10px"><button class="btn" id="taoDs">Tạo tài khoản</button><button class="btn ghost" id="boDs" type="button">Bỏ</button></div>
        <div class="hint">Họ tên lưu kèm chức vụ, ví dụ "Nguyễn Văn An (Bí thư)". Tên đăng nhập chỉ gồm chữ thường không dấu, số, dấu chấm. Mật khẩu tạm ngẫu nhiên, chỉ hiện <b>một lần</b>.</div></div>`;
      kv.querySelector('#boDs').addEventListener('click', () => { kv.innerHTML = ''; });
      kv.querySelector('#taoDs').addEventListener('click', async (e) => {
        const ds2 = [...kv.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('.giu').checked).map((tr) => {
          const ten = tr.querySelector('.ten').value.trim(); const cv = tr.querySelector('.cv').value.trim();
          return { ho_ten: cv ? `${ten} (${cv})` : ten, ten_dang_nhap: tr.querySelector('.tdn').value.trim().toLowerCase() };
        });
        if (!ds2.length) return toast('Chưa tick người nào', 'bad');
        if (ds2.some((x) => !x.ho_ten || !x.ten_dang_nhap)) return toast('Có dòng thiếu họ tên hoặc tên đăng nhập', 'bad');
        if (new Set(ds2.map((x) => x.ten_dang_nhap)).size !== ds2.length) return toast('Có tên đăng nhập bị trùng nhau', 'bad');
        if (!(await xacNhan(`Tạo ${ds2.length} tài khoản ${VAI_TRO[nd.querySelector('#vt').value]}?`, 'Tạo'))) return;
        const r = await lam(e.target, () => post('/nguoi-dung/tao-hang-loat', { vai_tro: nd.querySelector('#vt').value, danh_sach: ds2 }));
        if (r) { await show(r, `tai-khoan-${nd.querySelector('#vt').value}.csv`); kv.innerHTML = ''; }
      });
    };
    nd.querySelector('#fx').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      bao('Đang đọc file…');
      try { const buf = await f.arrayBuffer(); xemTruoc(phanTichDsBch(/\.xlsx$/i.test(f.name) ? await docXlsx(buf) : tachDong(docTepChu(buf))), `file ${f.name}`); }
      catch (er) { toast(er.message || 'Không đọc được file', 'bad'); }
      bao(''); e.target.value = '';
    });
    nd.querySelector('#fa').addEventListener('change', async (e) => {
      const tep = [...e.target.files]; if (!tep.length) return;
      bao('Đang đọc chữ trên ảnh… (lần đầu có thể mất vài chục giây)');
      try {
        const { docDongTuAnh, docBangO } = await import('../ocr-bang.js');
        const gop = []; const thay = new Set(); const loi = [];
        for (const [i, f] of tep.entries()) {
          const dau = tep.length > 1 ? `Ảnh ${i + 1}/${tep.length}: ` : '';
          try {
            // bảng kẻ ô: đọc từng ô; không thấy khung bảng thì đọc theo dòng chữ
            const luoi = await docBangO(f, (p) => bao(`${dau}đang đọc từng ô của bảng… ${Math.round(p)}%`));
            let kq = luoi ? phanTichDsBch(luoi, true) : [];
            const soDong = luoi ? luoi.filter((h) => h.some((o) => /\p{L}{2}/u.test(o))).length : 0;
            // không thấy khung bảng, hoặc đọc theo ô còn sót người: đọc thêm theo dòng chữ (đã xoá đường kẻ) và lấy cách đọc ra nhiều người hơn
            if (!kq.length || kq.length < soDong - 1) {
              const kq2 = phanTichDsBch(await docDongTuAnh(f, (p) => bao(`${dau}đang đọc chữ trên ảnh… ${Math.round(p)}%`), 'vie', { xoaKe: true }), true);
              if (kq2.length > kq.length) kq = kq2;
            }
            if (!kq.length) loi.push(f.name);
            for (const x of kq) { const k = x.ten.toLowerCase(); if (!thay.has(k)) { thay.add(k); gop.push(x); } } // ảnh chụp gối đầu: bỏ người trùng
          } catch { loi.push(f.name); }
        }
        xemTruoc(gop, tep.length > 1 ? `${tep.length} ảnh` : 'ảnh');
        if (loi.length) nd.querySelector('#xem').insertAdjacentHTML('afterbegin', `<div class="note bad small" style="margin-top:10px">Không đọc được họ tên nào từ: ${loi.map((n) => esc(n)).join(', ')}. Sếp chụp lại rõ hơn hoặc gõ tay những người trong ảnh đó.</div>`);
        if (nd.querySelector('#xem tbody')) nd.querySelector('#xem').insertAdjacentHTML('afterbegin', '<div class="note warn small" style="margin-top:10px">Ảnh mờ hoặc chữ viết tay có thể bị đọc <b>sai dấu, sai chữ</b>. Sếp đối chiếu từng dòng với ảnh và sửa trước khi tạo.</div>');
      } catch (er) { toast(er.message || 'Không đọc được ảnh', 'bad'); }
      bao(''); e.target.value = '';
    });
    nd.querySelector('#docTa').addEventListener('click', () => {
      const chu = nd.querySelector('#ta').value;
      if (!chu.trim()) return toast('Ô dán đang trống', 'bad');
      const dong = chu.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/\t|;|,/).map((c) => c.trim()));
      xemTruoc(phanTichDsBch(dong), 'phần đã dán');
    });
  }
  const show = (r, ten) => hienKetQuaBiMat(`Đã xử lý ${r.ket_qua.length} tài khoản`, bang([{ t: 'Họ tên', k: 'ho_ten' }, { t: 'Tên đăng nhập', k: (k) => `<span class="code">${esc(k.ten_dang_nhap)}</span>` }, { t: 'Mật khẩu tạm', k: (k) => `<span class="code">${esc(k.mat_khau || k.bo_qua || '')}</span>` }], r.ket_qua), r.csv, ten, luuChuoi);

  veTabs(); await tai();
}
