# G0966: FJORD THEODOLITE

**G0966: FJORD THEODOLITE** is a lightweight, responsive 2D HTML5 Canvas puzzle-action game set across Arctic fjord channels. Operate glacier-floe theodolite rigs, align precision transit scopes, counter thermal expansion and contraction cycles, dodge drifting and calving icebergs, and construct straight laser viaducts across the chasms.

## Live Demo

- **GitHub Pages:** <https://aman7010593987-cmyk.github.io/game7/>
- **Repository:** <https://github.com/aman7010593987-cmyk/game7>

## Sectors (5 Playable Levels)

1. **Sector 01 — The Basics:** Learn theodolite alignment and build a straight laser viaduct across a calm fjord.
2. **Sector 02 — Split Channels:** Operate dual rigs across North and South channels divided by a basalt sea-stack and staggered spires.
3. **Sector 03 — Temperature Shift:** Compensate for continuous Freeze (`-16°C`) expansion and Thaw (`+6°C`) contraction cycles while locking both scopes.
4. **Sector 04 — Iceberg Danger:** Time laser beams around moving icebergs and telegraphed northern glacier calving zones without shattering optics integrity.
5. **Sector 05 — Fjord Master:** Combine dual targets, severe temperature swings (`-18°C` to `+8°C`), moving & calving icebergs, and a tighter `95s` time limit.

## Controls

### Mouse & Touch
- **Aim Transit Scope:** Click or drag across the fjord canvas toward your target receptor.
- **Select / Slide Rig:** Click directly on Rig 1 or Rig 2 (or drag vertically along its glacier rail).
- **Fine Vernier:** Scroll mouse wheel over the canvas.
- **Fire / Cut Laser:** Click **FIRE LASER** in the bottom dock, double-click, or right-click the canvas.

### Keyboard
- `A` / `D` or `ArrowLeft` / `ArrowRight` — Rotate transit scope
- `Q` / `E` — Fine vernier micro-adjustment
- `W` / `S` or `ArrowUp` / `ArrowDown` — Slide rig along its glacier rail
- `Space` or `F` — Toggle laser beam ON / OFF
- `1`, `2`, or `Tab` — Switch active rig (multi-rig sectors)
- `P` or `Esc` — Pause / Resume
- `R` — Restart current sector

## Features

- Procedural Nordic fjord backdrop with Aurora Borealis, layered mountain peaks, animated currents, wake ripples, and snowfall.
- Real-time polygon & circle raycasting for laser beams, interference sparks, and crystalline laser viaduct truss construction.
- Thermal expansion/contraction physics shifting glacier floes and optical alignment.
- Telegraphed glacier calving zones and drifting iceberg hazards with optics integrity management.
- Procedural Web Audio API sound effects (ratchet ticks, laser ignition, optical resonance, calving crack, victory & game-over stings) with mute toggle.
- Native `<dialog>` overlays for Main Menu, Level Selection, Field Manual, Pause, Victory, and Game Over screens.
- Automatic `localStorage` persistence for unlocked sectors, star ratings, high scores, and audio preference.

## Project Structure

- `index.html` — Semantic document shell, tactical HUD, rig dock, and native modal dialogs.
- `style.css` — Arctic polar design tokens, responsive `100dvh` layout, and accessible focus/motion rules.
- `game.js` — Audio synthesizer, `localStorage` persistence, geometry/raycasting math, 5 level definitions, world renderer, physics loop, and UI controller.
- `README.md` — Project documentation and controls guide.

## Local Play

Open `index.html` directly in any modern browser or serve the folder over HTTP:

```bash
python -m http.server 8080
```
