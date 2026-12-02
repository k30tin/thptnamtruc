# -*- coding: utf-8 -*-
"""ĐỌC TRANG SỔ ĐẦU BÀI NGAY TRÊN MÁY (miễn phí, không gửi ảnh đi đâu) — sếp chọn 07/11/2026.

Chạy thường trực, nhận từng dòng JSON trên stdin, trả từng dòng JSON trên stdout:
  vào: {"id": 1, "anh": "<đường dẫn ảnh>", "ten": ["Tài", "Uyên", ...]}   (ten = các TÊN GỌI trong danh sách lớp)
  ra : {"id": 1, "ok": true, "ngay": [{"thu": 2, "muc": [{"ten","viet_tat","cot","loai","diem","chac_chan","doc"}]}], "dong": [...]}
Các bước:
  1) Tìm khung bảng (đường kẻ dọc/ngang) → cột "Thứ", cột 5 "Tên học sinh nghỉ", cột 6 "Kiểm tra, đánh giá"; mỗi ngày 8 dòng tiết.
  2) Cắt từng dòng chữ viết tay trong cột 5, 6 của từng ngày → VietOCR (mô hình vgg_transformer, chạy CPU).
  3) Tách "tên + điểm", "V1: Tài (P)"… và ghép tên với danh sách tên gọi của lớp (so gần đúng, bỏ dấu).
Môi trường: D:\\THI-DUA-NAM-TRUC-OCR\\venv (torch CPU, vietocr, opencv). Trọng số: D:\\THI-DUA-NAM-TRUC-OCR\\vgg_transformer.pth
"""
import json
import os
import re
import sys
import unicodedata

import cv2
import numpy as np

GOC = os.environ.get('OCR_GOC', r'D:\THI-DUA-NAM-TRUC-OCR')
_mo_hinh = None


def mo_hinh():
    global _mo_hinh
    if _mo_hinh is None:
        from PIL import Image  # noqa: F401
        from vietocr.tool.config import Cfg
        from vietocr.tool.predictor import Predictor
        import yaml
        cfg = {}
        for f in ('base.yml', 'vgg-transformer.yml'):  # cấu hình đã tải sẵn về máy (không cần Internet)
            with open(os.path.join(GOC, 'config', f), encoding='utf-8') as fh:
                cfg.update(yaml.safe_load(fh))
        cfg = Cfg(cfg)
        cfg['weights'] = os.path.join(GOC, 'vgg_transformer.pth')
        cfg['cnn']['pretrained'] = False
        cfg['device'] = 'cpu'
        _mo_hinh = Predictor(cfg)
    return _mo_hinh


def doc_chu(anh_bgr):
    from PIL import Image
    im = Image.fromarray(cv2.cvtColor(anh_bgr, cv2.COLOR_BGR2RGB))
    t, p = mo_hinh().predict(im, return_prob=True)
    return t.strip(), float(p)


def cham_chuoi(anh_bgr, ung_vien):
    """Độ giống (log-xác suất trung bình mỗi ký tự) của ẢNH với từng chuỗi ứng viên — chọn tên trong danh sách thay vì đọc tự do."""
    import torch
    from PIL import Image
    from vietocr.tool.translate import process_input
    p = mo_hinh(); m = p.model; vocab = p.vocab; cfg = p.config
    im = Image.fromarray(cv2.cvtColor(anh_bgr, cv2.COLOR_BGR2RGB))
    x = process_input(im, cfg['dataset']['image_height'], cfg['dataset']['image_min_width'], cfg['dataset']['image_max_width'])
    ma = []
    for s in ung_vien:
        try:
            ma.append(vocab.encode(s))
        except KeyError:
            ma.append(None)
    hop = [(i, e) for i, e in enumerate(ma) if e]
    ra = [-99.0] * len(ung_vien)
    if not hop:
        return ra
    with torch.no_grad():
        mem = m.transformer.forward_encoder(m.cnn(x))
        for k in range(0, len(hop), 256):
            lo = hop[k:k + 256]; T = max(len(e) for _, e in lo)
            tgt = torch.zeros((T, len(lo)), dtype=torch.long)
            for j, (_, e) in enumerate(lo):
                tgt[:len(e), j] = torch.tensor(e)
            out, _ = m.transformer.forward_decoder(tgt[:-1], mem.repeat(1, len(lo), 1))
            lp = torch.log_softmax(out, -1)  # (N, T-1, V)
            for j, (i, e) in enumerate(lo):
                dich = torch.tensor(e[1:])
                ra[i] = float(lp[j, torch.arange(len(dich)), dich].mean())
    return ra


class Khuon:
    """Khuôn chữ được phép cho một dòng (giải mã có ràng buộc).
    kieu='diem': [tiền tố] Tên điểm (, Tên điểm)*     kieu='nghi': [V<số>: ] Tên (, Tên)* [ (P)]"""

    def __init__(self, ds_ten, kieu):
        self.kieu = kieu
        self.trie = {}
        for t in ds_ten:
            n = self.trie
            for ch in t:
                n = n.setdefault(ch, {})
            n[None] = t
        self.so = [str(d) for d in range(11)]  # sổ hầu như chỉ ghi điểm nguyên; cho điểm lẻ thì máy hay đọc nhầm 9 → 7,5

    # trạng thái: (giai_doan, vi_tri) — giai đoạn: 'dau', 'ten', 'cach', 'so', 'ngan', 'tien', 'phep', 'het'
    def dau(self):
        return ('dau', '')

    def buoc(self, st, ch):
        g, v = st
        if g == 'dau':  # đầu dòng
            if self.kieu == 'nghi' and ch == 'V':
                return ('tien', 'V')
            return self._vao_ten(ch)
        if g == 'tien':  # "V1: " hoặc "K, "
            if self.kieu == 'nghi':
                if v == 'V' and ch.isdigit():
                    return ('tien', 'V1')
                if v in ('V', 'V1') and ch == ':':
                    return ('tien', 'V1:')
                if v in ('V1', 'V1:') and ch == ' ':
                    return ('tien', 'V1: ')
                if v == 'V1: ':
                    return self._vao_ten(ch)
            else:
                if v == 'K' and ch == ',':
                    return ('tien', 'K,')
                if v in ('K', 'K,') and ch == ' ':
                    return ('tien', 'K, ')
                if v == 'K, ':
                    return self._vao_ten(ch)
            return None
        if g == 'ten':
            n = self._nut(v)
            if ch in n:
                return ('ten', v + ch)
            if self.kieu == 'diem' and len(v) == 1 and v.isupper() and ch in '. ':
                return ('tat', v + ch)  # chữ viết tắt tên đệm: "H. Hạnh", "H Hạnh" (phân biệt bạn trùng tên)
            if None in n:
                if self.kieu == 'diem' and ch == ' ':
                    return ('cach', v)
                if self.kieu == 'nghi' and ch == ',':
                    return ('ngan', '')
                if self.kieu == 'nghi' and ch == ' ':
                    return ('phep', ' ')
            return None
        if g == 'tat':
            if v.endswith('.') and ch == ' ':
                return ('tat', v + ch)
            if v.endswith(' '):
                return ('ten', ch) if ch in self.trie else None
            return None
        if g == 'cach':
            return ('so', ch) if any(s.startswith(ch) for s in self.so) else None
        if g == 'so':
            if any(s.startswith(v + ch) for s in self.so):
                return ('so', v + ch)
            if v in self.so and ch in ',;':
                return ('ngan', '')
            return None
        if g == 'ngan':
            if ch == ' ':
                return ('ngan', ' ')
            return self._vao_ten(ch) if v == ' ' else None
        if g == 'phep':
            chuoi = ' (P)'
            if chuoi.startswith(v + ch):
                return ('phep', v + ch) if v + ch != chuoi else ('het', '')
            return None
        return None

    def ket_thuc_duoc(self, st):
        g, v = st
        if g == 'het':
            return True
        if g == 'so':
            return v in self.so
        if g == 'ten':
            return self.kieu == 'nghi' and None in self._nut(v)
        return False

    def _nut(self, v):
        n = self.trie
        for ch in v:
            n = n.get(ch, {}) if isinstance(n, dict) else {}
        return n

    def _vao_ten(self, ch):
        if ch in self.trie:
            return ('ten', ch)
        if self.kieu == 'diem' and ch.isalpha() and ch.isupper():
            return ('ten', ch)  # có thể là chữ viết tắt tên đệm (xem nhánh 'tat')
        return None


