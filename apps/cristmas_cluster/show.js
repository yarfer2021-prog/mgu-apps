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
    return { pixels, icons };
}
function updateIcons(artwork, start, count, phase, mode, brightness) {
    const buffer = artwork.pixels, icons = artwork.icons;
    const b = brightness === 'low' ? 0.55 : brightness === 'high' ? 1 : 0.78;
    const rects = [], parts = [];
    for (let j = 0; j < count; j++) {
        const iconData = icons[(start + j) % icons.length];
        const x = iconData.x, y = iconData.y;
        const lit = mode === 'twinkle' ? ((iconData.kind + phase) % 5 !== 0) : ((iconData.kind + phase) % 7 < 5);
        const ci = mode === 'chase' ? (iconData.base + Math.floor(phase / 2)) % COLORS.length : iconData.base;
        const color = lit ? COLORS[ci].map(v => Math.round(v * b)) : [10, 14, 24];
        const rectBuffer = Buffer.alloc(24 * 24 * 4);
        for (let yy = 0; yy < 24; yy++) for (let xx = 0; xx < 24; xx++) {
            const dst = (yy * 24 + xx) * 4, src = ((y + yy) * W + x + xx) * 4;
            buffer[src] = 0; buffer[src + 1] = 0; buffer[src + 2] = 0; buffer[src + 3] = 255;
            rectBuffer[dst + 3] = 255;
        }
        icon(buffer, x, y, iconData.kind, color, 255);
        for (let yy = 0; yy < 24; yy++) for (let xx = 0; xx < 24; xx++) {
            const src = ((y + yy) * W + x + xx) * 4, dst = (yy * 24 + xx) * 4;
            rectBuffer[dst] = buffer[src]; rectBuffer[dst + 1] = buffer[src + 1]; rectBuffer[dst + 2] = buffer[src + 2];
        }
        rects.push({ x, y, w: 24, h: 24 }); parts.push(rectBuffer);
    }
    return { rects, bytes: Buffer.concat(parts) };
}

module.exports = { makeArtwork, updateIcons, W, H };
