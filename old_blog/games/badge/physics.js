// A small position-based rope solver coupled to a rigid rectangular badge.
// All distances are CSS pixels; positive angles turn clockwise, like CSS rotate().
const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const wrap = angle => ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI;

export class BadgePhysics {
  constructor(config = {}) {
    this._drag = null;
    this._configure(config);
    this.reset({ animate: true });
  }

  _configure(config) {
    const previous = this.config || {};
    const value = (name, fallback) => finite(config[name], finite(previous[name], fallback));
    const width = Math.max(1, value('width', 960));
    const height = Math.max(1, value('height', 720));
    this.config = {
      width,
      height,
      cardWidth: Math.max(1, value('cardWidth', 238)),
      cardHeight: Math.max(1, value('cardHeight', 330)),
      ropeLength: Math.max(12, value('ropeLength', 160)),
      anchorX: value('anchorX', width / 2),
      anchorY: value('anchorY', -8),
    };
    this._segments = 9;
    this._length = this.config.ropeLength / this._segments;
    this._halfHeight = this.config.cardHeight / 2;
    this._inverseInertia = 12 / (this.config.cardWidth ** 2 + this.config.cardHeight ** 2);
    this._gravity = 1750;
  }

  resize(config = {}) {
    const before = this.config;
    const state = this.snapshot;
    this._configure(config);
    const after = this.config;
    const scale = after.ropeLength / before.ropeLength;
    const project = point => ({
      x: after.anchorX + (point.x - before.anchorX) * scale,
      y: after.anchorY + (point.y - before.anchorY) * scale,
    });
    const clip = project(state.body);
    this._body.x = clip.x - Math.sin(state.body.angle) * this._halfHeight;
    this._body.y = clip.y + Math.cos(state.body.angle) * this._halfHeight;
    this._body.vx *= scale;
    this._body.vy *= scale;
    this._nodes.forEach((node, index) => {
      Object.assign(node, project(state.rope[index]));
      node.vx *= scale;
      node.vy *= scale;
    });
    this._drag = null;
    this._keepInBounds();
    return this.snapshot;
  }

  reset({ animate = false } = {}) {
    const { anchorX, anchorY, ropeLength } = this.config;
    const lean = animate ? 0.09 : 0;
    const angle = animate ? -0.12 : 0;
    const clip = {
      x: anchorX + Math.sin(lean) * ropeLength,
      y: anchorY + Math.cos(lean) * ropeLength,
    };
    this._body = {
      x: clip.x - Math.sin(angle) * this._halfHeight,
      y: clip.y + Math.cos(angle) * this._halfHeight,
      angle,
      vx: 0,
      vy: 0,
      angularVelocity: 0,
    };
    this._nodes = Array.from({ length: this._segments }, (_, index) => {
      const fraction = index / this._segments;
      return {
        x: anchorX + (clip.x - anchorX) * fraction,
        y: anchorY + (clip.y - anchorY) * fraction,
        vx: 0,
        vy: 0,
      };
    });
    this._drag = null;
    this._keepInBounds();
    return this.snapshot;
  }

  get snapshot() {
    const { x, y, angle } = this._body;
    const clip = {
      x: x + Math.sin(angle) * this._halfHeight,
      y: y - Math.cos(angle) * this._halfHeight,
    };
    return {
      body: { ...clip, angle },
      rope: [...this._nodes.map(node => ({ x: node.x, y: node.y })), clip],
    };
  }

  beginDrag(worldX, worldY) {
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return;
    const body = this._body;
    const cosine = Math.cos(body.angle);
    const sine = Math.sin(body.angle);
    const dx = worldX - body.x;
    const dy = worldY - body.y;
    this._drag = {
      x: worldX,
      y: worldY,
      targetX: worldX,
      targetY: worldY,
      localX: dx * cosine + dy * sine,
      localY: -dx * sine + dy * cosine,
    };
    // A tiny lateral seed lets a straight rope fold naturally when lifted.
    this._nodes.forEach((node, index) => {
      node.x += Math.sin(index / this._segments * Math.PI) * 0.65;
    });
  }

