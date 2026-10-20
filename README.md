# Unspoken Waves VR

An immersive WebXR interpretation of Kiha Ahn's **Unspoken Waves**, built from the original Project Manager project **000180 — Unspoken Waves**. Project Manager UUID: `84D8F5AD-480F-4FB4-B18A-4FD80D629F23`.

The ocean contains **310 original, separate Blender paper meshes** with their authored curls, overlapping placement, and per-page UVs. It uses the actual **Ocean Displace** noise field and original paper scans. Music is **The Swan**, performed by **Jinyoung and Alex**, taken from the project's complete 161-second recording.

Live: https://unspoken-waves-vr.vercel.app

## Run

```sh
npm install
npm run dev
```

Open `http://localhost:3085`. Drag to look around. Enter the waves to start music. Use the bottom controls to pause, mute, change volume, adjust swell/drift, or switch surface and rendering quality. Space pauses; M mutes; arrow keys look around when focus is outside a control.

For immersive VR, open the deployed **HTTPS** URL in a WebXR-capable headset browser and choose **Enter VR**. Plain HTTP over a LAN does not enable WebXR. The viewer stays stationary; head movement is tracked in six degrees of freedom. Controller trigger pauses/resumes; squeeze mutes/unmutes. Exit using the headset browser's system controls. The screen version works without a headset.

## Rendering

Three.js + WebGL 2. The 310 source meshes retain 37,392 vertices and 61,662 triangles. Pages remain disconnected; their geometry is batched for GPU access without welding them together. A triangle BVH is refitted as the actual page vertices move. Primary rays, direct-light shadow rays, and one-bounce reflection rays intersect these triangles, so overlapping sheets cast shadows on the sheets below. Texture coordinates come from each original sheet, rather than world-space tiling. Both original handwriting scans and the blank paper scan are included.

Each XR eye uses its own world origin and asymmetric projection. The screen camera follows the original Blender camera's horizontal viewpoint and downward angle. The default paper material is matte; **Ink & silver** exposes stronger reflections.

This is real-time triangle ray tracing, **not full Blender Cycles path tracing or hardware ray tracing**. The noise is sampled from Blender's legacy Clouds evaluator into a 128³ R8 volume and interpolated on the CPU. Source displacement directions, strength, and midlevel are preserved at 2.5× human scale. Base sheet tessellation is used rather than offline subdivision level 2. See [source notes](docs/source-notes.md).

The moving geometry/BVH updates at up to 24 Hz while the view follows the display or XR frame loop. Balanced rendering adapts desktop resolution; high detail adds soft-shadow/contact rays; headset/light mode retains traced direct shadows with fewer secondary rays. Physical headset performance and controllers still require a device test.

## Verify

```sh
npm test        # Requires ffprobe and ffmpeg for complete soundtrack validation
npm run build   # TypeScript + production bundle
```

Tests verify the original noise fingerprint, wrap continuity, complete soundtrack, disconnected page topology, pause behavior, and moving BVH intersections against an independent brute-force triangle raycaster. Browser verification covers rendering, entry, pause/resume, mute, controls, and mobile layout. No headset session is claimed as tested.

## Re-export original assets

```sh
/Applications/Blender/Blender.app/Contents/MacOS/Blender \
  --background --factory-startup --disable-autoexec /path/to/original.blend \
  --python scripts/export-blender.py
ffmpeg -i artifacts/source/original-handwriting.png -vf scale=2048:-1 \
  -c:v libwebp -quality 86 -frames:v 1 public/textures/handwriting.webp
```

Run `scripts/export-pages.py` with the same Blender command to export the original page geometry and packed paper scans. The export scripts read the scene without modifying it. The full packed scan remains in ignored `artifacts/source`; browser assets and provenance are tracked. Original music and handwriting remain the property of their respective creators.
