# Unspoken Waves VR

An immersive WebXR interpretation of Kiha Ahn's **Unspoken Waves**, built from the original Project Manager project **000180 — Unspoken Waves**. Project Manager UUID: `84D8F5AD-480F-4FB4-B18A-4FD80D629F23`.

The ocean uses the actual Blender **Ocean Displace** noise field and original handwritten-paper scan. Music is **The Swan**, performed by **Jinyoung and Alex**, taken from the project's complete 161-second recording.

Live: https://unspoken-waves-vr.vercel.app

## Run

```sh
npm install
npm run dev
```

Open `http://localhost:3085`. Drag to look around. Enter the waves to start music. Use the bottom controls to pause, mute, change volume, adjust swell/drift, or switch surface and rendering quality. Space pauses; M mutes; arrow keys look around when focus is outside a control.

For immersive VR, open the deployed **HTTPS** URL in a WebXR-capable headset browser and choose **Enter VR**. Plain HTTP over a LAN does not enable WebXR. The viewer stays stationary; head movement is tracked in six degrees of freedom. Controller trigger pauses/resumes; squeeze mutes/unmutes. Exit using the headset browser's system controls. The screen version works without a headset.

## Rendering

Three.js + WebGL 2. Primary rays intersect an animated displacement field; secondary rays calculate terrain reflections and soft shadows. Each XR eye uses its own world origin and asymmetric projection. The default paper material is matte; **Ink & silver** exposes stronger reflections. A small procedural lighthouse recalls the original scene.

This is real-time ray marching with one reflection bounce, **not Blender Cycles path tracing or hardware ray tracing**. The noise is sampled from Blender's own legacy Clouds evaluator into a 128³ R8 texture, then interpolated, enlarged 2.5× for human scale, and smoothly wrapped. It preserves the source noise basis and displacement parameters, with finite sampling and a new continuous animation rather than identical film frames. See [source notes](docs/source-notes.md).

Balanced rendering automatically reduces desktop resolution when frames are slow. A lower ray budget and framebuffer scale are used in XR. Physical headset performance and controller behavior still require a device test.

## Verify

```sh
npm test        # Requires ffprobe and ffmpeg for complete soundtrack validation
npm run build   # TypeScript + production bundle
```

Asset tests verify the original noise fingerprint, wrap continuity, and the complete soundtrack duration/decoding. Browser verification covers rendering, entry, pause/resume, mute, controls, and mobile layout. No headset session is claimed as tested.

## Re-export original noise

```sh
/Applications/Blender/Blender.app/Contents/MacOS/Blender \
  --background --factory-startup --disable-autoexec /path/to/original.blend \
  --python scripts/export-blender.py
ffmpeg -i artifacts/source/original-handwriting.png -vf scale=2048:-1 \
  -c:v libwebp -quality 86 -frames:v 1 public/textures/handwriting.webp
```

The export script reads the scene without modifying it. The full packed scan remains in ignored `artifacts/source`; browser assets and provenance are tracked. Original music and handwriting remain the property of their respective creators.
