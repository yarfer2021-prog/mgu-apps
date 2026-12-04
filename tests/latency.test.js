'use strict';
// Adaptive lead of the head-unit stream: a late tick must grow the buffer instead of starving it,
// and the lead must never exceed what the negotiated ALSA buffer can hold.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '../apps/active_sound_drive');
const E = require(APP + '/engines');
const { LivePlayer } = require(APP + '/player');

function fakeRun(lead) {
    const bytes = { n: 0 };
    const run = {
        b: { route: true, name: 'BMW media route', lead: lead },
        sink: { write(buf) { bytes.n += buf.length; } },
        produced: 0, t0: Date.now(), lead: lead, lastPump: Date.now() - 300, grewAt: 0, stall: false,
    };
    return { run, bytes };
}

const player = new LivePlayer({ profile: E.get('inline6'), tune: null, route: {}, helper: '/x/mgu-sound-pcm',
    exists: () => true, find: () => null, dspClient: null, log: { warn() {}, info() {} } });

// 1) a 300 ms late tick grows the lead, up to the 110 ms cap
{
    const { run } = fakeRun(55);
    player.run = run;
    for (let i = 0; i < 10; i++) { run.lastPump = Date.now() - 300; player.pump(run); }
    assert.ok(run.lead > 55 && run.lead <= 110, 'lead grows but stays <= 110: ' + run.lead);
    assert.strictEqual(player.lead(), Math.round(run.lead));
}

// 2) the negotiated ALSA buffer limits it: 2688 frames = 56 ms -> at most 46 ms
{
    player.stats = { bufferFrames: 2688, periodFrames: 268, underruns: 0, droppedFrames: 0 };
    const { run } = fakeRun(55);
    player.run = run;
    for (let i = 0; i < 10; i++) { run.lastPump = Date.now() - 300; player.pump(run); }
    assert.strictEqual(run.lead, 46, 'lead capped by buffer: ' + run.lead);
}

// 3) a clean stream shrinks it again, but not below 45 ms
{
    player.stats = null;
    const { run } = fakeRun(105);
    player.run = run;
    run.grewAt = Date.now() - 16000;
    run.lastPump = Date.now() - 10;
    player.pump(run);
    assert.strictEqual(run.lead, 100, 'shrinks by 5 ms: ' + run.lead);
    for (let i = 0; i < 30; i++) { run.grewAt = Date.now() - 16000; run.lastPump = Date.now() - 10; player.pump(run); }
    assert.strictEqual(run.lead, 45, 'floor is 45 ms: ' + run.lead);
}

// 4) audio is actually produced at the requested rate (no burst after a stall)
{
    const { run, bytes } = fakeRun(55);
    player.run = run;
    run.t0 = Date.now() - 1000;              // one second of audio due, but never all at once
    run.lastPump = Date.now() - 10;
    player.pump(run);
    assert.ok(bytes.n > 0 && bytes.n <= 0.25 * 48000 * 4 + 4, 'bounded burst: ' + bytes.n);
    // resynced to the clock + the lead, never a full second of audio at once
    assert.ok(run.produced <= (1000 + 110) / 1000 * 48000, 'resynced to the clock, never ahead: ' + run.produced);
}

console.log('latency tests passed');
