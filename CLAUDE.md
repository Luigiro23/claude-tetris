# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla JS Tetris (HTML5 Canvas). No dependencies, no `package.json`, no build, no tests, no linter. The README and UI text are in Spanish; keep user-facing strings in Spanish.

## Running

Open `index.html` directly, or serve statically (`python -m http.server 8000`, then visit `http://localhost:8000`).

## Architecture

Three files, all loaded by `index.html` (`game.js` via a plain `<script>` at the end of `<body>`, so DOM ids are available at load):

- `game.js` holds all logic as top-level functions sharing module-level mutable state (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `animId`, ...), all reset in `init()`. The page loads into `showStart()`, not `init()`: until "Jugar" is clicked, `gameOver` is `true` and `current`/`next` are `undefined`.
- `index.html` defines the element ids that `game.js` looks up at the top (`board`, `next-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`, plus the pause menu: `pause-overlay`, `pause-menu`, `pause-controls`, its buttons, `start-level` and `start-level-value`; and the records block: `records*`, `name-form`, `name-input`, `clear-records-btn`), plus the `.skin-btn` buttons, whose `data-skin` must be a key of `SKINS`.
- `style.css` is presentation only. Colors are CSS variables: the `body` rule holds the retro defaults and `body[data-skin="..."]` overrides them, so use the variables instead of literal colors. The `hidden` class toggles the overlays and the two views of the pause menu; the records elements use the `hidden` attribute instead.

Things that span the code and aren't obvious from one function:

- Board cells are `0` or a piece type 1–7. The same index selects the shape in `PIECES` and the color in every `SKINS[name].colors`, so these arrays must stay aligned (index 0 is `null`).
- Skins: `drawBlock` delegates to the active `skin.draw`. Skins with `cached: true` are painted once per color and size into an offscreen canvas (`blockSprite`), because `shadowBlur` and textures are too slow to repeat for every cell at 60 fps; `applySkin` clears that cache. Optional `drawGhost` outlines the ghost piece where alpha 0.2 alone is too faint, and `blend` sets the composite operation. `applySkin` also redraws both canvases, since the loop is stopped while paused or after game over. A new skin needs an entry in `SKINS`, a `body[data-skin]` block in `style.css` and a button in `index.html`. The choice is stored in `localStorage` under `tetris.skin`; unknown values fall back to `retro`.
- Game loop: `loop` is driven by `requestAnimationFrame`. It accumulates `dropAccum` and drops one row when it reaches `dropInterval`. Pause and game over both stop it with `cancelAnimationFrame(animId)`. Resume and `init()` restart it. Anything that ends or restarts the game must cancel `animId`, or two loops will run.
- Piece lifecycle: `lockPiece` → `merge` → `clearLines` → `spawn`. `spawn` promotes `next` to `current` and calls `endGame()` if the new piece collides at once. `endGame` doesn't stop `lockPiece`'s caller, so code after `lockPiece` still runs on the dead game.
- Overlays: start screen and game over share `#overlay` and open it through `showOverlay(screen, ...)`. Pause has its own `#pause-overlay`.
- Records: `records` mirrors `localStorage['tetris.records']` (`{ scores: [{ name, score }], bestCombo, maxLines }`), validated by `normalizeRecords`. `endGame` calls `registerGame`, which saves combo and lines at once but leaves a top-5 score as `currentEntry` with `entryPending = true` until the name form is submitted, `init()` runs or the page is hidden (`pagehide`); `savePendingEntry` is the only place that adds it.
- Rotation (`rotateCW`/`tryRotate`) uses a simple horizontal kick list `[0,-1,1,-2,2]`. It is not SRS.
- Scoring and speed live in `clearLines` and the drop functions: `LINE_SCORES[cleared] * level`, 2 points per cell for hard drop, 1 per row for soft drop. Level is `startLevel + floor(lines/10)`, and `dropIntervalFor(level)` is the only place that computes `max(100, 1000 - (level-1)*90)`.
- Start level: `init()` copies the pause menu's `#start-level` value into `startLevel`, which then stays fixed for that game. Moving the selector must never change the game in progress, so don't read the input anywhere else in the game logic.
- Keyboard input: the order in `keydown` matters. `gameOver` goes first, so `P`/`Escape` reach the name field instead of pausing; then `P`/`Escape`; then nothing reaches the game while `paused`. `gameKeys` holds the keys whose initial press the game received and that are still down. During play, auto-repeats of any other key are dropped, so a key held from the pause menu does nothing until released. While `gameOver`, auto-repeats of those keys (and any on buttons) are blocked, so a held key can't type in the name field. It is cleared on pause and in `init()`.
- `gameOver === true` means there is no game in progress, so `togglePause` does nothing.
- Board size: `COLS`, `ROWS` and `BLOCK` in `game.js` must match the `width`/`height` attributes of `<canvas id="board">` in `index.html` (`COLS*BLOCK` × `ROWS*BLOCK`, currently 300×600). The next-piece canvas is a separate 120×120 canvas drawn on a 4×4 grid of 30px cells.
