"""
pixel_studio.py — Reusable Pixel-Art Painting & Frame Animation Toolkit for Antigravity
Paints crisp, grid-aligned, dark-outlined pixel art directly onto base sprites!
"""
import os
from PIL import Image, ImageDraw

OUTLINE = (20, 22, 26, 255)

class PixelCanvas:
    def __init__(self, base_img: Image.Image, block: int = 2, pad_top: int = 0, pad_right: int = 0, pad_left: int = 0, pad_bottom: int = 0):
        self.block = block
        bw, bh = base_img.size
        self.img = Image.new("RGBA", (bw + pad_left + pad_right, bh + pad_top + pad_bottom), (0, 0, 0, 0))
        self.img.alpha_composite(base_img, (pad_left, pad_top))
        self.ox = pad_left
        self.oy = pad_top
        self.w, self.h = self.img.size
        self.px = self.img.load()

    def put_block(self, gx, gy, col):
        b = self.block
        x0, y0 = int(gx) * b, int(gy) * b
        for dy in range(b):
            for dx in range(b):
                xx, yy = x0 + dx, y0 + dy
                if 0 <= xx < self.w and 0 <= yy < self.h:
                    self.px[xx, yy] = col

    def draw_outlined_pixels(self, cells: dict, outline_col=OUTLINE):
        """cells: dict of (gx, gy) -> (r, g, b, a). Automatically adds crisp 1-block dark pixel outline!"""
        for (gx, gy) in list(cells.keys()):
            for nx, ny in ((gx-1, gy), (gx+1, gy), (gx, gy-1), (gx, gy+1)):
                if (nx, ny) not in cells:
                    self.put_block(nx, ny, outline_col)
        for (gx, gy), col in cells.items():
            self.put_block(gx, gy, col)

    def paint_muzzle_flash(self, cx_px, cy_px, dir_x=1, dir_y=0, scale=1.0):
        """Paints a classic crisp pixel-art starburst muzzle flash with dark outline."""
        b = self.block
        gx0, gy0 = int((self.ox + cx_px) / b), int((self.oy + cy_px) / b)
        cells = {}
        r_core = max(2, int(2.6 * scale))
        r_mid  = max(3, int(4.4 * scale))
        r_tip  = max(4, int(6.5 * scale))
        for dy in range(-r_tip, r_tip + 1):
            for dx in range(-r_tip, r_tip + 1):
                # Stretch forward along firing direction
                adx = dx - dir_x * 1.4 * scale
                ady = dy - dir_y * 1.4 * scale
                d = (adx * adx + ady * ady) ** 0.5
                star = abs(adx) <= 1.2 or abs(ady) <= 1.2 or abs(abs(adx) - abs(ady)) <= 1.1
                if d <= r_core:
                    cells[(gx0 + dx, gy0 + dy)] = (255, 250, 205, 255)
                elif d <= r_mid and (star or d <= r_core + 1.2):
                    cells[(gx0 + dx, gy0 + dy)] = (253, 210, 48, 255)
                elif d <= r_tip and star:
                    cells[(gx0 + dx, gy0 + dy)] = (242, 114, 24, 255)
        self.draw_outlined_pixels(cells)

    def paint_pixel_cloud(self, cx_px, cy_px, radius_blocks=3, light=True, alpha=255):
        """Paints a chunky 3-tone shaded pixel-art smoke/steam puff with dark pixel outline."""
        b = self.block
        gx0, gy0 = int((self.ox + cx_px) / b), int((self.oy + cy_px) / b)
        cells = {}
        r = radius_blocks
        c_hi  = (238, 244, 250, alpha) if light else (112, 118, 128, alpha)
        c_mid = (196, 206, 218, alpha) if light else (78, 84, 94, alpha)
        c_shd = (146, 158, 174, alpha) if light else (50, 54, 62, alpha)
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d2 = dx * dx + dy * dy
                if d2 <= r * r + 0.5:
                    if dy <= -r * 0.35 and dx <= r * 0.35:
                        cells[(gx0 + dx, gy0 + dy)] = c_hi
                    elif dy >= r * 0.35:
                        cells[(gx0 + dx, gy0 + dy)] = c_shd
                    else:
                        cells[(gx0 + dx, gy0 + dy)] = c_mid
        self.draw_outlined_pixels(cells, outline_col=(24, 28, 36, alpha))

    def paint_led(self, cx_px, cy_px, col_core, col_glow):
        b = self.block
        gx0, gy0 = int((self.ox + cx_px) / b), int((self.oy + cy_px) / b)
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            self.put_block(gx0 + dx, gy0 + dy, col_glow)
        self.put_block(gx0, gy0, col_core)

    def paint_sonar_arc(self, cx_px, cy_px, radius_blocks, col):
        b = self.block
        gx0, gy0 = int((self.ox + cx_px) / b), int((self.oy + cy_px) / b)
        r = radius_blocks
        for dy in range(-r - 1, r + 2):
            for dx in range(-r - 1, r + 2):
                d = (dx * dx + dy * dy) ** 0.5
                if abs(d - r) <= 0.55 and (dx + dy) % 2 == 0:
                    self.put_block(gx0 + dx, gy0 + dy, col)

    def shift_base(self, dx_px, dy_px):
        shifted = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        shifted.alpha_composite(self.img, (dx_px, dy_px))
        self.img = shifted
        self.px = self.img.load()


def make_qa_sheet(rows_dict, out_path, cell=190):
    """rows_dict: list of (label, [Image, ...])"""
    cols = max(len(frames) for _, frames in rows_dict)
    rows = len(rows_dict)
    qa = Image.new("RGBA", (cols * cell, rows * cell), (30, 35, 45, 255))
    draw = ImageDraw.Draw(qa)
    for y in range(0, qa.height, 16):
        for x in range(0, qa.width, 16):
            c = (52, 60, 74, 255) if ((x // 16 + y // 16) % 2 == 0) else (38, 45, 58, 255)
            draw.rectangle([x, y, x + 15, y + 15], fill=c)
    for r_idx, (label, frames) in enumerate(rows_dict):
        for c_idx, sp in enumerate(frames):
            cx, cy = c_idx * cell, r_idx * cell
            fit = sp.copy()
            fit.thumbnail((cell - 18, cell - 30), Image.Resampling.NEAREST)
            qa.alpha_composite(fit, (cx + (cell - fit.width) // 2, cy + (cell - 20 - fit.height) // 2))
            draw.rectangle([cx, cy + cell - 20, cx + cell - 1, cy + cell - 1], fill=(15, 23, 42, 225))
            draw.text((cx + 6, cy + cell - 16), f"{label} f{c_idx}", fill=(250, 204, 21, 255))
    qa.save(out_path)
    return out_path
