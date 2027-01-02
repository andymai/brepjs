import type { KernelShape } from '@/kernel/types.js';
import { length3, placeRing, profileCrossSection, type Vec3 } from './approximations.js';
import { asManifoldShape } from './meshHandle.js';
import { isNativeFace, type NativeFace } from './nativeFaces.js';
import { areaNormal, wireFromRing } from './profileOps.js';

/**
 * The closed loops around a group of triangles in one plane. A side is on the border when no other
 * triangle has the same side in the opposite direction.
 */
function borderLoops({ tris }: NativeFace): Vec3[][] {
  const points = new Map<string, Vec3>();
  const next = new Map<string, Set<string>>();
  const keyAt = (corner: number): string => {
    const [x = 0, y = 0, z = 0] = tris.subarray(corner * 3, corner * 3 + 3);
    const key = `${x},${y},${z}`;
    points.set(key, [x, y, z]);
    return key;
  };
  for (let t = 0; t < tris.length / 9; t++) {
    const corners = [keyAt(t * 3), keyAt(t * 3 + 1), keyAt(t * 3 + 2)];
    corners.forEach((from, i) => {
      const to = corners[(i + 1) % 3] ?? from;
      if (next.get(to)?.delete(from)) return;
      next.set(from, (next.get(from) ?? new Set()).add(to));
    });
  }

  const loops: string[][] = [];
  for (const start of next.keys()) {
    const path = [start];
    for (let at: string | undefined = start; at !== undefined; at = path.at(-1)) {
      const sides = next.get(at);
      const [to] = sides ?? [];
      if (to === undefined) break;
      sides?.delete(to);
      // Loops can touch at a corner, so a path that comes back to a corner gives one of them.
      const since = path.indexOf(to);
      if (since < 0) path.push(to);
      else loops.push([...path.splice(since + 1), to]);
    }
  }
  return loops
    .filter((loop) => loop.length > 2)
    .map((loop) => loop.map((key) => points.get(key) ?? [0, 0, 0]));
}

const wireCache = new WeakMap<object, KernelShape[]>();

function readWires(face: KernelShape): KernelShape[] {
  if (isNativeFace(face)) {
    const size = (loop: Vec3[]) => length3(areaNormal(loop));
    return borderLoops(face)
      .sort((a, b) => size(b) - size(a))
      .map(wireFromRing);
  }
  const section = profileCrossSection(face);
  const outlines = [section.outline, ...(section.holes ?? [])];
  return outlines.map((outline) => wireFromRing(placeRing({ ...section, outline }, section)));
}

/** The wires of a flat face: the outer one first, then one for each hole. */
export function wiresOfFace(face: KernelShape): KernelShape[] {
  const node = asManifoldShape(face)?.node;
  const outline = node?.op === 'profileFace' ? (node.params['outline'] as unknown[]) : [];
  if (!isNativeFace(face) && outline.length < 3) return [];
  const owner: object = node ?? face;
  const wires = wireCache.get(owner) ?? readWires(face);
  wireCache.set(owner, wires);
  return wires.map((wire: object) => ({ ...wire }));
}
