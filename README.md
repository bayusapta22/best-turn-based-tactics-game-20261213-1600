# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bayusapta22/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bayusapta22/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Banner of the Ember Vale** — a turn-based tactics campaign in three battles. Lead five heroes (lancer, archer, pyromancer, cleric, rogue) against the Ash Company on an 11×8 canvas battlefield: forest cover, hills that extend ranged reach, a river and stone bridge, sunken ruins and the old road. Activations interleave by speed on a visible turn-order ribbon; blue tiles show move range, red tiles show attack reach, and a combat forecast (hit %, damage, crit, counterattack) previews every strike before you commit. Specials cost MP and cool down, the cleric heals, captains cleave crowded heroes, and the enemy AI hunts your wounded and uses cover. Win by defeating each battle's captain, level the party up, pick a blessing, and march on — three difficulties, full keyboard + mouse control, synthesized WebAudio sound, zero network and zero external assets: every tile, unit and portrait is drawn in code.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 — pick a difficulty (or press 1/2/3) and play. Controls: click a blue tile to move, then Attack / Special / Heal / Wait; arrows or WASD move the cursor, Enter confirms, Tab cycles targets, Space waits, Esc undoes a move, M mutes. The hand-in program is `main.ts` (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0k94ejkz&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
