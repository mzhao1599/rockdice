"""Render page 1 of a PDF at 300 dpi with macOS Quartz and measure the scale bar: the longest dark horizontal run
in the band 17..21 mm from the top (the bar is drawn at 19 mm). Prints: width_px height_px bar_mm.
usage: python3 test/pdfbar.py file.pdf"""
import sys
import Quartz
from CoreFoundation import CFURLCreateFromFileSystemRepresentation

path = sys.argv[1].encode()
doc = Quartz.CGPDFDocumentCreateWithURL(CFURLCreateFromFileSystemRepresentation(None, path, len(path), False))
page = Quartz.CGPDFDocumentGetPage(doc, 1)
box = Quartz.CGPDFPageGetBoxRect(page, Quartz.kCGPDFMediaBox)
dpi = 300
s = dpi / 72.0
W, H = int(round(box.size.width * s)), int(round(box.size.height * s))
ctx = Quartz.CGBitmapContextCreate(None, W, H, 8, W, Quartz.CGColorSpaceCreateDeviceGray(), Quartz.kCGImageAlphaNone)
Quartz.CGContextSetGrayFillColor(ctx, 1, 1)
Quartz.CGContextFillRect(ctx, Quartz.CGRectMake(0, 0, W, H))
Quartz.CGContextScaleCTM(ctx, s, s)
Quartz.CGContextDrawPDFPage(ctx, page)
data = Quartz.CGBitmapContextGetData(ctx)
buf = bytes(data.as_buffer(W * H)) if hasattr(data, 'as_buffer') else bytes(data[:W * H])
px_per_mm = dpi / 25.4
best = 0
for y in range(int(17 * px_per_mm), int(21 * px_per_mm)):
    row = buf[y * W:(y + 1) * W]  # bitmap row 0 is the top of the page
    cur = run = 0
    for v in row:
        cur = cur + 1 if v < 128 else 0
        run = max(run, cur)
    best = max(best, run)
print(W, H, round(best / px_per_mm, 3))
