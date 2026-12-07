'use strict';
/*
 * Garland strip for driving mode: a thin transparent band across the top edge of the
 * cluster with a string of twinkling bulbs. ~0.9 MB of RGBA per frame, transparent
 * background so BMW's cluster stays fully visible underneath (speed, rpm, warning lights).
 */

const W = 1920, H = 110;
const SWAGS = 7;
const PALETTE = [
    [255, 84, 84],    // red
    [255, 190, 64],   // gold
    [80, 255, 150],   // green
    [90, 170, 255],   // blue
    [255, 130, 230],  // pink
    [255, 255, 224]   // warm white
];

function build() {
    const span = W / SWAGS;
    const sag = 30;
    const top = 6;
    const pts = [];
    const bulbs = [];
    let idx = 0;
    for (let s = 0; s < SWAGS; s++) {
        const x0 = s * span, x1 = (s + 1) * span;
        const n = 26;
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const x = x0 + (x1 - x0) * t;
            const y = top + sag * 4 * t * (1 - t);
            pts.push([x, y]);
            if (i > 0 && i % 2 === 0 && i < n) {
                bulbs.push({
                    x: Math.round(x),
                    y: Math.round(y) + 7,
                    ci: idx % PALETTE.length,
                    phase: (idx * 1.7) % (Math.PI * 2),
                    speed: 1.6 + (idx % 5) * 0.35
                });
                idx++;
            }
        }
    }
    return { pts: pts, bulbs: bulbs };
}

const GARLAND = build();
const BUBBLE = [];
for (let y = -11; y <= 11; y++) {
    for (let x = -11; x <= 11; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (d <= 11) BUBBLE.push([x, y, d]);
    }
}

// Draw one frame. t in seconds. Returns a transparent-background RGBA buffer.
function render(t, brightness) {
    const buf = Buffer.alloc(W * H * 4);
    const b = brightness === 'low' ? 0.55 : brightness === 'high' ? 1 : 0.8;
    const px = (x, y, r, g, bl, a) => {
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const i = (y * W + x) * 4;
        // src-over onto what is already there
        const sa = a / 255, da = buf[i + 3] / 255;
        const outA = sa + da * (1 - sa);
        if (outA <= 0) return;
        buf[i] = Math.round((r * sa + buf[i] * da * (1 - sa)) / outA);
        buf[i + 1] = Math.round((g * sa + buf[i + 1] * da * (1 - sa)) / outA);
        buf[i + 2] = Math.round((bl * sa + buf[i + 2] * da * (1 - sa)) / outA);
        buf[i + 3] = Math.round(outA * 255);
    };
    // wire
    for (let i = 1; i < GARLAND.pts.length; i++) {
        const a = GARLAND.pts[i - 1], b2 = GARLAND.pts[i];
        const steps = Math.ceil(Math.max(Math.abs(b2[0] - a[0]), Math.abs(b2[1] - a[1])));
        for (let k = 0; k <= steps; k++) {
            const x = Math.round(a[0] + (b2[0] - a[0]) * k / steps);
            const y = Math.round(a[1] + (b2[1] - a[1]) * k / steps);
            px(x, y, 40, 40, 48, 220);
            px(x, y + 1, 40, 40, 48, 160);
        }
    }
    // bulbs
    for (const bulb of GARLAND.bulbs) {
        const tw = 0.55 + 0.45 * Math.sin(t * bulb.speed + bulb.phase);
        const col = PALETTE[bulb.ci];
        const level = Math.max(0.12, tw) * b;
        // glow
        for (let i = 0; i < BUBBLE.length; i++) {
            const o = BUBBLE[i], d = o[2];
            if (d <= 4.5) continue;
            const g = Math.pow(1 - (d - 4.5) / 6.5, 2.2) * level;
            if (g < 0.03) continue;
            px(bulb.x + o[0], bulb.y + o[1], col[0], col[1], col[2], Math.round(g * 110));
        }
        // body
        for (let i = 0; i < BUBBLE.length; i++) {
            const o = BUBBLE[i], d = o[2];
            if (d > 4.6) continue;
            let g = Math.pow(1 - d / 4.6, 0.7) * level;
            // hot core
            if (d < 1.6) g = Math.min(1, g + 0.45 * level);
            const r = Math.min(255, Math.round(col[0] * 0.35 + 255 * g * 0.75));
            const gg = Math.min(255, Math.round(col[1] * 0.35 + 255 * g * 0.75));
            const bb = Math.min(255, Math.round(col[2] * 0.35 + 255 * g * 0.75));
            px(bulb.x + o[0], bulb.y + o[1], r, gg, bb, 255);
        }
        // socket cap
        for (let dy = -9; dy <= -6; dy++) {
            for (let dx = -2; dx <= 2; dx++) px(bulb.x + dx, bulb.y + dy, 28, 28, 34, 255);
        }
        // glint
        px(bulb.x - 1, bulb.y - 2, 255, 255, 255, Math.round(200 * level));
    }
    return buf;
}

module.exports = { render: render, W: W, H: H, BULBS: GARLAND.bulbs.length };