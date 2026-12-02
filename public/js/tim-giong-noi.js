// MODULE ĐỘC LẬP — TÌM BẰNG GIỌNG NÓI (1.38.0)
// Gắn nút 🎤 cạnh BẤT KỲ ô tìm kiếm nào: nói tên (VD "Hạnh", "Hồng Hạnh", "số mười hai") → chữ tự điền vào ô
// và phát sự kiện 'input' để bộ lọc có sẵn của ô chạy như khi gõ tay.
// Không phụ thuộc module nào khác của web; không có thì ô tìm vẫn gõ chữ bình thường (mọi lỗi đều được nuốt).
// Dùng: const { import('./tim-giong-noi.js').then((m) => m.ganGiongNoi(oNhap)).catch(() => {});
// Nhận giọng nói do trình duyệt (Chrome / Edge) đảm nhiệm, miễn phí, không cần khoá API; cần https hoặc localhost.

const CSS_ID = 'tgn-css';
const CSS = `.tgn-mic{border:1px solid #c5cfe0;background:#fff;border-radius:999px;width:38px;height:38px;font-size:18px;line-height:1;cursor:pointer;flex:none}
.tgn-mic:hover{background:#eef3fb}.tgn-mic.nghe{background:#d93025;border-color:#d93025;color:#fff;animation:tgn-nhap 1s infinite}
@keyframes tgn-nhap{50%{box-shadow:0 0 0 6px rgba(217,48,37,.25)}}.tgn-tin{font-size:12px;color:#5b6577}.tgn-tin.loi{color:#b3261e}`;

const CHU_SO = { khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
const boDau = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** "mười hai" → 12, "hai mươi lăm" → 25, "số 7" → 7. Trả null nếu không phải số. */
export function docSo(chuoi) {
  const goc = boDau(chuoi).replace(/[.,!?]/g, ' ');
  const coTuKhoa = /\b(so|stt|thu tu)\b/.test(goc); // nói "số …" thì chắc chắn là số thứ tự
  const t = goc.replace(/\b(so|stt|thu tu|ban|hoc sinh|em)\b/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!t.length) return null;
  // Một chữ trơn ("Nam", "Tám", "Bảy"…) có thể là TÊN — chỉ đổi thành số khi có "số" hoặc đọc dạng mười/…mươi
  if (!coTuKhoa && !t.includes('muoi')) return /^\d+$/.test(t[0]) && t.length === 1 ? Number(t[0]) : null;
  if (t.length === 1 && /^\d+$/.test(t[0])) return Number(t[0]);
  let tong = 0; let i = 0; let thay = false;
  if (t[i] === 'muoi') { tong = 10; i++; thay = true; if (i < t.length && t[i] in CHU_SO) { tong += CHU_SO[t[i]]; i++; } }
  else if (t[i] in CHU_SO) {
    const h = CHU_SO[t[i]]; i++; thay = true;
    if (t[i] === 'muoi') { tong = h * 10; i++; if (i < t.length && t[i] in CHU_SO) { tong += CHU_SO[t[i]]; i++; } }
    else tong = h;
  }
  return thay && i === t.length ? tong : null;
}

/** Làm sạch câu nói thành từ khoá tìm: bỏ dấu câu, bỏ chữ mở đầu "tìm", đổi số đọc thành số. */
export function lamSachCau(cau) {
  let s = String(cau || '').replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(tìm|tim|cho|mở|mo)\s+(giúp\s+|dùm\s+|cho\s+)?(em\s+)?(bạn|học sinh|hs)?\s*/i, '').trim();
  const so = docSo(s);
  return so !== null ? String(so) : s;
}

const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const coHoTro = () => !!SR;

/**
 * Gắn nút 🎤 ngay sau ô nhập. Trả về { huy() } để gỡ; null nếu trình duyệt không hỗ trợ.
 * tuyChon: { lang: 'vi-VN', khiXong(chu) }
 */
export function ganGiongNoi(oNhap, tuyChon = {}) {
  try {
    if (!SR || !oNhap || oNhap.dataset.tgn) return null;
    oNhap.dataset.tgn = '1';
    if (!document.getElementById(CSS_ID)) { const st = document.createElement('style'); st.id = CSS_ID; st.textContent = CSS; document.head.appendChild(st); }
    const nut = document.createElement('button');
    nut.type = 'button'; nut.className = 'tgn-mic'; nut.textContent = '🎤';
    nut.title = 'Tìm bằng giọng nói: bấm rồi nói tên hoặc số thứ tự'; nut.setAttribute('aria-label', 'Tìm bằng giọng nói');
    const tin = document.createElement('span'); tin.className = 'tgn-tin'; tin.setAttribute('aria-live', 'polite');
    oNhap.insertAdjacentElement('afterend', nut); nut.insertAdjacentElement('afterend', tin);
    let nhan = null;
    const bao = (chu, loi = false) => { tin.textContent = chu || ''; tin.classList.toggle('loi', loi); };
    const dung = () => { nut.classList.remove('nghe'); nut.textContent = '🎤'; nhan = null; };
    nut.addEventListener('click', () => {
      if (nhan) { try { nhan.stop(); } catch { /* bỏ qua */ } return; }
      try {
        nhan = new SR(); nhan.lang = tuyChon.lang || 'vi-VN'; nhan.interimResults = true; nhan.maxAlternatives = 1; nhan.continuous = false;
        nhan.onstart = () => { nut.classList.add('nghe'); nut.textContent = '⏹'; bao('Đang nghe… hãy nói tên bạn'); };
        nhan.onresult = (e) => {
          let cau = ''; for (const r of e.results) cau += r[0].transcript;
          const chu = lamSachCau(cau); if (!chu) return;
          oNhap.value = chu; oNhap.dispatchEvent(new Event('input', { bubbles: true }));
          bao(`Nghe được: “${cau.trim()}”`);
          if (e.results[e.results.length - 1].isFinal && tuyChon.khiXong) { try { tuyChon.khiXong(chu); } catch { /* bỏ qua */ } }
        };
        nhan.onerror = (e) => {
          const L = { 'not-allowed': 'Trình duyệt chưa cho dùng micro — bấm biểu tượng ổ khoá cạnh địa chỉ web, cho phép Micro.', 'service-not-allowed': 'Trình duyệt chưa cho dùng micro.', 'no-speech': 'Chưa nghe thấy tiếng — bấm 🎤 nói lại.', 'audio-capture': 'Không thấy micro trên máy.', network: 'Mất mạng nên chưa nhận giọng được — gõ tay hoặc thử lại.' };
          bao(L[e.error] || 'Chưa nhận được giọng nói, sếp gõ tay giúp em.', true);
        };
        nhan.onend = dung;
        nhan.start();
      } catch { dung(); bao('Máy này chưa bật được micro — gõ tay giúp em.', true); }
    });
    return { huy() { try { nhan?.abort(); } catch { /* bỏ qua */ } nut.remove(); tin.remove(); delete oNhap.dataset.tgn; } };
  } catch { return null; }
}
