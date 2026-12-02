// LỚP TIÊN TIẾN: xét đủ 6 tiêu chuẩn theo học kỳ; HK II đồng thời là danh hiệu cả năm; xuất sắc khi cả hai học kỳ đều tiên tiến.
import { get, put } from '../api.js';
import { S } from '../app.js';
import { esc, so, lam, hopThoai, tabs, hangHtml, pill, bang, giaTri } from '../ui.js';

export async function render(root) {
  const vt = S.user.vai_tro;
  const st = { tab: 1 };
  root.innerHTML = '<h1>Lớp tiên tiến</h1><div id="tb"></div><div id="nd"></div>';
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['1', 'Học kỳ I'], ['2', 'Học kỳ II (= cả năm)'], ['nam', 'Tiên tiến xuất sắc cả năm']], String(st.tab));
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab === 'nam' ? 'nam' : Number(b.dataset.tab); veTabs(); tai(); }));
  };
  const o = (b) => (b ? '<span class="pos" title="Đạt">✔</span>' : '<span class="neg" title="Chưa đạt">✘</span>');

  async function tai() {
    if (st.tab === 'nam') {
      const d = await get('/tong-hop/danh-hieu-nam');
      nd.innerHTML = `<div class="note small">Lớp đạt <b>Tập thể tiên tiến xuất sắc</b> cả năm khi cả hai học kỳ đều đạt Tập thể tiên tiến.</div>` +
        bang([{ t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b>` }, { t: 'HK I', k: (x) => o(x.hk1), num: true }, { t: 'HK II', k: (x) => o(x.hk2), num: true },
          { t: 'Danh hiệu cả năm', k: (x) => (x.xuat_sac ? pill('Tiên tiến xuất sắc', 'ok') : x.tien_tien_nam ? pill('Tiên tiến', '') : pill('Chưa đạt', 'gray')) }], d.ds);
      return;
    }
    const d = await get(`/tong-hop/danh-hieu/${st.tab}`);
    const kq = new Map((await get(`/ket-qua-hk?hoc_ky=${st.tab}`)).map((x) => [x.lop_id, x]));
    const sua = ['admin', 'bgh', 'bch'].includes(vt);
    nd.innerHTML = `<div class="note small">6 tiêu chuẩn: (1) điểm thi đua xếp hạng 1–${S.cfg.top_tien_tien} trong khối · (2) không HS kỷ luật từ cảnh cáo, dùng điện thoại, vi phạm giao thông/pháp luật · (3) công tác Đoàn loại A · (4) HK Tốt ≥ ${S.cfg.hk_tot_min}% và không có Chưa đạt · (5) HL Giỏi+Khá ≥ ${S.cfg.hl_a_min}% (nhóm A) / ${S.cfg.hl_b_min}% (nhóm B) · (6) chất lượng thi giữ hoặc tăng bậc.
      Mục (2) tự lấy từ lỗi đã ghi trong học kỳ. Mục (3), (4), (5) nhập ở nút <b>Nhập</b>. Mục (6) lấy từ module Chất lượng thi.</div>` +
      [10, 11, 12].map((k) => `<h3>Khối ${k}</h3>${bang([
        { t: 'Hạng', k: (x) => hangHtml(x.hang), num: true }, { t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b> <span class="pill gray">${x.nhom ? 'nhóm ' + x.nhom : 'chưa rõ nhóm'}</span>` },
        ...[1, 2, 3, 4, 5, 6].map((i) => ({ t: String(i), k: (x) => `<span title="${esc(x.tieu_chuan[i - 1].chi_tiet)}">${o(x.tieu_chuan[i - 1].dat)}</span>`, num: true })),
        { t: 'Kết luận', k: (x) => (x.dat ? pill('Tiên tiến', 'ok') : x.thieu_so_lieu ? pill('Thiếu số liệu', 'warn') : pill('Chưa đạt', 'gray')) },
        { t: '', k: (x) => `<button class="btn sm ghost" data-ct="${x.lop_id}">Chi tiết</button>${sua ? ` <button class="btn sm sec" data-nhap="${x.lop_id}">Nhập</button>` : ''}` },
      ], d.ds.filter((x) => x.khoi === k).sort((a, b) => (a.hang ?? 99) - (b.hang ?? 99)))}`).join('');
    nd.querySelectorAll('[data-ct]').forEach((b) => b.addEventListener('click', () => {
      const x = d.ds.find((y) => y.lop_id === b.dataset.ct);
      hopThoai(`<h3 style="margin-top:0">Lớp ${esc(x.ten)} · học kỳ ${st.tab}</h3><ol>${x.tieu_chuan.map((t) => `<li>${o(t.dat)} ${esc(t.ten)}<div class="small muted">${esc(t.chi_tiet)}</div></li>`).join('')}</ol><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-dong="no">Đóng</button></div>`);
    }));
    nd.querySelectorAll('[data-nhap]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.nhap; const c = kq.get(id) || {};
      const bch = vt === 'bch'; const bgh = vt === 'bgh';
      hopThoai(`<h3 style="margin-top:0">Kết quả học kỳ ${st.tab} · lớp ${esc(id)}</h3><form id="f"><div class="fgrid">
        <div><label>Công tác Đoàn</label><select name="cong_tac_doan" ${bgh ? 'disabled' : ''}>${['', 'A', 'B', 'C'].map((v) => `<option value="${v}" ${c.cong_tac_doan === v ? 'selected' : ''}>${v || '— chưa xếp —'}</option>`).join('')}</select></div>
        <div><label>HS hạnh kiểm Tốt (%)</label><input name="tl_hk_tot" type="number" step="0.01" min="0" max="100" value="${c.tl_hk_tot ?? ''}" ${bch ? 'disabled' : ''}></div>
        <div><label>HS hạnh kiểm Chưa đạt (%)</label><input name="tl_hk_cd" type="number" step="0.01" min="0" max="100" value="${c.tl_hk_cd ?? ''}" ${bch ? 'disabled' : ''}></div>
        <div><label>HS học lực Giỏi + Khá (%)</label><input name="tl_hl_tot_kha" type="number" step="0.01" min="0" max="100" value="${c.tl_hl_tot_kha ?? ''}" ${bch ? 'disabled' : ''}></div>
        <div><label>HS kỷ luật thêm (ngoài số đã ghi)</label><input name="hs_ky_luat_them" type="number" min="0" max="100" value="${c.hs_ky_luat_them ?? 0}" ${bch ? 'disabled' : ''}><div class="hint">Dùng khi có HS bị kỷ luật cảnh cáo mà chưa ghi trong hệ thống.</div></div></div>
        <div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn ghost" data-dong="no">Huỷ</button><button class="btn">Lưu</button></div></form>`, {
        onMo: (m, dong) => m.querySelector('#f').addEventListener('submit', async (e) => {
          e.preventDefault();
          const v = giaTri(e.target);
          const r = await lam(e.submitter, () => put('/ket-qua-hk', { ...v, hoc_ky: st.tab, lop_id: id }), 'Đã lưu');
          if (r) { dong(null); tai(); }
        }),
      });
    }));
  }
  veTabs(); await tai().catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });
}
