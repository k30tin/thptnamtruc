'use strict';
// ĐỌC ẢNH TỰ ĐỘNG: gửi ảnh biên bản tới dịch vụ đọc ảnh của Claude, nhận bảng kết quả theo từng lớp.
// Kết quả luôn là BẢN NHÁP: người dùng đối chiếu với ảnh rồi mới lưu. Khoá API nằm ở du-lieu/bi-mat.json (không vào CSDL, không vào bản sao lưu).
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');
const { HttpError } = require('./http');

const FILE_BI_MAT = path.join(path.dirname(db.file), 'bi-mat.json');
const MO_HINH_HOP_LE = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];

const docBiMat = () => { try { return JSON.parse(fs.readFileSync(FILE_BI_MAT, 'utf8')); } catch { return {}; } };
const ghiBiMat = (o) => fs.writeFileSync(FILE_BI_MAT, JSON.stringify(o), { mode: 0o600 });
const layKhoa = () => process.env.ANTHROPIC_API_KEY || docBiMat().api_key || '';
const layMoHinh = () => docBiMat().mo_hinh || process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const layGoc = () => (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');

function trangThai() {
  const k = layKhoa();
  return { bat: !!k, mo_hinh: layMoHinh(), nguon: process.env.ANTHROPIC_API_KEY ? 'bien-moi-truong' : (docBiMat().api_key ? 'tep' : null), duoi_khoa: k ? '…' + k.slice(-4) : '' };
}
function datCauHinh({ api_key, mo_hinh }) {
  const o = docBiMat();
  if (api_key !== undefined) {
    const k = String(api_key).trim();
    if (k.length < 20 || /\s/.test(k)) throw new HttpError(400, 'Mã khoá không đúng định dạng');
    o.api_key = k;
  }
  if (mo_hinh) {
    if (!MO_HINH_HOP_LE.includes(mo_hinh)) throw new HttpError(400, 'Mô hình không hợp lệ');
    o.mo_hinh = mo_hinh;
  }
  ghiBiMat(o);
}
function xoaKhoa() { const o = docBiMat(); delete o.api_key; ghiBiMat(o); }

// ---------------------------------------------------------------- Lời nhắc theo từng loại ảnh
const CHUNG = `Bạn đọc ảnh chụp/scan giấy tờ của một trường THPT Việt Nam (chữ in hoặc chữ viết tay). Các lớp có dạng 10A1…10A11, 11A1…11A11, 12A1…12A11.
Quy tắc: chỉ ghi những gì NHÌN THẤY RÕ trong ảnh; không suy đoán, không bịa. Ô trống nghĩa là không có nội dung. Không ghi tên học sinh. Nếu một dòng khó đọc, vẫn ghi nhưng đặt "chac_chan": false.
Trả về DUY NHẤT một đối tượng JSON hợp lệ, không kèm giải thích hay chữ nào khác.`;

const LOI_NHAC = {
  hoi_thi: `${CHUNG}
Ảnh là bảng thông báo kết quả một hội thi/hoạt động, liệt kê các lớp kèm "xếp thứ" hoặc giải.
Dạng JSON: {"tieu_de": chuỗi hoặc null (tên hội thi ghi trên ảnh), "ngay": "YYYY-MM-DD" hoặc null, "ds": [{"lop": "10A1", "xep_thu": số nguyên hoặc null, "giai": "nhat"|"nhi"|"ba"|"kk" (giải tư)|"nam" (giải năm)|"tren_tb"|"none"|null, "ghi_chu": chuỗi hoặc null, "chac_chan": true|false}]}
"giai" chỉ điền khi ảnh GHI RÕ giải (nhất, nhì, ba, khuyến khích, trên trung bình); nếu ảnh chỉ có số thứ hạng thì để giai là null và điền xep_thu. Mỗi lớp xuất hiện một lần.`,
  ve_sinh: `${CHUNG}
Ảnh là "Biên bản kiểm tra vệ sinh, bảo vệ cơ sở vật chất lớp học": bảng có cột lớp, nội dung vi phạm (viết tay), số điểm trừ, chữ ký lớp trưởng. Phần đầu ghi thời gian kiểm tra (ngày/tháng/năm).
Dạng JSON: {"ngay": "YYYY-MM-DD" hoặc null, "gio": chuỗi hoặc null, "nguoi_kiem_tra": chuỗi hoặc null, "ds": [{"lop": "10A2", "noi_dung": "nội dung vi phạm đúng như ghi", "diem_tru": số hoặc null, "chac_chan": true|false}]}
CHỈ liệt kê các lớp có ghi nội dung vi phạm. Lớp để trống là không vi phạm, KHÔNG đưa vào ds.`,
  nen_nep: `${CHUNG}
Ảnh là bảng "Tổng hợp học sinh vi phạm nề nếp" của một tuần: mỗi dòng một lớp, các cột: Đi muộn, Trang phục, Vệ sinh, Nghỉ học, Mũ BH, Khác. Trong ô viết tay tên các học sinh vi phạm (cách nhau bằng dấu phẩy hoặc xuống dòng), có thể kèm ghi chú trong ngoặc.
KHÔNG chép tên học sinh. Chỉ ĐẾM số học sinh ở mỗi ô (mỗi tên là một học sinh; ghi chú trong ngoặc không phải học sinh mới). Cột "Vệ sinh": ô có ghi gì đó thì so_luong là 1 lần ghi.
Dạng JSON: {"tuan": số hoặc null, "lop_truc": "11A3" hoặc null, "ds": [{"lop": "10A2", "cot": "di_muon"|"trang_phuc"|"ve_sinh"|"nghi_hoc"|"mu_bh"|"khac", "so_luong": số nguyên >= 1, "ghi_chu": chuỗi ngắn không chứa tên học sinh (ví dụ "không phù hiệu", "dép") hoặc null, "chac_chan": true|false}]}
CHỈ liệt kê ô CÓ chữ viết. Ô trống không đưa vào ds. Mỗi cặp (lớp, cột) xuất hiện một lần.`,
  lao_dong: `${CHUNG}
Ảnh là "Kế hoạch lao động" của nhà trường: bảng có các cột STT, lớp, thời gian, nội dung công việc, dụng cụ, người phụ trách/ghi chú.
Dạng JSON: {"ds": [{"ngay": "YYYY-MM-DD", "lops": ["10A8"], "noi_dung": chuỗi, "dung_cu": chuỗi hoặc null, "phu_trach": chuỗi hoặc null, "chac_chan": true|false}]}
Nếu một dòng giao cho nhiều lớp thì liệt kê đủ trong "lops". Dòng không nêu lớp rõ ràng (ví dụ "học sinh nữ") thì để lops là mảng rỗng. Năm lấy theo ảnh; nếu ảnh không ghi năm thì suy từ ngữ cảnh ngày tháng trong ảnh.`,
  gio_hoc: `${CHUNG}
Ảnh là một trang SỔ ĐẦU BÀI (sổ ghi đầu bài) của một lớp trong một tuần. Bên phải có ô "Tổng hợp chung" viết tay, gồm các dòng in sẵn:
"Số tiết dạy: Tuần … / …" (số sau dấu "/" hoặc số cuối dòng là tổng số tiết dạy của tuần), "Số tiết xếp loại Tốt: …", "Số tiết xếp loại Khá: …", "Số tiết xếp loại Đạt: …", "Số tiết xếp loại CĐ: …" (chưa đạt), "Số học sinh vắng: …", "Số tiết dạy thay: …".
Chỉ đọc các SỐ viết tay trong ô "Tổng hợp chung". Không đọc cột xếp loại từng tiết bên trái. Dòng để trống hoặc chỉ có dấu chấm thì ghi null.
Dạng JSON: {"tuan": số hoặc null (số tuần ghi sau chữ "Tuần"), "so_tiet": số hoặc null, "tot": số hoặc null, "kha": số hoặc null, "dat": số hoặc null, "chua_dat": số hoặc null, "hs_vang": số hoặc null, "day_thay": số hoặc null, "chac_chan": true|false}
Nếu ảnh KHÔNG có ô "Tổng hợp chung" thì trả {"khong_co": true}.`,
  so_dau_bai: `Bạn đọc ảnh chụp một trang SỔ ĐẦU BÀI (sổ ghi đầu bài) của một lớp THPT Việt Nam, chữ viết tay. Mỗi trang có các ngày Thứ Hai … Thứ Bảy, mỗi ngày nhiều tiết.
Chỉ đọc hai cột: cột 5 "Tên học sinh nghỉ" và cột 6 "Kiểm tra, đánh giá học sinh (tên, điểm/nhận xét học sinh)".
Quy ước hay gặp: "V0", "Vo" = không ai vắng; "V1: Tài (P)" = vắng 1 bạn tên Tài, có phép; "(P)" hoặc "P" = có phép, không có = không phép; "(nt)", "nt" = như trên (KHÔNG tạo thêm mục); "Đan 7, Trà 8" = bạn Đan 7 điểm, bạn Trà 8 điểm.
Tên thường chỉ là TÊN GỌI (chữ cuối của họ tên), có thể kèm chữ viết tắt họ/đệm phía trước như "BQ Anh", "H. Hạnh" — ghi phần viết tắt vào "viet_tat". Chữ đứng riêng đầu dòng cột 6 như "K,", "KT", "15p" thường là loại bài kiểm tra, không phải tên.
Ghi đúng dấu tiếng Việt của tên. Không đoán tên không đọc được: vẫn ghi phần đọc được và đặt "chac_chan": false.
Dạng JSON: {"tuan": số hoặc null, "ngay": [{"thu": 2|3|4|5|6|7, "ngay_thang": "dd/mm" hoặc null, "muc": [{"ten": "Tài", "viet_tat": "" , "cot": "nghi"|"danh_gia", "loai": "vang_co_phep"|"vang_khong_phep"|"bo_gio"|"diem"|"phe_binh"|"dien_thoai"|"thieu_sach"|"thai_do_kt"|"khac", "diem": số hoặc null, "ghi_chu": chuỗi ngắn hoặc "", "chac_chan": true|false}]}]}
Mỗi bạn vắng chỉ ghi MỘT lần trong một ngày (dù vắng nhiều tiết). Mỗi điểm ghi một mục (một bạn có hai điểm thì hai mục). "loai" = "phe_binh" khi cột 6 ghi tên kèm nhận xét chê (không học bài, nói chuyện, mất trật tự…); "bo_gio" chỉ khi sổ ghi rõ bỏ giờ/trốn tiết. Ngày không có gì thì "muc": [].
Trả về DUY NHẤT một đối tượng JSON hợp lệ.`,
};

async function goiMoHinh(loai, b64, mime) {
  const khoa = layKhoa();
  if (!khoa) throw new HttpError(503, 'Chưa bật đọc ảnh tự động');
  let res;
  try {
    res = await fetch(`${layGoc()}/v1/messages`, {
      method: 'POST', signal: AbortSignal.timeout(120000),
      headers: { 'content-type': 'application/json', 'x-api-key': khoa, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: layMoHinh(), max_tokens: loai === 'gio_hoc' ? 600 : 6000, // so_dau_bai: một trang ~ vài chục mục
        messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mime, data: b64 } }, { type: 'text', text: LOI_NHAC[loai] }] }],
      }),
    });
  } catch (e) {
    throw new HttpError(502, e.name === 'TimeoutError' ? 'Dịch vụ đọc ảnh trả lời quá lâu' : 'Không kết nối được dịch vụ đọc ảnh (kiểm tra mạng Internet của máy chủ)');
  }
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `Dịch vụ đọc ảnh báo lỗi (${res.status})${res.status === 401 ? ': mã khoá không đúng hoặc đã hết hạn' : res.status === 429 ? ': đang quá tải, thử lại sau ít phút' : ''}`);
  const text = (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  if (!text) throw new HttpError(502, 'Dịch vụ đọc ảnh không trả về nội dung');
  return text;
}

