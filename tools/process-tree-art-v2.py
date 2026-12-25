"""
Pure-Pillow processor (v2.1 — zero seams, zero side streaks, clean water ripples):
1. Anime winter-night color grade: ~18% deeper ocean-blue / misty-violet-blue while preserving warm lamp/lighthouse/castle/moon highlights.
   Day version: subtle -6% exposure polish.
2. Clean composition reframing:
   - Desktop: scale 95.5%, shift down 6.5% height; top sky smoothly extended from top 6px pure sky + subtle star dust;
     narrow left/right edges smoothly mirrored (zero streaks, zero seam line).
   - Mobile: scale 97%, shift down 3.0% height; clean top sky extension.
3. Clean residual tree reflection shadow in water on tree-free backgrounds with smooth ripple-preserving blend (zero vertical seam).
"""
import glob, os, random
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/cc4ca721-ab41-4c49-a2a6-7f3643533042"
SCR = os.path.join(ART_DIR, "scratch")
OUT_FULL = "assets/decor"
OUT_NOTREE = "ui-preview/assets/winter-tree"

def grade_night(im: Image.Image) -> Image.Image:
    r, g, b = im.split()
    rb_diff = ImageChops.subtract(r, b)
    lum = im.convert("L")
    warm_rb = rb_diff.point(lambda v: min(255, max(0, int((v - 20) * 3.5))))
    warm_lum = lum.point(lambda v: min(255, max(0, int((v - 95) * 2.5))))
    warm = ImageChops.multiply(warm_rb, warm_lum)
    moon = lum.point(lambda v: min(255, max(0, int((v - 220) * 7.5))))
    preserve = ImageChops.lighter(warm, moon).filter(ImageFilter.GaussianBlur(radius=2))

    r_d = r.point(lambda v: min(255, int((v / 255.0) ** 1.08 * 255 * 0.80 + 2 * (1 - v / 255.0))))
    g_d = g.point(lambda v: min(255, int((v / 255.0) ** 1.08 * 255 * 0.81)))
    b_d = b.point(lambda v: min(255, int((v / 255.0) ** 1.03 * 255 * 0.87 + 4 * (1 - v / 255.0))))
    dark = Image.merge("RGB", (r_d, g_d, b_d))
    return Image.composite(im, dark, preserve)

def grade_day(im: Image.Image) -> Image.Image:
    lut = [min(255, int((v / 255.0) ** 1.04 * 255 * 0.94)) for v in range(256)]
    return im.point(lut * 3)

