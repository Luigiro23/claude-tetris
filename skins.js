'use strict';

// Cada skin define sus colores (mismo índice que PIECES, el 0 es null), el color
// de la rejilla y cómo se dibuja un bloque. (px, py) es la esquina de la celda en
// píxeles. drawBlock() de game.js envuelve la llamada en save()/restore().
// El resto de la interfaz (fondos, textos) se define en style.css con [data-skin].

const SKINS = {
  retro: {
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#7986cb', '#ffb74d'],
    grid: '#22222e',
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // brillo superior
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },

  neon: {
    colors: [null, '#00f6ff', '#fff200', '#d400ff', '#39ff14', '#ff1744', '#3d6bff', '#ff9100'],
    grid: '#12121c',
    ghostAlpha: 0.4,
    drawBlock(context, px, py, size, color) {
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + 3, py + 3, size - 6, size - 6);
      // interior tenue del mismo color
      context.shadowBlur = 0;
      context.globalAlpha *= 0.3;
      context.fillStyle = color;
      context.fillRect(px + 4, py + 4, size - 8, size - 8);
    },
  },

  pastel: {
    colors: [null, '#a8dde6', '#fbe7a1', '#d5b8e8', '#b8e0b8', '#f4b6b6', '#b6c2ea', '#fcd0a6'],
    grid: '#ece4ee',
    ghostAlpha: 0.45,
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      roundedRect(context, px + 1, py + 1, size - 2, size - 2, 8);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      roundedRect(context, px + 5, py + 4, size - 10, 6, 3);
    },
  },

  pixel: {
    colors: [null, '#29adff', '#ffec27', '#b55cc4', '#00c44f', '#ff004d', '#5a6fd6', '#ffa300'],
    grid: '#2b2b45',
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      // textura sobre una cuadrícula de 10×10 "píxeles"
      const u = size / 10;
      const dot = (x, y, w, h) => context.fillRect(px + x * u, py + y * u, w * u, h * u);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      dot(0, 0, 9, 1);
      dot(0, 1, 1, 8);
      dot(2, 2, 2, 1);
      dot(2, 3, 1, 1);
      context.fillStyle = 'rgba(0,0,0,0.35)';
      dot(1, 9, 9, 1);
      dot(9, 1, 1, 8);
      context.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 3; y <= 7; y++)
        for (let x = 3; x <= 7; x++)
          if ((x + y) % 2 === 0) dot(x, y, 1, 1);
    },
  },
};

function roundedRect(context, x, y, w, h, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
  context.fill();
}

const SKIN_STORAGE_KEY = 'tetris-skin';

// localStorage puede lanzar (almacenamiento bloqueado, modo privado)
function loadSkinName() {
  try {
    const name = localStorage.getItem(SKIN_STORAGE_KEY);
    if (Object.hasOwn(SKINS, name)) return name;
  } catch {}
  return 'retro';
}

function saveSkinName(name) {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, name);
  } catch {}
}
