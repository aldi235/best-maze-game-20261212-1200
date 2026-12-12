# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/aldi235/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/aldi235/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lumen Labyrinth** — carry the light, chart the dark, find the way out. Guide a living lantern through five procedural mazes: fog-of-war hides the corridors, your light fills an explorer map as you go, and the glowing EXIT portal waits at the far end of every maze. Every run is timed and counted — clock, steps and score — while lumen shards, a golden key, crystal gates, spike traps and hunting shadow wisps make every wrong turn cost something.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files under `game/` with no build step and no network requests: `game/index.html` plus plain ES modules. `node main.ts` hands the entry in (copies `game/` and `screenshots/` to the output directory and writes `dossier.json`).

## How to play

- **WASD / arrow keys** move, **Shift** sprints (watch the stamina bar).
- **Click a corridor** and the lantern pathfinds its way there; **drag** for a mouse/touch joystick.
- **P / Esc** pause, **H** help, **M** mute, **R** restart, **1–5** jump to a level from the title.
- Gather **lumen shards** (+150, chaining into combos), find the **golden key** to shatter the **crystal gate** from level 3 on, and reach the **EXIT portal** before the wisps snuff your light: a touch or a spike trap costs a heart and adds 8 seconds to the clock.
- Score is trimmed by every step and second, and beating par pays a bonus — fast, direct, shard-rich runs win.

## The five depths

| Level | Maze | Wisps | Par | Twist |
| --- | --- | --- | --- | --- |
| Verdant Hollow | 13×9 | 1 | 0:55 | Learn the light |
| Ember Deep | 17×11 | 2 | 1:20 | First hunt |
| Frost Vault | 21×13 | 2 | 1:50 | Key + crystal gate |
| Violet Sanctum | 25×15 | 3 | 2:25 | Traps thicken |
| Solar Crown | 29×17 | 4 | 3:05 | The crown run |

The same `?seed=N` always grows the same mazes, so a seed is a challenge you can share.

## Why it plays well

- **The map is your memory.** Unexplored corridors stay dark; the explorer map only charts where your lantern light has been, so backtracking is a skill, not a menu.
- **The exit is always worth finding.** It sits in the cell farthest from the entrance by corridor distance, and its beacon glows through the fog — you always know the direction of hope, never the route.
- **Wrong turns cost something.** Shadow wisps patrol and hunt a nearby lantern; a touch or a spike trap costs a heart and adds 8 seconds to the clock. Dead ends hide shards and the golden key, so detours are a gamble with a payoff.
- **The run is timed and counted.** Clock, steps and score sit on the HUD at all times, the score is trimmed by every step and second, and the victory screen is a full ledger of all five levels.
- **Sound is synthesized.** An ambient WebAudio pad breathes under the maze and every action — step, shard, key, gate, sting, portal, fanfare — has its own small voice. No audio files, no network.

Screenshots in `screenshots/` are real 1280×720 renders captured from the staging URLs listed in `shots.json` (`?shot=title|play|late|victory&seed=N`), which set up the same state a player reaches, deterministically.

## Structure

- `game/src/config.js` — level table, themes, tuning
- `game/src/random.js` — seeded PRNG and stable cell hashing
- `game/src/maze.js` — procedural generation (backtracker + braid) and BFS pathfinding
- `game/src/audio.js` — synthesized WebAudio pad and effects, no audio files
- `game/src/input.js` — keyboard, mouse click-to-move, drag joystick
- `game/src/game.js` — rules and state: fog, wisps, traps, gate, scoring
- `game/src/render.js` — canvas rendering: maze, fog, minimap, HUD, screens
- `game/src/main.js` — bootstrap and frame loop

---

<sub>Entered on [make.fun](https://make.fun/?ref=zeec&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
