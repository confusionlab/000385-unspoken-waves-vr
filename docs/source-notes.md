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

The exported volume spans 32 Blender units with 128 samples per axis and 8-bit values. Opposite edges are blended over the final quarter of each axis for periodic continuity. This is a finite-resolution adaptation of the original field. It retains the original displacement strength/midlevel relationship and uses a uniform 2.5× spatial scale. Runtime drift animates the sampled volume continuously. Individual paper meshes, authored camera cuts, boat choreography, HDRI, and Cycles light transport are not copied; the browser provides an endless surface and a procedural lighthouse.

The renderer computes primary surface intersections, finite-difference normals, shadow rays toward the lamp, and a secondary reflection intersection. Reflection shading uses direct/ambient approximations rather than recursive global illumination. Fog and the small emitter glow are artistic approximations.

WebXR uses Three.js's per-eye cameras and each eye's actual projection matrix, with a stationary world-space viewer rig. Session availability is detected, permission/session errors have an on-screen fallback, and background/session visibility pauses audio and motion.
