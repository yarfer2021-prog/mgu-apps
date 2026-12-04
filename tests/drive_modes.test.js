'use strict';
// drive_modes: the driving experience switch -> sound preset. PC only, no car.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '../apps/active_sound_drive');
const DM = require(APP + '/drive_modes');
const E = require(APP + '/engines');

const i6 = E.get('inline6'), ev = E.get('ev_pulse');

/* signal decoding (numbers as the kit apps use them, strings as a fallback) */
assert.strictEqual(DM.modeOf(2), 'sport');
assert.strictEqual(DM.modeOf(15), 'sport');
assert.strictEqual(DM.modeOf(28), 'sport');
assert.strictEqual(DM.modeOf(8), 'eco');
assert.strictEqual(DM.modeOf(5), 'comfort');
assert.strictEqual(DM.modeOf(10), 'comfort');
assert.strictEqual(DM.modeOf(20), 'comfort');
assert.strictEqual(DM.modeOf('SPORT_PLUS'), 'sportplus');
assert.strictEqual(DM.modeOf('Sport+'), 'sportplus');
assert.strictEqual(DM.modeOf('SPORT'), 'sport');
assert.strictEqual(DM.modeOf('ECO_PRO'), 'eco');
assert.strictEqual(DM.modeOf('COMFORT'), 'comfort');
assert.strictEqual(DM.modeOf('ADAPTIVE'), 'comfort');
assert.strictEqual(DM.modeOf(null), null);
assert.strictEqual(DM.modeOf(''), null);
assert.strictEqual(DM.modeOf(99), null);
assert.strictEqual(DM.modeOf('NOT_A_MODE'), null);

/* presets: quiet in Eco, loud and detailed in Sport+, always ASCII (car fonts) */
assert.deepStrictEqual(Object.keys(DM.PRESETS).sort(), ['comfort', 'eco', 'sport', 'sportplus']);
for (const m of Object.keys(DM.PRESETS)) {
    const p = DM.PRESETS[m];
    assert.ok(p.volume > 0 && p.volume <= 1, m + ' volume');
    assert.ok(p.character === 'subtle' || p.character === 'detailed', m + ' character');
    assert.ok(/^[\x20-\x7e]+$/.test(p.label), m + ' ASCII label');
    assert.ok(/^[\x20-\x7e]+$/.test(DM.label(m)), m + ' ASCII label()');
}
assert.ok(DM.gain('eco') < DM.gain('sport'));
assert.strictEqual(DM.gain(null), 1);
assert.strictEqual(DM.label(null), 'unknown');

/* tuning is a multiplier on the user's own tuning, cleaned for the profile */
assert.deepStrictEqual(DM.tuneFor(i6, {}, 'eco'), { pops: 0, bangs: 0, intake: 0.75, rasp: 0.75 });
assert.deepStrictEqual(DM.tuneFor(i6, {}, 'comfort'), { pops: 0.75, bangs: 0.5 });
assert.deepStrictEqual(DM.tuneFor(i6, {}, 'sport'), { pops: 1.25, bangs: 1.25, intake: 1.25 });
// 1.5 (saved by the user) x 1.75 stays inside the 0..2 / 0.25 grid
assert.strictEqual(DM.tuneFor(i6, { pops: 1.5 }, 'sportplus').pops, 2);
assert.strictEqual(DM.tuneFor(i6, { pops: 0.5 }, 'sport').pops, 0.75);
// 0.5 x 1.75 = 0.875 -> 1.0 = "as designed", so the key is dropped (the synth default is 1)
assert.strictEqual(DM.tuneFor(i6, { pops: 0.5 }, 'sportplus').pops, undefined);
assert.strictEqual(E.cleanTune(i6, { pops: 1 }).pops, undefined, '1 is the default and is not stored');
// unknown mode and missing tuning: untouched
assert.deepStrictEqual(DM.tuneFor(i6, { pops: 1.5 }, null), { pops: 1.5 });
assert.deepStrictEqual(DM.tuneFor(i6, {}, null), {});
// tonal profiles keep only their own controls
assert.deepStrictEqual(DM.tuneFor(ev, {}, 'sportplus'), { rasp: 1.25 });
// every cleaned tune is a valid tune for every profile
for (const p of E.PROFILES) for (const m of Object.keys(DM.PRESETS)) {
    const t = DM.tuneFor(p, null, m);
    assert.deepStrictEqual(t, E.cleanTune(p, t), p.id + '/' + m + ' is a clean tune');
}

/* manifest: the mode signal is declared, the follow setting exists, ASCII only */
const fs = require('fs');
const app = JSON.parse(fs.readFileSync(APP + '/app.json', 'utf8'));
assert.strictEqual(app.id, 'active_sound_drive');
assert.strictEqual(app.signals['de.bmw.infotainment.drivingexcitement.FES'].statusFESVehicleDynamicSwitchHMI, 'rs');
assert.ok(app.signals['de.bmw.infotainment.drivingexcitement.FES'].statusActualValueTorque2, 'torque still declared');
const follow = app.settings.find((s) => s.key === 'followMode');
assert.ok(follow && follow.default === 'on', 'follow mode setting defaults to on');
assert.strictEqual(DM.IFACE, 'de.bmw.infotainment.drivingexcitement.FES');
// Node 8 on the head unit: no optional chaining, no nullish coalescing, ASCII only
for (const f of fs.readdirSync(APP).filter((x) => /\.js$/.test(x) && x !== 'qr_vendor.js')) {
    const src = fs.readFileSync(APP + '/' + f, 'utf8');
    assert.ok(!/\?\.[a-zA-Z_(\[]|\?\?/.test(src), f + ': no ?. or ?? (Node 8)');
    assert.ok(!/[^\x00-\x7e]/.test(src), f + ': ASCII only');
    new (require('vm').Script)(src, { filename: f });
}
const main = fs.readFileSync(APP + '/main.js', 'utf8');
assert.ok(main.indexOf('DM.modeOf(') > 0 && main.indexOf('applyDriveMode()') > 0, 'main.js applies the mode');
assert.ok(main.indexOf('cfg.volume * modeGain()') > 0, 'mode volume reaches the player');

console.log('drive_modes tests passed');
