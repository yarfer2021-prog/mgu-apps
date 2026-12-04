'use strict';
/*
 * mix_player.js - engine sound on top of CarPlay music.
 *
 * A source of our own on the front speakers loses against CarPlay: the phone owns that sink. So this
 * path does not open an audio device at all. It adds the engine sound into the SmartX ring buffer of
 * the CarPlay music stream, a few milliseconds before SmartX reads it: the music keeps playing and
 * nothing is ducked while there is headroom - only when the sum would clip is the music pulled down
 * a little (never hard-clipped).
 *
 * The ring buffer and the mixing itself come from TomWrks Sound (tools/tomwrks-audiod/alsa_play.py
 * 'mix', MIT, see native/sound-mix/LICENSE). That code was proven in a car; the ring layout is
 * hardware and firmware specific, so it is not re-implemented here. This file only finds the
 * channel, feeds 24 kHz PCM and reports the state.
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const TOOL = '/var/opt/mgu-sound-mix/current/alsa_play.py';
// The head unit has no python3 on PATH: the interpreter comes with the mgu-python tool, which installs
// into /var/opt/mgu-python/current/bin. spawn('python3') then fails with ENOENT even though it is
// there, so every candidate is looked up on disk first.
const PYTHON = [
    '/var/opt/mgu-python/current/bin/python3',
    '/var/opt/mgu-python/current/bin/python',
    '/usr/bin/python3',
    '/usr/local/bin/python3',
    '/bin/python3',
    '/usr/bin/python3.12',
    '/usr/bin/python3.11',
];
const PYTHON_NAMES = ['python3', 'python', 'python3.12', 'python3.11', 'python3.10', 'python3.9'];
const PYTHON_DIRS = ['/var/opt/mgu-python/current/bin', '/usr/bin', '/usr/local/bin', '/bin'];
PYTHON_DIRS.forEach((d) => { if (PYTHON.indexOf(d + '/python3') < 0) PYTHON.push(d + '/python3'); });
const SHM = '/dev/shm';
const RATE = 24000;          // the mixer takes 4-byte stereo frames at 24 kHz (CarPlay music channels)
const TICK_MS = 10;
const LEAD_MS = 100;         // ahead of the clock, like a small audio buffer
const RING = /^smartx_(.+)_p_ringbuffer$/;

/** Can this file be started: exists, readable and executable. */
function canExec(file) {
    try {
        if (!fs.statSync(file).isFile()) return false;
        fs.accessSync(file, fs.constants.R_OK | fs.constants.X_OK);
        return true;
    } catch (_) { return false; }
}

/** A python interpreter in this directory, whatever the tool named it (python3, python, python3.12, ...). */
function pythonIn(dir) {
    let i;
    for (i = 0; i < PYTHON_NAMES.length; i++) {
        const p = dir + '/' + PYTHON_NAMES[i];
        if (canExec(p)) return p;
    }
    let names = [];
    try { names = fs.readdirSync(dir); } catch (_) { return ''; }
    names.sort();
    for (i = 0; i < names.length; i++) {
        if (/^python[0-9.]*$/.test(names[i]) && canExec(dir + '/' + names[i])) return dir + '/' + names[i];
    }
    return '';
}

/** The python3 on this head unit: the mgu-python tool's own binary, else a system one, else one on PATH. */
function findPython(name) {
    if (name && name !== 'python3' && name !== 'python') return canExec(name) ? name : '';
    let i, p;
    for (i = 0; i < PYTHON.length; i++) if (canExec(PYTHON[i])) return PYTHON[i];
    let dirs = [];
    try { dirs = fs.readdirSync('/var/opt'); } catch (_) { dirs = []; }
    for (i = 0; i < dirs.length; i++) {
        if (dirs[i] === 'mgu-python') continue;                                 // already tried above
        p = pythonIn('/var/opt/' + dirs[i] + '/current/bin');
        if (p) return p;
    }
    const path = (process.env.PATH || '').split(':');
    for (i = 0; i < path.length; i++) {
        if (!path[i]) continue;
        p = pythonIn(path[i]);
        if (p) return p;
    }
    return '';
}

