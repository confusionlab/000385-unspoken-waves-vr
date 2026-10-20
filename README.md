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

Three.js + WebGL 2, with conventional rasterized meshes. The 310 original sheets retain 37,392 vertices and 61,662 triangles, batched into one visible mesh draw per eye without welding pages together. Their noise displacement and surface-normal correction run on the GPU every display frame. The animation loop never rewrites geometry or rebuilds an acceleration structure.

Lighting combines a warm directional key, hemisphere/ambient fill, **VSM soft shadow maps**, and **baked per-vertex ambient occlusion**. The 24-sample AO bake is generated offline from the original overlapping sheets and loaded as a 146 KiB attribute. It approximates local ambient shading at the rest pose; the dynamic shadow map follows the current GPU-displaced geometry at up to 30 Hz. Visible and shadow materials share the same displacement uniforms and scan alpha cutouts.

The page scans use sRGB color, mipmaps, and up to 16× anisotropic filtering. Native MSAA and alpha-to-coverage keep geometry and paper holes smooth. **High detail is the default**, with up to 2× pixel ratio and a 2048² blurred shadow map. Balanced uses up to 1.5×/1536²; Headset/light uses up to 1×/1024² on screen. Quality stays at the selected setting; automatic resolution reduction has been removed. Immersive XR uses the native framebuffer scale and foveation.

No runtime ray tracing, BVH refits, screen-space AO, or multipass screen compositor is used. `three-mesh-bvh` is a development dependency used only by the offline AO bake and does not enter the application bundle. The **Ink & silver** option changes the material's roughness and metalness; the default paper remains matte.

Each XR eye uses Three.js's standard tracked camera. The screen camera retains the original Blender viewpoint. The original sampled Clouds noise, displacement directions/strength/midlevel, individual sheet geometry, UVs, and 2.5× human scale remain intact. Base tessellation is used rather than offline subdivision level 2. See [source notes](docs/source-notes.md). Physical headset performance and controllers still require a device test.

## Verify

```sh
npm test        # Requires ffprobe and ffmpeg for complete soundtrack validation
npm run build   # TypeScript + production bundle
```

Tests verify the original noise fingerprint, wrap continuity, complete soundtrack, disconnected page topology, baked AO integrity, zero CPU vertex rewrites during animation, and shared displacement/cutout uniforms between visible and shadow shaders. Browser verification covers rendering, entry, pause/resume, mute, controls, and mobile layout. No headset session is claimed as tested.

## Re-export original assets

```sh
/Applications/Blender/Blender.app/Contents/MacOS/Blender \
  --background --factory-startup --disable-autoexec /path/to/original.blend \
  --python scripts/export-blender.py
ffmpeg -i artifacts/source/original-handwriting.png -vf scale=2048:-1 \
  -c:v libwebp -quality 86 -frames:v 1 public/textures/handwriting.webp
```

Run `scripts/export-pages.py` with the same Blender command to export the original page geometry and packed paper scans. After exporting geometry, run `npm run bake:ao` to regenerate ambient occlusion. The export scripts read the scene without modifying it. The full packed scan remains in ignored `artifacts/source`; browser assets and provenance are tracked. Original music and handwriting remain the property of their respective creators.
