# caffeine.church

The Church of Caffeine. A 3D church you can watch from a looping camera tour or walk around in first person, with the Ten Commandments of the Sacred Brew on the aisle walls, a holy espresso font, and a coffee bean above the altar.

## How it's built

- [three.js](https://threejs.org) r187 with `WebGPURenderer`, which falls back to WebGL2 when WebGPU isn't available. Add `?webgl=true` to force WebGL.
- No build step and no dependencies to install. three loads from jsDelivr through the import map in [index.html](index.html), so bumping the version means editing those URLs.
- No asset files. Every texture is drawn on a canvas at load, the geometry is procedural, and the audio is synthesized with Web Audio.
- [.github/workflows/static.yml](.github/workflows/static.yml) deploys the repo root to GitHub Pages on push to `main`.

## Running locally

The scripts are ES modules, so the page has to be served over HTTP. Opening `index.html` from disk won't work.

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Where things live

- [js/church.js](js/church.js): the building, including walls, arches, vault, windows, banners and inscriptions.
- [js/props.js](js/props.js): everything inside it, including pews, altar, bean, tablets, cultists, candles, lights and particles.
- [js/controls.js](js/controls.js): the tour path, walking, and collisions.
- [js/scripture.js](js/scripture.js): all of the church's text.
- [js/rite.js](js/rite.js): taking and drinking the espresso.
- [js/audio.js](js/audio.js): organ, choir, bell, footsteps.
