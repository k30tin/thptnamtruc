// ĐỌC ẢNH CHỤP BẢNG "THỐNG KÊ ĐIỂM TRUNG BÌNH MÔN KHỐI 10/11/12" (mốc bàn giao đầu năm, học kỳ):
//   cột: STT | Lớp | Toán | Xếp thứ | Văn | Xếp thứ | T. Anh | Xếp thứ | Lí | … ; dòng cuối "TB môn".
// Chữ in (xuất từ Excel) nên đọc được bằng Tesseract ngay trên trình duyệt: miễn phí, không cần Internet, không gửi ảnh đi đâu.
// Máy chỉ đọc các cột ĐIỂM (cột "Xếp thứ" web tự tính lại, nên không đọc), dòng thứ i = lớp thứ i của khối.
// Cột thứ j sau cột Lớp (cách nhau cột Xếp thứ) là môn thứ j theo mẫu của trường (xem MON_KHOI); ô nào máy chưa chắc được đánh dấu ⚠ để người nhập đối chiếu.
import { chuanBiAnh, xamTuCanvas, lamMo3, lamNet, nhiPhanCucBo, uocLuongGoc, xoayCanvas, catO, layCongNhan, gomVach } from './ocr-bang.js';

export const TEN_MON = { TOAN: 'Toán', VAN: 'Văn', ANH: 'T. Anh', LI: 'Lí', HOA: 'Hóa', SINH: 'Sinh', SU: 'Sử', DIA: 'Địa', GDCD: 'GDCD', TIN: 'Tin', CN: 'CN' };
/** Thứ tự môn trên bảng của từng khối (theo mẫu của trường: khối 10, 11 có GDCD; khối 12 có Tin, CN). */
export const MON_KHOI = {
  10: ['TOAN', 'VAN', 'ANH', 'LI', 'HOA', 'SINH', 'SU', 'DIA', 'GDCD'],
  11: ['TOAN', 'VAN', 'ANH', 'LI', 'HOA', 'SINH', 'SU', 'DIA', 'GDCD'],
  12: ['TOAN', 'VAN', 'ANH', 'LI', 'HOA', 'SINH', 'SU', 'DIA', 'TIN', 'CN'],
};

/** Chuẩn hoá chuỗi đọc được thành số điểm 0–10 dạng "9.15"; trả null nếu không ra dạng điểm. */
export function chuanDiem(raw) {
  let s = String(raw || '').replace(/\s+/g, '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  s = s.replace(/^\.+|\.+$/g, '');
  if (!s) return null;
  if (s.split('.').length > 2) { const p = s.split('.'); s = p[0] + '.' + p.slice(1).join(''); }
  if (!s.includes('.')) { // mất dấu chấm: "915" → 9.15, "1000" → 10.00, "10" giữ nguyên
    if (s.length === 3) s = `${s[0]}.${s.slice(1)}`; else if (s.length === 4 && s.startsWith('10')) s = `10.${s.slice(2)}`; else if (s.length === 2 && s !== '10') s = `${s[0]}.${s[1]}`;
  }
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(s)) return null;
  const v = Number(s); if (!(v >= 0 && v <= 10)) return null;
  return v.toFixed(2);
}

/**
 * Đọc một ảnh bảng điểm của một khối.
 * @returns {Promise<{dong: Array<Record<string,{v:string,nghi:boolean}>>, canhBao: string[], soCot: number, soDong: number}>}
 *   dong[i] = các môn của dòng thứ i (lớp thứ i của khối); v = '' nếu ô trống.
 */
