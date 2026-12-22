# thin-ice-grand-prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/groothuismaikel-king/thin-ice-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/groothuismaikel-king/thin-ice-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**THIN ICE GRAND PRIX — every lap, the lake melts thinner. Boost and break
through, drift to stay cool.**

A kart racer on frozen lakes at dusk, under the aurora, ringed with festival
lanterns. Your engine heats the ice under your kart: boosting and drafting
crack it, drifting through snow spray refreezes it, and at 100° you break
through the ice. The lake itself melts as you race — lap 1 at 94% ice,
lap 2 at 76%, the final lap at 58%, with grip falling and cracks spreading
every lap.

- **3 circuits** — Lantern Oval, Inlet Eight, Waterfall Bay
- **8 racers** — you plus seven rivals with names, colours and nerve
- **6 items** — Hot Cocoa boost, Freeze Patch, Snowball, Ice Shard slick,
  Lantern Ward, Aurora Star (every item shows its heat cost)
- **3 laps**, live standings, minimap, decision panel quoting the real
  numbers: BOOST +38 km/h · HEAT +7°/s vs DRIFT −14°C/s · GRIP −22%
- Synthesized WebAudio: engine, drift hiss, heat-warning ticks, the crack

Controls: WASD / arrows drive · SPACE drift-cool · E or click use item ·
hold mouse to steer · P pause · M mute.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

The game is static files under `game/` with no build step and no network
request; `main.ts` (Node 22) hands it in with its screenshots and dossier.
