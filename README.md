# Koenigsegg One Pro, an unofficial fan concept

**[Open the site](https://akhiro-git.github.io/koenigsegg-one-pro/)**

A website that tells a car's story as you scroll. The lights come up, the paint pours over bare carbon, the body turns to glass around a twin-turbo V8, smoke runs over it in a wind tunnel, it launches to top speed, and then it leaves the studio for a coastal road that turns from day to night. At the end you choose the colours and take the car for a drive.

By Studio Akhiro. A personal portfolio project, **not connected to Koenigsegg**. Nothing is for sale.

Built with React, TypeScript, Tailwind, Three.js (React Three Fiber), GSAP and Lenis. The road scenes are pre-rendered in Blender.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. On Windows, double-click `start-site.bat`. Or:

    npm install
    npm run dev      # work on the site
    npm run build    # production files in dist/

**The 3D models belong to their makers.** The car, `public/models/mcqueen.glb`, is [Koenigsegg One Pro](https://sketchfab.com/3d-models/koenigsegg-one-pro-26d50f742f3241f5a36081d93205c764) by Allay Design, who asks that it is used for personal, non-commercial projects only. If you take it from here, please keep to that and credit them. It was prepared with `scripts/prepare-car.mjs`, `renders/shade.py` and `scripts/shade-car.mjs`. Without the file, the site shows a simpler car modelled in code.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/story` | The scroll timeline that drives the car: camera, lights, engine, wind, lamps and the road film |
| `src/sections` | The words over each scene, the configurator and the last scene |
| `src/scene` | Studio lighting, floor and camera |
| `src/car` | The car, with live paint, accent and wheel colours |
| `public/hyper.html`, `public/real`, `public/hyper` | The driving game that **Drive this car** opens: a lake, a mountain pass and real light. It is already built, and needs a recent browser on a computer or a phone. Phones and weaker computers get lighter pictures and shapes from `public/hyper/phone` |
| `game-source` | The readable source of that driving game. It has its own `package.json`, because it uses a newer three.js |
| `src/drive` | The game from before, an open island. Older browsers, and phones with very little memory, still get this one |
| `src/sim`, `sim.html` | A city and coast driving simulator, on its own page, with [its credits](public/sim/CREDITS.md) |
| `src/lib` | Sound and smooth scrolling |
| `public/sound` | Engine, sea, crickets and the night's song, with [their credits](public/sound/CREDITS.md) |
| `renders` | Blender and Python scripts for the car, the wind tunnel, the road films and the engine sound |
| `scripts` | Checks and photographs of the built page, and preparation of the car file |

Visitors who ask for reduced motion get still scenes instead of moving ones. Sound is off until it is switched on.

## Credits

- **Car:** based on [Koenigsegg One Pro](https://sketchfab.com/3d-models/koenigsegg-one-pro-26d50f742f3241f5a36081d93205c764) by Allay Design, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Colours changed, badges removed, geometry simplified, light bar added.
- **Engine and figures:** those published for the real Koenigsegg One:1. The top speed is an estimate.
- **Road photograph and light:** [Red Hill Curve](https://polyhaven.com/a/red_hill_curve) by Greg Zaal and Rico Cilliers, and [Rogland Clear Night](https://polyhaven.com/a/rogland_clear_night) by Greg Zaal, both CC0 from Poly Haven.
- **Sound:** real recordings, CC BY and CC0, credited in [public/sound/CREDITS.md](public/sound/CREDITS.md).
- **Driving game:** six cars by six makers, CC BY 4.0, and scenery from Poly Haven, CC0, listed in [public/hyper/CREDITS.md](public/hyper/CREDITS.md).
- **Earlier game:** rock, soil and stone textures from Poly Haven, CC0, listed in [public/img/drive/CREDITS.md](public/img/drive/CREDITS.md). Engine sounds are listed in [public/sound/drive/CREDITS.md](public/sound/drive/CREDITS.md).
- **Car radio:** twenty CC0 songs from Freesound, listed in [public/sound/radio/CREDITS.md](public/sound/radio/CREDITS.md). Songs that players add stay in their own browser.
- **Typeface:** Instrument Sans, SIL Open Font License.

Koenigsegg and One:1 are names of Koenigsegg Automotive AB, used here only to say which car this is.