export async function docBangDiemMon(file, khoi, baoTienDo, soLop) {
  const canhBao = [];
  let c = await chuanBiAnh(file);
  let g = lamMo3(xamTuCanvas(c), c.width, c.height); let bin = nhiPhanCucBo(g, c.width, c.height);
  const goc = uocLuongGoc(bin, c.width, c.height);
  if (Math.abs(goc) >= 0.2) { c = xoayCanvas(c, goc); g = lamMo3(xamTuCanvas(c), c.width, c.height); bin = nhiPhanCucBo(g, c.width, c.height); }
  const w = c.width; const h = c.height;
  const gNet = lamNet(g, w, h);
  // đường kẻ = dải điểm tối liên tục dài (cho phép đứt quãng ngắn)
  const GAP = Math.max(3, Math.round(w * 0.004));
  const rowD = new Uint32Array(h); const colD = new Uint32Array(w);
  for (let y = 0; y < h; y++) { let best = 0; let cur = 0; let gap = 0; const o = y * w; for (let x = 0; x < w; x++) { if (bin[o + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } rowD[y] = Math.max(best, cur); }
  for (let x = 0; x < w; x++) { let best = 0; let cur = 0; let gap = 0; for (let y = 0; y < h; y++) { if (bin[y * w + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } colD[x] = Math.max(best, cur); }
  const hl = gomVach(rowD, 0.4 * w); const vl = gomVach(colD, 0.3 * h);
  const hang = []; for (let i = 0; i + 1 < hl.length; i++) if (hl[i + 1] - hl[i] > 6) hang.push([hl[i], hl[i + 1]]);
  const cao = hang.map((r) => r[1] - r[0]).sort((a, b) => a - b); const cm = cao[Math.floor(cao.length / 2)] || 0;
  const dongHop = hang.filter((r) => r[1] - r[0] > cm * 0.6 && r[1] - r[0] < cm * 1.6);
  const cot = []; for (let i = 0; i + 1 < vl.length; i++) if (vl[i + 1] - vl[i] > 10) cot.push([vl[i], vl[i + 1]]);
  if (cot.length < 5 || dongHop.length < 5) {
    return { dong: [], canhBao: ['Máy không thấy khung kẻ ô của bảng. Hãy chụp/chụp màn hình thẳng, đủ cả bảng (từ dòng tiêu đề đến dòng TB môn), rồi chọn lại; hoặc gõ điểm vào bảng.'], soCot: cot.length, soDong: dongHop.length };
  }
  // dòng dữ liệu: dòng tiêu đề (cao hơn, bị loại) rồi các lớp, cuối cùng là dòng "TB môn"
  const sl = soLop || 11;
  let dsDong = dongHop;
  if (dsDong.length >= sl + 2) dsDong = dsDong.slice(dsDong.length - sl - 1, dsDong.length - 1); // bỏ tiêu đề phía trên, bỏ dòng TB môn cuối
  else if (dsDong.length === sl + 1) dsDong = dsDong.slice(0, sl); // đã bị loại tiêu đề: sl lớp + TB môn
  else canhBao.push(`Máy thấy ${dongHop.length} dòng, khác ${sl + 1} dòng (${sl} lớp + TB môn). Hãy đối chiếu kỹ từng dòng với ảnh.`);
  const mon = MON_KHOI[khoi] || MON_KHOI[10];
    // Xác định cột ĐIỂM: các cột điểm và cột "Xếp thứ" xen kẽ nhau; số điểm (VD 9.15) rộng hơn số thứ hạng (VD 3).
  // Đo độ rộng chữ trung bình của từng cột rồi chọn nhóm chẵn/lẻ có chữ rộng hơn (không phụ thuộc việc mép trái/phải ảnh có mất đường kẻ hay không).
  const rongChu = cot.map((cc) => {
    let tongR = 0; let n = 0;
    for (const r of dsDong) {
      const x0 = Math.round(cc[0] + Math.max(4, (cc[1] - cc[0]) * 0.08)); const x1 = Math.round(cc[1] - Math.max(4, (cc[1] - cc[0]) * 0.08));
      const y0 = Math.round(r[0] + Math.max(4, (r[1] - r[0]) * 0.14)); const y1 = Math.round(r[1] - Math.max(4, (r[1] - r[0]) * 0.14));
      let a = x1; let b = x0 - 1; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (bin[y * w + x]) { if (x < a) a = x; if (x > b) b = x; }
      if (b >= a + 3) { tongR += (b - a + 1) / (cc[1] - cc[0]); n++; }
    }
    return n ? tongR / n : 0;
  });
  const tbNhom = (par) => { const ds = rongChu.filter((_, i) => i >= 2 && i % 2 === par); return ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : 0; };
  const parDiem = tbNhom(0) >= tbNhom(1) ? 0 : 1;
  const batDau = parDiem === 0 ? 2 : 1; // chẵn: [STT, Lớp, Toán, …]; lẻ: mất đường kẻ mép trái nên [Lớp, Toán, …]
  const cotDiem = []; for (let i = batDau; i < cot.length; i += 2) cotDiem.push(cot[i]);
  if (!(tbNhom(parDiem) > tbNhom(1 - parDiem) * 1.15)) canhBao.push('Máy khó phân biệt cột điểm với cột Xếp thứ. Hãy đối chiếu kỹ tên môn từng cột với ảnh.');
  const worker = await layCongNhan(null);
  const dong = []; const tong = dsDong.length * mon.length; let xong = 0;
  for (let di = 0; di < dsDong.length; di++) {
    const r = dsDong[di]; const kq = {};
    for (let j = 0; j < mon.length; j++) {
      xong++; if (baoTienDo) baoTienDo(Math.round((xong / tong) * 100));
      const cc = cotDiem[j]; if (!cc) { kq[mon[j]] = { v: '', nghi: false }; continue; }
      const leD = Math.max(4, Math.round((r[1] - r[0]) * 0.14)); const leN = Math.max(4, Math.round((cc[1] - cc[0]) * 0.08));
      const x0 = cc[0] + leN; const x1 = cc[1] - leN; const y0 = r[0] + leD; const y1 = r[1] - leD;
      let muc = 0; for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) muc += bin[y * w + x];
      if (muc < 10) { kq[mon[j]] = { v: '', nghi: false }; continue; } // ô trống
      const o = catO(gNet, w, x0, y0, x1, y1, false);
      const phieu = new Map(); let thu = 0;
      for (const psm of ['7', '8', '13']) {
        await worker.setParameters({ tessedit_char_whitelist: '0123456789.,', tessedit_pageseg_mode: psm });
        const { data } = await worker.recognize(o); thu++;
        const d = chuanDiem(data.text); if (!d) continue;
        if (psm === '7' && data.confidence >= 85 && /^\d{1,2}\.\d{2}$/.test(d)) { phieu.set(d, 3); break; } // đọc một lần đã rất chắc
        phieu.set(d, (phieu.get(d) || 0) + (psm === '7' ? 1.5 : 1) * (data.confidence >= 70 ? 1.2 : 1));
        if ([...phieu.values()].some((x) => x >= 2.4)) break; // hai lần đọc đồng ý thì dừng sớm
      }
      if (!phieu.size) { kq[mon[j]] = { v: '', nghi: true }; continue; }
      const tongP = [...phieu.values()].reduce((a, b) => a + b, 0); const [v, n] = [...phieu.entries()].sort((a, b) => b[1] - a[1])[0];
      let nghi = n / tongP < 0.7 || (thu === 1 && n < 1.8); let vv = v;
      // điểm TB môn của cả lớp hầu như không dưới 3; ảnh mờ hay làm chữ số 7 bị đọc thành 1 → đổi lại 7 và đánh dấu để người nhập kiểm tra
      if (Number(vv) < 3 && Number(vv) >= 1 && vv.startsWith('1')) { vv = `7${vv.slice(1)}`; nghi = true; }
      if (Number(vv) < 4) nghi = true;
      kq[mon[j]] = { v: vv, nghi };
    }
    dong.push(kq);
  }
  const nghi = dong.reduce((a, d) => a + Object.values(d).filter((x) => x.nghi).length, 0);
  if (nghi) canhBao.unshift(`Có ${nghi} ô máy chưa chắc chắn (tô vàng), hãy đối chiếu với ảnh trước khi lưu.`);
  return { dong, canhBao, soCot: cot.length, soDong: dongHop.length };
}