// ---------------------------------------------------------------- Chuẩn hoá và kiểm tra kết quả (thuần, có kiểm thử)
function boJson(text) {
  let t = String(text || '').replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new HttpError(502, 'Không đọc được kết quả từ ảnh (định dạng lạ). Hãy chụp lại rõ hơn hoặc nhập tay.');
  try { return JSON.parse(t.slice(a, b + 1)); }
  catch { throw new HttpError(502, 'Kết quả đọc ảnh bị lỗi định dạng. Hãy thử lại hoặc nhập tay.'); }
}
function chuanLop(v, ids) {
  const m = String(v ?? '').toUpperCase().replace(/[\s._-]/g, '').match(/^(10|11|12)A(\d{1,2})$/);
  if (!m) return null;
  const id = `${m[1]}A${Number(m[2])}`;
  return ids.has(id) ? id : null;
}
const chuoi = (v, max = 300) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, max));
const ngayHopLe = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(v)) ? v : null);

const GIAI = ['nhat', 'nhi', 'ba', 'kk', 'nam', 'tren_tb', 'xung_phong', 'khong_tham_gia'];
const XEP_THU_MAC_DINH = { 1: 'nhat', 2: 'nhi', 3: 'ba', 4: 'kk', 5: 'nam' };

function chuanHoaHoiThi(raw, ids, anhXa = XEP_THU_MAC_DINH) {
  const ds = []; const boQua = []; const thay = new Set();
  for (const it of Array.isArray(raw?.ds) ? raw.ds : []) {
    const lop = chuanLop(it.lop, ids);
    if (!lop) { boQua.push(`"${chuoi(it.lop, 20)}" không phải lớp trong trường`); continue; }
    if (thay.has(lop)) { boQua.push(`Lớp ${lop} xuất hiện hai lần, chỉ lấy dòng đầu`); continue; }
    thay.add(lop);
    const xt = Number.isInteger(Number(it.xep_thu)) && Number(it.xep_thu) >= 1 && Number(it.xep_thu) <= 60 && it.xep_thu !== null ? Number(it.xep_thu) : null;
    const ketQua = GIAI.includes(it.giai) ? it.giai : (xt && anhXa[xt]) || 'tham_gia';
    ds.push({ lop_id: lop, xep_thu: xt, ket_qua: ketQua, ghi_chu: chuoi(it.ghi_chu, 100), chac_chan: it.chac_chan !== false });
  }
  return { tieu_de: chuoi(raw?.tieu_de, 150), ngay: ngayHopLe(raw?.ngay), ds, bo_qua: boQua };
}

