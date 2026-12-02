# Đổi các file SVG trong bieu-mau/ sang PDF A4 (cần PyMuPDF). Cách khác không cần cài gì:
# mở trang "Biểu mẫu in" trên web, bấm In, chọn "Lưu thành PDF", lề = Không, tỉ lệ = 100%.
import sys
from pathlib import Path
import fitz  # PyMuPDF

thu_muc = Path(__file__).resolve().parent.parent / "bieu-mau"
for svg in sorted(thu_muc.glob("*.svg")):
    doc = fitz.open(str(svg))
    pdf = fitz.open("pdf", doc.convert_to_pdf())
    ra = svg.with_suffix(".pdf")
    pdf.save(str(ra))
    print("Đã tạo", ra.name, "-", len(pdf), "trang")
