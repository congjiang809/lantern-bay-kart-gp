# lantern-bay-kart-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/congjiang809/lantern-bay-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/congjiang809/lantern-bay-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Lantern Bay Kart GP** — a complete, original kart racer that plays offline in a desktop browser from static files. Eight karts line up on a sunset harbour grid for 3 laps: drift the lantern-lit S-curves to charge a boost, grab `?` crates for Lantern Boosts, Bubble Shields, Peel Traps and homing Comet Shells (leaders get defence, trailers get comets), hunt the boost-pad shortcut on the pier straight, and be first across the chequered gantry. Live lap counter, position tower, minimap, synthesized engine and jingles — keyboard and mouse, no network requests, no assets to download.

## Run it

```sh
node serve.ts
# then open http://localhost:8091
```

Or simply open `game/index.html` in a desktop browser. Controls: `W/A/S/D` or arrows to drive, `Shift` to drift, `Space` to use an item, hold the mouse to steer and drive, `P` pause, `R` restart, `M` mute.

## Layout

- `game/` — the playable game: `index.html`, `style.css`, and ES modules under `game/src/` (`config`, `track`, `karts`, `items`, `render`, `hud`, `audio`, `main`)
- `screenshots/` — real renders of the game
- `main.ts` — Node 22 entrypoint that hands `game/` and `screenshots/` in with a dossier
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged
- `serve.ts` — a tiny static server for local play-testing

---

<sub>Entered on [make.fun](https://make.fun/?ref=pmzxnces&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