def giai_ma_khuon(anh_bgr, khuon, dai_tu_do, rong=6):
    """Beam search có ràng buộc theo khuôn → (chuỗi, log-xác suất trung bình) hoặc (None, -99).
    dai_tu_do: độ dài chuỗi đọc tự do — kết quả phải dài gần như vậy (không dừng sớm sau tên đầu, không kéo dài lặp tên)."""
    lo, hi = int(0.6 * dai_tu_do), int(1.4 * dai_tu_do) + 4
    toi_da = hi + 1
    import torch
    from PIL import Image
    from vietocr.tool.translate import process_input
    p = mo_hinh(); m = p.model; vocab = p.vocab; cfg = p.config
    im = Image.fromarray(cv2.cvtColor(anh_bgr, cv2.COLOR_BGR2RGB))
    x = process_input(im, cfg['dataset']['image_height'], cfg['dataset']['image_min_width'], cfg['dataset']['image_max_width'])
    c2i = vocab.c2i
    with torch.no_grad():
        mem = m.transformer.forward_encoder(m.cnn(x))
        beams = [([vocab.go], khuon.dau(), 0.0, '')]
        xong = []
        for _ in range(toi_da):
            if not beams:
                break
            T = len(beams[0][0])
            tgt = torch.tensor([b[0] for b in beams], dtype=torch.long).T
            out, _ = m.transformer.forward_decoder(tgt, mem.repeat(1, len(beams), 1))
            lp = torch.log_softmax(out[:, -1, :], -1)
            moi = []
            for bi, (ids, st, s, chu) in enumerate(beams):
                if khuon.ket_thuc_duoc(st) and lo <= len(chu) <= hi:
                    xong.append((chu, (s + float(lp[bi, vocab.eos])) / (len(chu) + 1)))
                for ch, idx in c2i.items():
                    st2 = khuon.buoc(st, ch)
                    if st2 is None:
                        continue
                    moi.append((ids + [idx], st2, s + float(lp[bi, idx]), chu + ch))
            moi.sort(key=lambda b: b[2] / len(b[3]), reverse=True)
            beams = [b for b in moi if len(b[3]) <= hi][:rong]
    if not xong:
        return None, -99.0
    return max(xong, key=lambda x: x[1])


def tach_cum(anh_bgr):
    """Tách một dòng viết thành các cụm (theo khoảng trống rộng giữa các nét)."""
    v = anh_bgr.astype(np.int16)
    muc = ((v[:, :, 0] - v[:, :, 2] > 18) & (v[:, :, 2] < 190)).astype(np.uint8)
    cot = muc.sum(0)
    h = anh_bgr.shape[0]
    co = cot > 0
    cum, i, W = [], 0, len(cot)
    nguong = max(10, int(0.45 * h))
    while i < W:
        if co[i]:
            j = i; trong = 0; cuoi = i
            while j < W:
                if co[j]:
                    cuoi = j; trong = 0
                else:
                    trong += 1
                    if trong > nguong:
                        break
                j += 1
            if cuoi - i > 4 and muc[:, i:cuoi + 1].sum() > 25:
                cum.append((max(0, i - 4), min(W, cuoi + 5)))
            i = j
        else:
            i += 1
    return [anh_bgr[:, a:b] for a, b in cum]


# ---------------------------------------------------------------- bỏ dấu, so gần đúng
def bo_dau(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return s.replace('đ', 'd').replace('Đ', 'D').lower().strip()


def khoang_cach(a, b):
    a, b = bo_dau(a), bo_dau(b)
    if a == b:
        return 0
    d = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, cb in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (ca != cb))
    return d[len(b)]


def ghep_ten(chu, ds_ten):
    """Tên đọc được → tên gọi gần nhất trong lớp (None nếu quá xa). Trả (tên, chắc chắn)."""
    if not chu or not ds_ten:
        return None, False
    tot = min(ds_ten, key=lambda t: (khoang_cach(chu, t), abs(len(t) - len(chu))))
    kc = khoang_cach(chu, tot)
    nguong = 0 if len(bo_dau(chu)) <= 2 else (1 if len(bo_dau(chu)) <= 4 else 2)
    if kc > nguong:
        return None, False
    exact = chu.strip().lower() == tot.lower()
    return tot, exact or kc == 0


