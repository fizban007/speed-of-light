# Speed of Light

A first-person walk through a town where light travels at 10 m/s. Built with three.js.

**[Play it in the browser](https://www.pulsarmagnetosphere.com/speed-of-light/)** (needs a mouse, a keyboard and a reasonably recent GPU; downloads about 12 MB).

To run it locally:

```sh
npm install
npm run dev
```

Click to capture the mouse, `WASD` to thrust, `Shift` to thrust harder, `C` to coast so you can look around at constant velocity. The full key list is on screen (`H` hides it).

## Things to try

- Run down the street, then press `1` / `2` / `3` to compare what you **see** (past light cone), what you **measure** (length contraction only) and the world without relativity. The kerb blocks are 1 m long.
- Catch up with a silver tram (0.4 c) and coast beside it: it looks ordinary while the town is distorted.
- The black gantry signs are painted in infrared and ultraviolet ink. You have to move to read them.
- Watch the trees as you speed up: leaves are very bright in the near infrared.
- Compare the clocks ahead of you with those behind, and with the clocks on the trams.
- Look at the reflections in the windows of a passing tram: a moving mirror shifts light twice.
- Press `N` for night. The beacon in the square flashes every 5 s, and you can see its light spread over the ground. The lamps on the oncoming trams are isotropic, yet they light up the road ahead of the tram.

## Layout

| Path | Contents |
| --- | --- |
| `src/physics` | Kinematics, player dynamics, spectra. No three.js; unit tested. |
| `src/render` | Shaders and passes. `shaders/relativity.glsl` mirrors `physics/lorentz.ts`. |
| `src/world` | Houses, trees, street furniture, trams, and the tessellating mesh builder. `finishes.ts` lists every surface: spectra, relief, gloss. |
| `src/ui` | Controls and HUD. |
| `public/textures` | Photoscanned detail maps, made by `scripts/pack-textures.py`. |
| `docs/physics.md` | The equations, the approximations, and what is still missing. |
| `docs/related-work.md` | Earlier papers and games, what they cover, and what is different here. |

## Checks

| Command | What it does |
| --- | --- |
| `npm test` | Physics unit tests. |
| `npm run check:render` | Compares rendered pixels with the CPU physics, and checks that the picture does not depend on the frame used to describe the scene, that small distant lamps do not blink, and that no pixel at eye level is absurdly bright. Needs Chrome or Chromium. |
| `npm run bench` | GPU time per frame for four demanding views. |
| `npm run shot -- name='z=100&beta=0.8'` | Saves `shots/name.png`. The same parameters work in the browser's address bar; see `applyUrl` in `src/main.ts`. |

## Licence and credits

The code is under the [MIT licence](LICENSE).

The detail maps are derived from CC0 photoscans by [ambientCG](https://ambientcg.com): Plaster001, Bricks085, Tiles143, Asphalt031, PavingStones070, PavingStones128, PavingStones147, RoofingTiles012A, Bark014, Grass004, Concrete034 and LeafSet024. All models are generated in code.
