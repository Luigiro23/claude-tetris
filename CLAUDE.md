# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla JS Tetris (HTML5 Canvas). No dependencies, no `package.json`, no build, no tests, no linter. The README and UI text are in Spanish; keep user-facing strings in Spanish.

## Running

Open `index.html` directly, or serve statically (`python -m http.server 8000`, then visit `http://localhost:8000`).

## Architecture

Three files, all loaded by `index.html` (`game.js` via a plain `<script>` at the end of `<body>`, so DOM ids are available at load):

- `game.js` holds all logic as top-level functions sharing module-level mutable state (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `animId`, ...), all reset in `init()`.
- `index.html` defines the element ids that `game.js` looks up at the top (`board`, `next-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`), plus the `.skin-btn` buttons, whose `data-skin` must be a key of `SKINS`.
- `style.css` is presentation only. Colors are CSS variables: the `body` rule holds the retro defaults and `body[data-skin="..."]` overrides them, so use the variables instead of literal colors. The `hidden` class toggles the overlay.

Things that span the code and aren't obvious from one function:

- Board cells are `0` or a piece type 1–7. The same index selects the shape in `PIECES` and the color in every `SKINS[name].colors`, so these arrays must stay aligned (index 0 is `null`).
- Skins: `drawBlock` delegates to the active `skin.draw`. Skins with `cached: true` are painted once per color and size into an offscreen canvas (`blockSprite`), because `shadowBlur` and textures are too slow to repeat for every cell at 60 fps; `applySkin` clears that cache. Optional `drawGhost` outlines the ghost piece where alpha 0.2 alone is too faint, and `blend` sets the composite operation. `applySkin` also redraws both canvases, since the loop is stopped while paused or after game over. A new skin needs an entry in `SKINS`, a `body[data-skin]` block in `style.css` and a button in `index.html`. The choice is stored in `localStorage` under `tetris.skin`; unknown values fall back to `retro`.
- Game loop: `loop` is driven by `requestAnimationFrame`. It accumulates `dropAccum` and drops one row when it reaches `dropInterval`. Pause and game over both stop it with `cancelAnimationFrame(animId)`. Resume and `init()` restart it. Anything that ends or restarts the game must cancel `animId`, or two loops will run.
- Piece lifecycle: `lockPiece` → `merge` → `clearLines` → `spawn`. `spawn` promotes `next` to `current` and calls `endGame()` if the new piece collides at once. `endGame` doesn't stop `lockPiece`'s caller, so code after `lockPiece` still runs on the dead game.
- Rotation (`rotateCW`/`tryRotate`) uses a simple horizontal kick list `[0,-1,1,-2,2]`. It is not SRS.
- Scoring and speed live in `clearLines` and the drop functions: `LINE_SCORES[cleared] * level`, 2 points per cell for hard drop, 1 per row for soft drop. Level is `floor(lines/10)+1`, and `dropInterval = max(100, 1000 - (level-1)*90)`.
- Board size: `COLS`, `ROWS` and `BLOCK` in `game.js` must match the `width`/`height` attributes of `<canvas id="board">` in `index.html` (`COLS*BLOCK` × `ROWS*BLOCK`, currently 300×600). The next-piece canvas is a separate 120×120 canvas drawn on a 4×4 grid of 30px cells.
