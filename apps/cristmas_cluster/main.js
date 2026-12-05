'use strict';

// Full-panel multicolour automotive icon show using the public cluster-render client API.
// Every icon is decorative. A fresh, live speed sample at exactly 0 km/h is required.
const mgu = require('./kit/mgu');
const Car = require('./kit/car');
const { ClusterRender } = require('./cluster_render_client');
const { makeArtwork, updateIcons, W, H } = require('./show');
const { isSafelyParked, hasPanelTarget } = require('./safety');

mgu.run({
    async start(ctx) {
        const { ui, log, settings } = ctx;
        const car = new Car(ctx, ['speed', 'gear'], { pollMs: 3000 });
        const cr = new ClusterRender('cristmas_cluster');
        let requested = false;
        let shown = false;
        let ref = 0;
        let timer = null;
        let artwork = null;
        let iconState = null;
        let cursor = 0;
        let phase = 0;
        let showInstallHelp = false;
        let rendererState = 'checking';
        let rendererLayerState = 'off';
        let layerCreatedAt = 0;
        const rendererCheckStarted = Date.now();
        let notice = 'Decorative lights. Enable only while safely parked.';

        function freshStopped() {
            return isSafelyParked(car.data(), Date.now());
        }
        function clearLayer() {
            if (ref) {
                const oldRef = ref;
                ref = 0;
                try { cr.set(oldRef, { visible: false }); } catch (_) {}
                try { cr.drop(oldRef); } catch (_) {}
            }
            shown = false;
            rendererLayerState = 'off';
        }
        function stop(reason) {
            requested = false;
            if (timer) { clearInterval(timer); timer = null; }
            clearLayer();
            notice = reason;
            updateButtons();
        }
        function drawInitial() {
            if (!requested || !freshStopped() || !cr.ready || ref) return;
            ref = cr.image({ target: 'panel', klass: 'overlay', z: 20,
                x: 0, y: 0, w: W, h: H, iw: W, ih: H, visible: true });
            if (!ref) { stop('Renderer could not create the panel layer.'); return; }
            rendererLayerState = 'requesting';
            layerCreatedAt = Date.now();
            artwork = makeArtwork(settings.get('brightness') || 'normal');
            iconState = artwork;
            if (!cr.pixels(ref, null, artwork.pixels)) { stop('Renderer rejected the initial cluster image.'); return; }
            shown = true;
            cursor = 0;
            phase = 0;
            notice = 'Lights on. They turn off if speed data changes or goes stale.';
            if (!timer) timer = setInterval(tick, 100);
            updateButtons();
        }
        function tick() {
            if (!requested) return;
            if (!freshStopped()) { stop('Lights stopped: fresh live speed must be 0 km/h.'); return; }
            if (!cr.ready) { stop('Lights stopped: cluster renderer disconnected.'); return; }
            if (!shown) { drawInitial(); return; }
            if (rendererLayerState !== 'shown' && Date.now() - layerCreatedAt > 10000) {
                stop('Renderer did not confirm that the cluster layer became visible.'); return;
            }
            phase++;
            const batchSize = Math.min(16, iconState.icons.length - cursor);
            const rects = updateIcons(iconState, cursor, batchSize, phase,
                settings.get('animation') || 'chase', settings.get('brightness') || 'normal');
            if (rects.rects.length && !cr.pixels(ref, rects.rects, rects.bytes)) {
                stop('Renderer rejected an animation update.'); return;
            }
            cursor += batchSize;
            if (cursor >= iconState.icons.length) cursor = 0;
        }
        function updateButtons() {
            ui.text('BTN_TOGGLE', requested ? 'Lights: On (park only)' : 'Lights: Off (park only)');
            ui.text('BTN_RENDER_HELP', cr.ready ? 'Renderer status' : 'Get cluster-render');
        }

        cr.on('ready', () => {
            const targetList = String(cr.targets || '');
            rendererState = hasPanelTarget(targetList) ? 'ready' : 'unsupported';
            log.info('cluster-render ready: ' + (cr.targets || 'unknown targets') + '; panel=' + rendererState);
            if (requested && rendererState === 'ready') drawInitial();
            else if (requested) stop('This renderer does not advertise the full cluster panel target.');
            updateButtons();
        });
        cr.on('disconnected', () => {
            rendererState = 'missing';
            if (requested) stop('Lights stopped: cluster-render disconnected.');
            updateButtons();
        });
        cr.on('layer', (layerRef, state, reason) => {
            if (layerRef !== ref) return;
            rendererLayerState = state;
            if (['error', 'hidden', 'stalled', 'suspended'].indexOf(state) >= 0 && requested) {
                stop('Lights stopped by renderer (' + state + (reason ? ': ' + reason : '') + ').');
            }
        });
        cr.on('refused', (op, layerRef, reason) => {
            if (layerRef === ref && requested)
                stop('Renderer refused the cluster layer' + (reason ? ': ' + reason : '.'));
        });
        cr.connect();

        ui.onClick('BTN_TOGGLE', () => {
            if (requested) { stop('Lights switched off.'); return; }
            if (!cr.ready || rendererState !== 'ready') {
                showInstallHelp = true;
                notice = rendererState === 'unsupported' ? 'Renderer found, but it does not provide the panel target.' : 'cluster-render is not detected or is not running.';
                updateButtons();
                return;
            }
            if (!freshStopped()) {
                notice = 'Unavailable: wait for fresh live speed data showing 0 km/h.';
                updateButtons();
                return;
            }
            requested = true;
            notice = 'Starting lights…';
            drawInitial();
            if (!timer) timer = setInterval(tick, 100);
            updateButtons();
        });
        ui.onClick('BTN_RENDER_HELP', () => {
            showInstallHelp = !showInstallHelp;
            notice = showInstallHelp ? (cr.ready ? 'Renderer status: ' + rendererState + '; targets ' + cr.targets + '.' :
                'Install Cluster renderer from the MGU Store, then return here.') : 'Renderer status: ' + rendererState + '.';
            updateButtons();
        });
        updateButtons();
        ctx.loop('MAIN', 4, async () => {
            const t = ctx.theme();
            const cv = ctx.canvas(1600, 520).clear(t.bg);
            cv.text('CristmasCluster', 56, 72, 36, t.text, { literal: true });
            cv.text('Full-screen animated automotive indicator icons', 56, 126, 23, t.text, { literal: true });
            cv.text('Status: ' + (requested ? 'ON' : 'OFF'), 56, 205, 28, requested ? '#35d98b' : t.text, { literal: true });
            cv.text('Vehicle: ' + (freshStopped() ? 'Park · 0 km/h (live)' : 'Park and fresh 0 km/h not confirmed'), 56, 255, 23, t.text, { literal: true });
            cv.text('cluster-render: ' + (cr.ready ? rendererState : (Date.now() - rendererCheckStarted > 5000 ? 'not detected / not running' : 'checking…')),
                56, 305, 21, cr.ready && rendererState === 'ready' ? '#35d98b' : t.warn, { literal: true });
            if (showInstallHelp && cr.ready) {
                cv.text('Renderer backend: ' + (cr.backend || 'unknown'), 56, 355, 21, t.text, { literal: true });
                cv.text('Available targets: ' + (cr.targets || 'none reported'), 56, 391, 19, t.text, { literal: true });
                cv.text('Panel layer: ' + rendererLayerState, 56, 424, 19, t.text, { literal: true });
                if (rendererState === 'unsupported') cv.text('Update Cluster renderer in MGU Store for panel:1920x720.', 56, 457, 17, t.warn, { literal: true });
            } else if (showInstallHelp || (!cr.ready && Date.now() - rendererCheckStarted > 5000)) {
                cv.text('To get the required renderer:', 56, 355, 21, t.text, { literal: true });
                cv.text('MGU Store → Sources → add robertnisipeanu/idrive-apps', 56, 391, 19, t.text, { literal: true });
                cv.text('Find “Cluster renderer” → Install, then return here.', 56, 424, 19, t.text, { literal: true });
                cv.text('Source: github.com/robertnisipeanu/idrive-apps', 56, 457, 17, t.text, { literal: true });
            } else {
                cv.text(notice, 56, 355, 21, t.warn, { literal: true });
                cv.text('The display replaces the original cluster while active. Park first; decorative icons are not warnings.',
                    56, 420, 19, t.text, { literal: true });
            }
            await ui.image('MAIN_GFX', cv);
        });

        function shutdown() {
            try { stop('App stopped.'); } catch (_) {}
            try { cr.close(); } catch (_) {}
            process.exit(0);
        }
        process.on('SIGTERM', shutdown);
        process.on('SIGINT', shutdown);
    }
});
