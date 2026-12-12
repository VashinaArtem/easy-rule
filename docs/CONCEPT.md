# Concept

## One sentence

Beauty here is not an illustration of a formula, but the formula in action: a simple rule, repeated many times, folds into a pattern you cannot predict by eye or exhaust by zooming in.

## Five-hall curatorial route

The exhibition is called **Easy Rule / «Простое правило»**. Every hall has its own physical material palette (`data-hall` on `<html>` shared between CSS and WebGL):

| Hall | Material & mood | Open works (23 / 23) |
|------|----------------|----------------------|
| **I. Infinity** | **Print** — paper `#EDEFEB`, ink `#15171D`, halo `#8C9BFF`, gold `#B8913A` | Mandelbrot, Julia, Newton, Domain coloring, Apollonian gasket |
| **II. Chaos and emergence of form** | **Charcoal** — charcoal `#15120F`, bone `#E9E2D2`, ember `#E3A857`, lichen `#8FA77A` | Lorenz, Gray–Scott, Strange attractors, Differential growth, Cellular & Lenia, Physarum |
| **III. Harmony** | **Indigo & brass** — indigo `#10163A`, brass `#C9A35E`, quartz `#E6DDCB`, milk `#F0ECE3` | Chladni figures, Fourier epicycles, Modular multiplication, Lissajous, Penrose tiling |
| **IV. Space and form** | **Sculpture hall** — concrete `#D4D6D2`, porcelain `#F4F3EF`, cobalt `#1F3FD1`, biscuit `#E7E3DA` | Hyperbolic plane, Gyroid, Boy’s surface, E₈ symmetry, Slices of 4D |
| **V. Flows and light** | **Depth** — water `#071A1F`, limestone `#D8D1C0`, sunlight `#F6EBC8` | Fluid and ebru, Water and caustics |

## Language, typography, and interaction

- Bilingual **RU / EN** switch on every page, with locale-aware decimal formatting (`formatNumber`).
- **Living formulas (`LiveNumber`)**: key parameters are directly scrubbable and keyboard-editable inside the exhibition formula itself.
- **Composition zone (`compositionZone`)**: artworks frame themselves with breathing room around the room label and bottom console, shifting gracefully when the side sheet opens.
- **3-button console**: calm museum presentation with presets, one primary action, and a **More** sheet containing Understand (guided) and Explore (deeper controls).
- Parameters sync cleanly to the URL (`history.replaceState`) via typed codecs.
- `prefers-reduced-motion` is respected across the lobby and exhibits.

## Technical architecture

Vite 8 + React 19 + TypeScript 5. High-throughput fields and fractals use raw WebGL2 (`RGBA16F` / `RGBA32F` ping-pong FBOs, df64 arithmetic, additive ray-splatting); ceramic and 4D/non-orientable 3D sculptures use Three.js with custom studio shaders. Mathematical models live in pure, UI-free modules verified by Vitest.
