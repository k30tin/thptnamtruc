// PHIẾU THỐNG KÊ GIỜ HỌC TUẦN — vẽ đúng bố cục mẫu của BCH Đoàn trường (A, B, C, D, điểm thi đua) và in ra giấy A4.
import { esc, ngayVN } from './ui.js';

const so = (n) => (n == null ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
const CSS = `.phieu{font-family:"Times New Roman",serif;color:#000;background:#fff;max-width:760px;margin:0 auto;font-size:14px}
.phieu .dau{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.phieu .dau b{display:block}
.phieu h3{text-align:center;margin:10px 0 2px;font-size:17px}.phieu .tuan{text-align:center;margin-bottom:8px}
.phieu table{width:100%;border-collapse:collapse;margin:4px 0 10px}.phieu th,.phieu td{border:1px solid #000;padding:3px 6px;vertical-align:middle}
.phieu th{background:#f2f2f2!important;color:#000!important;font-weight:bold}.phieu td{background:#fff!important;color:#000!important}.phieu td.n{text-align:center;white-space:nowrap}.phieu .dg{font-size:12px;color:#333}
.phieu .tong td{font-weight:bold}.phieu .kq{display:grid;grid-template-columns:1fr 1fr;border:1px solid #000;margin-top:6px}
.phieu .kq>div{padding:8px;text-align:center}.phieu .kq>div+div{border-left:1px solid #000;font-size:26px;font-weight:bold}
.phieu .ct{font-size:12px;color:#333;margin-top:4px}.phieu .tam{border:2px dashed #c62828;color:#c62828;padding:4px 8px;text-align:center;font-weight:bold;margin:6px 0}
.phieu .ky{display:flex;justify-content:space-between;margin-top:14px;text-align:center}.phieu .ky div{min-width:200px}`;

const tenHs = (h) => `${esc(h.ma)}${h.ho_ten ? ` – ${esc(h.ho_ten)}` : ''} (${h.so_luot} lượt)`;

/** Trả về HTML phiếu. p: dữ liệu từ máy chủ (phieu-hoc-tap / tam-tinh). */
export function vePhieu(p) {
  const t = p.tuan || {};
  const bang = (ds, tieuDe, cotLuot, dsHs, tongTen, tong) => `<table><thead><tr><th style="width:44%">Nội dung</th><th>Định mức</th><th>${cotLuot}</th><th>Thành điểm</th><th style="width:22%">${tieuDe}</th></tr></thead><tbody>
    ${ds.map((d, i) => `<tr><td>${i + 1}. ${esc(d.ten.replace(/\s*\((nhập ở bảng giờ học|hệ thống tự cộng)\)/i, ''))}</td><td class="dg">${esc(d.dien_giai)}</td><td class="n">${d.tu_dong ? (d.so_luot ? '✓' : '') : so(d.so_luot) || '0'}</td><td class="n">${so(d.thanh_diem) || '0'}</td>
      ${i === 0 ? `<td rowspan="${ds.length}" style="vertical-align:top">${dsHs.length ? dsHs.map((h) => `<div>${tenHs(h)}</div>`).join('') : '<span class="dg">—</span>'}</td>` : ''}</tr>`).join('')}
    <tr class="tong"><td colspan="3" style="text-align:center">${tongTen}</td><td class="n">${so(tong)}</td><td></td></tr></tbody></table>`;
  return `<div class="phieu"><style>${CSS}</style>
    <div class="dau"><div>TRƯỜNG THPT NAM TRỰC<b><u>ĐOÀN TNCS HỒ CHÍ MINH</u></b></div><div style="text-align:right">Lớp: <b style="display:inline;font-size:18px">${esc(p.lop || '')}</b></div></div>
    <h3>THỐNG KÊ GIỜ HỌC</h3><div class="tuan">TUẦN ${esc(t.so_tuan ?? '')} · Từ ngày ${ngayVN(t.tu_ngay)} đến ngày ${ngayVN(t.den_ngay)}</div>
    ${p.tam_tinh ? '<div class="tam">PHIẾU TẠM TÍNH — chưa được BCH Đoàn duyệt, chưa tính vào thi đua</div>' : ''}
    <div><b>* Điểm gốc (A): ${so(p.A)} điểm</b></div>
    <div><b>* Điểm trừ (B):</b></div>${bang(p.tru, 'Mã/họ tên 02 HS vi phạm nhiều nhất', 'Số lượt (giờ) vi phạm', p.hs_vi_pham, 'Tổng số điểm trừ / tuần (B)', p.B)}
    <div><b>* Điểm cộng (C):</b></div>${bang(p.cong, 'Mã/họ tên 02 HS được tuyên dương', 'Số lượt (giờ) thưởng', p.hs_tuyen_duong, 'Tổng số điểm cộng / tuần (C)', p.C)}
    <div><b>* Tổng số giờ có xếp loại và chữ ký của GV dạy / tuần (D): ${so(p.D)}</b></div>
    <div class="kq"><div><b>ĐIỂM THI ĐUA</b><br>= ${so(p.he_so)} × (A − B + C) / D × ${so(p.nhan)}<br><span class="dg">${p.lop_chon ? 'lớp chọn: hệ số 1' : 'lớp đại trà: hệ số 1,1'}</span></div>
      <div>${p.diem == null ? '<span style="font-size:15px;font-weight:normal">' + esc(p.canh_bao || 'Chưa đủ số liệu') + '</span>' : so(p.diem)}<div class="dg" style="font-weight:normal">làm tròn 0,0</div></div></div>
    ${p.diem != null ? `<div class="ct">Cách tính: ${so(p.he_so)} × (${so(p.A)} − ${so(p.B)} + ${so(p.C)}) / ${so(p.D)} × ${so(p.nhan)} = ${so(p.he_so)} × ${so(p.tong_tho)} / ${so(p.D)} × ${so(p.nhan)} ≈ ${so(p.diem)}</div>` : ''}
    ${p.ghi_de ? `<div class="tam" style="border-color:#e65100;color:#e65100">BCH đã ghi đè điểm học tập tuần này: ${so(p.ghi_de.hoctap)}${p.ghi_de.ly_do ? ' — ' + esc(p.ghi_de.ly_do) : ''}</div>` : ''}
    <div class="ky"><div>GVCN ký xác nhận</div><div>LỚP TRƯỞNG</div></div></div>`;
}

/** Mở cửa sổ in phiếu (A4). */
export function inPhieu(p) {
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return alert('Trình duyệt chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.');
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Thống kê giờ học ${esc(p.lop || '')} tuần ${esc(p.tuan?.so_tuan ?? '')}</title>
    <style>@page{size:A4;margin:12mm}body{margin:0;background:#fff}</style></head><body>${vePhieu(p)}<script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}
