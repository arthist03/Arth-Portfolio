# Arth Kadiya — Interactive 3D F1 Circuit & MedTech Portfolio

An interactive Three.js Formula 1 portfolio for **Arth Kadiya** (AI/ML, Clinical Biosignals & Surgical Robotics at **IIT Jodhpur & AIIMS Jodhpur**), pairing a real-time 3D racing circuit with a synchronized **2D Quick View** editorial experience, interactive biosignal DSP lab, 3D optical CAD viewer, and printable resume.

---

## Circuit Architecture (6 Stations)

| Station | Focus | Track Landmark |
| :--- | :--- | :--- |
| **01 About** | Profile, core stack & MedTech trajectory | `ARTH KADIYA` start/finish gantry & optical rig |
| **02 Research** | *Discover Applied Sciences* (2026) — 95.85% AUC-ROC EHG ML | Clinical telemetry workstation monument |
| **03 Education** | IIT Jodhpur · AIIMS Jodhpur · MIT Manipal · Ganpat University | Over-track titanium academic gateway arch |
| **04 Experience** | Surgical Robotics Vision @ SS Innovations, IEEE Bombay & Hospitals | Dual-arm surgical robotics exhibit |
| **05 Projects** | Medical AI, Real-Time Computer Vision, Edge TFLite & Firmware | Interactive project case-study station |
| **06 Contact** | Direct EmailJS dispatch & direct links | P1 Trophy Victory lap on send / Crash-restart sequence on relay failure |

---

## UX & Engineering Highlights

- **Bidirectional `2D ↔ 3D` Sync & Deep-Linking:**
  - Desktop opens in the 3D F1 Circuit (with an early `Open Quick View →` escape hatch in the boot curtain when initialization takes longer); mobile (`< 768px`) or WebGL-unavailable devices open cleanly in the lightweight **2D Quick View**.
  - Switching between **Quick View** and **Enter 3D World** preserves your active section via `IntersectionObserver` + station matching.
  - Supports direct shareable URLs: `/?view=2d`, `/?view=3d`, `#about`, `#research`, `#education`, `#experience`, `#projects`, `#contact`, and `#project=<id>`.
- **Autonomous Neural F1 Pilot:** Zero-allocation browser inference (`14 -> 64 -> 32 -> 4` MLP in `src/components/world/f1NeuralPilot.ts`) using 7-ray egocentric LiDAR boundary distances and 125-step horizon curvature lookahead to modulate corner entry/exit velocity dynamically along the `~768m` closed Suzuka-inspired circuit.
- **Multi-Angle Camera System & Orbit Mode:** Cycle between **Chase Cam**, **TV Pod Cam**, **Nose Cam**, **Aerial Heli**, and **Free Orbit** (`C` shortcut or top-bar menu) alongside an interactive top/drawer **Circuit Minimap**.
- **24-Hour Time-of-Day & Live Weather Sync:** Continuous system clock atmosphere lighting (`Dawn`, `Day`, `Noon`, `Afternoon`, `Evening`, `Night`, `Late Night`, or `Auto`) coupled with live Open-Meteo Jodhpur weather and rain spray effects.
- **Opt-In Procedural Telemetry Audio & Haptics:** Muted-by-default Web Audio API synthesizer (`src/utils/telemetryAudio.ts`) generating station dock chimes, victory chords, UI ticks, and speed-scaled turbine hum with zero external audio downloads.
- **Interactive 2D Quick View Demos:**
  - **Optical CAD Viewport (`Hero3D`):** Renders `/magfy.stl` with `Solid / Mesh / X-Ray` shaders, `Iso / Front / Top` angle presets, intersection-paused render loops, and automatic `ErrorBoundary` SVG fallback (`/magfy-cad.svg`).
  - **Clinical Biosignal DSP (`BiosignalLab`):** Real-time synthetic ECG filtering & Term vs. Preterm EHG burst residual (`σ²`) visualizer.
  - **Accessible Modals & Command Navigation:** `Ctrl+K` Command Palette and `ProjectModal` with `Prev`/`Next` (`←`/`→`), direct share-link copy, Tab focus trapping, and ESC close.
- **Responsive Across `320px–1920px`:** Hardware/network tier classification (`src/utils/deviceTier.ts`), Draco-compressed GLBs, and verified zero horizontal overflow across mobile (`320px`, `375px`), tablet (`768px`, `1024px`), and desktop (`1440px`, `1920px`).

---

## Controls & Shortcuts

- **Drive:** `W` / `↑` (Throttle), `S` / `↓` (Brake / Reverse), Mouse Wheel (with accidental docked-scroll deadzone), or Touch Swipe / On-screen pedals
- **Stations:** Number keys `1`–`6`, `←` / `→` arrows, top nav / sector drawer, bottom `Drive to <Next>` pill, or clickable Minimap nodes
- **Views & UI:** `C` (cycle camera), `Enter` (expand station), `R` (restart lap), `Ctrl/Cmd + K` (Command Palette in Quick View), `Esc` (close menus/modals or exit Free Orbit)

---

## Local Development

```bash
npm install
npm run dev      # Start local Vite dev server
npm run lint     # ESLint verification
npm run build    # Production Vite bundle into dist/
npm run preview  # Preview production dist/ locally
```

---

## Links

- **Portfolio:** [arthkadiya.me](https://arthkadiya.me/)
- **Resume:** [arthkadiya.me/resume.html](https://arthkadiya.me/resume.html)
- **GitHub:** [github.com/arthist03](https://github.com/arthist03)
- **LinkedIn:** [linkedin.com/in/arthkadiya](https://linkedin.com/in/arthkadiya)
