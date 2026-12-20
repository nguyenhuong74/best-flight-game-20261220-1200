# Crimson Vale Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounties/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/nguyenhuong74/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounties/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/nguyenhuong74/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounties/best-flight-game-20261220-1200)

A dawn mail flight over a river valley. You fly a crimson low-wing mail
plane in chase view over patchwork fields, villages with lit windows, pine
hills and sailboats, threading ten golden rings strung down the river —
then you bring her home to the lamp-lit runway before the dawn clock
runs out.

## How to play

- **← →** or **A / D** — bank and turn
- **↑ / ↓** — climb and dive
- **W / S** — throttle up / down (watch the stall: too slow and the nose drops)
- **Shift** — boost
- **Mouse** — steer gently by moving the pointer
- **Enter** or click — start / fly again

Thread each golden ring to build your combo multiplier; centre hits pay
extra. After ring 10, follow the guide arrow to the runway and land
gently, aligned and slow, for the landing bonus. The HUD shows a compass
tape with heading, airspeed and altitude tapes, an artificial horizon,
throttle and vertical-speed gauges, the mission card and the clock.

## Run it

Static files, no build step, no network: serve `game/` with any static
server (`node serve.ts`, then open http://localhost:8080) or open
`game/index.html` in desktop Chrome. Sound is synthesised with Web Audio
(engine putter, wind, ring chimes) and starts on your first key or click.
`?shot=start|play|landing|end&seed=1` shows deterministic screenshot poses.

`node main.ts` copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR`
(or `/output`) and writes `dossier.json` with the vendored make.fun library.

## Licence

MIT — see [LICENSE](LICENSE).