# ---------------------------------------------------------------- bố cục trang
def gom(pr, ng):
    xs, i = [], 0
    while i < len(pr):
        if pr[i] > ng:
            j = i
            while j < len(pr) and pr[j] > ng:
                j += 1
            xs.append(((i + j) // 2, j - i))
            i = j
        else:
            i += 1
    return xs


def duong_ke(mask, doc=True, dai=0.25):
    """Các đường kẻ (chịu nghiêng): thành phần liên thông dài → (vị trí giữa, hệ số a, c, đầu, cuối).
    doc=True: x = a*y + c ; doc=False: y = a*x + c."""
    H, W = mask.shape
    n, nhan, tk, _ = cv2.connectedComponentsWithStats(mask)
    ra = []
    for i in range(1, n):
        x, y, w, h, _ = tk[i]
        if (h if doc else w) < dai * (H if doc else W):
            continue
        ys, xs = np.nonzero(nhan[y:y + h, x:x + w] == i)
        ys, xs = ys + y, xs + x
        if len(xs) > 4000:
            k = np.random.RandomState(0).choice(len(xs), 4000, replace=False); ys, xs = ys[k], xs[k]
        if doc:
            a, c = np.polyfit(ys, xs, 1); giua = a * (H / 2) + c; ra.append([giua, a, c, y, y + h])
        else:
            a, c = np.polyfit(xs, ys, 1); giua = a * (W / 2) + c; ra.append([giua, a, c, x, x + w])
    ra.sort(key=lambda t: t[0])
    gop = []
    for t in ra:  # gộp đoạn đứt của cùng một đường
        if gop and abs(t[0] - gop[-1][0]) < 14:
            if (t[4] - t[3]) > (gop[-1][4] - gop[-1][3]):
                t = [t[0], t[1], t[2], min(t[3], gop[-1][3]), max(t[4], gop[-1][4])]; gop[-1] = t
            else:
                gop[-1][3] = min(t[3], gop[-1][3]); gop[-1][4] = max(t[4], gop[-1][4])
            continue
        gop.append(list(t))
    return gop


def cat_qua_cot_thu(hm, d, xa, xb_, ty_le=0.7):
    """Đường ngang có THẬT SỰ kẻ ngang qua cột "Thứ" không (ranh ngày) — đường kẻ tiết dính vào nền tối mép ảnh thì không (1.30.2)."""
    H, W = hm.shape
    xa, xb_ = int(max(0, xa)), int(min(W - 1, xb_))
    if xb_ - xa < 10:
        return True
    co = 0
    for x in range(xa, xb_ + 1):
        y = int(round(d[1] * x + d[2]))
        if hm[max(0, y - 8):min(H, y + 9), x].any():  # ±8 px: mép sổ cong
            co += 1
    return co >= ty_le * (xb_ - xa + 1)


def chia_ngay_deu(hm, ngang, v5, v56, H):
    """Ảnh chụp lẹm cả cột Thứ (không có đường nào để nhận ranh ngày) → chia ngày theo BỀ CAO (1.32.0).
    Trong cột 5 chỉ các đường IN của bảng (ranh ngày, ranh sáng/chiều) chạy suốt bề ngang; đường kẻ giấy thì đứt. Hàng số "5 | 6" dưới
    tiêu đề thấp hơn một dòng tiết → đường ngay dưới nó là ĐỈNH bảng; đường in kế tiếp (ranh sáng/chiều, cách nửa ngày) cho bề cao một ngày.
    → [(tren, duoi)] — mỗi ngày 8 dòng tiết, bám theo đường in gần nhất; [] nếu không đủ dấu hiệu."""
    xm = (v5[0] + v56[0]) / 2
    xa, xb_ = v5[0] + 15, v56[0] - 15
    manh = sorted(((y_tai(d, xm), d) for d in ngang if cat_qua_cot_thu(hm, d, xa, xb_, 0.9)), key=lambda t: t[0])
    ys = [t[0] for t in manh]
    dinh = None
    for i in range(1, len(ys)):
        j = next((j for j in range(i + 1, len(ys)) if ys[j] - ys[i] >= 0.08 * H), None)
        if j is None:
            break
        g = ys[j] - ys[i]
        if g > 0.3 * H:
            continue
        p = g / 4
        if 0.4 * p <= ys[i] - ys[i - 1] <= 0.95 * p:  # hàng số thứ tự cột thấp hơn một dòng tiết
            dinh = (i, g)
            break
    if not dinh:
        return []
    i, g = dinh
    D = 2 * g
    a = manh[i][1][1]

    def duong(t):
        m = min(manh, key=lambda m_: abs(m_[0] - t))
        if abs(m[0] - t) <= 0.12 * D:
            return m[1]
        return [t, a, t - a * xm, 0, v56[0] * 2]
    ra = []
    for k in range(3):
        t = ys[i] + k * D
        if H - 4 - t < 0.45 * D:
            break
        ra.append((duong(t), duong(t + D)))
    return ra


NGAY_TREN_COT5 = 0.64  # 1.46.2: bề cao một ngày ≈ 0,64 bề rộng cột 5 (đo 1002 ngày trên ảnh thật: 90% nằm trong 0,60–0,67)


def chon_v56(doc, giua, W):
    """Chọn đường ranh cột 5 | 6 (1.46.2). Ảnh chụp dính cả trang bên phải thì mép gáy sổ là đường dài nhất → trước đây bị lấy nhầm,
    lệch hẳn một cột. Nay ưu tiên đường mà bên phải có mép cột 6 cách 0,7–1,4 bề rộng cột 5; không đường nào đạt thì lấy đường dài nhất."""
    xep = sorted(giua, key=lambda d: d[3] - d[4])
    for c in xep:
        trai = [d for d in doc if d[0] < c[0] - 0.12 * W]
        if not trai:
            continue
        r5 = c[0] - trai[-1][0]
        if any(c[0] + 0.7 * r5 < d[0] < c[0] + 1.4 * r5 for d in doc):
            return c
    return xep[0]


def sua_khung_ngay(ngay, hm, ngang, v5, v56):
    """Sửa khung ngày theo bề cao chuẩn (1.46.2 — sếp nhắc: Thứ Hai chỉ ô Thứ Hai, không lẫn Thứ Ba, Thứ Tư).
    - Khung cao gấp 2–3 lần một ngày (đường ranh ngày ở cột Thứ mờ / đứt nên máy không thấy) → tách, mỗi chỗ tách bám đúng đường IN
      kẻ ngang suốt cột 5 gần vị trí dự kiến; không thấy đường in thì giữ nguyên (không đoán bừa).
    - Nhiều khung liền nhau chỉ cao nửa ngày (nhận nhầm ranh buổi Sáng | Chiều là ranh ngày) → gộp từng cặp.
    Trả lại đúng danh sách cũ (cùng đối tượng) nếu không phải sửa."""
    xm = (v5[0] + v56[0]) / 2
    D = NGAY_TREN_COT5 * (v56[0] - v5[0])
    if D <= 0:
        return ngay
    cao = lambda t, b: y_tai(b, xm) - y_tai(t, xm)
    in_ = [d for d in ngang if cat_qua_cot_thu(hm, d, v5[0] + 15, v56[0] - 15, 0.85)]
    # trong ảnh có sẵn một ngày đúng bề cao chuẩn → đã chắc tỉ lệ, được phép tách đều khi không thấy đường in
    co_thuoc = any(0.85 * D <= cao(t, b) <= 1.15 * D for t, b in ngay)
    ra, sua = [], False
    for tren, duoi in ngay:
        h = cao(tren, duoi)
        n = int(round(h / D))
        if n >= 2 and 0.8 <= h / (n * D) <= 1.2:
            buoc, y0, moc = h / n, y_tai(tren, xm), [tren]
            for k in range(1, n):
                t = y0 + k * buoc
                m = min(in_, key=lambda d: abs(y_tai(d, xm) - t), default=None)
                if m is None or abs(y_tai(m, xm) - t) > 0.15 * buoc:
                    if not (co_thuoc and 0.88 <= h / (n * D) <= 1.12):
                        moc = None
                        break
                    f = k / n  # đường ảo nội suy giữa hai ranh
                    m = [tren[j] + (duoi[j] - tren[j]) * f for j in range(3)] + [min(tren[3], duoi[3]), max(tren[4], duoi[4])]
                moc.append(m)
            if moc:
                moc.append(duoi)
                ra += list(zip(moc, moc[1:]))
                sua = True
                continue
        ra.append((tren, duoi))
    # gộp nửa ngày: cần ≥ 2 khung liền nhau đều 0,3–0,65 ngày và cộng lại vừa một ngày
    nua = lambda p: 0.3 * D <= cao(*p) <= 0.65 * D
    if sum(1 for p in ra if nua(p)) >= 2:
        gop, i = [], 0
        while i < len(ra):
            if i + 1 < len(ra) and nua(ra[i]) and nua(ra[i + 1]) and 0.8 * D <= cao(ra[i][0], ra[i + 1][1]) <= 1.2 * D:
                gop.append((ra[i][0], ra[i + 1][1]))
                i += 2
                sua = True
            else:
                gop.append(ra[i])
                i += 1
        ra = gop
    return ra if sua else ngay


def bo_cuc(im):
    """→ dict các đường: v5 (đầu cột 5), v56 (ranh 5|6), vphai, vbang (khung trái), vthu (sau cột Thứ), ranh (các ranh ngày). Mỗi đường (giua, a, c, ...)."""
    H, W = im.shape[:2]
    r = im[:, :, 2]  # kênh đỏ: đường kẻ xanh lục, mực xanh hiện đậm
    b = cv2.adaptiveThreshold(r, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 8)
    # 1.31.1: ảnh chụp NGHIÊNG nhiều (VD 10A1 tuần 1.1) thì đường kẻ dọc lệch vài điểm ảnh mỗi đoạn → cách dò cũ (đoạn thẳng đứng
    # H/30) không thấy. Thử cách cũ trước; thiếu cột thì dò lại: làm dày nét theo chiều ngang + đoạn dò ngắn H/80 (chịu nghiêng ~1/8).
    def doc_doc(day, k):
        bb = cv2.dilate(b, np.ones((1, day), np.uint8)) if day > 1 else b
        vv = cv2.morphologyEx(bb, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, H // k)))
        return cv2.dilate(vv, np.ones((9, 3), np.uint8))
    # 1.32.0: ảnh chụp LẸM MÉP TRÁI (khung bảng ra ngoài ảnh, cột Thứ chỉ còn một phần hoặc mất hẳn) trước đây bị báo lỗi vì đòi đủ 6 đường
    # kẻ bên trái. Nay chỉ cần thấy cột 5: có ≥ 5 đường thì khung trái ảo nằm ngoài ảnh; ít hơn thì chia ngày theo bề cao (chia_ngay_deu).
    tot = None
    for day, k in ((1, 30), (3, 80), (5, 60)):
        v = doc_doc(day, k)
        doc = duong_ke(v, True, 0.25)
        giua = [d for d in doc if 0.45 * W < d[0] < 0.85 * W]
        if not giua:
            continue
        v56 = chon_v56(doc, giua, W)
        trai = [d for d in doc if d[0] < v56[0] - 0.12 * W]
        if tot is None or len(trai) > len(tot[2]):
            tot = (v, doc, trai, v56)
        if len(trai) >= 6:
            break
    if tot is None:
        raise ValueError('Không thấy đường kẻ giữa cột "Tên học sinh nghỉ" và cột "Kiểm tra" — chụp thẳng, đủ trang')
    v, doc, trai, v56 = tot
    if not trai:
        raise ValueError('Không thấy cột "Tên học sinh nghỉ" — chụp rộng hơn, thấy cả cột Môn học và Tiết theo KHDH')
    v5 = trai[-1]
    co_thu = len(trai) >= 5  # còn thấy (một phần) cột Thứ
    if co_thu:
        vthu = trai[-5]
        vbang = trai[-6] if len(trai) >= 6 else [-40.0, 0.0, -40.0, 0.0, float(H)]  # khung trái ngoài mép ảnh → coi như sát mép
    else:
        vthu = vbang = None
    # mép phải cột 6: vạch dọc cách ranh 5|6 khoảng 0,7–1,4 lần bề rộng cột 5 (1.30.2: ảnh chụp kèm trang bên, mép cong
    # thì vạch ngắn → dò lại với ngưỡng thấp; vẫn không thấy thì ước theo tỉ lệ cột của sổ, không cắt lẫn sang trang bên)
    rong5 = v56[0] - v5[0]
    trong_khoang = lambda ds: [d for d in ds if v56[0] + 0.7 * rong5 < d[0] < v56[0] + 1.4 * rong5]
    phai = trong_khoang(doc) or sorted(trong_khoang(duong_ke(v, True, 0.1)), key=lambda d: d[3] - d[4])
    if phai:
        vphai = phai[0]
    else:
        xp = min(W - 5, v56[0] + 1.02 * rong5)
        vphai = [xp, 0, xp, 0, H]
    hm = cv2.morphologyEx(b, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (W // 40, 1)))
    hm = cv2.dilate(hm, np.ones((3, 9), np.uint8))
    ngang = duong_ke(hm, False, 0.04)
    xb = lambda d, y: d[1] * y + d[2]
    ngay = []
    if co_thu:
        # ranh ngày: đường ngang cắt ngang qua cả cột "Thứ"
        ranh = []
        for d in ngang:
            yg = d[1] * xb(vbang, H / 2) + d[2]
            xt = max(0.0, xb(vbang, yg))  # 1.31.1: khung trái chạy ra ngoài mép ảnh (chụp sát mép, VD 10A1 tuần 1.2) → tính từ mép ảnh
            if d[3] <= xt + max(15, 0.05 * W) and d[4] >= xb(vthu, yg) - 15 and cat_qua_cot_thu(hm, d, xt + 12, xb(vthu, yg) - 12):
                ranh.append(d)
        ys = [d[1] * xb(v5, H / 2) + d[2] for d in ranh]
        cap = sorted(zip(ys, range(len(ranh))))
        khoang = [(cap[i][1], cap[i + 1][1], cap[i + 1][0] - cap[i][0]) for i in range(len(cap) - 1)]
        if khoang:
            # 1.46.2: khung dài nhất có thể đang trùm 2–3 ngày → không lấy nó làm mốc lọc (sẽ bỏ mất ngày đúng còn lại)
            lon = min(max(k[2] for k in khoang), 1.15 * NGAY_TREN_COT5 * (v56[0] - v5[0]))
            chon = [(i, j, k) for i, j, k in khoang if k > 0.6 * lon]
            ngay = [(ranh[i], ranh[j]) for i, j, k in chon]
            ngay2 = sua_khung_ngay(ngay, hm, ngang, v5, v56)
            da_sua = ngay2 is not ngay
            if da_sua:  # 1.46.2: đã tách / gộp theo bề cao chuẩn một ngày → bỏ qua phần sửa ngày đầu bên dưới
                ngay = ngay2
                cao = [y_tai(b_, xb(v5, H / 2)) - y_tai(t_, xb(v5, H / 2)) for t_, b_ in ngay]
                chon = [(0, 0, c_) for c_ in cao]
            if len(chon) > 1 and not da_sua:  # ngày đầu dài quá (không thấy đường kẻ dưới dòng tiêu đề) → lấy từ ranh dưới lùi lên bằng một ngày (1.30.2)
                tb = sorted(k for _, _, k in chon[1:])[len(chon[1:]) // 2]
                if chon[0][2] > 1.3 * tb:
                    d = ranh[chon[0][1]]
                    ngay[0] = ([d[0] - tb, d[1], d[2] - tb, d[3], d[4]], d)
            # 1.31.1: ngày CUỐI bị ảnh cắt ngang (chụp không hết trang, VD 10A1 tuần 1.2 Thứ Tư) — không có ranh dưới → vẫn lấy
            # phần còn lại tới mép ảnh nếu dài ≥ 0,45 một ngày (đủ thấy các dòng đầu), để tab ngày đó có ảnh.
            # 1.32.0: chỉ cần cột 5 (v5) còn kéo dài xuống — đường kẻ cột Thứ hay bị bóng đổ làm đứt (VD 10A1 tuần 2 mất Thứ Tư).
            tb = sorted(k for _, _, k in chon)[len(chon) // 2]
            d = ngay[-1][1]; yd = y_tai(d, xb(v5, H / 2))
            con = H - 4 - yd
            if con >= 0.45 * tb and max(v5[4], v56[4]) > yd + 0.35 * tb:  # khung bảng còn kéo dài xuống dưới (không phải lề cuối trang)
                dd = min(tb, con)
                ngay.append((d, [d[0] + dd, d[1], d[2] + dd, d[3], d[4]]))
    chac_thu = bool(ngay)
    if not ngay:  # 1.32.0: không có cột Thứ để nhận ranh ngày → chia theo bề cao (mỗi ngày 8 dòng tiết)
        ngay = chia_ngay_deu(hm, ngang, v5, v56, H)
        if not ngay:
            raise ValueError('Không chia được các ngày trong trang — chụp thấy cả hàng số "5 | 6" phía trên bảng và vài dòng của ngày đầu')
    # 1.46.2: bỏ khung KHÔNG có dòng kẻ tiết (ảnh chụp dọc lẫn cây cối, nền bàn ngoài trang): ngày thật có ~7 dòng kẻ ngang qua cột 5.
    # Chỉ bỏ khi trong cùng ảnh có ngày khác thấy rõ ≥ 6 dòng (ảnh mờ toàn trang thì giữ nguyên). Trước đây khung lá cây bị gán
    # "Thứ Ba", "Thứ Tư" và đè ảnh thật của ngày đó.
    xm = (v5[0] + v56[0]) / 2

    def so_dong(t, d_):
        y0, y1 = y_tai(t, xm), y_tai(d_, xm)
        return sum(1 for l in ngang if y0 + 0.04 * (y1 - y0) < y_tai(l, xm) < y1 - 0.04 * (y1 - y0)
                   and cat_qua_cot_thu(hm, l, v5[0] + 10, v56[0] - 10, 0.5))
    y_dau = min(v5[3], v56[3])  # chỗ đường kẻ cột 5 / ranh 5|6 bắt đầu = đỉnh bảng

    def ngoai_bang(t, d_):  # quá nửa khung nằm phía trên đỉnh bảng
        y0, y1 = y_tai(t, xm), y_tai(d_, xm)
        return min(y1, y_dau) - y0 > 0.5 * (y1 - y0)
    dem = [so_dong(t, d_) for t, d_ in ngay]
    if dem and max(dem) >= 6:
        giu = [p for p, k in zip(ngay, dem) if k >= 3 or not ngoai_bang(*p)]
        ngay = giu or ngay
    return {'v5': v5, 'v56': v56, 'vphai': vphai, 'vbang': vbang, 'vthu': vthu, 'ngay': ngay, 'co_thu': chac_thu}


def x_tai(d, y):
    return d[1] * y + d[2]


def y_tai(d, x):
    return d[1] * x + d[2]


def dong_chu(im, x0, x1, y0, y1, cao_dong=None):
    """Các dòng chữ viết tay (mực xanh) trong vùng → [(y, x0, x1, ảnh cắt)], mỗi phần tử đúng MỘT dòng viết."""
    vung = im[y0:y1, x0:x1].astype(np.int16)
    if vung.size == 0:
        return []
    bl, rd = vung[:, :, 0], vung[:, :, 2]
    muc = ((bl - rd > 18) & (rd < 190)).astype(np.uint8) * 255
    muc = cv2.morphologyEx(muc, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    noi = cv2.dilate(muc, cv2.getStructuringElement(cv2.MORPH_RECT, (90, 5)))
    n, _, tk, _ = cv2.connectedComponentsWithStats(noi)
    hop = []
    for i in range(1, n):
        x, y, w, h, _ = tk[i]
        if h < 14 or w < 18 or muc[y:y + h, x:x + w].sum() / 255 < 60:
            continue
        hop.append([x, y, x + w, y + h])
    hop.sort(key=lambda t: t[1])
    gop = []
    for t in hop:  # các mẩu cùng một dòng → một hộp
        for c in gop:
            ov = min(t[3], c[3]) - max(t[1], c[1])
            if ov > 0.5 * min(t[3] - t[1], c[3] - c[1]):
                c[:] = [min(c[0], t[0]), min(c[1], t[1]), max(c[2], t[2]), max(c[3], t[3])]
                break
        else:
            gop.append(t)
    if not gop:
        return []
    cao = cao_dong or sorted(t[3] - t[1] for t in gop)[len(gop) // 2]
    tach = []
    hang_doi = list(gop)
    while hang_doi:  # hộp cao gấp rưỡi một dòng kẻ: cắt tại chỗ ít mực nhất (lặp tới khi vừa một dòng)
        t = hang_doi.pop(0)
        h = t[3] - t[1]
        if h > max(1.5 * cao, 40):
            pr = muc[t[1]:t[3], t[0]:t[2]].sum(1)
            lo, hi = int(min(h * 0.35, cao * 0.6)), int(max(h * 0.65, h - cao * 0.6))
            k = lo + int(np.argmin(pr[lo:hi]))
            hang_doi[:0] = [[t[0], t[1], t[2], t[1] + k], [t[0], t[1] + k, t[2], t[3]]]
        else:
            tach.append(t)
    ra = []
    for x, y, x2, y2 in sorted(tach, key=lambda t: t[1]):
        p = 9
        ra.append((y0 + (y + y2) / 2, x0 + x, x0 + x2, im[max(0, y0 + y - p):y0 + y2 + p, max(0, x0 + x - p):x0 + x2 + p].copy()))
    return ra


def vung_cot(im, tren, duoi, trai, phai, le=5):
    """Cắt vùng giữa hai ranh ngày và hai đường dọc (lấy phần trong, bù nghiêng gần đúng)."""
    xm = (x_tai(trai, 0) + x_tai(phai, 0)) / 2
    y0 = int(max(y_tai(tren, x_tai(trai, 0)), y_tai(tren, x_tai(phai, 0)))) + le
    y1 = int(min(y_tai(duoi, x_tai(trai, 0)), y_tai(duoi, x_tai(phai, 0)))) - le
    ym = (y0 + y1) / 2
    x0 = int(max(x_tai(trai, y0), x_tai(trai, y1))) + le
    x1 = int(min(x_tai(phai, y0), x_tai(phai, y1))) - le
    return x0, x1, y0, y1


THU_CHU = {'hai': 2, 'ba': 3, 'tu': 4, 'nam': 5, 'sau': 6, 'bay': 7}


def doc_thu(im, tren, duoi, vbang, vthu):
    """Đọc chữ in "Thứ …" ở cột đầu của một ngày → 2..7 hoặc None.
    1.31.1: ảnh nghiêng / sáng (VD 10A1 tuần 1) — lấy bề ngang cột Thứ theo TỪNG DÒNG (không cắt mất nửa chữ), ngưỡng đen theo Otsu."""
    H, W = im.shape[:2]
    if vbang is None or vthu is None:  # 1.32.0: ảnh lẹm mất cả cột Thứ — không có chữ "Thứ …" để đọc
        return None
    _, _, y0, y1 = vung_cot(im, tren, duoi, vbang, vthu)
    if y1 - y0 < 20:
        return None
    xa = int(max(0, min(x_tai(vbang, y0), x_tai(vbang, y1))))
    xb_ = int(min(W, max(x_tai(vthu, y0), x_tai(vthu, y1))))
    if xb_ - xa < 30:
        return None
    g = cv2.cvtColor(im[y0:y1, xa:xb_], cv2.COLOR_BGR2GRAY)
    t, _ = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    for nguong in (110, min(150, t)):
        b = (g < nguong).astype(np.uint8)
        for r in range(b.shape[0]):  # chỉ giữ phần giữa hai đường dọc ở đúng dòng đó
            l = int(x_tai(vbang, y0 + r)) - xa + 7; h = int(x_tai(vthu, y0 + r)) - xa - 7
            b[r, :max(0, l)] = 0; b[r, max(0, h):] = 0
        for y, d in gom(b.sum(1), max(3, (xb_ - xa) * 0.03)):
            if d < 12:
                continue
            a0, a1 = max(0, y - d // 2 - 6), min(g.shape[0], y + d // 2 + 6)
            ym = y0 + y
            c0 = int(max(0, x_tai(vbang, ym) + 4)); c1 = int(min(W, x_tai(vthu, ym) - 4))
            if c1 - c0 < 20:
                continue
            txt, _ = doc_chu(im[y0 + a0:y0 + a1, c0:c1])
            m = re.search(r'thu\s*(\w+)', bo_dau(txt))
            if m and m.group(1) in THU_CHU:
                return THU_CHU[m.group(1)]
    return None


def lam_sach(c):
    """Chỉ giữ nét mực xanh (chữ đen trên nền trắng, bỏ đường kẻ ô)."""
    v = c.astype(np.int16)
    m = (v[:, :, 0] - v[:, :, 2] > 18) & (v[:, :, 2] < 190)
    g = np.full(c.shape[:2], 255, np.uint8)
    g[m] = 40
    g = cv2.GaussianBlur(g, (3, 3), 0)
    return cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)


def doc_trang(im):
    """→ (bố cục, [{thu, c5: [(y, chữ, xs)], c6: [...]}])"""
    bc = bo_cuc(im)
    ra = []
    for tren, duoi in bc['ngay']:
        n = {'thu': doc_thu(im, tren, duoi, bc['vbang'], bc['vthu']), 'c5': [], 'c6': []}
        for k, (tr, ph) in (('c5', (bc['v5'], bc['v56'])), ('c6', (bc['v56'], bc['vphai']))):
            x0, x1, y0, y1 = vung_cot(im, tren, duoi, tr, ph)
            cao_dong = (y_tai(duoi, x0) - y_tai(tren, x0)) / 8  # mỗi ngày 8 dòng tiết
            for y, a, b_, cat in dong_chu(im, x0, x1, y0, y1, cao_dong):
                t, p = doc_chu(cat)
                bt, xem = [], None
                if k == 'c6':  # cột điểm: thêm cách cắt cao hơn (khỏi mất nét "T", "H") và bản làm sạch nền (1.28.0)
                    yy, nua = int(y), int(cao_dong * 0.6)
                    cao = im[max(0, yy - nua):yy + nua, max(0, int(a) - 12):int(b_) + 12].copy()
                    if cao.size:
                        bt = [cao, lam_sach(cao)]
                    xem = im[max(0, yy - int(cao_dong)):yy + int(cao_dong * 0.8), max(0, int(a) - 12):min(im.shape[1], int(b_) + 30)].copy()  # ảnh cho người soát: rộng hơn, đủ nét trên
                n[k].append((int(y), t, round(p, 2), cat, bt, xem))
        ra.append(n)
    return bc, ra


def giong(a, b):
    """Tỉ lệ khác nhau (0 = y hệt) giữa hai chuỗi, bỏ dấu và khoảng trắng."""
    a = re.sub(r'\s+', '', bo_dau(a)); b = re.sub(r'\s+', '', bo_dau(b))
    return khoang_cach(a, b) / max(1, len(a), len(b))


def co_trong(ten, tu_do):
    """Tên có xuất hiện (gần đúng) trong chuỗi đọc tự do không — để đánh giá độ chắc."""
    for w in re.findall(r'[^\W\d_]+', tu_do):
        if khoang_cach(w, ten) <= max(1, len(bo_dau(ten)) // 3):
            return True
    return False


def doc_dong_khuon(cat, tu_do, khuon, ds_ten, bien_the=()):
    """Đọc một dòng theo khuôn; trả [] nếu dòng không phải danh sách tên (kết quả lệch xa chữ đọc tự do).
    bien_the: các cách cắt khác của CÙNG dòng (cắt cao hơn, làm sạch nền) — đọc cả, giữ cách giống ảnh nhất (1.28.0)."""
    chu_cai = [c for c in bo_dau(tu_do) if c.isalpha() and c not in 'vont']
    if len(chu_cai) < 2:
        return None, []  # "V0", "Vo", "Vnt"…
    if khuon.kieu == 'diem' and not re.search(r'\d', tu_do):
        return None, []
    nguong = 0.72 if khuon.kieu == 'diem' else 0.62
    tot = None
    for c in (cat,) + tuple(bien_the):
        t = tu_do if c is cat else doc_chu(c)[0]
        kq_, s_ = giai_ma_khuon(c, khuon, max(len(t), len(tu_do)))
        if not kq_ or s_ < -2.4 or giong(kq_, t) > nguong:
            continue
        if tot is None or s_ > tot[1]:
            tot = (kq_, s_, c, t)
    if tot is None:
        return None, []
    kq, s, cat, tu_do = tot
    ra = []
    if khuon.kieu == 'nghi':
        if not re.search(r'[VvPp,(]', tu_do) and not any(co_trong(t.strip(), tu_do) for t in re.sub(r'^V\d?:?\s*', '', kq).replace(' (P)', '').split(',')):
            return kq, []  # dòng không có dấu hiệu danh sách vắng (VD "nt" đọc thành chữ lạ)
        co_phep = '(P)' in kq or bool(re.search(r'[(\s][Pp]\)?\s*$|\([Pp]', tu_do))
        than = re.sub(r'^V\d?:?\s*', '', kq).replace(' (P)', '')
        for ten in [x.strip() for x in than.split(',') if x.strip()]:
            ra.append({'ten': ten, 'viet_tat': '', 'cot': 'nghi', 'loai': 'vang_co_phep' if co_phep else 'vang_khong_phep', 'diem': None,
                       'ghi_chu': '', 'chac_chan': co_trong(ten, tu_do) and s > -1.6, 'doc': tu_do})
    else:
        tien = ''  # "K." đầu dòng được đọc như chữ viết tắt (nhánh 'tat' của khuôn)
        muc = []
        for phan in re.split(r'[,;]', kq):
            m = re.match(r'\s*(?:([^\W\d_])\.?\s+)?([^\W\d_]+)\s(\d{1,2})\s*$', phan)
            if m:
                muc.append((m.group(1) or '', m.group(2), m.group(3)))
        muc, bien, uv = chinh_theo_ngu_canh(cat, muc, ds_ten, tien)
        kq = tien + ', '.join(f'{(v + ". ") if v else ""}{t} {d}' for v, t, d in muc)
        for (vt, ten, d), b, u in zip(muc, bien, uv):
            ra.append({'ten': ten, 'viet_tat': vt, 'cot': 'danh_gia', 'loai': 'diem', 'diem': float(d),
                       'ghi_chu': '', 'chac_chan': co_trong(ten, tu_do) and b > 0.4, 'doc': tu_do, 'ung_vien': u})
    return kq, ra


def chinh_theo_ngu_canh(cat, muc, ds_ten, tien='', vong=2):
    """Với từng mục (viết tắt, tên, điểm): thử mọi tên trong lớp và mọi điểm 0–10, chấm CẢ DÒNG, giữ phương án giống ảnh nhất.
    Trả (mục đã chỉnh, độ cách biệt với phương án nhì của từng mục — lớn = chắc, 3 tên giống nhất của từng mục)."""
    muc = list(muc)
    if not muc:
        return muc, [], []
    bien = [0.0] * len(muc)
    uv = [[] for _ in muc]
    chuoi = lambda ds: tien + ', '.join(f'{(v + ". ") if v else ""}{t} {d}' for v, t, d in ds)
    for _ in range(vong):
        for i in range(len(muc)):
            vt, _t, d0 = muc[i]
            uv_ten = [muc[:i] + [(vt, t, d0)] + muc[i + 1:] for t in ds_ten]
            s = cham_chuoi(cat, [chuoi(x) for x in uv_ten])
            th = sorted(range(len(s)), key=lambda k: -s[k])
            muc[i] = (vt, ds_ten[th[0]], d0)
            uv[i] = [ds_ten[k] for k in th[:3]]
            b_ten = (s[th[0]] - s[th[1]]) * len(chuoi(muc)) if len(th) > 1 else 9
            uv_so = [muc[:i] + [(vt, muc[i][1], str(d))] + muc[i + 1:] for d in range(11)]
            s = cham_chuoi(cat, [chuoi(x) for x in uv_so])
            th = sorted(range(len(s)), key=lambda k: -s[k])
            muc[i] = (vt, muc[i][1], str(th[0]))
            b_so = (s[th[0]] - s[th[1]]) * len(chuoi(muc))
            bien[i] = min(b_ten, b_so)
    return muc, bien, uv


# ---------------------------------------------------------------- hiểu chữ đọc được
BO_QUA = {'v', 'vo', 'v0', 'vang', 'nt', 'p', 'kt', 'k', 'tt', 'hs', 'hoc', 'sinh', 'kiem', 'tra', 'thuong', 'xuyen', 'diem', 'lop'}


def hieu_nghi(chu, ds_ten, xs):
    """Cột 5: "V1: Tài (P)", "V2: Uyên, Huy (P)" → [mục vắng] (chỉ tên khớp danh sách lớp)."""
    t = re.sub(r'\b[Vv]\s*\d?\s*[:.]', ' ', chu)
    co_phep = bool(re.search(r'\(\s*[Pp]\s*\)|\b[Pp]\b|[Pp]\)', chu))
    ra = []
    for tu in re.findall(r'[^\W\d_]{2,}', t):
        if bo_dau(tu) in BO_QUA:
            continue
        ten, chac = ghep_ten(tu, ds_ten)
        if ten:
            ra.append({'ten': ten, 'viet_tat': '', 'cot': 'nghi', 'loai': 'vang_co_phep' if co_phep else 'vang_khong_phep', 'diem': None,
                       'ghi_chu': '', 'chac_chan': bool(chac and xs >= 0.6), 'doc': tu})
    return ra


def hieu_diem(chu, ds_ten, xs):
    """Cột 6: "Đan 7, Trà 8; Hạnh 9" → [mục điểm]. Tên không khớp lớp vẫn trả (chac_chan = false) để người nhập xem."""
    ra = []
    for m in re.finditer(r'([^\W\d_][^\W\d_.]*(?:\s*\.?\s*[^\W\d_]+){0,2})\s*[:\-]?\s*(\d{1,2}(?:[.,]\d{1,2})?)', chu):
        cum = m.group(1).strip()
        so = float(m.group(2).replace(',', '.'))
        if so > 10:
            continue
        tu = [w for w in re.split(r'[\s.]+', cum) if w]
        if not tu:
            continue
        ten_doc = tu[-1]
        if bo_dau(ten_doc) in BO_QUA:
            continue
        viet_tat = ''.join(w[0] for w in tu[:-1] if len(w) <= 2 and bo_dau(w) not in BO_QUA)
        ten, chac = ghep_ten(ten_doc, ds_ten)
        ra.append({'ten': (viet_tat + ' ' if viet_tat else '') + (ten or ten_doc), 'viet_tat': viet_tat, 'cot': 'danh_gia', 'loai': 'diem', 'diem': so,
                   'ghi_chu': '' if ten else 'máy đọc được "' + ten_doc + '"', 'chac_chan': bool(ten and chac and xs >= 0.7), 'doc': cum + ' ' + m.group(2)})
    return ra


def lam_ro(c):
    """Ảnh cắt cho người xem: tăng tương phản (CLAHE trên độ sáng) và làm nét, chữ mực xanh rõ hơn trên nền giấy (1.30.2)."""
    lab = cv2.cvtColor(c, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    l = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(l)
    c2 = cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)
    mo = cv2.GaussianBlur(c2, (0, 0), 1.6)
    return cv2.addWeighted(c2, 1.6, mo, -0.6, 0)


def anh_nho(c, rong=640, cl=None):
    """Ảnh một dòng → data URL JPEG nhỏ (≤ 640 px ngang)."""
    import base64
    if c.shape[1] > rong:
        c = cv2.resize(c, (rong, max(1, int(c.shape[0] * rong / c.shape[1]))), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode('.jpg', c, [cv2.IMWRITE_JPEG_QUALITY, cl or (72 if rong <= 640 else 80)])
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.tobytes()).decode() if ok else ''


def doc_anh(duong_dan, ds_ten, thu_dau=None):
    im = cv2.imread(duong_dan)
    if im is None:
        raise ValueError('Không mở được ảnh')
    _, trang = doc_trang(im)
    # thứ của từng ngày: đọc chữ in; thiếu thì suy theo ngày bên cạnh, rồi theo thứ tự ảnh
    biet = [i for i, n in enumerate(trang) if n['thu']]
    if biet:
        i0 = biet[0]
        for i, n in enumerate(trang):
            n['thu'] = n['thu'] or trang[i0]['thu'] + (i - i0)
    else:
        for i, n in enumerate(trang):
            n['thu'] = (thu_dau or 2) + i
    ngay, dong = [], []
    k5, k6 = Khuon(ds_ten, 'nghi'), Khuon(ds_ten, 'diem')
    for n in trang:
        muc = []
        for cot, khuon in (('c5', k5), ('c6', k6)):
            for _, t, xs, cat, bt, xem in n[cot]:
                kq, ds = doc_dong_khuon(cat, t, khuon, ds_ten, bt) if ds_ten else (None, [])
                d = {'thu': n['thu'], 'cot': 5 if cot == 'c5' else 6, 'chu': t, 'khuon': kq if ds else None, 'xs': xs}
                if cot == 'c6' and (ds or re.search(r'\d', t)):
                    d['anh'] = anh_nho(xem if xem is not None and xem.size else cat)  # ảnh cắt của dòng để người nhập soát ngay cạnh kết quả (1.28.0)
                for m in ds:
                    m['dong_i'] = len(dong)
                muc += ds
                dong.append(d)
        thay, gon = set(), []
        for m in muc:  # một bạn vắng chỉ tính một lần trong ngày
            k = (m['ten'], m['loai']) if m['loai'].startswith('vang') else None
            if k and k in thay:
                continue
            if k:
                thay.add(k)
            gon.append(m)
        if 2 <= n['thu'] <= 7:
            ngay.append({'thu': n['thu'], 'ngay_thang': '', 'muc': gon})
    return {'ngay': ngay, 'dong': dong}


def khung_cat(im, tren, duoi, trai, phai, le_trai=6, le_phai=10, le_doc=8):
    """Cắt phần ảnh giữa hai ranh ngày và hai đường dọc, NẮN THẲNG theo độ nghiêng của ảnh chụp (1.32.0): ảnh nghiêng thì khung chữ nhật
    cũ lẹm sang dòng của ngày kế bên và để lộ nửa tiêu đề; nay lấy đúng bốn góc (giao của các đường kẻ) rồi trải phẳng."""
    H, W = im.shape[:2]

    def giao(h, v):  # đường ngang y = a·x + c với đường dọc x = a·y + c
        y = h[2]
        for _ in range(4):
            x = v[1] * y + v[2]
            y = h[1] * x + h[2]
        return x, y
    tl, tr, bl, br = giao(tren, trai), giao(tren, phai), giao(duoi, trai), giao(duoi, phai)
    cx = lambda x: float(min(max(x, 0), W - 1))
    cy = lambda y: float(min(max(y, 0), H - 1))
    q = np.float32([[cx(tl[0] - le_trai), cy(tl[1] - le_doc)], [cx(tr[0] + le_phai), cy(tr[1] - le_doc)],
                    [cx(br[0] + le_phai), cy(br[1] + le_doc)], [cx(bl[0] - le_trai), cy(bl[1] + le_doc)]])
    w = int(round(max(np.hypot(*(q[1] - q[0])), np.hypot(*(q[2] - q[3])))))
    h = int(round(max(np.hypot(*(q[3] - q[0])), np.hypot(*(q[2] - q[1])))))
    if w < 40 or h < 20:
        return None
    m = cv2.getPerspectiveTransform(q, np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    return cv2.warpPerspective(im, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def phan_loai(im):
    """Trang trong ảnh là trang NGÀY của sổ đầu bài ('so') hay trang TỔNG HỢP CHUNG ('tong_hop') — dựa vào NỘI DUNG, không dựa tên tệp (1.33.0).
    Trang ngày: dòng tiêu đề trên cột 5 in "Tên học sinh nghỉ"; trang tổng hợp: "Nhận xét của giáo viên / Xếp loại / Ký tên / Tổng hợp chung".
    Không dựng được bố cục bảng ngày (bo_cuc lỗi) thì chắc chắn không phải trang ngày."""
    H = im.shape[0]
    try:
        bc = bo_cuc(im)
    except ValueError:
        return 'tong_hop'
    if any(doc_thu(im, t, d, bc['vbang'], bc['vthu']) for t, d in bc['ngay']):  # đọc được chữ in "Thứ Hai…" ở cột đầu → chắc chắn trang ngày
        return 'so'
    if bc.get('co_thu') and len(bc['ngay']) >= 2:  # ảnh nhỏ / chữ in mờ không đọc được: đã dựng được ≥ 2 ngày từ đường kẻ cột Thứ → trang ngày (1.46.1)
        return 'so'
    xm = (bc['v5'][0] + bc['v56'][0]) / 2
    yt = y_tai(bc['ngay'][0][0], xm)
    xa, xb_ = int(max(0, bc['v5'][0] + 10)), int(bc['v56'][0] - 10)
    for off in (0.14, 0.12, 0.10, 0.085, 0.07, 0.055, 0.04):  # dải mỏng quét qua vùng tiêu đề phía trên đỉnh bảng
        y0 = int(max(0, yt - off * H)); y1 = int(max(y0 + 10, yt - (off - 0.04) * H))
        if y1 - y0 < 12 or xb_ - xa < 50:
            continue
        t = bo_dau(doc_chu(im[y0:y1, xa:xb_])[0])
        if 'nghi' in t or 'hoc sinh' in t:
            return 'so'
    return 'tong_hop'


def cat_ngay(duong_dan, thu_dau=None):
    """Cắt phần cột 5 "Tên học sinh nghỉ" + cột 6 "Kiểm tra, đánh giá" của TỪNG NGÀY trong trang (không đọc chữ viết tay) —
    để bảng tích mục 2 hiện đúng ảnh của ngày đang xem (sếp yêu cầu 07/11/2026, bản 1.29.0).
    1.32.0: cắt nắn thẳng theo bốn góc (khung_cat); ảnh lẹm cột Thứ vẫn cắt được; mỗi ngày kèm cờ chac (thứ đọc được từ chữ in hay chỉ đoán)."""
    im = cv2.imread(duong_dan)
    if im is None:
        raise ValueError('Không mở được ảnh')
    loai = phan_loai(im)
    if loai != 'so':  # trang Tổng hợp chung: không có ngày để cắt (1.33.0)
        return {'ngay': [], 'loai': loai}
    bc = bo_cuc(im)
    H, W = im.shape[:2]
    ra = []
    for tren, duoi in bc['ngay']:
        thu = doc_thu(im, tren, duoi, bc['vbang'], bc['vthu'])
        # 1.31.1: chừa thêm lề phải (lời nhận xét viết tràn mép cột 6); 1.30.2: KHÔNG cắt bớt dòng trống — luôn hiện đủ 8 dòng của ngày
        c = khung_cat(im, tren, duoi, bc['v5'], bc['vphai'], 6, max(6, int(0.02 * W)))
        ra.append({'thu': thu, 'chac': thu is not None, 'anh': anh_nho(lam_ro(c), 1400, 88) if c is not None and c.size else ''})
    biet = [i for i, n in enumerate(ra) if n['thu']]
    for i, n in enumerate(ra):
        if not n['thu']:
            n['thu'] = (ra[biet[0]]['thu'] + i - biet[0]) if biet else (thu_dau or 2) + i
    return {'ngay': [n for n in ra if 2 <= n['thu'] <= 7 and n['anh']], 'loai': 'so'}


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    if len(sys.argv) > 1 and sys.argv[1] == '--thu':  # chạy thử: doc_sdb.py --thu anh.jpg "Tài,Uyên,…"
        print(json.dumps(doc_anh(sys.argv[2], sys.argv[3].split(',') if len(sys.argv) > 3 else []), ensure_ascii=False, indent=1))
        return
    sys.stdin.reconfigure(encoding='utf-8')
    mo_hinh()
    print(json.dumps({'san_sang': True}), flush=True)
    for dong in sys.stdin:
        try:
            yc = json.loads(dong)
        except Exception:  # noqa: BLE001
            continue
        try:
            if yc.get('kieu') == 'loai':
                im_ = cv2.imread(yc['anh'])
                kq = {'loai': phan_loai(im_) if im_ is not None else ''}
            else:
                kq = cat_ngay(yc['anh'], yc.get('thu_dau')) if yc.get('kieu') == 'cat' else doc_anh(yc['anh'], yc.get('ten') or [], yc.get('thu_dau'))
            print(json.dumps({'id': yc.get('id'), 'ok': True, **kq}, ensure_ascii=False), flush=True)
        except Exception as e:  # noqa: BLE001
            print(json.dumps({'id': yc.get('id'), 'ok': False, 'loi': str(e)}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
