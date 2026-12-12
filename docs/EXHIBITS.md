# Open works (23 / 23)

## Hall I. Infinity — «Print»

1. **The Mandelbrot set (`/work/mandelbrot`)** — `z → z² + c`. Smooth iteration coloring, distance estimation, df64 double-float deep zoom (`~4·10⁻¹¹`), and live Julia inset.
2. **Julia sets (`/work/julia`)** — `z → z² + c` with fixed `c`, interactive Mandelbrot map picker, cardioid walk, and named presets.
3. **Newton basins (`/work/newton`)** — `z → z − a·p(z)/p'(z)` with draggable roots and living relaxation parameter `a`.
4. **Domain coloring (`/work/domain-coloring`)** — Complex functions `f(z)` in gamut-safe constant-chroma OKLCH, branch-cut-free modulus & 12-ray phase isolines, draggable zeros and poles with exact cancellation, plus `sin z` and `exp z`.
5. **Apollonian gasket (`/work/apollonian`)** — Exact Descartes circle theorem reflection `(k₁+k₂+k₃+k₄)² = 2Σkᵢ²`, frustum-culled BFS up to 14 layers, integer curvature labels, gold-leaf cooling animation, and tap-to-zoom into gaps.

## Hall II. Chaos and emergence of form — «Charcoal»

6. **The Lorenz attractor (`/work/lorenz`)** — RK4 integration (`σ=10, ρ=28, β=8/3`), butterfly divergence mode, and explicit fixed points.
7. **Reaction–diffusion (`/work/gray-scott`)** — WebGL2 ping-pong Gray–Scott (`Du=1, Dv=0.5`, 9-point stencil), brush, and interactive `F–k` atlas with saddle-node curve.
8. **Strange attractors (`/work/attractors`)** — Clifford & de Jong density histograms with fixed-reference `asinh` tone mapping, direct XY parameter pad, Charcoal / Print look toggle, and orbit-collapse detection.
9. **Differential growth (`/work/growth`)** — Overdamped closed-polyline energy gradient (`E_spring + E_bend + E_repel + E_bound`, O(N) spatial hash), exact-length edge subdivision, growth rings, and freehand loop drawing.
10. **Cellular automata & Lenia (`/work/cellular`)** — Three modes with preserved snapshots: periodic 2D radix-2 FFT **Lenia** (Orbium glider), **Conway’s Life** (B3/S23 with ember afterglow), and **Particle Lenia** (continuous potential beads).
11. **Physarum (`/work/physarum`)** — WebGL2 ping-pong transport network (`RGBA32F` agents, 115k desktop / 32k mobile; `RGBA16F` trail + separate attractant channel), normalized Gaussian diffusion, exact `exp(−λdt)` decay, and living rule phrase.

## Hall III. Harmony — «Indigo & brass»

12. **Chladni figures (`/work/chladni`)** — Brass plate nodal lines `cos(mπx)cos(nπy) ± cos(nπx)cos(mπy) = 0` with live quartz sand accumulation, harmonic Web Audio tone, and beat modes. *(Engineering note: sand drift uses a slight Γ-acceleration toward nodal lines for responsive museum pacing while keeping nodal zeroes exact.)*
13. **Fourier epicycles (`/work/fourier`)** — Arc-length resampled contours (M=512), DFT ordered by amplitude, live harmonic slider `N`, and draw-your-own contour mode.
14. **Modular multiplication (`/work/modular`)** — Chords `i → k·i (mod n)` generating cardioid, nephroid, and fractional harmonic envelopes.
15. **Lissajous figures (`/work/lissajous`)** — Harmonograph / oscilloscope `x = sin(a t + δ), y = sin(b t)` with just-intonation Web Audio intervals and phase scrubbing.
16. **Penrose tiling (`/work/penrose`)** — Robinson triangle subdivision for P3 rhombuses approaching `φ = (1+√5)/2`, toggleable Conway matching arcs, and sibling highlight.

## Hall IV. Space and form — «Sculpture hall»

17. **The hyperbolic plane (`/work/hyperbolic`)** — WebGL2 2×2 supersampled Poincaré disk `{p,q}` via fundamental triangle `Δ(2,p,q)` folding on a Gzhel porcelain plate, Möbius isometry drag, and tap-to-center tile navigation.
18. **Gyroid (`/work/gyroid`)** — Watertight Marching Tetrahedra + Newton projection of the trigonometric gyroid approximation `sin x cos y + sin y cos z + sin z cos x = t` in a Web Worker, two-sided porcelain (`#F4F3EF`) & cobalt glaze (`#1F3FD1`) ceramic with exact triangle-clipped matte biscuit (`#E7E3DA`) cross-section caps.
19. **Boy’s surface (`/work/boy`)** — Pole-cleared Bryant–Kusner–Karcher parameterization of `ℝP²`, smooth triple point closure at `D(z)=0`, continuous width slider from a Möbius strip to full Boy’s surface in satin porcelain, and a brass normal arrow gliding around a non-orientable loop (flipping after 1 circuit, restoring after 2).
20. **E₈ symmetry (`/work/e8`)** — Exact 240 roots in doubled integer coordinates, 56 nearest neighbors per root (6,720 edges), exact Coxeter element `C³⁰ = I` and 30-fold Coxeter plane projection, animated SO(8) **Crystallize** geodesic, Weyl **Reflect**, and 8D drag rotation.
21. **Slices of 4D (`/work/slices-4d`)** — Exact 3D cross-sections `w = s` of rotated hypercube `[−1,1]⁴` and hypersphere under SO(4) Givens rotations, frosted glass with cobalt edges, editorial `w = s` mini-diagram, and comparative 4D→3D projection mode.

## Hall V. Flows and light — «Depth»

22. **Fluid and ebru (`/work/fluid`)** — WebGL2 2D incompressible Navier–Stokes (`256²` velocity/pressure, `1024²` clamped MacCormack dye, closed walls), two looks (**Ebru** on `#ECE7DC` paper with area-preserving marbling drops + 7-tooth **Comb**, and **Ink in water** on `#071A1F`), living viscosity `ν`, and **Pull print** PNG postcard export.
23. **Water and caustics (`/work/caustics`)** — CFL-bounded 2D wave field `h_tt = c²Δh − γh_t`, GPU additive Snell ray-splatting (`n = 1.333`, optional RGB dispersion `1.331 / 1.333 / 1.337`) with exact inverse-Jacobian energy conservation onto textured limestone `#D8D1C0`, Beer–Lambert depth tint, living depth `H`, and interactive ripples.
