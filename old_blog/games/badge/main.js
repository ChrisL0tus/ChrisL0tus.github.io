import { BadgePhysics } from './physics.js';
import { curve, ribbonPoints } from './ribbon.js';

const stage = document.querySelector('#stage');
const badge = document.querySelector('#badge');
const announcement = document.querySelector('#announcement');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const paths = Object.fromEntries(['left', 'right'].flatMap(side =>
  ['', '-edge', '-stitch'].map(suffix => [side + suffix, document.querySelector(`#ribbon-${side}${suffix}`)])
));

let physics;
let dimensions;
let activePointer = null;
let frame = 0;
let previousTime = 0;
let lastSnapshot;
let stillFrames = 0;
let direction = 1;

function layout() {
  releasePointer(true);
  const { width, height } = stage.getBoundingClientRect();
  // Leave room for the whole diagonal when the badge turns on narrow screens.
  const cardWidth = Math.min(240, width * 0.46, (width - 32) / Math.hypot(1, 410 / 284), height * 0.34);
  const cardHeight = cardWidth * 410 / 284;
  const config = {
    width, height, cardWidth, cardHeight,
    ropeLength: Math.max(40, Math.min(height * 0.53 + 55, height - cardHeight - 30)),
    anchorX: width / 2,
    anchorY: -55,
  };
  dimensions = config;
  stage.style.setProperty('--badge-width', `${cardWidth}px`);
  stage.style.setProperty('--badge-height', `${cardHeight}px`);
  stage.style.setProperty('--badge-scale', cardWidth / 284);
  if (physics) physics.resize(config);
  else physics = new BadgePhysics(config);
  if (reducedMotion.matches) physics.reset();
  draw(physics.snapshot);
  badge.classList.add('ready');
  wake();
}

function draw(snapshot) {
  const { body, rope } = snapshot;
  badge.style.transform = `translate3d(${body.x - dimensions.cardWidth / 2}px,${body.y}px,0) rotate(${body.angle}rad)`;
  for (const [side, sign] of [['left', -1], ['right', 1]]) {
    const path = curve(ribbonPoints(rope, sign, dimensions.cardWidth));
    paths[side].setAttribute('d', path);
    paths[`${side}-edge`].setAttribute('d', path);
    paths[`${side}-stitch`].setAttribute('d', curve(ribbonPoints(rope, sign, dimensions.cardWidth, true)));
  }
}

function tick(time) {
  frame = 0;
  const delta = previousTime ? Math.min((time - previousTime) / 1000, 1 / 30) : 1 / 60;
  previousTime = time;
  const snapshot = physics.step(delta);
  draw(snapshot);
  if (lastSnapshot && activePointer === null) {
    const a = lastSnapshot.body;
    const b = snapshot.body;
    const movement = Math.hypot(a.x - b.x, a.y - b.y) + Math.abs(a.angle - b.angle) * dimensions.cardHeight;
    const ropeMovement = snapshot.rope.reduce((sum, point, index) => sum + Math.hypot(point.x - lastSnapshot.rope[index].x, point.y - lastSnapshot.rope[index].y), 0);
    stillFrames = movement < 0.025 && ropeMovement < 0.07 ? stillFrames + 1 : 0;
  } else stillFrames = 0;
  lastSnapshot = snapshot;
  // Stop the render loop once the physical system rests, until the next interaction.
  if (stillFrames < 90 || activePointer !== null) frame = requestAnimationFrame(tick);
  else previousTime = 0;
}

function wake() {
  stillFrames = 0;
  lastSnapshot = null;
  if (!frame && !document.hidden) {
    previousTime = 0;
    frame = requestAnimationFrame(tick);
  }
}

function localPoint(event) {
  const bounds = stage.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function releasePointer(cancelled = false) {
  if (activePointer === null) return;
  const pointer = activePointer;
  activePointer = null;
  physics.endDrag(cancelled);
  badge.classList.remove('is-dragging');
  if (badge.hasPointerCapture(pointer)) badge.releasePointerCapture(pointer);
  wake();
}

badge.addEventListener('pointerdown', event => {
  if (activePointer !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
  event.preventDefault();
  badge.classList.add('pointer-focus');
  badge.focus({ preventScroll: true });
  activePointer = event.pointerId;
  badge.setPointerCapture(event.pointerId);
  const point = localPoint(event);
  physics.beginDrag(point.x, point.y);
  badge.classList.add('is-dragging');
  wake();
});
badge.addEventListener('pointermove', event => {
  if (event.pointerId !== activePointer) return;
  const point = localPoint(event);
  physics.moveDrag(point.x, point.y);
  wake();
});
badge.addEventListener('pointerup', event => { if (event.pointerId === activePointer) releasePointer(); });
badge.addEventListener('pointercancel', event => { if (event.pointerId === activePointer) releasePointer(true); });
badge.addEventListener('lostpointercapture', event => { if (event.pointerId === activePointer) releasePointer(true); });
window.addEventListener('blur', () => releasePointer(true));

function nudge(sign = direction) {
  releasePointer(true);
  physics.nudge(sign);
  direction = -sign;
  announcement.textContent = '工牌正在轻轻摇摆。';
  wake();
}

function reset() {
  releasePointer(true);
  physics.reset();
  draw(physics.snapshot);
  announcement.textContent = '工牌已复位。';
  wake();
}

badge.addEventListener('click', event => {
  // Assistive technology activates buttons with a synthetic click.
  if (event.detail === 0) nudge();
});
badge.addEventListener('keydown', event => {
  badge.classList.remove('pointer-focus');
  if (event.repeat) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(event.key)) {
    event.preventDefault();
    nudge(event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1);
  } else if (event.key.toLowerCase() === 'r') { event.preventDefault(); reset(); }
  else if (event.key === 'Escape') releasePointer(true);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releasePointer(true);
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
  } else wake();
});

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) reset();
});
new ResizeObserver(layout).observe(stage);
