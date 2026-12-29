// A smooth ribbon through the rope particles, with two branches tapering to the clip.
export function curve(points) {
  if (!points.length) return '';
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    path += ` C ${(p1.x + (p2.x - p0.x) / 6).toFixed(2)} ${(p1.y + (p2.y - p0.y) / 6).toFixed(2)}, ${(p2.x - (p3.x - p1.x) / 6).toFixed(2)} ${(p2.y - (p3.y - p1.y) / 6).toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return path;
}

export function ribbonPoints(rope, side, cardWidth, stitch = false) {
  const spread = cardWidth * 0.3;
  return rope.map((point, i) => {
    // The two suspension points stay above the viewport, even when the first
    // rope segment becomes horizontal or folds back toward the anchor.
    if (i === 0) return { x: point.x + side * (spread + (stitch ? 5.8 : 0)), y: point.y };
    const before = rope[Math.max(0, i - 1)];
    const after = rope[Math.min(rope.length - 1, i + 1)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    const taper = Math.pow(1 - i / (rope.length - 1), 1.35);
    const offset = side * (spread * taper + (stitch ? 5.8 : 0));
    return { x: point.x + dy / length * offset, y: point.y - dx / length * offset };
  });
}