/** SmartX playback channels present in /dev/shm: [{ file, name, rate }]. */
function channels(dir) {
    let names = [];
    try { names = fs.readdirSync(dir || SHM); } catch (_) { return []; }
    const out = [];
    names.forEach((n) => {
        const m = RING.exec(n);
        if (!m) return;
        const rate = /_CF_24_/i.test(n) ? 24000 : /_CF_48_/i.test(n) ? 48000 : null;
        out.push({ file: path.join(dir || SHM, n), name: m[1], rate: rate });
    });
    return out;
}

/** The music stream to mix into: CarPlay first (that is what the car plays), else the first 24 kHz channel. */
function pickChannel(dir, preferred) {
    const all = channels(dir);
    if (preferred) {
        const hit = all.filter((c) => c.name === preferred)[0];
        if (hit) return hit;
    }
    const carplay = all.filter((c) => /carplay/i.test(c.name) && c.rate === RATE);
    if (carplay.length) return carplay[0];
    const any24 = all.filter((c) => c.rate === RATE);
    return any24.length ? any24[0] : null;
}

/** 48 kHz -> 24 kHz, S16LE stereo: average two frames (two poles of the same decimation). */
function downsample(buf) {
    const frames = Math.floor(buf.length / 4), out = Buffer.alloc(Math.floor(frames / 2) * 4);
    for (let i = 0; i < Math.floor(frames / 2); i++) {
        const a = i * 8, b = a + 4, o = i * 4;
        out.writeInt16LE(Math.round((buf.readInt16LE(a) + buf.readInt16LE(b)) / 2), o);
        out.writeInt16LE(Math.round((buf.readInt16LE(a + 2) + buf.readInt16LE(b + 2)) / 2), o + 2);
    }
    return out;
}

class RingMixPlayer {
    /**
     * opts: { synth, tool, dir, channel, findPython(name), spawn, exists(file), log, onState }
     * The synthesizer is shared with the normal player, so profile, tuning and volume stay in one place.
     */
    constructor(opts) {
        const o = opts || {};
        this.synth = o.synth;
        this.tool = o.tool || TOOL;
        this.dir = o.dir || SHM;
        this.preferred = o.channel || '';
        this.findPython = o.findPython || findPython;
        this.spawn = o.spawn || cp.spawn;
        this.exists = o.exists || ((f) => { try { fs.accessSync(f, fs.constants.R_OK); return true; } catch (_) { return false; } });
        this.log = o.log || console;
        this.onState = o.onState || (() => {});
        this.run = null;
        this.status = 'off';
        this.detail = '';
        this.lastError = '';       // kept until the next successful start: the Setup test and the row show it
        this.channel = null;
        this.stats = { written: 0, underruns: 0, late: 0, progress: 0 };
    }

    /** Everything the Setup test can say about this path, one line each. */
    diag() {
        const all = channels(this.dir);
        const c = pickChannel(this.dir, this.preferred);
        const lines = [
            'Mix tool: ' + (this.exists(this.tool) ? this.tool : 'NOT installed (mgu-sound-mix)'),
            'Python: ' + (this.findPython('python3') || 'not found - install mgu-python in MGU Store'),
            'Streams in /dev/shm: ' + (all.length ? all.map((x) => x.name + ' ' + (x.rate || '?') + ' Hz').join(', ') : 'none'),
            'Music stream: ' + (c ? c.name + ' ' + c.rate + ' Hz' : 'no 24 kHz stream - start CarPlay music'),
        ];
        if (this.lastError) lines.push('Last error: ' + this.lastError);
        return lines;
    }

    /** Start the mixer for a moment and report what happened (Setup test). */
    probe(cb) {
        const self = this;
        if (this.playing()) this.stop();
        if (!this.available()) { cb({ ok: false, detail: this.reason(), written: 0 }); return; }
        this.lastError = '';
        if (!this.start()) { cb({ ok: false, detail: this.detail, written: 0 }); return; }
        const ch = this.channel;
        setTimeout(function () {
            const written = self.stats.written;
            const status = self.status;
            const detail = self.detail;
            self.stop();
            cb({ ok: status !== 'error' && written > 0, written: written, detail: detail, channel: ch ? ch.name : '' });
        }, 1500);
    }

    /** Is the mixer available: the tool installed and a 24 kHz SmartX music channel present? */
    available() {
        return this.exists(this.tool) && !!pickChannel(this.dir, this.preferred);
    }

