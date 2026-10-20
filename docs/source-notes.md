# Original project and adaptation

Inspected 2026-10-19 from Project Manager's Drive-backed project `000180-unspoken-waves`, under `Main/Inspiration`.

- Film/project context: https://www.confusionlab.com/projects/unspoken-waves
- Blender source: `Blender/Black on White/Black_on_White_002_USE_B_(Blank)_CYCLE_X.blend`.
- Source render engine: Cycles; 24 fps.
- Wave modifier: `Ocean_Floor.001` and related paper objects use `Ocean Displace`, object-coordinate mapping controlled by `Ocean_Floor_Wave_Control`.
- Texture: legacy Clouds; `BLENDER_ORIGINAL`; `SOFT_NOISE`; grayscale; depth 3; noise scale `4.470000267028809`.
- Displacement: strength `1.3566999435424805`; midlevel `0.663701057434082`.
- Handwriting: packed `Long Cursive Yellow 2.png`, extracted from the original blend and reduced to 2048 pixels for the browser.
- Music: `Jinyoung & Alex/Swan by Jinyoung and Alex.wav`; 92,926,872 bytes; 161.117188 seconds. The downloaded WAV matched the original Project Manager preservation-manifest SHA-256: `33a87bccbe09ba6abb50ea9e68e18a15afaa866590445dac5f6affc21ee34b39`. Encoded to MP3 at 48 kHz for playback.

The project describes the visual as Perlin-noise displacement meeting tactile handwritten letters, with motion expressing longing. The Blender file specifically uses Blender Original Clouds, so the browser samples that actual evaluator rather than replacing it with a generic Perlin or simplex implementation.

The exported volume spans 32 Blender units with 128 samples per axis and 8-bit values. Opposite edges are blended over the final quarter of each axis for periodic continuity. This is a finite-resolution adaptation of the original field. Runtime drift animates the sampled volume continuously.

## Individual paper geometry correction

The `Main` scene's `Ocean Floor` collection contains **310 separate meshes**, including its broad fill mesh. `scripts/export-pages.py` exports all 310 meshes: 37,392 vertices and 61,662 triangles. Every page retains its original transform, base curl, UV coordinates, displacement direction, strength, and midlevel. Pages are batched into a GPU geometry buffer without shared vertices between sheets. One source page (`Ocean_Floor.286`) has only four vertices; the others retain their authored base topology rather than being replaced with generated planes.

Coordinates are rotated around the vertical axis to match the horizontal heading of the original `Camera.002_B`, uniformly scaled 2.5×, and translated to the stationary viewer. The original downward camera angle is retained on screen; in VR the headset controls orientation. The original renderer's subdivision level 2 is omitted to keep the moving triangle count practical.

Each sheet uses its original UV coordinates with the two original handwriting scans, selected per page, or the original blank scan. The source's Object Info Random material selection is represented by a stable per-page hash; Blender's internal random seed is not reproduced. Original UV holes/alpha masks are respected by both the visible material and its custom depth material.

## Efficient raster renderer and soft lighting

The runtime triangle ray tracer has been replaced with standard Three.js rasterization. No CPU vertex deformation, BVH refitting, ray traversal, or texture repacking happens during animation. The original sampled Blender noise is read in a GPU vertex shader; the same shader displacement is applied in the custom depth material, keeping dynamic shadows attached to their sheets.

A warm directional light uses variance shadow mapping (VSM) with a blurred penumbra. Hemisphere and ambient fill soften the dark underside of overlapping sheets. `scripts/bake-ao.mjs` bakes 24 cosine-weighted local samples per original vertex at a 0.75-world-unit radius. This static AO is applied to ambient illumination, while direct-light occlusion comes from the moving shadow map. Static AO is an approximation as sheets animate, rather than a dynamically recomputed solution.

`three-mesh-bvh` is used only by this offline bake and remains a development dependency; no runtime BVH is created or bundled. The AO manifest records the source-geometry hash and baked-data hash. The original geometry and source noise hashes are unchanged.

High detail now defaults to full resolution up to 2× device pixel ratio, native MSAA, alpha-to-coverage for paper silhouettes, and up to 16× anisotropic texture filtering. A 2048² soft shadow map updates at most 30 Hz; GPU deformation and headset view tracking follow the display frame loop. Explicit quality choices control resolution/shadow-map size and are never silently reduced. XR uses the native framebuffer scale.

The original individual paper shapes, placements, UVs, source noise field, and full music performance are retained. The procedural lighthouse from the first version remains removed. Warm light and the dark background follow the original Blender paper scene; the lighting is a real-time approximation rather than Cycles global illumination.

WebXR uses Three.js's per-eye cameras and each eye's actual projection matrix, with a stationary viewer rig. Session availability is detected, permission/session errors have an on-screen fallback, and background/session visibility pauses audio and motion.
