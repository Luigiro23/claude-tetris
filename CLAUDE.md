# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla JS Tetris (HTML5 Canvas). No dependencies, no `package.json`, no build, no tests, no linter. The README and UI text are in Spanish; keep user-facing strings in Spanish.

## Running

Open `index.html` directly, or serve statically (`python -m http.server 8000`, then visit `http://localhost:8000`).

## Architecture

Three files, all loaded by `index.html` (`game.js` via a plain `<script>` at the end of `<body>`, so DOM ids are available at load):

- `game.js` holds all logic as top-level functions sharing module-level mutable state (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `animId`, ...), all reset in `init()`. The page loads into `showStart()`, not `init()`: until "Jugar" is clicked, `gameOver` is `true` and `current`/`next` are `undefined`.
- `index.html` defines the element ids that `game.js` looks up at the top (`board`, `next-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`, and the records block: `records*`, `name-form`, `name-input`, `clear-records-btn`).
- `style.css` is presentation only. The `hidden` class toggles the overlay; the records elements inside it use the `hidden` attribute.

Things that span the code and aren't obvious from one function:

- Board cells are `0` or a piece type 1–7. The same index selects the shape in `PIECES` and the color in `COLORS`, so the two arrays must stay aligned (index 0 is `null`).
- Game loop: `loop` is driven by `requestAnimationFrame`. It accumulates `dropAccum` and drops one row when it reaches `dropInterval`. Pause and game over both stop it with `cancelAnimationFrame(animId)`. Resume and `init()` restart it. Anything that ends or restarts the game must cancel `animId`, or two loops will run.
- Piece lifecycle: `lockPiece` → `merge` → `clearLines` → `spawn`. `spawn` promotes `next` to `current` and calls `endGame()` if the new piece collides at once. `endGame` doesn't stop `lockPiece`'s caller, so code after `lockPiece` still runs on the dead game.
- Overlay: start screen, pause and game over share `#overlay`. Open it through `showOverlay(screen, ...)`, which hides the records block on pause.
- Records: `records` mirrors `localStorage['tetris.records']` (`{ scores: [{ name, score }], bestCombo, maxLines }`), validated by `normalizeRecords`. `endGame` calls `registerGame`, which saves combo and lines at once but leaves a top-5 score as `currentEntry` with `entryPending = true` until the name form is submitted, `init()` runs or the page is hidden (`pagehide`); `savePendingEntry` is the only place that adds it.
- Keyboard: while `gameOver` the game's `keydown` handler only blocks auto-repeat of keys held since the game (`gameKeys`) and on buttons, so a held key can't type in the name field or click anything.
- Rotation (`rotateCW`/`tryRotate`) uses a simple horizontal kick list `[0,-1,1,-2,2]`. It is not SRS.
- Scoring and speed live in `clearLines` and the drop functions: `LINE_SCORES[cleared] * level`, 2 points per cell for hard drop, 1 per row for soft drop. Level is `floor(lines/10)+1`, and `dropInterval = max(100, 1000 - (level-1)*90)`.
- Board size: `COLS`, `ROWS` and `BLOCK` in `game.js` must match the `width`/`height` attributes of `<canvas id="board">` in `index.html` (`COLS*BLOCK` × `ROWS*BLOCK`, currently 300×600). The next-piece canvas is a separate 120×120 canvas drawn on a 4×4 grid of 30px cells.
