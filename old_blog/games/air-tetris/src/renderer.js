import { COLS, ROWS, SHAPES } from './engine.js';

const CELL = 30;
const WIDTH = COLS * CELL;
const HEIGHT = ROWS * CELL;
const PALETTE = Object.freeze({
  I: '#60edff', O: '#deff79', T: '#b69aff', S: '#72f5b7',
  Z: '#ff799b', J: '#7f9dff', L: '#ffbd75',
});
const cells = matrix => matrix.flatMap((row, y) => row.flatMap((v, x) => v ? [{ x, y }] : []));

function block(ctx, x, y, size, color, ghost = false) {
  const gap = size > 22 ? 1.7 : 1;
  const inset = gap + 1;
  ctx.beginPath();
  ctx.roundRect(x + gap, y + gap, size - gap * 2, size - gap * 2, Math.max(1.5, size * .08));
  if (ghost) {
    ctx.fillStyle = `${color}08`; ctx.fill();
    ctx.strokeStyle = `${color}85`; ctx.lineWidth = 1; ctx.stroke();
    return;
  }
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = '#ffffff50'; ctx.lineWidth = .8; ctx.stroke();
  ctx.fillStyle = '#0a0c142b';
  ctx.fillRect(x + inset, y + size * .55, size - inset * 2, size * .45 - inset);
  ctx.fillStyle = '#ffffff6b';
  ctx.fillRect(x + inset + 2, y + inset + 1, Math.max(0, size - inset * 2 - 4), 1);
  if (size > 20) {
    ctx.fillStyle = '#ffffff35';
    ctx.fillRect(x + inset + 1, y + inset + 3, 1, Math.max(0, size - inset * 2 - 6));
  }
}

export class Renderer {
  constructor(canvas, holdCanvas, nextCanvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.holdCanvas = holdCanvas; this.nextCanvas = nextCanvas;
    this.particles = []; this.flashes = []; this.trails = []; this.lockGlints = [];
    this.impact = 0; this.pulse = 0; this.pendingHardDrop = 0;
    this.motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.motionQuery.addEventListener('change', event => {
      this.reducedMotion = event.matches;
      this.particles = []; this.trails = []; this.flashes = []; this.lockGlints = [];
      this.impact = 0; this.pulse = 0;
    });
    this.previewKey = '';
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = WIDTH * ratio; canvas.height = HEIGHT * ratio;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.mobileQuery = matchMedia('(max-width: 540px)');
    this.mobileQuery.addEventListener('change', () => { this.previewKey = ''; });
    this.background = this.ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    this.background.addColorStop(0, '#0c101b');
    this.background.addColorStop(.6, '#0a0c14');
    this.background.addColorStop(1, '#101322');
  }

  event(event) {
    if (event.type === 'start') {
      this.particles = []; this.flashes = []; this.trails = []; this.lockGlints = [];
      this.impact = 0; this.pulse = 0; this.pendingHardDrop = 0;
      return;
    }
    if (event.type === 'pulse') {
      this.pulse = 1;
      if (this.reducedMotion) return;
      const count = Math.min(40, 16 + (event.chains || 0) * 6);
      for (let i = 0; i < count; i++) this.particles.push({
        x: Math.random() * WIDTH, y: HEIGHT - Math.random() * HEIGHT * .65,
        vx: (Math.random() - .5) * 80, vy: -60 - Math.random() * 140,
        life: 1, size: 1 + Math.random() * 2,
        color: i % 3 ? '#b69aff' : '#deff79',
      });
      this.particles = this.particles.slice(-160);
      return;
    }
    if (this.reducedMotion) return;
    if (event.type === 'drop' && event.hard) {
      this.impact = 1;
      this.pendingHardDrop = event.distance;
    }
    if (event.type === 'lock') {
      for (const cell of event.cells) {
        if (cell.y < 0) continue;
        this.lockGlints.push({ ...cell, life: 1 });
        if (this.pendingHardDrop > 0) this.trails.push({
          x: cell.x * CELL, y: cell.y * CELL,
          top: Math.max(0, (cell.y - this.pendingHardDrop) * CELL),
          color: PALETTE[cell.type], life: 1,
        });
      }
      this.pendingHardDrop = 0;
    }
    if (event.type === 'clear') {
      for (const row of event.rows) {
        this.flashes.push({ row, life: 1, pulse: event.source === 'pulse' });
        for (let i = 0; i < (event.source === 'pulse' ? 8 : 16); i++) this.particles.push({
          x: Math.random() * WIDTH, y: row * CELL + CELL / 2,
          vx: (Math.random() - .5) * 130, vy: -30 - Math.random() * 80,
          life: 1, size: 1 + Math.random() * 2,
          color: event.source === 'pulse' ? '#b69aff' : i % 2 ? '#60edff' : '#deff79',
        });
      }
      this.particles = this.particles.slice(-160);
    }
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const step = Math.max(0, Math.min(dt, 100));
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = this.background; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = '#b5c8ff0a'; ctx.lineWidth = .65; ctx.beginPath();
    for (let x = 1; x < COLS; x++) { ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, HEIGHT); }
    for (let y = 1; y < ROWS; y++) { ctx.moveTo(0, y * CELL); ctx.lineTo(WIDTH, y * CELL); }
    ctx.stroke();
    ctx.fillStyle = '#b5c8ff15';
    for (let x = 1; x < COLS; x++) for (let y = 1; y < ROWS; y++) ctx.fillRect(x * CELL - .5, y * CELL - .5, 1, 1);