def reframe(im: Image.Image, scale: float, dy_pct: float, is_night: bool) -> Image.Image:
    W, H = im.size
    nw, nh = round(W * scale), round(H * scale)
    scaled = im.resize((nw, nh), Image.LANCZOS)
    ox = (W - nw) // 2
    oy = round(H * dy_pct / 100.0)
    # 1. Start with a full-bleed sky-extended canvas (NEVER black!)
    # Sample ONLY top 6px of pure sky (no moon, no blossoms) and stretch smoothly down to oy + 30
    pure_sky = scaled.crop((0, 0, nw, 6)).resize((W, oy + 36), Image.BICUBIC)
    canvas = Image.new("RGB", (W, H))
    canvas.paste(pure_sky, (0, 0))
    # Fill lower area with stretched bottom edge as safe base before pasting mirrored sides
    if oy + nh < H:
        bot = scaled.crop((0, nh - 6, nw, nh)).resize((W, H - (oy + nh) + 8), Image.BICUBIC)
        canvas.paste(bot, (0, oy + nh - 4))
    # 2. Fill narrow left/right margins by horizontally mirroring the outer strip of `scaled` (no streaks!)
    if ox > 0:
        lw = min(ox + 6, nw)
        left_m = scaled.crop((0, 0, lw, nh)).transpose(Image.FLIP_LEFT_RIGHT)
        canvas.paste(left_m.crop((lw - ox, 0, lw, nh)), (0, oy))
        rw = min(W - (ox + nw) + 6, nw)
        right_m = scaled.crop((nw - rw, 0, nw, nh)).transpose(Image.FLIP_LEFT_RIGHT)
        canvas.paste(right_m.crop((0, 0, W - (ox + nw), nh)), (ox + nw, oy))
    # 3. Paste `scaled` directly at (ox, oy) with a 12px soft top feather into `pure_sky`
    mask = Image.new("L", (nw, nh), 255)
    md = ImageDraw.Draw(mask)
    band = min(14, oy, nh // 6)
    for i in range(band):
        md.line([(0, i), (nw, i)], fill=int(255 * (i + 1) / (band + 1)))
    canvas.paste(scaled, (ox, oy), mask)
    # 4. Subtle star dots in the newly extended night sky strip so it blends seamlessly with the starry sky
    if is_night and oy > 10:
        rng = random.Random(42)
        dr = ImageDraw.Draw(canvas)
        for _ in range(max(8, W // 90)):
            sx = rng.randint(10, W - 10)
            sy = rng.randint(4, max(6, oy + 12))
            br = rng.randint(145, 225)
            dr.point((sx, sy), fill=(br - 15, br - 5, min(255, br + 15)))
    return canvas

def clean_water_shadow(im: Image.Image, box_pct) -> Image.Image:
    """Smoothly lift residual dark tree reflection in water using row-wise clean water color + ripple texture."""
    W, H = im.size
    blurred = im.filter(ImageFilter.GaussianBlur(radius=max(3, W // 180)))
    out = im.copy()
    px = out.load()
    bpx = blurred.load()
    x0, y0, x1, y1 = [int(p / 100.0 * s) for p, s in zip(box_pct, (W, H, W, H))]
    pad = max(14, int(0.04 * W))
    span = max(1, x1 - x0)
    yspan = max(1, y1 - y0)
    for y in range(y0, y1):
        v = (y - y0) / yspan
        vedge = min(v * 5.0, (1.0 - v) * 5.0, 1.0)
        # Average clean water RGB just left & right of the shadow box on this exact ripple row
        lr = lg = lb = rr = rg = rb = 0.0
        cnt = 0
        for k in range(pad):
            c1 = bpx[max(0, x0 - 4 - k), y]
            c2 = bpx[min(W - 1, x1 + 4 + k), y]
            lr += c1[0]; lg += c1[1]; lb += c1[2]
            rr += c2[0]; rg += c2[1]; rb += c2[2]
            cnt += 1
        lr /= cnt; lg /= cnt; lb /= cnt
        rr /= cnt; rg /= cnt; rb /= cnt
        for i in range(span):
            u = i / span
            hedge = min(u * 3.5, (1.0 - u) * 3.5, 1.0)
            w = hedge * vedge
            tr = lr * (1 - u) + rr * u
            tg = lg * (1 - u) + rg * u
            tb = lb * (1 - u) + rb * u
            # Preserve local high-frequency ripple detail (orig - blurred) while lifting dark shadow color to clean water
            or_, og, ob = px[x0 + i, y]
            br_, bg, bb = bpx[x0 + i, y]
            diff = ((tr - br_) + (tg - bg) + (tb - bb)) / 3.0
            if diff > 1.5:
                bl = w * min(0.95, max(0.35, diff / 16.0))
                nr = or_ + (tr - br_) * bl
                ng = og + (tg - bg) * bl
                nb = ob + (tb - bb) * bl
                px[x0 + i, y] = (max(0, min(255, int(nr))), max(0, min(255, int(ng))), max(0, min(255, int(nb))))
    return out

JOBS = [
    ("winter-tree-night.png", "tree_notree_desktop_night_*.jpg", "winter-tree-night.webp", "bg-notree-night.webp",
     True, 0.955, 6.5, (13, 6, 84, 62), [(59, 41, 67, 61), (28, 51, 40, 63)], (36, 66, 58, 98)),
    ("winter-tree-day.png", "tree_notree_desktop_day_*.jpg", "winter-tree-day.webp", "bg-notree-day.webp",
     False, 0.955, 6.5, (13, 6, 84, 62), [(59, 41, 67, 61), (28, 51, 40, 63)], (36, 66, 58, 98)),
    ("winter-tree-mobile-night.png", "tree_notree_mobile_night_*.jpg", "winter-tree-mobile-night.webp", "bg-notree-mobile-night.webp",
     True, 0.97, 3.0, (1, 27, 98, 67), [(65, 51, 75, 67), (22, 59, 38, 69)], (30, 69, 66, 98)),
    ("winter-tree-mobile-day.png", "tree_notree_mobile_day_*.jpg", "winter-tree-mobile-day.webp", "bg-notree-mobile-day.webp",
     False, 0.97, 3.0, (1, 27, 98, 67), [(65, 51, 75, 67), (22, 59, 38, 69)], (30, 69, 66, 98)),
]

for orig_png, gen_pat, out_full, out_notree, is_night, sc, dy, roi, keeps, wbox in JOBS:
    orig = Image.open(os.path.join(SCR, orig_png)).convert("RGB")
    gen_path = sorted(glob.glob(os.path.join(ART_DIR, gen_pat)))[-1]
    gen = Image.open(gen_path).convert("RGB").resize(orig.size, Image.LANCZOS)
    W, H = orig.size

    mask = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(mask)
    x0, y0, x1, y1 = roi
    d.rounded_rectangle([x0/100*W, y0/100*H, x1/100*W, y1/100*H], radius=min(W, H)*0.08, fill=255)
    for kx0, ky0, kx1, ky1 in keeps:
        d.rounded_rectangle([kx0/100*W, ky0/100*H, kx1/100*W, ky1/100*H], radius=min(W, H)*0.02, fill=0)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=min(W, H)*0.022))
    notree = Image.composite(gen, orig, mask)
    notree = clean_water_shadow(notree, wbox)

    grade = grade_night if is_night else grade_day
    orig_f = reframe(grade(orig), sc, dy, is_night)
    notree_f = reframe(grade(notree), sc, dy, is_night)

    p_full = os.path.join(OUT_FULL, out_full)
    p_notree = os.path.join(OUT_NOTREE, out_notree)
    orig_f.save(p_full, "WEBP", quality=85, method=5)
    notree_f.save(p_notree, "WEBP", quality=84, method=5)
    orig_f.save(os.path.join(SCR, "v2_" + orig_png))
    notree_f.save(os.path.join(SCR, "v2_notree_" + orig_png))
    print(f"Processed {out_full} ({os.path.getsize(p_full)//1024}KB) + {out_notree} ({os.path.getsize(p_notree)//1024}KB)")
