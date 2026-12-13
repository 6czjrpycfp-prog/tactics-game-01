// Mouse and keyboard for ASHBANNER. Coordinates are converted into the
// fixed 1280x720 stage space so clicks line up at any window size.

import { VIEW_W, VIEW_H, pixelToTile } from './render.js';

export function stagePoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * VIEW_W / rect.width,
    y: (event.clientY - rect.top) * VIEW_H / rect.height,
  };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    const p = stagePoint(canvas, event);
    handlers.onHover(p, pixelToTile(p.x, p.y));
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = stagePoint(canvas, event);
    handlers.onClick(p, pixelToTile(p.x, p.y));
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onCancel();
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) event.preventDefault();
    handlers.onKey(key, event);
  });
  // Touch: a tap is a hover + click at the same point.
  canvas.addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    const p = stagePoint(canvas, touch);
    handlers.onHover(p, pixelToTile(p.x, p.y));
    handlers.onClick(p, pixelToTile(p.x, p.y));
    event.preventDefault();
  }, { passive: false });
}
