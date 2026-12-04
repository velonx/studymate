// Geometry for the hand-drawn lines on the landing page.
export type Pt = [number, number];

/** Dense points along a smooth curve through `pts` (Catmull-Rom as cubic Béziers). */
export function sampleCurve(pts: Pt[], perSegment = 120): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    for (let k = 1; k <= perSegment; k++) {
      const t = k / perSegment, u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
      out.push([a * p1[0] + b * c1[0] + c * c2[0] + e * p2[0], a * p1[1] + b * c1[1] + c * c2[1] + e * p2[1]]);
    }
  }
  return out;
}

/**
 * Tie clean loops into the line, like a pen writing a cursive "l": over a short stretch the line swings
 * round a circle while still moving forward (a looped cycloid), so it crosses itself once and carries on
 * in the same direction, with no corners. Each loop is { at: distance along the line, side: 1 | -1 }.
 */
export function arcLengths(pts: Pt[]): number[] {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return len;
}

export function withLoops(pts: Pt[], loops: { at: number; side: 1 | -1 }[], radius = 100, stretch = 280): Pt[] {
  const len = arcLengths(pts);
  return pts.map((p, i) => {
    let [x, y] = p;
    for (const { at, side } of loops) {
      const into = len[i] - (at - stretch / 2);
      if (into <= 0 || into >= stretch) continue;
      // Ease in and out (smootherstep), so the line glides into the loop instead of turning a corner.
      const u = into / stretch;
      const phi = u * u * u * (u * (u * 6 - 15) + 10) * Math.PI * 2;
      const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l; // direction of travel
      const nx = -ty * side, ny = tx * side; // which side the loop swings out to
      const ahead = radius * Math.sin(phi), out = radius * (1 - Math.cos(phi)); // a circle that starts heading forward
      x += ahead * tx + out * nx;
      y += ahead * ty + out * ny;
    }
    return [x, y];
  });
}

export function toPath(pts: Pt[]): string {
  return pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
}


/** Index of the point on the line closest to (x, y). */
export function nearest(pts: Pt[], x: number, y: number): number {
  let best = 0, bd = Infinity;
  pts.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = i; } });
  return best;
}