    /** Why not, for the Setup row. */
    reason() {
        if (!this.exists(this.tool)) return 'Install the tool Sound Mix (mgu-sound-mix) in MGU Store';
        const all = channels(this.dir);
        if (!all.length) return 'No SmartX music stream in /dev/shm (is CarPlay playing music?)';
        const c = pickChannel(this.dir, this.preferred);
        if (!c) return 'Only 48 kHz streams (' + all.map((x) => x.name).join(', ') + '): the mixer needs a 24 kHz CarPlay stream';
        return 'Ready to mix into ' + c.name;
    }

    state(status, detail) {
        this.status = status;
        this.detail = detail || '';
        if (status === 'error' && this.detail) this.lastError = this.detail;
        this.onState({ status: status, detail: this.detail });
    }

    playing() { return !!this.run; }

    start() {
        if (this.run) return true;
        const c = pickChannel(this.dir, this.preferred);
        if (!c) { this.state('error', this.reason()); return false; }
        if (!this.exists(this.tool)) { this.state('error', this.reason()); return false; }
        const python = this.findPython('python3');
        if (!python) { this.state('error', 'python3 not found: install mgu-python in MGU Store'); return false; }
        let child;
        try {
            child = this.spawn(python, [this.tool, 'mix', c.name, String(RATE)], { stdio: ['pipe', 'pipe', 'pipe'] });
        } catch (e) { this.state('error', 'mixer did not start: ' + e.message); return false; }
        const run = { child: child, t0: Date.now(), produced: 0, timer: null, error: '' };
        this.run = run;
        this.channel = c;
        this.stats = { written: 0, underruns: 0, late: 0, progress: 0 };
        let err = '';
        child.stderr.on('data', (d) => {
            err += d.toString('utf8');
            let k;
            while ((k = err.indexOf('\n')) >= 0) {
                const line = err.slice(0, k); err = err.slice(k + 1);
                if (/underrun!!! \(Musik/.test(line)) this.stats.late++;
                else if (/underrun!!!/.test(line)) this.stats.underruns++;
                if (/Musikstrom|Kanal|Rate|Traceback|Error/.test(line)) this.log.warn('[Active Sound] mix: ' + line.trim());
            }
            if (err.length > 2000) err = '';
        });
        let out = '';
        child.stdout.on('data', (d) => {
            out += d.toString('utf8');
            const m = /P (\d+)/.exec(out);
            if (m) this.stats.progress = Number(m[1]);
            if (out.length > 500) out = '';
        });
        child.on('error', (e) => this.fail(run, 'mixer: ' + e.message));
        child.stdin.on('error', (e) => this.fail(run, 'music stream: ' + e.message));
        child.on('close', (code) => {
            if (this.run !== run) return;
            this.fail(run, 'mixer stopped (code ' + code + ')' + (err ? ': ' + err.trim().split('\n').pop().slice(0, 160) : ''));
        });
        this.lastError = '';
        this.state('playing', 'Mixing into ' + c.name);
        run.timer = setInterval(() => this.pump(run, c.rate), TICK_MS);
        this.pump(run, c.rate);
        return true;
    }

    pump(run, rate) {
        if (this.run !== run) return;
        const due = Math.floor((Date.now() - run.t0 + LEAD_MS) / 1000 * RATE);
        let want = due - run.produced;
        if (want > RATE / 4) { run.produced = due - RATE / 50; want = RATE / 50; }   // after a stall: resync
        while (want > 0) {
            const n = Math.min(240, want);                  // 10 ms of 24 kHz audio
            const pcm = downsample(this.synth.renderS16(n * 2));
            try { run.child.stdin.write(pcm); } catch (e) { return this.fail(run, 'music stream: ' + e.message); }
            run.produced += n;
            this.stats.written += n;
            want -= n;
        }
    }

    fail(run, msg) {
        if (this.run !== run) return;
        this.stop();
        this.state('error', msg);
    }

    stop() {
        const run = this.run;
        if (!run) return;
        this.run = null;
        clearInterval(run.timer);
        try { run.child.stdin.destroy(); } catch (_) { /* gone */ }
        try { run.child.kill('SIGTERM'); } catch (_) { /* gone */ }
        this.state('off', '');
    }
}

module.exports = { RingMixPlayer, TOOL, SHM, RATE, PYTHON, PYTHON_NAMES, channels, pickChannel, downsample, findPython, pythonIn, canExec };
