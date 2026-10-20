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

Each sheet uses its original UV coordinates with the two original handwriting scans, selected per page, or the original blank scan. The source's Object Info Random material selection is represented by a stable per-page hash; Blender's internal random seed is not reproduced. Original UV holes/alpha masks are respected in primary and shadow intersections.

A refitted `three-mesh-bvh` triangle acceleration structure tracks the animated page vertices. The shader intersects the actual triangles for primary visibility, direct-light shadows between overlapping sheets, and one reflection bounce. High detail adds a second light sample and contact-occlusion ray. Headset/light mode retains triangle-traced direct shadows while omitting secondary reflection/contact rays. Dynamic position, normal, and BVH bound textures reuse their allocations; indices and UVs remain static.

This replaces the first version's continuous heightfield and world-space texture tiling. The procedural lighthouse from that version has been removed. The paper scene uses warm directional light and a dark background, informed by a fresh Cycles reference render of the actual Blender `Main` scene. Global illumination and film camera cuts remain browser adaptations rather than an identical Cycles render.

WebXR uses Three.js's per-eye cameras and each eye's actual projection matrix, with a stationary viewer rig. Session availability is detected, permission/session errors have an on-screen fallback, and background/session visibility pauses audio and motion.
