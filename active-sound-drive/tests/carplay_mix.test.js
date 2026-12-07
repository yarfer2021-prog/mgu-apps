'use strict';
// Over CarPlay: the engine sound is added into the music stream. This test builds a SmartX ring
// buffer the way Intel's AVB audio modules lay it out, plays "music" into it, runs the real mixer
// (native/sound-mix/alsa_play.py) and checks that the music survived and the engine was added.
// PC only, no car.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const APP = path.join(__dirname, '../apps/active_sound_drive');
const { pickChannel, downsample, channels, RingMixPlayer, RATE, MUSIC_RING } = require(APP + '/mix_player');

const TOOL = path.join(__dirname, '../native/sound-mix/alsa_play.py');

/* ---------- JS side: channel choice, 48 -> 24 kHz ---------- */
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-ch-'));
    // the music the car plays goes through the 48 kHz ring; the 24 kHz ones are converter sources
    ['smartx_CarPlayMain_CF_48_STEREO_p_ringbuffer', 'smartx_CarPlayMain_CF_24_STEREO_p_ringbuffer',
        'smartx_MediaSink_Front_CF_48_STEREO_p_ringbuffer', 'other'].forEach((n) => fs.writeFileSync(path.join(dir, n), ''));
    const list = channels(dir);
    assert.strictEqual(list.length, 3);
    const pick = pickChannel(dir);
    assert.strictEqual(pick.name, 'CarPlayMain_CF_48_STEREO', 'the 48 kHz music ring wins');
    assert.strictEqual(pick.rate, MUSIC_RING);
    assert.strictEqual(pickChannel(dir, 'MediaSink_Front_CF_48_STEREO').name, 'CarPlayMain_CF_48_STEREO', 'an explicit sink choice is rejected in favor of CarPlay');
    // A 24 kHz ring is not safe for the vendored mixer, which expects a 48 kHz music ring.
    const old = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-24-'));
    fs.writeFileSync(path.join(old, 'smartx_CarPlayMain_CF_24_STEREO_p_ringbuffer'), '');
    assert.strictEqual(pickChannel(old), null, '24 kHz ring is refused');
    assert.strictEqual(pickChannel(fs.mkdtempSync(path.join(os.tmpdir(), 'mix-empty-'))), null);
    // a 48 kHz channel that is not music (a sink, a phone stream) must never be written to
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-other-'));
    ['smartx_MediaSink_Front_CF_48_STEREO_p_ringbuffer', 'smartx_Phone_CF_24_STEREO_p_ringbuffer',
        'smartx_PhoneMusic_CF_48_STEREO_p_ringbuffer', 'smartx_NaviAnnouncement_CF_48_STEREO_p_ringbuffer']
        .forEach((n) => fs.writeFileSync(path.join(other, n), ''));
    assert.strictEqual(pickChannel(other), null, 'no mixing into a sink or a phone stream');

    // 48 kHz stereo: two frames become one averaged frame
    const buf = Buffer.alloc(16);                        // 4 frames
    [[100, -100], [300, -300], [1000, 500], [2000, 1500]].forEach((f, i) => {
        buf.writeInt16LE(f[0], i * 4); buf.writeInt16LE(f[1], i * 4 + 2);
    });
    const down = downsample(buf);
    assert.strictEqual(down.length, 8, 'half the frames');
    assert.deepStrictEqual([down.readInt16LE(0), down.readInt16LE(2), down.readInt16LE(4), down.readInt16LE(6)], [200, -200, 1500, 1000]);
}