  moveDrag(worldX, worldY) {
    if (!this._drag || !Number.isFinite(worldX) || !Number.isFinite(worldY)) return;
    this._drag.targetX = clamp(worldX, 0, this.config.width);
    this._drag.targetY = clamp(worldY, 0, this.config.height);
  }

  endDrag(cancelled = false) {
    const wasDragging = this._drag !== null;
    this._drag = null;
    if (cancelled) {
      this._body.vx = this._body.vy = this._body.angularVelocity = 0;
      this._nodes.forEach(node => { node.vx = node.vy = 0; });
    } else if (wasDragging) {
      // A gentle release keeps a quick sideways flick from launching the badge.
      this._body.vx *= 0.65;
      this._body.vy *= 0.8;
      this._body.angularVelocity = clamp(this._body.angularVelocity * 0.6, -2.8, 2.8);
    }
  }

  nudge(direction = 1) {
    const sign = finite(direction, 1) < 0 ? -1 : 1;
    this._body.vx += 420 * sign;
    this._body.angularVelocity -= 1.35 * sign;
  }

  step(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return this.snapshot;
    // Capping catch-up time prevents a hidden tab from releasing stored energy.
    const duration = Math.min(seconds, 1 / 15);
    const count = Math.ceil(duration * 120);
    const dt = duration / count;
    for (let step = 0; step < count; step++) this._substep(dt);
    return this.snapshot;
  }

  _substep(dt) {
    const body = this._body;
    if (this._drag) {
      // Time-based easing adds weight without changing the eventual picked point.
      // Horizontal motion follows more gently than a deliberate vertical lift.
      const drag = this._drag;
      drag.x += clamp((drag.targetX - drag.x) * (1 - Math.exp(-20 * dt)), -1000 * dt, 1000 * dt);
      drag.y += clamp((drag.targetY - drag.y) * (1 - Math.exp(-25 * dt)), -1400 * dt, 1400 * dt);
    }
    const oldBody = { x: body.x, y: body.y, angle: body.angle };
    const oldNodes = this._nodes.map(node => ({ x: node.x, y: node.y }));
    const damping = Math.exp(-1.05 * dt);
    body.vx *= damping;
    body.vy = (body.vy + this._gravity * dt) * damping;
    body.angularVelocity *= Math.exp(-1.4 * dt);
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angularVelocity * dt;
    this._nodes.forEach((node, index) => {
      if (!index) return;
      const ropeDamping = Math.exp(-1.65 * dt);
      node.vx *= ropeDamping;
      node.vy = (node.vy + this._gravity * dt) * ropeDamping;
      node.x += node.vx * dt;
      node.y += node.vy * dt;
    });
    const anchor = this._nodes[0];
    anchor.x = this.config.anchorX;
    anchor.y = this.config.anchorY;
    // Alternating sweeps transmit tension in both directions along the rope.
    for (let iteration = 0; iteration < 32; iteration++) {
      if (iteration % 2) {
        this._solveAttachment();
        for (let i = this._nodes.length - 1; i > 0; i--) this._solveSegment(i);
      } else {
        for (let i = 1; i < this._nodes.length; i++) this._solveSegment(i);
        this._solveAttachment();
      }
      if (this._drag) {
        this._solveDrag();
        // Keep a lateral pull from snapping the card around its picked corner.
        const maxTurn = 3 * dt;
        body.angle = oldBody.angle + clamp(wrap(body.angle - oldBody.angle), -maxTurn, maxTurn);
      }
      this._limitReach();
      this._keepInBounds();
    }
    body.angle = wrap(body.angle);
    body.vx = clamp((body.x - oldBody.x) / dt, -1800, 1800);
    body.vy = clamp((body.y - oldBody.y) / dt, -1800, 1800);
    body.angularVelocity = clamp(wrap(body.angle - oldBody.angle) / dt, -9, 9);
    this._nodes.forEach((node, index) => {
      node.vx = index ? clamp((node.x - oldNodes[index].x) / dt, -2400, 2400) : 0;
      node.vy = index ? clamp((node.y - oldNodes[index].y) / dt, -2400, 2400) : 0;
    });
  }