function chuanHoaVeSinh(raw, ids) {
  const ds = []; const boQua = [];
  for (const it of Array.isArray(raw?.ds) ? raw.ds : []) {
    const lop = chuanLop(it.lop, ids);
    const nd = chuoi(it.noi_dung);
    if (!lop) { boQua.push(`"${chuoi(it.lop, 20)}" không phải lớp trong trường`); continue; }
    if (!nd) continue;
    let d = Number(it.diem_tru); if (!Number.isFinite(d) || d < 0 || d > 10) d = null;
    ds.push({ lop_id: lop, noi_dung: nd, diem_tru: d, goi_y_tru_nenep: /(vệ sinh|rác|trực nhật|quét|lau)/i.test(nd), chac_chan: it.chac_chan !== false });
  }
  return { ngay: ngayHopLe(raw?.ngay), gio: chuoi(raw?.gio, 40), nguoi_kiem_tra: chuoi(raw?.nguoi_kiem_tra, 80), ds, bo_qua: boQua };
}

function chuanHoaLaoDong(raw, ids) {
  const ds = []; const boQua = [];
  for (const it of Array.isArray(raw?.ds) ? raw.ds : []) {
    const nd = chuoi(it.noi_dung);
    const ngay = ngayHopLe(it.ngay);
    const dsLop = (Array.isArray(it.lops) ? it.lops : String(it.lops ?? it.lop ?? '').split(/[,;&]|\bvà\b/)).map((x) => chuanLop(x, ids)).filter(Boolean);
    if (!nd) continue;
    if (!dsLop.length) { boQua.push(`Dòng "${nd.slice(0, 40)}…" không nêu rõ lớp, hãy thêm tay nếu cần`); continue; }
    for (const lop of [...new Set(dsLop)]) ds.push({ ngay, lop_id: lop, noi_dung: nd, dung_cu: chuoi(it.dung_cu, 200), phu_trach: chuoi(it.phu_trach, 100), chac_chan: it.chac_chan !== false && !!ngay });
  }
  return { ds, bo_qua: boQua };
}

