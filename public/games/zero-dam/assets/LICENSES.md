# Zero Dam model and material sources

## Original project work

`weapon-*.glb`, `arms.glb`, `soldier.glb` and the `*-color.png`, `*-normal.png`, `*-arm.png` textures are original assets authored for this project by `scripts/build-dam-assets.mjs`. They are not extracted from Delta Force or another game. The models use shaped and bevelled profiles, anatomical cloth surfaces, separately modelled mechanical and equipment details, and animation tracks. They are lightweight original game art, not AAA scanned character art.

The deterministic generator is the editable source. Run `node scripts/build-dam-assets.mjs` to rebuild local models and textures. It requires the repository's Three.js and pngjs dependencies. Models use metres. Weapons point down -Z, soldiers face +Z and stand at Y=0. Animated nodes and clips are listed in `asset-manifest.json`.

## Poly Haven photographic PBR textures (CC0)

The shipped `concrete-photo-*.jpg` files are the 1K diffuse, OpenGL normal and ARM maps from **Concrete**, author **Rob Tuytel**:
https://polyhaven.com/a/concrete

The shipped `ground-photo-*.jpg` files are the 1K diffuse, OpenGL normal and ARM maps from **Brown Mud 03**:
https://polyhaven.com/a/brown_mud_03

Poly Haven assets are released under CC0 1.0: https://polyhaven.com/license
Download metadata: https://api.polyhaven.com/files/concrete and https://api.polyhaven.com/files/brown_mud_03
Retrieved 2026-12-03. Use `node scripts/build-dam-assets.mjs --download-textures` to fetch these maps from the official Poly Haven asset host. Local maps are shipped for offline/static hosting.

CC0 legal code: https://creativecommons.org/publicdomain/zero/1.0/
