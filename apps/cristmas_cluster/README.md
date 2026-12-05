# CristmasCluster

Standalone MGU Store app source for a multicolour instrument-cluster display inspired by the supplied photo. It uses automotive indicator-style icons only: no holiday ornaments, trees, snowflakes or other seasonal symbols. The original cluster is covered by the full-screen image layer while the show runs. The symbols are decorative and are not real vehicle warning telltales.

## Add to an MGU apps repository

1. Copy this directory to `apps/cristmas_cluster/` in your MGU source repository.
2. Merge the component object in `mgu-repo.snippet.json` into the root `mgu-repo.json` `components` array.
3. Build with `python3 tools/build_store_app.py cristmas_cluster`.
4. Upload the generated package to the repository's normal app release/store workflow.

Requires the repository's `cluster-render` app at version 0.4.0 or later and an ID7-compatible MGU with the renderer service. The app checks for the service and the `panel` target before showing anything. If it is unavailable, the app offers installation steps: in MGU Store, add source `robertnisipeanu/idrive-apps`, find **Cluster renderer**, and install it. The package manifest also declares the renderer dependency, so an MGU Store installation can resolve it as a dependency. The app starts in the background but never takes over the cluster automatically. Tap **Lights: Off (park only)** to request the display.

## Safety and behavior

- The app requests read-only speed and selector signals.
- The display can start only after a fresh, live reading confirms selector `P` and exactly 0 km/h. Missing, stale, demo, reverse/neutral/drive, negative, or nonzero readings keep the display off.
- While active, the app checks the latest speed and selector every 100 ms and hides/releases its layer if the speed sample is older than 5 seconds or the car is no longer confirmed in Park at zero speed. It does not restart automatically; tap the button again when parked.
- This is a full-panel overlay and replaces the normal cluster while active. Use only when parked, and switch it off before driving. The app cannot guarantee a specific vehicle/firmware will expose the compatible renderer target.
- Animation updates only small changed icon tiles; it does not stream a full 1920×720 frame each tick.
- The app uses one full-panel image layer and limits renderer dirty updates to 16 icon rectangles per frame, matching the renderer protocol limits.

## Reference and attribution

The implementation follows the public `cluster-render` image-layer API used by the `Cluster Themes` app. The bundled Node client is copied from the MGU `custom_cluster` app and retains its MPL-2.0 license and copyright notice. The artwork and animation code in `main.js` and `show.js` are original to this app.
