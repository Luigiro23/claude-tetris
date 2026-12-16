'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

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
const MAX_START_LEVEL = 10;
const RECORDS_KEY = 'tetris-records';
const MAX_RECORDS = 5;
const DEFAULT_NAME = 'Anónimo';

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
const pauseMenu = document.getElementById('pause-menu');
const controlsView = document.getElementById('controls-view');
const resumeBtn = document.getElementById('resume-btn');
const controlsBtn = document.getElementById('controls-btn');
const backBtn = document.getElementById('back-btn');
const startLevelSelect = document.getElementById('start-level');
const recordMsg = document.getElementById('record-msg');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const recordsEl = document.getElementById('records');
const recordsList = document.getElementById('records-list');
const maxComboEl = document.getElementById('max-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetBtn = document.getElementById('reset-btn');
const skinMenu = document.getElementById('skin-menu');
const skinButtons = skinMenu.querySelectorAll('button');
const titleLetters = document.querySelectorAll('.title span');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let startLevel, ignoreRepeat;
let skin;
let combo;                // piezas seguidas que han limpiado líneas
let pendingScore = null;  // puntuación del top aún sin guardar
let savedIndex = -1;      // fila a resaltar tras guardar
let records;              // se declara antes porque loadRecords la lee
records = loadRecords();

// Devuelve lo que hay en memoria si localStorage falla o no hay nada válido
function loadRecords() {
  const fallback = records ?? { top: [], maxCombo: 0, maxLines: 0 };
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || !Array.isArray(data.top)) return fallback;
    return {
      top: data.top
        .filter(e => e && typeof e.name === 'string' && Number.isFinite(e.score))
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_RECORDS),
      maxCombo: Number(data.maxCombo) || 0,
      maxLines: Number(data.maxLines) || 0,
    };
  } catch {
    return fallback;
  }
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // sin almacenamiento los records solo duran hasta recargar
  }
}

// Posición que ocuparía la puntuación en el top, o -1 si no entra
function recordPosition(value) {
  if (value <= 0) return -1;
  const i = records.top.findIndex(e => value > e.score);
  if (i !== -1) return i;
  return records.top.length < MAX_RECORDS ? records.top.length : -1;
}

function renderRecords() {
  const rows = records.top.map((e, i) => ({ ...e, highlight: i === savedIndex }));
  if (pendingScore !== null) {
    const pos = recordPosition(pendingScore);
    rows.splice(pos, 0, { name: 'Tú', score: pendingScore, highlight: true });
    rows.length = Math.min(rows.length, MAX_RECORDS);
  }

  recordsList.replaceChildren(...Array.from({ length: MAX_RECORDS }, (_, i) => {
    const row = rows[i];
    const li = document.createElement('li');
    if (row?.highlight) li.className = 'highlight';
    for (const text of [`${i + 1}.`, row ? row.name : '---', row ? row.score.toLocaleString() : '']) {
      const span = document.createElement('span');
      span.textContent = text;
      li.append(span);
    }
    return li;
  }));

  maxComboEl.textContent = records.maxCombo;
  maxLinesEl.textContent = records.maxLines;
}

function commitRecord() {
  if (pendingScore === null) return;
  records = loadRecords(); // otra pestaña pudo guardar mientras tanto
  const pos = recordPosition(pendingScore);
  if (pos !== -1) {
    const name = nameInput.value.trim() || DEFAULT_NAME;
    records.top.splice(pos, 0, { name, score: pendingScore });
    records.top.length = Math.min(records.top.length, MAX_RECORDS);
    saveRecords();
    recordMsg.textContent = `Guardado en el puesto #${pos + 1}`;
  } else {
    recordMsg.textContent = 'Tu puntuación ya no entra en el top';
  }
  savedIndex = pos;
  pendingScore = null;
  nameForm.classList.add('hidden');
  renderRecords();
}

function resetRecords() {
  // Confirmación en dos pulsaciones
  if (!resetBtn.classList.contains('confirm')) {
    resetBtn.classList.add('confirm');
    resetBtn.textContent = '¿Seguro? Pulsa otra vez';
    return;
  }
  records = { top: [], maxCombo: 0, maxLines: 0 };
  savedIndex = -1;
  saveRecords();
  disarmReset();
  if (pendingScore !== null) recordMsg.textContent = '¡Nuevo record! Puesto #1';
  renderRecords();
}

function disarmReset() {
  resetBtn.classList.remove('confirm');
  resetBtn.textContent = 'Resetear records';
}