/**
 * Đọc bảng chữ dán vào (từ Word, Excel, hoặc gõ tay): mỗi dòng có tên lớp và số "xếp thứ" (hoặc chữ nhất/nhì/ba/khuyến khích).
 * Số thứ tự đứng trước tên lớp (STT) được bỏ qua. Dòng không có lớp hợp lệ bị bỏ.
 */
function docBangChu(text, ids, anhXa = XEP_THU_MAC_DINH) {
  const ds = [];
  for (const dong of String(text || '').split(/\r?\n/)) {
    const m = dong.match(/(?:^|[^0-9A-Za-z])((?:10|11|12)\s*A\s*\d{1,2})(?!\d)(.*)$/i);
    if (!m) continue;
    const phan = m[2]; let giai = null;
    if (/nh[ấaâ]t/i.test(phan)) giai = 'nhat'; else if (/nh[ìiỉ]/i.test(phan)) giai = 'nhi'; else if (/\bba\b/i.test(phan)) giai = 'ba'; else if (/khuy[ếe]n|\bkk\b/i.test(phan)) giai = 'kk'; else if (/(^|\s)t[ưu]($|\s)/i.test(phan)) giai = 'kk'; else if (/n[ăa]m/i.test(phan)) giai = 'nam';
    const so = phan.match(/(?:^|[^0-9])(\d{1,2})(?!\d)/);
    ds.push({ lop: m[1], xep_thu: so ? Number(so[1]) : null, giai, chac_chan: !!(so || giai) && !phan.includes('?') }); // '?' = trình duyệt đọc chưa chắc
  }
  const kq = chuanHoaHoiThi({ ds }, ids, anhXa);
  const co = new Set(kq.ds.map((x) => x.lop_id));
  kq.thieu = [...ids].filter((id) => !co.has(id));
  return kq;
}