/* ---------- the mixer against a fake SmartX ring buffer ---------- */
if (process.platform === 'win32') {
    // Python's non-blocking pipe API used by alsa_play.py is Linux-oriented; Windows can still run
    // the JS selection/player tests below, but cannot validate the native SmartX integration.
    console.log('native SmartX ring integration skipped on Windows');
} else {
function writeRing(dir, state) {
    const file = path.join(dir, 'smartx_CarPlayMain_CF_48_STEREO_p_ringbuffer');
    const period = 1024, periods = 4, ch = 2, fmt = 2, ss = 2, off = 64, rel = 8;
    const frames = period * periods, base = off + 40 + rel, size = base + frames * ch * ss + 64;
    let fd = state.fd;
    if (!fd) {
        fd = fs.openSync(file, 'w+');
        const head = Buffer.alloc(size);
        head.write('_ringBufferReal', 8, 'ascii');
        head.writeUInt32LE(period, off);
        head.writeUInt32LE(periods, off + 4);
        head.writeUInt32LE(ch, off + 8);
        head.writeUInt32LE(0, off + 12);
        head.writeUInt32LE(0, off + 16);                 // read
        head.writeUInt32LE(0, off + 20);                 // write
        head.writeUInt32LE(fmt, off + 24);
        head.writeUInt32LE(ss, off + 28);
        head.writeUInt32LE(0, off + 32);                 // level
        head.writeUInt8(1, off + 36);                    // shared
        head.writeUInt8(1, off + 37);                    // initialised
        head.writeBigInt64LE(BigInt(rel), off + 40);
        fs.writeSync(fd, head, 0, head.length, 0);
        state.fd = fd; state.off = off; state.base = base;
        state.period = period; state.frames = frames; state.size = size; state.file = file;
        state.w = 0; state.r = 0; state.phase = 0;
    }
    // "CarPlay" writes one period of music and SmartX consumes one period
    const music = Buffer.alloc(period * ss);
    for (let i = 0; i < period; i++) {
        const v = Math.round(8000 * Math.sin(state.phase));
        state.phase += 2 * Math.PI * 440 / 48000;
        music.writeInt16LE(v, i * ss);
    }
    fs.writeSync(fd, music, 0, music.length, state.base + state.w * ss);                     // left
    fs.writeSync(fd, music, 0, music.length, state.base + state.frames * ss + state.w * ss);  // right
    state.w = (state.w + period) % state.frames;
    state.r = (state.w - state.frames / 2 + state.frames) % state.frames;
    // read position at +16, write position at +20, level at +32 (format and bytes per value sit in between)
    const head = Buffer.alloc(4);
    head.writeUInt32LE(state.r, 0); fs.writeSync(fd, head, 0, 4, state.off + 16);
    head.writeUInt32LE(state.w, 0); fs.writeSync(fd, head, 0, 4, state.off + 20);
    head.writeUInt32LE(state.frames / 2, 0); fs.writeSync(fd, head, 0, 4, state.off + 32);
    return state;
}

function peaks(state) {
    const pcm = Buffer.alloc(state.frames * 4);
    fs.readSync(state.fd, pcm, 0, pcm.length, state.base);
    let max = 0, sum = 0;
    for (let i = 0; i < pcm.length; i += 2) { const v = Math.abs(pcm.readInt16LE(i)); if (v > max) max = v; sum += v; }
    return { max: max, mean: sum / (pcm.length / 2) };
}

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-ring-'));
    const state = writeRing(dir, {});
    const musicOnly = peaks(state);
    assert.ok(musicOnly.max > 7000 && musicOnly.max <= 8000, 'pure music in the ring: ' + musicOnly.max);

    const child = cp.spawn('python3', [TOOL, 'mix', 'CarPlayMain_CF_48_STEREO', '24000'], {
        env: Object.assign({}, process.env, { TOMWRKS_SHM_DIR: dir }),
        stdio: ['pipe', 'pipe', 'pipe'],
    });
    let err = '';
    child.stderr.on('data', (d) => { err += d.toString('utf8'); });
    child.stdout.resume();
    const closed = new Promise((r) => child.on('close', (c) => r(c)));   // attach before it can exit

    // 200 Hz engine tone at 24 kHz, 10 ms blocks, a little ahead of real time
    const engine = Buffer.alloc(240 * 4);
    let phase = 0, fed = 0;
    const feed = setInterval(() => {
        for (let i = 0; i < 240; i++) {
            const v = Math.round(4000 * Math.sin(phase));
            phase += 2 * Math.PI * 200 / 24000;
            engine.writeInt16LE(v, i * 4); engine.writeInt16LE(v, i * 4 + 2);
        }
        try { child.stdin.write(Buffer.from(engine)); fed++; } catch (_) { /* test ends */ }
    }, 10);
    const music = setInterval(() => writeRing(dir, state), 5);

    await new Promise((r) => setTimeout(r, 900));
    clearInterval(feed); clearInterval(music);
    await new Promise((r) => setTimeout(r, 120));
    const mixed = peaks(state);
    try { child.stdin.end(); } catch (_) { /* gone */ }
    const code = await Promise.race([closed, new Promise((r) => setTimeout(() => r('timeout'), 4000))]);
    if (code === 'timeout') child.kill('SIGTERM');
    fs.closeSync(state.fd);

    assert.ok(/mischt in CarPlayMain_CF_48_STEREO/.test(err), 'mixer accepted the ring buffer layout: ' + err.slice(0, 200));
    assert.ok(!/Musikstrom|Traceback/.test(err), 'no ring error: ' + err.slice(0, 200));
    assert.ok(fed > 40, 'engine PCM was fed: ' + fed);
    assert.ok(mixed.max > musicOnly.max + 1500, 'engine added on top of the music: ' + musicOnly.max + ' -> ' + mixed.max);
    assert.ok(mixed.max <= 32767, 'no clipping: ' + mixed.max);
    assert.strictEqual(code, 0, 'mixer exits cleanly on EOF');
    assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => /\.tmp/.test(f)), [], 'no temp files');
    console.log('carplay mix tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
}