  _solveSegment(index) {
    const a = this._nodes[index - 1];
    const b = this._nodes[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.000001) return;
    const correction = (distance - this._length) / distance;
    const weight = index === 1 ? 0 : 0.5;
    a.x += dx * correction * weight;
    a.y += dy * correction * weight;
    b.x -= dx * correction * (1 - weight);
    b.y -= dy * correction * (1 - weight);
  }

  _solveAttachment() {
    const body = this._body;
    const node = this._nodes[this._nodes.length - 1];
    const rx = Math.sin(body.angle) * this._halfHeight;
    const ry = -Math.cos(body.angle) * this._halfHeight;
    const dx = body.x + rx - node.x;
    const dy = body.y + ry - node.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.000001) return;
    const nx = dx / distance;
    const ny = dy / distance;
    const cross = rx * ny - ry * nx;
    const ropeInverseMass = 12;
    const impulse = -(distance - this._length) / (ropeInverseMass + 1 + cross * cross * this._inverseInertia);
    node.x -= nx * impulse * ropeInverseMass;
    node.y -= ny * impulse * ropeInverseMass;
    body.x += nx * impulse;
    body.y += ny * impulse;
    body.angle += clamp(cross * impulse * this._inverseInertia, -0.2, 0.2);
  }

  _solveDrag() {
    const body = this._body;
    const drag = this._drag;
    const cosine = Math.cos(body.angle);
    const sine = Math.sin(body.angle);
    const rx = drag.localX * cosine - drag.localY * sine;
    const ry = drag.localX * sine + drag.localY * cosine;
    const targetX = clamp(drag.x, 0, this.config.width);
    const targetY = clamp(drag.y, 0, this.config.height);
    const dx = targetX - body.x - rx;
    const dy = targetY - body.y - ry;
    // Solve the two coupled translations and rotation at the picked point.
    const inertia = this._inverseInertia;
    const a = 1 + ry * ry * inertia;
    const b = -rx * ry * inertia;
    const d = 1 + rx * rx * inertia;
    const determinant = a * d - b * b;
    const ix = (d * dx - b * dy) / determinant;
    const iy = (a * dy - b * dx) / determinant;
    body.x += ix * 0.85;
    body.y += iy * 0.85;
    body.angle += clamp((rx * iy - ry * ix) * inertia * 0.85, -0.22, 0.22);
  }

  _limitReach() {
    const { anchorX, anchorY, ropeLength } = this.config;
    this._nodes.forEach((node, index) => {
      if (!index) return;
      const dx = node.x - anchorX;
      const dy = node.y - anchorY;
      const distance = Math.hypot(dx, dy);
      const reach = index * this._length;
      if (distance > reach) {
        node.x = anchorX + dx / distance * reach;
        node.y = anchorY + dy / distance * reach;
      }
    });
    const body = this._body;
    const clipX = body.x + Math.sin(body.angle) * this._halfHeight;
    const clipY = body.y - Math.cos(body.angle) * this._halfHeight;
    const dx = clipX - anchorX;
    const dy = clipY - anchorY;
    const distance = Math.hypot(dx, dy);
    if (distance > ropeLength) {
      body.x += dx / distance * ropeLength - dx;
      body.y += dy / distance * ropeLength - dy;
    }
  }

  _keepInBounds() {
    const { width, height, cardWidth, cardHeight } = this.config;
    const body = this._body;
    const cosine = Math.abs(Math.cos(body.angle));
    const sine = Math.abs(Math.sin(body.angle));
    const halfWidth = cosine * cardWidth / 2 + sine * cardHeight / 2;
    const halfHeight = sine * cardWidth / 2 + cosine * cardHeight / 2;
    body.x = halfWidth * 2 >= width ? width / 2 : clamp(body.x, halfWidth, width - halfWidth);
    body.y = halfHeight * 2 >= height ? height / 2 : clamp(body.y, halfHeight, height - halfHeight);
  }
}
