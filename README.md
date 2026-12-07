# The Last Lantern

![The Last Lantern](public/og.jpg)

A hand-drawn tower defense game. Eight lands, eight casts of monsters, one flame to keep alight. It runs in the browser,
on phone or desktop.

**[Play the Kodok edition](https://kodokzx.github.io/last-lantern-kodok/)** ·
[Play the original](https://kevintngo.github.io/last-lantern/)

## Kodok Studio edition

This is a fork of [kevintngo/last-lantern](https://github.com/kevintngo/last-lantern) by Kevin Ngo (MIT). The only
change is who fights for the lantern: the three fighters on the player's side are redrawn as the Kodok Studio frogs.
The title painting is repainted with the same three frogs on the wall. The monsters, maps, towers, sound and rules
are the original game's.

| In the game | Now |
| --- | --- |
| Archers on the Archer Roost | **Ade** (navy beret) with a bow of flaming arrows |
| Guards from the Guard Post | **Irfan** (peci, beard) with the flame shield and a short sword |
| Lamplighters from Call the Watch | **Difda** (light blue) with a lantern and a pitchfork |

The frogs are drawn in code in `tools/kodok/` (`frogs.js` for the frog and props, `poses.js` for every drawing).
`node tools/kodok/render.mjs` renders them with Playwright and `python -I tools/kodok/pack.py` packs them into
`public/assets/atlas/` and `src/data/atlas.json`. The title paintings are rebuilt by `node tools/kodok/title/render.mjs` then `python -I tools/kodok/title/title.py`
(the people are masked out and the hole filled, then the frogs are graded to the painting's moonlight).
`python -I tools/kodok/restore.py` puts the original fighters and title paintings back.

## How it plays

Monsters come up the road in waves, and every one that reaches the great lantern costs a life. Build towers on the
stone pads beside the road, and upgrade each one twice:

- **Archer Roost**: fast flaming arrows that can reach anything that flies.
- **Guard Post**: guards who march out and hold the road, wherever in reach you post them.
- **Storm Spire**: chain lightning that leaps from foe to foe, cuts through armour and slows.
- **Bombard**: slow shells that burst among crowds. It cannot hit anything in the air.

Two spells are always at hand: **Ember Rain**, a shower of embers on any spot, and **Call the Watch**, two Lamplighters
who hold a stretch of road for a while. Each land also has a power of its own:

| Land | Power |
| --- | --- |
| Emberfall Pass | **Watchfires**: light a roadside brazier; foes in its light are slowed and take a third more damage |
| Marigold Vale | **Harvest Bale**: a great hay bale rolls back up the road, flattening what it meets |
| Mosswater Mire | **Fork Lamp**: the lamp on the signpost picks which arm of the boardwalk foes take |
| Frostspire Summit | **Ice Wall**: freeze a wall across the short road; everything on foot must hack through it |
| Saltwind Quay | **Harbour Ferry**: a raft with a build pad on it; send it along the harbour, tower and all |
| Dunehold | **Noon Blessing**: call the sun down on a spot; towers in its light work twice as fast |
| Kilnrock Foundry | **Great Bellows**: all three furnace grates in the road blow at once |
| Starfall Observatory | **The Great Lens**: a beam that burns and slows, and follows where you point |

Every land but Emberfall Pass has a tower of its own too, the fifth choice when you build:

| Land | Tower |
| --- | --- |
| Marigold Vale | **Beehive**: a swarm that chases one foe and stings everything packed around it |
| Mosswater Mire | **Heron Roost**: a heron flies out and spears one foe, healers first |
| Frostspire Summit | **Hearth**: heat that softens the armour of everything walking past, and thaws your Ice Wall |
| Saltwind Quay | **Harpoon Gun**: a harpoon through a whole line of foes; it drags flyers down to the road |
| Dunehold | **Sun Mirror**: a thin ray of sunlight that burns through armour and grows hotter the longer it holds |
| Kilnrock Foundry | **Quench Tower**: cold water that slows a crowd and cracks its armour, and slag twice as deep |
| Starfall Observatory | **Orrery**: marks the foes nearest the lantern; they take more from everything and cannot mend |

Every land is open from the start, at three difficulties: Story, Normal and Veteran.

## Controls

| | Mouse or touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Build | Tap an empty pad, then a tower | Choose a pad (arrow keys or mouse), then 1 to 5 | D-pad to a pad, left and right to choose, A |
| Upgrade | Tap the tower, then Upgrade | U or Enter | A |
| Sell | Tap the tower, then Sell | X, Delete or Backspace | X |
| Move a Guard Post's guards | Tap the post, then Move the guards | R | Y |
| Next wave now | The wave button | Space | Y |
| Spells | A spell button, then a spot | Q and W | LB and RB |
| Land power | The power button | E | LT |
| Game speed | The speed button | F | RT |
| Pause | The pause button | P or Esc | Start |
| Zoom and pan | Wheel or pinch to zoom; drag to pan once zoomed in | | Right stick pans |
| Back | Right-click | Esc | B |

Keys 1 to 4 are the Archer Roost, Guard Post, Storm Spire and Bombard; 5 is the land's own tower.

## Running it

You need [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
npm install
npm run dev       # a local server with live reload
npm run build     # type-check, then build the site into dist/
```

Add `?debug` to the address to load the development checks in `src/debug/`.

## How it is built

TypeScript, [Vite](https://vite.dev/) and [three.js](https://threejs.org/). The maps are painted backgrounds, and the
towers and monsters are sprite sheets lit in the shaders by the fires on the field.

```
src/
  app.ts        loading, the menus, running a level, the save
  game/         one level in play: the camera, selection, building
  sim/          the simulation: roads, waves, towers, monsters and each land's mechanism
  render/       the renderer, sprite atlas and batching
  ui/           the HUD and the screens (plain DOM)
  input/        mouse, touch, keyboard and gamepad
  audio/        music and sound
  data/         towers, monsters, levels, road layouts, the atlas index
  core/         maths, random numbers, the save file
public/         the art, maps and sound the game loads
concept/        the concept paintings
tools/          the asset pipeline, the balance sim and the trailer rig
```

### Tools

- `npm run sim` plays every level with a scripted commander, headless, for tuning the waves (`tools/sim/`).
- `tools/film/` films the trailer and screenshots from the real game, frame by frame, in headless Chrome. It has its
  own `npm install` and uses Chrome for Testing; set `CHROME` to the executable of another build. The cut needs
  ffmpeg.
- The Python scripts in `tools/` made the art and sound: the `make_*_spec.py` scripts write batches of jobs,
  `gen.py` runs them on [fal](https://fal.ai/) (it needs a `FAL_KEY`), and `pack.py`, `trace.py` and the rest turn the
  results into what is in `public/`. They need Python 3 with NumPy, Pillow and SciPy. The raw art they work from
  (`art-src/`) is not in the repository.

The brief the game was made from is in [PROMPT.md](PROMPT.md).

## Credits

- [three.js](https://threejs.org/), MIT License
- [Alegreya](https://fonts.google.com/specimen/Alegreya) and
  [Berkshire Swash](https://fonts.google.com/specimen/Berkshire+Swash), via [Fontsource](https://fontsource.org/),
  SIL Open Font License

## License

MIT. See [LICENSE](LICENSE).
