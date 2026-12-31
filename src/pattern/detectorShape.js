import { boxGeometry } from './geometry.js';
import { hull, MAX_VERTICES } from './model.js';

// Only the extreme pixels of each occupied row contribute to the convex
// outline. Include their corners so a one-pixel column has its full width.
export function outline(mask, seed, width, left, right, y0, y1, mean, sign, cutoff) {
  left.fill(width, y0, y1 + 1);
  right.fill(0, y0, y1 + 1);
  let count = 0, sum = 0, squares = 0;
  for (let p = seed; p > 0; p = -mask[p]) {
    const x = p % width, y = Math.floor(p / width);
    const value = mean(x, y, 0);
    // Remove the soft rim created by the small averaging window.
    if (sign * value < cutoff) continue;
    count++;
    sum += value;
    squares += value * value;
    if (x < left[y]) left[y] = x;
    if (x >= right[y]) right[y] = x + 1;
  }
  if (count < 5) return null;
  const corners = [];
  for (let y = y0; y <= y1; y++) {
    if (right[y]) corners.push([left[y], y], [right[y], y], [right[y], y + 1], [left[y], y + 1]);
  }
  let points = hull(corners);
  if (points.length > MAX_VERTICES) {
    points = Array.from({ length: MAX_VERTICES }, (_, i) => points[Math.floor(i * points.length / MAX_VERTICES)]);
  }
  const f = shape(points);
  if (!f) return null;
  f.points = points;
  f.solidity = Math.min(1, count / f.area);
  f.texture = Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2));
  return f;
}

export function shape(points) {
  try {
    const f = boxGeometry(points);
    f.fill = f.area / (f.major * f.minor);
    f.aspect = f.major / f.minor;
    return f;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

// A connected component doubles as its own FIFO. Positive entries are
// unvisited polarities, negative entries link visited pixels, and 0 ends
// the chain. This needs one int per pixel even on a single huge component.
export function flood(mask, w, seed, tone) {
  let x0 = w, x1 = -1, y0 = Math.floor(seed / w), y1 = y0, count = 0, tail = seed;
  mask[seed] = 0;
  for (let p = seed; p > 0; p = -mask[p]) {
    const x = p % w, y = Math.floor(p / w);
    count++;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
    if (y < y0) y0 = y;
    for (let row = p-w; row <= p+w; row += w) {
      for (let q = row-1; q <= row+1; q++) {
        if (mask[q] !== tone) continue;
        mask[tail] = -q;
        mask[q] = 0;
        tail = q;
      }
    }
  }
  return { x0, x1, y0, y1, count };
}