/* ---------- the player wrapper: availability, state, stop ---------- */
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-avail-'));
    const player = new RingMixPlayer({ synth: { renderS16: () => Buffer.alloc(8) }, dir: dir, tool: TOOL });
    assert.strictEqual(player.available(), false);
    assert.ok(/No CarPlay\/Android Auto music stream/.test(player.reason()));
    fs.writeFileSync(path.join(dir, 'smartx_CarPlayMain_CF_48_STEREO_p_ringbuffer'), '');
    assert.strictEqual(player.available(), true);
    assert.ok(/Ready to mix into CarPlayMain/.test(player.reason()));

    const written = [];
    const child = new (require('events').EventEmitter)();
    child.stdin = new (require('events').EventEmitter)();
    child.stdin.write = (b) => { written.push(b.length); return true; };
    child.stdin.destroy = () => {};
    child.stdout = { on() {}, resume() {} };
    child.stderr = { on() {} };
    child.kill = () => child.emit('close', 0);
    let synths = 0;
    const p2 = new RingMixPlayer({
        synth: { renderS16: (n) => { synths++; return Buffer.alloc(n * 4); } },
        dir: dir, tool: TOOL, findPython: () => '/usr/bin/python3',
        spawn: () => child, onState: () => {},
    });
    assert.strictEqual(p2.start(), true);
    assert.ok(p2.playing());
    // PCM pumping begins immediately with a short lead.
    setTimeout(() => {
        try {
            assert.ok(written.length >= 1 && synths >= 1, 'pumped after the start delay');
            p2.stop();
            assert.strictEqual(p2.playing(), false);
            console.log('player wrapper tests passed');
        } catch (e) { console.error(e); process.exit(1); }
    }, 220);
}

/* ---------- a broken pipe must not hide the mixer's own message ---------- */
{
    const EventEmitter = require('events').EventEmitter;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mix-said-'));
    const file = path.join(dir, 'smartx_CarPlayMain_CF_48_STEREO_p_ringbuffer');
    fs.writeFileSync(file, '');
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.write = () => true;
    child.stdin.destroy = () => {};
    child.stdout = { on() {}, resume() {} };
    child.stderr = new EventEmitter();
    child.kill = () => {};
    const p = new RingMixPlayer({
        synth: { renderS16: (n) => Buffer.alloc(n * 4) }, dir: dir, tool: TOOL,
        findPython: () => '/usr/bin/python3', spawn: () => child, log: { warn() {}, info() {} },
    });
    assert.strictEqual(p.start(), true);
    child.stderr.emit('data', Buffer.from('alsa_play: Musikstrom CarPlayMain: [Errno 13] Permission denied\n'));
    child.stdin.emit('error', new Error('write EPIPE'));
    assert.ok(/Permission denied/.test(p.lastError), 'the mixer message survives the broken pipe: ' + p.lastError);
    assert.ok(/EPIPE/.test(p.lastError), 'the pipe error is still named: ' + p.lastError);
}
