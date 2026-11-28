# v83 - frame-cost cuts, ?fps=1, limp of wounded mobs

## Frame cost (goal from the owner: 70 FPS = 14.3 ms per frame)
Measured with a CDP CPU profile, headless Chromium with software canvas (no GPU), seed 31337, 8 s raid, 1280x720. **Not a phone and not a GPU.**
- Before (v82): frame() 12.1 and 13.1 ms of JS per frame in two runs, render() 9.5 and 10.3 ms.
- After (v83): frame() 9.5 and 10.8 ms, render() 7.3 and 8.2 ms. About 2.3 ms of JS per frame less.
- What changed, with no visual change: `updateInside` tests the player against each building's cached bounding box before the polygon test (the polygon test ran for ~1800 buildings every frame, 1.1 ms); `canvas.clientWidth` is cached (reading it every frame forced a layout, 0.6 ms) and refreshed on resize; the "nearest container" search in `drawSearch` rejects far containers by coordinates first (0.3 ms).
- Frame interval in this environment is still P50 33.4 ms, P95 50 ms, P99 67 ms because software rasterisation costs ~32 ms per frame ("(program)" in the profile). The 70 FPS target cannot be confirmed or refuted here. The remaining JS cost per frame (~9.5 ms, of which the simulation ~2.2 ms) fits in 14.3 ms only if the GPU does the rasterisation.
- Open hot spots: ~1000 small fillRect per frame for facade windows and prop decoration (`prism`/`facade`, `drawContainer3D`), 18 `createPattern` per frame, three full-screen composites (lamp light, fog saturation + veil), enemy simulation 2.2 ms per tick. Facade caching in offscreen canvases would change sampling of the decoration slightly and was not done.
- New `?fps=1`: on-screen FPS, frame-interval P50/P95/P99 and our own JS per frame, for measuring on the owner's PC.

## Limp (owner decision)
Below 60% health a mob's speed falls linearly to 55% at 0 health (`WL_CONFIG.LIMP`, flag `FLAGS.limp`, switch `?off=limp`). Measured: fleeing mob at 20% hp moves at ~70% of the speed of the same mob with the flag off, at 2% hp ~56%. Misfires and weapon fouling stay an idea and are not implemented.

## Tests
mechanics 45/45, behavior 63/63, extras 22/22, gangs 141/142 (known Vyshka failure, 11), pry 13/13, perception 11/11, districts-nav 10/10, save-dom 37/37, stairs 7/7, passability 47/47.