// mode: 'start' | 'pause' | 'gameover'
function showOverlay(mode) {
  overlayTitle.textContent = { start: 'TETRIS', pause: 'PAUSA', gameover: 'GAME OVER' }[mode];
  overlayScore.textContent = mode === 'gameover' ? `Puntuación: ${score.toLocaleString()}` : '';
  restartBtn.textContent = mode === 'start' ? 'Jugar' : 'Reiniciar';
  recordsEl.classList.toggle('hidden', mode === 'pause');
  recordMsg.textContent = '';
  nameForm.classList.add('hidden');
  pauseMenu.classList.toggle('hidden', mode !== 'pause');
  resumeBtn.classList.toggle('hidden', mode !== 'pause');
  controlsView.classList.add('hidden');
  restartBtn.classList.remove('hidden');
  disarmReset();
  overlay.classList.remove('hidden');
}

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
  combo = cleared ? combo + 1 : 0;
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = speedForLevel(level);
    updateHUD();

    if (combo > records.maxCombo || lines > records.maxLines) {
      records = loadRecords();
      records.maxCombo = Math.max(records.maxCombo, combo);
      records.maxLines = Math.max(records.maxLines, lines);
      saveRecords();
    }
  }
}

function speedForLevel(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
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
  context.save();
  context.globalAlpha = alpha ?? 1;
  skin.drawBlock(context, x * size, y * size, size, skin.colors[colorIndex]);
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = skin.grid;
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

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, skin.ghostAlpha ?? 0.2);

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

// En la pantalla de inicio todavía no hay piezas: solo se pinta la rejilla
function redraw() {
  if (current) {
    draw();
    drawNext();
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
  }
}

function applySkin(name) {
  skin = SKINS[name];
  skinButtons.forEach(button => button.setAttribute('aria-pressed', button.value === name));
  document.documentElement.dataset.skin = name;
  // el título usa los colores de las piezas
  titleLetters.forEach((letter, i) => { letter.style.color = skin.colors[i + 1]; });
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  showOverlay('gameover');
  records = loadRecords();
  const pos = recordPosition(score);
  if (pos !== -1) {
    pendingScore = score;
    recordMsg.textContent = `¡Nuevo record! Puesto #${pos + 1}`;
    nameForm.classList.remove('hidden');
  }
  renderRecords();
  if (pendingScore !== null) nameInput.focus();
}

function showPauseMenu() {
  showOverlay('pause');
  resumeBtn.focus();
}

function showControls() {
  overlayTitle.textContent = 'CONTROLES';
  pauseMenu.classList.add('hidden');
  resumeBtn.classList.add('hidden');
  restartBtn.classList.add('hidden');
  controlsView.classList.remove('hidden');
  backBtn.focus();
}

function closeOverlay() {
  overlay.classList.add('hidden');
  // sin foco residual: Space/Enter no deben activar un botón oculto
  document.activeElement?.blur();
  // una tecla que siga pulsada al volver no debe mover la pieza
  ignoreRepeat = true;
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closeOverlay();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showPauseMenu();
  }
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

function showStart() {
  gameOver = true; // bloquea los controles hasta pulsar Jugar
  drawGrid();
  showOverlay('start');
  renderRecords();
  restartBtn.focus();
}

function init() {
  commitRecord(); // reiniciar sin guardar no pierde el record
  savedIndex = -1;
  combo = 0;
  board = createBoard();
  score = 0;
  lines = 0;
  startLevel = Number(startLevelSelect.value);
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = speedForLevel(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  closeOverlay();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // sin partida no se interceptan teclas: se debe poder escribir el nombre
  if (gameOver) return;
  // con un botón de skin enfocado (vía Tab), las teclas de juego no deben pulsarlo
  if (skinMenu.contains(e.target)) {
    if (paused && e.code !== 'KeyP' && e.code !== 'Escape') return;
    if (['KeyP', 'Escape', 'KeyX', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      e.preventDefault();
      e.target.blur();
    }
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    e.preventDefault();
    if (e.repeat) return;
    // Escape dentro de la lista de controles vuelve al menú
    if (paused && e.code === 'Escape' && !controlsView.classList.contains('hidden')) showPauseMenu();
    else togglePause();
    return;
  }
  // con el menú abierto las teclas solo sirven para navegarlo
  if (paused) return;
  if (e.repeat && ignoreRepeat) {
    e.preventDefault();
    return;
  }
  ignoreRepeat = false;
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

restartBtn.addEventListener('click', init);
resumeBtn.addEventListener('click', togglePause);
controlsBtn.addEventListener('click', showControls);
backBtn.addEventListener('click', showPauseMenu);

for (let i = 1; i <= MAX_START_LEVEL; i++) startLevelSelect.add(new Option(i, i));
resetBtn.addEventListener('click', resetRecords);
resetBtn.addEventListener('blur', disarmReset);
nameForm.addEventListener('submit', e => {
  e.preventDefault();
  commitRecord();
});
// Evita que la tecla que seguía pulsada al morir escriba en el campo
nameInput.addEventListener('keydown', e => {
  if (e.repeat) e.preventDefault();
});

skinButtons.forEach(button => button.addEventListener('click', () => {
  applySkin(button.value);
  saveSkinName(button.value);
  button.blur();
  redraw(); // también en pausa o game over
}));

applySkin(loadSkinName());
showStart();
