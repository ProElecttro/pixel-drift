# Pixel Drift

Rearrange the pixels of a landscape, photo, or illustration into another image in real time. The browser does the work locally. No dependencies, uploads to a server, or API keys are required.

## Run locally

Use Node.js 22.2 or later. Run `npm start` and open [Pixel Drift](http://127.0.0.1:4173). Use `npm test` for the test suite or `npm run build` to prepare the static site in `dist/`.

## Create an image

1. Click **Source** or drop a file onto it to supply the pixels. Click **Target** to choose the reference for the animation. The example pairs a sunset with a tiger.
2. Choose **Input resolution**. **Original** uses the full decoded grid. Presets set the longest side. Enter a width and height for a custom grid. Turn off **Keep source aspect ratio** to change the shape.
3. Enable **Target only** to show the finished image immediately. **Require matching target size** accepts only references with exactly the selected dimensions. Otherwise, the reference is scaled and center-cropped to the grid.
4. Press **Play** or use the timeline. Choose **Surprise me** to play a different motion immediately. The eleven flight modes draw one moving point per source pixel. Points can overlap or leave temporary gaps while in flight. **Swap** exchanges pairs and preserves every pixel at every step. It also works without WebGL 2.
5. **Export PNG** saves the completed arrangement, even during playback. **Einstein portrait** opens a separate still made from the same working grid and has its own save button.

## Motion styles

| Mode | What happens |
| --- | --- |
| Quantum | The image winds through a rotating torus knot with a standing wave. |
| Globe | Pixels follow the shortest longitude across a rotating globe. |
| Ripple | Two wave fronts travel across a brightness relief map. |
| Flow | A wave carries particles across the frame. |
| Orbit | Each pixel follows an arc around the center. |
| Swap | Pairs trade places one column at a time. |
| Eclipse | Two luminous arms spiral around a dark center. |
| Helix | Pixels weave into a rotating double helix. |
| Bloom | Petals rotate in opposite directions, with highlights at their tips. |
| Glitch | Horizontal bands jump sideways in staggered bursts. |
| Rain | Columns fall at different speeds. |
| Fireworks | Seven clusters launch into starbursts and fall back into place. |

Drag the image in Quantum, Globe or Ripple to orbit the scene. Reset view returns to the original camera. Quantum is an artistic visualization, not a physics simulation.

Pause halfway through and switch styles to compare the formations at the same instant. The motion never changes the final PNG.

## What stays exact

The app ranks source cells and target locations by brightness in a Web Worker, with stable ordering for ties. It pairs ranks one to one. Each destination receives one complete source RGBA value. The target supplies positions only, so the source palette and contrast determine how closely the result resembles the reference. A solid color will remain solid.

Original preserves every decoded pixel, including duplicates. A custom grid first samples or repeats pixels with nearest-neighbor selection, then preserves that grid exactly. The working limit is 16,777,216 pixels and 16,384 per side. Large images require more memory and a smaller preset can improve playback.

The app uses the first decoded frame of a browser-supported image. WebGL 2 reads straight RGBA bytes when available. On the Canvas 2D fallback, browser decoding may round translucent colors or discard hidden RGB at zero alpha. PNG export encodes the working bytes directly without a canvas round trip.

## Assets

The [sample artwork notes](assets/ART.md) include the image generation prompts. The Einstein reference is the 554 × 554 WebP supplied by link for this project's static portrait. The bundled [Geist font](assets/Geist-LICENSE.txt) is licensed under the SIL Open Font License.
