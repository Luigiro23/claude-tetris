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

// Textura 10×10 de la skin Pixel art: l = luz, d = sombra, o = contorno, . = color base
const PIXEL_TEXTURE = [
  'oooooooooo',
  'ollllllldo',
  'ol......do',
  'ol.ll.d.do',
  'ol.l.d..do',
  'ol..d.d.do',
  'ol.d.d..do',
  'ol......do',
  'oddddddddo',
  'oooooooooo',
];
const PIXEL_SHADES = { l: 'rgba(255,255,255,0.5)', d: 'rgba(0,0,0,0.3)', o: 'rgba(0,0,0,0.65)' };

function roundedRect(context, x, y, w, h, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
}

// Cada paleta está alineada con PIECES: null, I, O, T, S, Z, J, L.
// draw recibe la esquina superior izquierda de la celda en píxeles.
// Con cached: true el bloque se pinta una sola vez y después se copia (ver blockSprite).
// drawGhost (opcional) refuerza el contorno de la pieza fantasma donde el alpha no basta.
const SKINS = {
  retro: {
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#7986cb', '#ffb74d'],
    grid: '#22222e',
    cached: false,
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    colors: [null, '#00f0ff', '#fff200', '#d94dff', '#39ff14', '#ff2e63', '#4d7cff', '#ff9100'],
    grid: '#1c1c3a',
    cached: true,
    blend: 'lighter', // los glows vecinos se suman sin depender del orden de dibujo
    draw(context, px, py, size, color) {
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.fillStyle = color;
      context.fillRect(px + 3, py + 3, size - 6, size - 6);
      context.shadowBlur = 0;
      context.fillStyle = 'rgba(0,0,0,0.5)';
      context.fillRect(px + 6, py + 6, size - 12, size - 12);
    },
    drawGhost(context, px, py, size, color) {
      context.strokeStyle = color;
      context.strokeRect(px + 4, py + 4, size - 8, size - 8);
    },
  },
  pastel: {
    colors: [null, '#8fd3e8', '#f7d98b', '#cdb0ec', '#a5dbb0', '#f5a9b4', '#a6b8f0', '#f9c19c'],
    grid: '#ece4f2',
    cached: true,
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      roundedRect(context, px + 1, py + 1, size - 2, size - 2, 8);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.45)';
      roundedRect(context, px + 6, py + 5, size - 12, 5, 2.5);
      context.fill();
    },
    drawGhost(context, px, py, size) {
      context.strokeStyle = '#9484b0';
      roundedRect(context, px + 2, py + 2, size - 4, size - 4, 7);
      context.stroke();
    },
  },
  pixel: {
    colors: [null, '#29adff', '#ffec27', '#b55ce6', '#00d436', '#ff2d5f', '#4a6cf7', '#ffa300'],
    grid: '#1f2f55',
    cached: true,
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      const texel = size / PIXEL_TEXTURE.length;
      PIXEL_TEXTURE.forEach((row, r) => {
        [...row].forEach((shade, c) => {
          if (shade === '.') return;
          context.fillStyle = PIXEL_SHADES[shade];
          context.fillRect(px + c * texel, py + r * texel, texel, texel);
        });
      });
    },
    drawGhost(context, px, py, size, color) {
      context.strokeStyle = color;
      context.lineWidth = 3;
      context.strokeRect(px + 4.5, py + 4.5, size - 9, size - 9);
    },
  },
};
const DEFAULT_SKIN = 'retro';
const SKIN_KEY = 'tetris.skin';
const SPRITE_MARGIN = 16; // espacio para que el glow no se recorte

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
const skinButtons = document.querySelectorAll('.skin-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let skin = SKINS[DEFAULT_SKIN];
let sprites = {};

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
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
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

// shadowBlur y la textura son caros a 60 fps: se pintan una vez por color y tamaño
function blockSprite(colorIndex, size) {
  const key = `${colorIndex}-${size}`;
  if (!sprites[key]) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = size + SPRITE_MARGIN * 2;
    skin.draw(sprite.getContext('2d'), SPRITE_MARGIN, SPRITE_MARGIN, size, skin.colors[colorIndex]);
    sprites[key] = sprite;
  }
  return sprites[key];
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const px = x * size;
  const py = y * size;
  context.save();
  context.globalAlpha = alpha ?? 1;
  context.globalCompositeOperation = skin.blend ?? 'source-over';
  if (skin.cached) {
    context.drawImage(blockSprite(colorIndex, size), px - SPRITE_MARGIN, py - SPRITE_MARGIN);
  } else {
    skin.draw(context, px, py, size, skin.colors[colorIndex]);
  }
  if (skin.drawGhost && alpha < 1) {
    context.globalAlpha = 0.6;
    context.lineWidth = 1.5;
    skin.drawGhost(context, px, py, size, skin.colors[colorIndex]);
  }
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

function loadSkin() {
  try {
    const saved = localStorage.getItem(SKIN_KEY);
    return Object.keys(SKINS).includes(saved) ? saved : DEFAULT_SKIN;
  } catch {
    return DEFAULT_SKIN;
  }
}

function saveSkin(name) {
  try {
    localStorage.setItem(SKIN_KEY, name);
  } catch {
    // almacenamiento bloqueado: la skin solo dura esta sesión
  }
}

function applySkin(name) {
  skin = SKINS[name];
  sprites = {};
  document.body.dataset.skin = name;
  skinButtons.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.skin === name));
  // en pausa y game over el bucle está parado, así que hay que redibujar aquí
  if (current) {
    draw();
    drawNext();
  }
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    overlay.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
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

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  // con el foco en un botón (Tab), espacio lo pulsa en lugar de soltar la pieza
  if (e.code === 'Space' && e.target.closest('button')) return;
  if (e.code.startsWith('Arrow')) e.preventDefault(); // que no desplacen la página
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

skinButtons.forEach(btn => btn.addEventListener('click', () => {
  applySkin(btn.dataset.skin);
  saveSkin(btn.dataset.skin);
  btn.blur(); // que espacio no vuelva a pulsar el botón durante la partida
}));

applySkin(loadSkin());
init();
