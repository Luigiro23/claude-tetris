'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#7986cb', // J - indigo
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const RECORDS_KEY = 'tetris.records';
const MAX_RECORDS = 5;
const MAX_NAME_LENGTH = 12;
const DEFAULT_NAME = 'Jugador';
const CLEAR_CONFIRM_MS = 4000;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const pauseOverlay = document.getElementById('pause-overlay');
const pauseMenu = document.getElementById('pause-menu');
const pauseControls = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const showControlsBtn = document.getElementById('show-controls-btn');
const controlsBackBtn = document.getElementById('controls-back-btn');
const startLevelInput = document.getElementById('start-level');
const startLevelValue = document.getElementById('start-level-value');
const recordsNotice = document.getElementById('records-notice');
const recordsList = document.getElementById('records-list');
const recordsEmpty = document.getElementById('records-empty');
const recordsStats = document.getElementById('records-stats');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const clearRecordsBtn = document.getElementById('clear-records-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let startLevel; // nivel con el que empezó la partida en curso
let combo, gameBestCombo;
let records = loadRecords();
let currentEntry = null;   // puntuación de la última partida si entra en el top
let entryPending = false;  // true mientras currentEntry espera nombre y no está guardada
let clearTimer = null;     // activo mientras "Borrar récords" espera el segundo clic

// Teclas cuya pulsación inicial recibió el juego y que siguen sin soltar. En partida
// se ignoran las repeticiones de cualquier otra (p. ej. una pulsada durante la pausa);
// en game over se bloquean las de estas, para que no escriban en el nombre.
const gameKeys = new Set();

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = dropIntervalFor(level);
    combo++;
    gameBestCombo = Math.max(gameBestCombo, combo);
    updateHUD();
  } else {
    combo = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = '#22222e';
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // en la pantalla de inicio todavía no hay pieza
  if (!current) return;

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function normalizeRecords(data) {
  const count = n => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  const scores = Array.isArray(data?.scores) ? data.scores : [];
  return {
    scores: scores
      .filter(s => s && typeof s.name === 'string' && count(s.score))
      .map(s => ({ name: s.name.trim().slice(0, MAX_NAME_LENGTH) || DEFAULT_NAME, score: s.score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RECORDS),
    bestCombo: count(data?.bestCombo),
    maxLines: count(data?.maxLines),
  };
}

function loadRecords() {
  try {
    return normalizeRecords(JSON.parse(localStorage.getItem(RECORDS_KEY)));
  } catch {
    return normalizeRecords(null);
  }
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // sin almacenamiento, los récords duran lo que dure la página
  }
}

// sort es estable: en caso de empate, la puntuación más antigua queda delante
function withEntry(scores, entry) {
  return [...scores, entry].sort((a, b) => b.score - a.score).slice(0, MAX_RECORDS);
}

function registerGame() {
  records.bestCombo = Math.max(records.bestCombo, gameBestCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords();

  const entry = { name: DEFAULT_NAME, score };
  entryPending = score > 0 && withEntry(records.scores, entry).includes(entry);
  currentEntry = entryPending ? entry : null;
  nameInput.value = '';
}

function savePendingEntry() {
  if (!entryPending) return;
  entryPending = false;
  records.scores = withEntry(records.scores, currentEntry);
  saveRecords();
}

function syncRecords() {
  records = loadRecords();
  if (entryPending) {
    entryPending = withEntry(records.scores, currentEntry).includes(currentEntry);
    if (!entryPending) currentEntry = null;
  } else if (currentEntry) {
    const { name, score: points } = currentEntry;
    currentEntry = records.scores.find(s => s.name === name && s.score === points) ?? null;
  }
  renderRecords();
}

function renderRecords() {
  const scores = entryPending ? withEntry(records.scores, currentEntry) : records.scores;
  recordsList.replaceChildren(...scores.map(entry => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    const points = document.createElement('span');
    name.className = 'record-name';
    name.textContent = entry.name;
    points.textContent = entry.score.toLocaleString();
    row.classList.toggle('current', entry === currentEntry);
    row.append(name, points);
    return row;
  }));
  recordsEmpty.hidden = scores.length > 0;
  recordsNotice.hidden = !currentEntry;
  nameForm.hidden = !entryPending;
  recordsStats.textContent = `Mejor combo: ${records.bestCombo} · Líneas máximas: ${records.maxLines}`;
  clearRecordsBtn.hidden = !scores.length && !records.bestCombo && !records.maxLines;
}

function disarmClearRecords() {
  clearTimeout(clearTimer);
  clearTimer = null;
  clearRecordsBtn.textContent = 'Borrar récords';
  clearRecordsBtn.classList.remove('armed');
}

function clearRecords(e) {
  if (e.detail > 1) return; // un doble clic no cuenta como confirmación
  if (clearTimer === null) {
    clearRecordsBtn.textContent = '¿Seguro? Pulsa otra vez';
    clearRecordsBtn.classList.add('armed');
    clearTimer = setTimeout(disarmClearRecords, CLEAR_CONFIRM_MS);
    return;
  }
  disarmClearRecords();
  records = normalizeRecords(null);
  currentEntry = null;
  entryPending = false;
  saveRecords();
  renderRecords();
}

// screen: 'start' o 'gameover'; la pausa tiene su propio overlay
function showOverlay(screen, title, text, buttonText) {
  overlay.dataset.screen = screen;
  overlayTitle.textContent = title;
  overlayScore.textContent = text;
  restartBtn.textContent = buttonText;
  disarmClearRecords();
  renderRecords();
  overlay.classList.remove('hidden');
}

function showStart() {
  board = createBoard();
  paused = false;
  gameOver = true;
  draw();
  showOverlay('start', 'TETRIS', '', 'Jugar');
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  registerGame();
  showOverlay('gameover', 'GAME OVER', `Puntuación: ${score.toLocaleString()}`, 'Reiniciar');
  if (entryPending) nameInput.focus();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  cancelAnimationFrame(animId);
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    gameKeys.clear();
    showPauseControls(false);
    pauseOverlay.classList.remove('hidden');
    // El foco va al menú y no a un botón: así un espacio accidental no reanuda
    pauseMenu.focus();
  }
}

function closePauseMenu() {
  // Sin esto, el botón oculto podría conservar el foco y activarse con el espacio
  if (pauseOverlay.contains(document.activeElement)) document.activeElement.blur();
  pauseOverlay.classList.add('hidden');
}

function showPauseControls(visible) {
  pauseMenu.classList.toggle('hidden', visible);
  pauseControls.classList.toggle('hidden', !visible);
}

function openControls() {
  showPauseControls(true);
  controlsBackBtn.focus();
}

function closeControls() {
  showPauseControls(false);
  showControlsBtn.focus();
}

function updateStartLevelValue() {
  startLevelValue.textContent = startLevelInput.value;
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  // endGame() no puede cancelar el frame en curso, así que no se programa otro
  if (gameOver) return;
  animId = requestAnimationFrame(loop);
}

function init() {
  savePendingEntry();
  currentEntry = null;
  board = createBoard();
  score = 0;
  lines = 0;
  startLevel = Number(startLevelInput.value);
  level = startLevel;
  combo = 0;
  gameBestCombo = 0;
  paused = false;
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  gameKeys.clear();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // Va primero: sin partida en curso, P y Escape no pausan y se puede escribir el nombre
  if (gameOver) {
    // Una tecla mantenida no debe escribir en el nombre (si viene de la partida)
    // ni pulsar botones
    if (!e.repeat) gameKeys.delete(e.code);
    else if (gameKeys.has(e.code) || e.target instanceof HTMLButtonElement) e.preventDefault();
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat) return;
    const inControls = paused && !pauseControls.classList.contains('hidden');
    if (e.code === 'Escape' && inControls) closeControls();
    else togglePause();
    return;
  }
  if (paused) {
    // Mantener Enter o espacio no debe activar botones del menú en cadena
    if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault();
    return;
  }
  if (!e.repeat) gameKeys.add(e.code);
  else if (!gameKeys.has(e.code)) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

document.addEventListener('keyup', e => gameKeys.delete(e.code));

resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', init);
showControlsBtn.addEventListener('click', openControls);
controlsBackBtn.addEventListener('click', closeControls);
startLevelInput.addEventListener('input', updateStartLevelValue);

restartBtn.addEventListener('click', init);
clearRecordsBtn.addEventListener('click', clearRecords);

nameInput.addEventListener('input', () => {
  currentEntry.name = nameInput.value.trim() || DEFAULT_NAME;
  renderRecords();
});

nameForm.addEventListener('submit', e => {
  e.preventDefault();
  savePendingEntry();
  renderRecords();
  restartBtn.focus();
});

// otra pestaña ha cambiado los récords
window.addEventListener('storage', e => {
  if (e.key === RECORDS_KEY || e.key === null) syncRecords();
});

// al volver con "Atrás" la página puede revivir con récords antiguos
window.addEventListener('pageshow', e => {
  if (e.persisted) syncRecords();
});

// cerrar o recargar sin guardar el nombre no pierde la puntuación
window.addEventListener('pagehide', () => {
  savePendingEntry();
  renderRecords();
});

showStart();