// Bảng tổng hợp nề nếp tuần: cột trên giấy → mã lỗi trong danh mục. Chỉ giữ SỐ LƯỢNG, không giữ tên học sinh.
const COT_NEN_NEP = { di_muon: 'MUON_KP', trang_phuc: 'TRANG_PHUC', mu_bh: 'MU_BH', nghi_hoc: 'NGHI_KP', ve_sinh: 'TRUC_NHAT' };
function chuanHoaNenNep(raw, ids) {
  const gop = new Map(); const khac = []; const boQua = [];
  for (const it of Array.isArray(raw?.ds) ? raw.ds : []) {
    const lop = chuanLop(it.lop, ids);
    if (!lop) { boQua.push(`"${chuoi(it.lop, 20)}" không phải lớp trong trường`); continue; }
    const n = Math.round(Number(it.so_luong ?? 1));
    if (!Number.isFinite(n) || n < 1 || n > 50) { boQua.push(`${lop}: số lượng không hợp lệ`); continue; }
    if (it.cot === 'khac') { khac.push({ lop_id: lop, so_luong: n, ghi_chu: chuoi(it.ghi_chu, 120) }); continue; }
    const ma = COT_NEN_NEP[it.cot];
    if (!ma) { boQua.push(`${lop}: cột "${chuoi(it.cot, 20)}" lạ`); continue; }
    const k = `${lop}|${ma}`; const cu = gop.get(k);
    gop.set(k, { lop_id: lop, ma_loi: ma, so_luong: (cu ? cu.so_luong : 0) + n, chac_chan: it.chac_chan !== false && (!cu || cu.chac_chan) });
  }
  const t = Number(raw?.tuan);
  return { tuan: Number.isInteger(t) && t >= 1 && t <= 40 ? t : null, lop_truc: chuanLop(raw?.lop_truc, ids), dong: [...gop.values()], khac, bo_qua: boQua };
}

/** Ô "Tổng hợp chung" của sổ đầu bài → bảng giờ học tuần (mục 3). Số lạ (âm, lẻ, quá 80) bỏ trống cho người nhập kiểm tra. */
function chuanHoaGioHoc(raw) {
  if (!raw || raw.khong_co) return { co: false, canh_bao: ['Ảnh này không có ô "Tổng hợp chung". Em chọn đúng ảnh trang có ô tổng hợp (thường là ảnh thứ 3, tên kiểu "tuần 1.3").'] };
  const so = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return v !== null && v !== '' && Number.isFinite(n) && n >= 0 && n <= 80 && Number.isInteger(n * 2) ? n : null; };
  const g = { tong_gio: so(raw.so_tiet), gio_tot: so(raw.tot), gio_kha: so(raw.kha), gio_tb: so(raw.dat), gio_yeu: so(raw.chua_dat) };
  const canhBao = [];
  if (g.tong_gio === null) canhBao.push('Máy chưa đọc được tổng số tiết dạy của tuần.');
  const tong4 = ['gio_tot', 'gio_kha', 'gio_tb', 'gio_yeu'].reduce((t, k) => t + (g[k] || 0), 0);
  if (g.tong_gio !== null && tong4 > g.tong_gio) canhBao.push(`Tốt + Khá + Đạt + CĐ (${tong4}) lớn hơn tổng số tiết (${g.tong_gio}).`);
  if (g.tong_gio !== null && tong4 < g.tong_gio && tong4 > 0) canhBao.push(`Tốt + Khá + Đạt + CĐ (${tong4}) ít hơn tổng số tiết (${g.tong_gio}) — có thể sổ ghi thiếu, em xem lại.`);
  const t = Number(raw.tuan);
  return { co: true, ...g, tuan: Number.isInteger(t) && t >= 1 && t <= 40 ? t : null, hs_vang: so(raw.hs_vang), day_thay: so(raw.day_thay), chac_chan: raw.chac_chan !== false && !canhBao.length, canh_bao: canhBao };
}

