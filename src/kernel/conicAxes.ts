/**
 * The axes of a circle, an ellipse or a helix, for the kernels that do not get them from OCCT.
 */

type Vec3 = [number, number, number];
type Direction = Readonly<Vec3>;

export interface ConicAxes {
  /** The start of the angles, and the major axis of an ellipse. */
  readonly x: Vec3;
  readonly y: Vec3;
  readonly normal: Vec3;
}

function unit([a, b, c]: Direction): Vec3 {
  const length = Math.hypot(a, b, c);
  return [a / length, b / length, c / length];
}

/** The X axis that OCCT's `gp_Ax2(P, V)` takes for a normal. */
function defaultXDir([a, b, c]: Direction): Vec3 {
  const [aa, ba, ca] = [Math.abs(a), Math.abs(b), Math.abs(c)];
  if (ba <= aa && ba <= ca) return aa > ca ? [-c, 0, a] : [c, 0, -a];
  if (aa <= ba && aa <= ca) return ba > ca ? [0, -c, b] : [0, c, -b];
  return aa > ba ? [-b, a, 0] : [b, -a, 0];
}

/**
 * The unit axes of a conic. The X axis is `xDir` in the plane of the conic. Without `xDir`, it is
 * the one that OCCT takes, so that a curve starts at the same point on each kernel.
 *
 * @throws If `xDir` is parallel to the normal.
 */
export function conicAxes(direction: Direction, xDir?: Direction): ConicAxes {
  const normal = unit(direction);
  const [a, b, c] = normal;
  let [p, q, r] = xDir ?? defaultXDir(normal);
  if (xDir) {
    const along = p * a + q * b + r * c;
    const size = Math.hypot(p, q, r);
    [p, q, r] = [p - along * a, q - along * b, r - along * c];
    if (!(Math.hypot(p, q, r) > 1e-12 * size)) throw new Error('xDir is parallel to the normal');
  }
  const x = unit([p, q, r]);
  const [u, v, w] = x;
  return { normal, x, y: [b * w - c * v, c * u - a * w, a * v - b * u] };
}