    for (const trail of this.trails) {
      const height = trail.y - trail.top;
      if (height > 0) {
        const gradient = ctx.createLinearGradient(0, trail.top, 0, trail.y + CELL);
        gradient.addColorStop(0, `${trail.color}00`);
        gradient.addColorStop(1, `${trail.color}75`);
        ctx.globalAlpha = Math.max(0, trail.life);
        ctx.fillStyle = gradient; ctx.fillRect(trail.x + 3, trail.top, CELL - 6, height + CELL);
      }
      trail.life -= step / 175;
    }
    ctx.globalAlpha = 1;
    this.trails = this.trails.filter(trail => trail.life > 0);

    if (game.state === 'idle') this.drawIdle();
    else {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (game.board[y][x]) block(ctx, x * CELL, y * CELL, CELL, PALETTE[game.board[y][x]]);
      }
      if (game.active) {
        const { x, y, matrix, type } = game.active;
        const ghostY = game.ghostY();
        cells(matrix).forEach(cell => { if (cell.y + ghostY >= 0) block(ctx, (x + cell.x) * CELL, (ghostY + cell.y) * CELL, CELL, PALETTE[type], true); });
        ctx.shadowColor = `${PALETTE[type]}70`; ctx.shadowBlur = this.reducedMotion ? 0 : 13;
        cells(matrix).forEach(cell => { if (cell.y + y >= 0) block(ctx, (x + cell.x) * CELL, (y + cell.y) * CELL, CELL, PALETTE[type]); });
        ctx.shadowBlur = 0;
      }
    }

    for (const glint of this.lockGlints) {
      ctx.fillStyle = `rgba(255,255,255,${Math.max(0, glint.life) * .3})`;
      ctx.fillRect(glint.x * CELL + 2, glint.y * CELL + 2, CELL - 4, CELL - 4);
      glint.life -= step / 130;
    }
    this.lockGlints = this.lockGlints.filter(glint => glint.life > 0);
    for (const flash of this.flashes) {
      ctx.fillStyle = flash.pulse
        ? `rgba(182,154,255,${Math.max(0, flash.life) * .45})`
        : `rgba(217,255,239,${Math.max(0, flash.life) * .65})`;
      ctx.fillRect(0, flash.row * CELL, WIDTH, CELL);
      flash.life -= step / 200;
    }
    this.flashes = this.flashes.filter(flash => flash.life > 0);
    if (this.pulse > 0) {
      const life = Math.max(0, this.pulse);
      if (this.reducedMotion) {
        ctx.strokeStyle = `rgba(182,154,255,${life * .8})`; ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, WIDTH - 3, HEIGHT - 3);
      } else {
        const y = HEIGHT * life;
        const wave = ctx.createLinearGradient(0, y - 95, 0, y + 5);
        wave.addColorStop(0, '#b69aff00'); wave.addColorStop(1, '#b69aff40');
        ctx.fillStyle = wave;
        ctx.fillRect(0, Math.max(0, y - 95), WIDTH, Math.min(100, y + 5));
        ctx.fillStyle = `rgba(224,255,153,${life * .8})`; ctx.fillRect(0, y, WIDTH, 2);
        ctx.strokeStyle = `rgba(182,154,255,${life * .6})`; ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, WIDTH - 2, HEIGHT - 2);
      }
      this.pulse -= step / (this.reducedMotion ? 160 : 520);
    }
    for (const p of this.particles) {
      p.x += p.vx * step / 1000; p.y += p.vy * step / 1000;
      p.vy += step / 5; p.life -= step / 600;
      ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter(p => p.life > 0);
    if (this.impact > 0) {
      const life = Math.max(0, this.impact);
      ctx.fillStyle = `rgba(96,237,255,${life * .5})`; ctx.fillRect(0, HEIGHT - 2, WIDTH, 2);
      this.impact -= step / 180;
    }
    this.previews(game);
  }

  drawIdle() {
    const placements = [['J',0,18],['O',3,18],['L',5,18],['T',7,17],['S',0,16],['I',5,15],['Z',2,16]];
    this.ctx.globalAlpha = .38;
    for (const [type, x, y] of placements) cells(SHAPES[type]).forEach(cell => block(this.ctx, (x + cell.x) * CELL, (y + cell.y) * CELL, CELL, PALETTE[type]));
    this.ctx.globalAlpha = 1;
  }

  setupPreview(canvas, width, height) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * ratio; canvas.height = height * ratio;
    const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return ctx;
  }

  previewPiece(ctx, type, cx, cy, size) {
    if (!type) return;
    const points = cells(SHAPES[type]);
    const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
    const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y));
    points.forEach(p => block(ctx, cx + (p.x - minX - (maxX - minX + 1) / 2) * size, cy + (p.y - minY - (maxY - minY + 1) / 2) * size, size, PALETTE[type]));
  }

  previews(game) {
    const mobile = this.mobileQuery.matches;
    const key = `${game.held}:${game.next.slice(0, 3).join('')}:${mobile}`;
    if (this.previewKey === key) return;
    this.previewKey = key;
    const hold = this.setupPreview(this.holdCanvas, 160, 72);
    this.previewPiece(hold, game.held, 80, 36, 23);
    const width = mobile ? 56 : 240, height = mobile ? 175 : 76;
    const next = this.setupPreview(this.nextCanvas, width, height);
    game.next.slice(0, 3).forEach((type, index) => this.previewPiece(next, type, mobile ? 28 : 40 + index * 80, mobile ? 30 + index * 57 : 38, mobile ? 12 : 15));
  }
}