/** Trang sổ đầu bài → danh sách mục theo ngày (tên gọi, loại, điểm). Máy chủ KHÔNG ghép tên với danh sách lớp — trình duyệt làm (có họ tên). */
const LOAI_SDB = ['vang_co_phep', 'vang_khong_phep', 'bo_gio', 'diem', 'phe_binh', 'dien_thoai', 'thieu_sach', 'thai_do_kt', 'khac'];
function chuanHoaSoDauBai(raw) {
  const ngay = []; const boQua = [];
  for (const n of Array.isArray(raw?.ngay) ? raw.ngay : []) {
    const thu = Number(n.thu);
    if (!Number.isInteger(thu) || thu < 2 || thu > 7) { boQua.push(`Thứ "${chuoi(n.thu, 10)}" không rõ`); continue; }
    const muc = [];
    for (const m of Array.isArray(n.muc) ? n.muc : []) {
      const ten = chuoi(m.ten, 40).replace(/[^\p{L}\s.'-]/gu, '').trim();
      if (!ten) continue;
      const loai = LOAI_SDB.includes(m.loai) ? m.loai : 'khac';
      let diem = m.diem == null || m.diem === '' ? null : Number(String(m.diem).replace(',', '.'));
      if (diem != null && (!Number.isFinite(diem) || diem < 0 || diem > 10)) diem = null;
      if (loai === 'diem' && diem == null) { boQua.push(`Thứ ${thu}: điểm của "${ten}" không rõ`); continue; }
      muc.push({ ten, viet_tat: chuoi(m.viet_tat, 12).replace(/[^\p{L}.]/gu, ''), cot: m.cot === 'nghi' ? 'nghi' : 'danh_gia', loai, diem, ghi_chu: chuoi(m.ghi_chu, 80), chac_chan: m.chac_chan !== false,
        ...(Number.isInteger(m.dong_i) && m.dong_i >= 0 ? { dong_i: m.dong_i } : {}),
        ...(Array.isArray(m.ung_vien) ? { ung_vien: m.ung_vien.slice(0, 3).map((x) => chuoi(x, 30)) } : {}) });
    }
    const cu = ngay.find((x) => x.thu === thu);
    if (cu) cu.muc.push(...muc); else ngay.push({ thu, ngay_thang: chuoi(n.ngay_thang, 10), muc });
  }
  const t = Number(raw?.tuan);
  return { tuan: Number.isInteger(t) && t >= 1 && t <= 40 ? t : null, ngay: ngay.sort((a, b) => a.thu - b.thu), bo_qua: boQua };
}

const CHUAN_HOA = { hoi_thi: chuanHoaHoiThi, ve_sinh: chuanHoaVeSinh, lao_dong: chuanHoaLaoDong, nen_nep: chuanHoaNenNep, gio_hoc: chuanHoaGioHoc, so_dau_bai: chuanHoaSoDauBai };

/** Đọc ảnh: trả về bản nháp đã chuẩn hoá. Ném HttpError nếu dịch vụ chưa bật hoặc lỗi. */
async function trichXuat(loai, b64, mime, idsLop, anhXa) {
  const text = await goiMoHinh(loai, b64, mime);
  return CHUAN_HOA[loai](boJson(text), idsLop, anhXa);
}

module.exports = { docBangChu, CHUAN_HOA, trangThai, datCauHinh, xoaKhoa, trichXuat, boJson, chuanLop, chuanHoaHoiThi, chuanHoaVeSinh, chuanHoaLaoDong, chuanHoaNenNep, chuanHoaGioHoc, chuanHoaSoDauBai, MO_HINH_HOP_LE, XEP_THU_MAC_DINH };
