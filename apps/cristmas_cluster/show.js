'use strict';

const W = 1920, H = 720;
const COLORS = [[255, 54, 70], [40, 220, 120], [55, 135, 255], [255, 205, 55], [245, 80, 210], [70, 235, 235]];

function put(buf, x, y, color, alpha, width, height) {
    width = width || W; height = height || H;
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    buf[i] = color[0]; buf[i + 1] = color[1]; buf[i + 2] = color[2]; buf[i + 3] = alpha;
}
function line(buf, x0, y0, x1, y1, color, alpha, width, height) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
        put(buf, x, y, color, alpha, width, height);
    }
}
function circle(buf, cx, cy, r, color, alpha, fill, width, height) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const d = x * x + y * y;
        if (fill ? d <= r * r : d <= r * r && d >= (r - 2) * (r - 2)) put(buf, cx + x, cy + y, color, alpha, width, height);
    }
}
function icon(buf, x, y, kind, color, alpha, width, height) {
    const c = color, a = alpha;
    switch (kind % 8) {
    case 0: // brake warning
        circle(buf, x + 12, y + 12, 8, c, a, false, width, height);
        line(buf, x + 12, y + 7, x + 12, y + 14, c, a, width, height);
        put(buf, x + 12, y + 17, c, a, width, height); break;
    case 1: // battery
        line(buf, x + 3, y + 6, x + 21, y + 6, c, a, width, height); line(buf, x + 3, y + 19, x + 21, y + 19, c, a, width, height);
        line(buf, x + 4, y + 7, x + 4, y + 18, c, a, width, height); line(buf, x + 20, y + 7, x + 20, y + 18, c, a, width, height);
        line(buf, x + 8, y + 9, x + 8, y + 16, c, a, width, height); line(buf, x + 5, y + 12, x + 11, y + 12, c, a, width, height);
        line(buf, x + 15, y + 12, x + 19, y + 12, c, a, width, height); break;
    case 2: // oil pressure
        line(buf, x + 3, y + 11, x + 15, y + 11, c, a, width, height); line(buf, x + 15, y + 11, x + 19, y + 15, c, a, width, height);
        line(buf, x + 19, y + 15, x + 15, y + 19, c, a, width, height); line(buf, x + 15, y + 19, x + 5, y + 19, c, a, width, height);
        line(buf, x + 5, y + 19, x + 3, y + 16, c, a, width, height); line(buf, x + 7, y + 8, x + 11, y + 8, c, a, width, height);
        line(buf, x + 12, y + 8, x + 16, y + 5, c, a, width, height); break;
    case 3: // engine outline
        line(buf, x + 4, y + 8, x + 17, y + 8, c, a, width, height); line(buf, x + 17, y + 8, x + 20, y + 11, c, a, width, height);
        line(buf, x + 20, y + 11, x + 20, y + 18, c, a, width, height); line(buf, x + 20, y + 18, x + 4, y + 18, c, a, width, height);
        line(buf, x + 4, y + 18, x + 4, y + 8, c, a, width, height); line(buf, x + 8, y + 8, x + 8, y + 5, c, a, width, height);
        line(buf, x + 8, y + 5, x + 15, y + 5, c, a, width, height); line(buf, x + 15, y + 5, x + 15, y + 8, c, a, width, height); break;
    case 4: // tire pressure
        line(buf, x + 4, y + 5, x + 4, y + 16, c, a, width, height); line(buf, x + 4, y + 16, x + 8, y + 20, c, a, width, height);
        line(buf, x + 8, y + 20, x + 16, y + 20, c, a, width, height); line(buf, x + 16, y + 20, x + 20, y + 16, c, a, width, height);
        line(buf, x + 20, y + 16, x + 20, y + 5, c, a, width, height); line(buf, x + 12, y + 8, x + 12, y + 14, c, a, width, height);
        put(buf, x + 12, y + 17, c, a, width, height); break;
    case 5: // coolant temperature
        line(buf, x + 8, y + 4, x + 8, y + 16, c, a, width, height); circle(buf, x + 8, y + 18, 4, c, a, false, width, height);
        line(buf, x + 15, y + 7, x + 21, y + 7, c, a, width, height); line(buf, x + 15, y + 12, x + 19, y + 12, c, a, width, height);
        line(buf, x + 15, y + 17, x + 21, y + 17, c, a, width, height); break;
    case 6: // headlamp beam
        line(buf, x + 4, y + 7, x + 4, y + 17, c, a, width, height); line(buf, x + 4, y + 7, x + 10, y + 9, c, a, width, height);
        line(buf, x + 10, y + 9, x + 10, y + 15, c, a, width, height); line(buf, x + 10, y + 15, x + 4, y + 17, c, a, width, height);
        for (let yy = 7; yy <= 17; yy += 5) line(buf, x + 13, y + yy, x + 21, y + yy, c, a, width, height); break;
    default: // seat belt
        circle(buf, x + 8, y + 6, 3, c, a, false, width, height); line(buf, x + 8, y + 9, x + 8, y + 15, c, a, width, height);
        line(buf, x + 8, y + 11, x + 14, y + 13, c, a, width, height); line(buf, x + 8, y + 15, x + 5, y + 21, c, a, width, height);
        line(buf, x + 8, y + 15, x + 13, y + 21, c, a, width, height); line(buf, x + 8, y + 9, x + 16, y + 19, c, a, width, height); break;
    }
}
// Downscale the finished 1920x720 artwork with a box average, so the fallback
// path can fit the layer into less renderer pixel memory. Coordinates for the
// animation tiles are rescaled to match the shrunk image.
function scaleArtwork(art, scale) {
    if (!(scale > 0) || scale > 1) scale = 1;
    if (scale === 1) return { pixels: art.pixels, icons: art.icons, w: W, h: H, scale: 1 };
    const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale));
    const src = art.pixels, out = Buffer.alloc(w * h * 4);
    const sx = W / w, sy = H / h;
    for (let y = 0; y < h; y++) {
        const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
        for (let x = 0; x < w; x++) {
            const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
            let r = 0, g = 0, b = 0, a = 0, n = 0;
            for (let yy = y0; yy < y1; yy++) {
                let i = (yy * W + x0) * 4;
                for (let xx = x0; xx < x1; xx++) {
                    r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]; n++; i += 4;
                }
            }
            const o = (y * w + x) * 4;
            out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n); out[o + 2] = Math.round(b / n); out[o + 3] = Math.round(a / n);
        }
    }
    const icons = art.icons.map((ic) => ({ x: Math.round(ic.x * scale), y: Math.round(ic.y * scale), kind: ic.kind, base: ic.base }));
    return { pixels: out, icons: icons, w: w, h: h, scale: scale };
}
function makeArtwork(brightness) {
    const pixels = Buffer.alloc(W * H * 4);
    // Opaque black background: the app intentionally replaces the original display while enabled.
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    const dim = brightness === 'low' ? 0.55 : brightness === 'high' ? 1 : 0.78;
    const edge = [24, 40, 70];
    // Dark gauge arcs frame the scattered automotive indicator icons as in the reference photo.
    for (let deg = 202; deg <= 338; deg += 1) {
        const rad = deg * Math.PI / 180;
        line(pixels, 500 + Math.cos(rad) * 265, 640 + Math.sin(rad) * 265,
            500 + Math.cos(rad) * 275, 640 + Math.sin(rad) * 275, edge, 220);
        line(pixels, 1420 + Math.cos(rad) * 265, 640 + Math.sin(rad) * 265,
            1420 + Math.cos(rad) * 275, 640 + Math.sin(rad) * 275, edge, 220);
    }
    const icons = [];
    // Dense rows of automotive telltales like the reference, leaving the lower gauges and centre clear.
    for (let row = 0; row < 6; row++) {
        const y = 74 + row * 48;
        for (let col = 0; col < 28; col++) {
            const x = 42 + col * 67 + (row % 2 ? 20 : 0);
            const centerGap = row > 3 && row < 7 && x > 790 && x < 1110;
            if (centerGap || x + 26 >= W) continue;
            const idx = icons.length, color = COLORS[(idx * 7 + row) % COLORS.length];
            icon(pixels, x, y, idx, color.map(v => Math.round(v * dim)), 255);
            icons.push({ x, y, kind: idx, base: (idx * 7 + row) % COLORS.length });
        }
    }
    // Lower gauge areas carry a few extra indicators; keep their tiles separated to avoid dirty-rect overlap.
    for (let i = 0; i < 13; i++) {
        const angle = (205 + i * 11) * Math.PI / 180;
        for (const cx of [500, 1420]) {
            const x = Math.round(cx + Math.cos(angle) * 190 - 12), y = Math.round(700 + Math.sin(angle) * 190 - 12);
            const idx = icons.length, base = (idx * 5 + i) % COLORS.length;
            icon(pixels, x, y, idx, COLORS[base].map(v => Math.round(v * dim)), 255);
            icons.push({ x, y, kind: idx, base });
        }
    }
    return { pixels, icons, w: W, h: H, scale: 1 };
}
// Renders `count` icon tiles starting at `start` into the (possibly scaled) view and returns
// dirty rects + packed pixels. view = { pixels, icons, w, h, scale } (see scaleArtwork).
function updateIcons(view, start, count, phase, mode, brightness) {
    const buffer = view.pixels, icons = view.icons;
    const s = view.scale || 1;
    const w = view.w || W, h = view.h || H;
    const size = Math.max(4, Math.round(24 * s));
    const b = brightness === 'low' ? 0.55 : brightness === 'high' ? 1 : 0.78;
    const rects = [], parts = [];
    const scratch = Buffer.alloc(26 * 26 * 4);
    for (let j = 0; j < count; j++) {
        const iconData = icons[(start + j) % icons.length];
        const x = iconData.x, y = iconData.y;
        if (x + size > w || y + size > h) continue;
        const lit = mode === 'twinkle' ? ((iconData.kind + phase) % 5 !== 0) : ((iconData.kind + phase) % 7 < 5);
        const ci = mode === 'chase' ? (iconData.base + Math.floor(phase / 2)) % COLORS.length : iconData.base;
        const color = lit ? COLORS[ci].map(v => Math.round(v * b)) : [10, 14, 24];
        // draw the glyph into a 26x26 scratch tile, then nearest-neighbour scale into the view
        for (let i = 0; i < scratch.length; i += 4) { scratch[i] = 0; scratch[i + 1] = 0; scratch[i + 2] = 0; scratch[i + 3] = 255; }
        icon(scratch, 1, 1, iconData.kind, color, 255, 26, 26);
        const tile = Buffer.alloc(size * size * 4);
        for (let yy = 0; yy < size; yy++) {
            const sy = Math.min(25, Math.floor(yy / s));
            for (let xx = 0; xx < size; xx++) {
                const sx = Math.min(25, Math.floor(xx / s));
                const si = (sy * 26 + sx) * 4, di = (yy * size + xx) * 4;
                tile[di] = scratch[si]; tile[di + 1] = scratch[si + 1]; tile[di + 2] = scratch[si + 2]; tile[di + 3] = scratch[si + 3];
            }
        }
        for (let yy = 0; yy < size; yy++) {
            tile.copy(buffer, ((y + yy) * w + x) * 4, yy * size * 4, (yy + 1) * size * 4);
        }
        rects.push({ x: x, y: y, w: size, h: size });
        parts.push(tile);
    }
    return { rects, bytes: Buffer.concat(parts) };
}

module.exports = { makeArtwork, scaleArtwork, updateIcons, W, H };
