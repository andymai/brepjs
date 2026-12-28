// The adapter uses the functions of manifold-3d 3. This file adds them to version 4.

import { largestCoordinate, nextInTriangle } from './coplanarFaces.js';
import type { ManifoldModule } from './helpers.js';
import type { ManifoldSolid } from './meshHandle.js';
import type { ManifoldMesh } from './nativeFaces.js';

// Version 3 gives each new solid an ID of its own and a precision of 1e-12. Version 4 gives
// the ID 0, which hides the inputs of a boolean, and 1.2e-7, which loses thin parts. In
// version 4, a precision of 1e-12 makes small fillets wrong.
export function withOwnId(solid: ManifoldSolid): ManifoldSolid {
  if (typeof solid.getMesh64 !== 'function') return solid;
  const original = solid.asOriginal();
  const result = original.withPrecision(1e-10);
  solid.delete();
  original.delete();
  return result;
}

// Version 3 drops a triangle with two corners at one place. Version 4 drops it only when
// the two corners have the same index.
function withMergedCorners(mesh: ManifoldMesh): ManifoldMesh {
  const { triVerts, vertProperties, numProp } = mesh;
  const tolerance = 1e-12 * largestCoordinate(mesh);
  const isEqual = (a = NaN, b = NaN): boolean => Math.abs(a - b) <= tolerance;
  const isSamePlace = (a: number, b: number): boolean =>
    [0, 1, 2].every((axis) => isEqual(vertProperties[a + axis], vertProperties[b + axis]));

  const merged = new Map<number, number>();
  const target = (v: number): number => {
    for (let next = merged.get(v); next !== undefined; next = merged.get(v)) {
      // Each step also makes the chain shorter, because a chain can hold all corners.
      merged.set(v, merged.get(next) ?? next);
      v = next;
    }
    return v;
  };
  triVerts.forEach((v, h) => {
    const a = target(v);
    const b = target(triVerts[nextInTriangle(h)] ?? v);
    if (a === b || !isSamePlace(a * numProp, b * numProp)) return;
    merged.set(Math.max(a, b), Math.min(a, b));
  });
  return Object.assign(Object.create(mesh), { triVerts: triVerts.map(target) });
}

export function withVersion3Functions(module: ManifoldModule): ManifoldModule {
  if (typeof module.getCircularSegments === 'function') return module;

  const { Manifold } = module;
  const defaults = { segments: 0, minAngle: 0, minEdgeLength: 0 };
  const quality = { ...defaults };

  // Works with and without `new`, because it returns an object.
  function Version3Manifold(mesh: ManifoldMesh): ManifoldSolid {
    return withOwnId(new Manifold(withMergedCorners(mesh)));
  }
  Version3Manifold.prototype = Manifold.prototype;

  const factory =
    (name: string, segmentsAt?: number) =>
    (...args: unknown[]): ManifoldSolid => {
      if (segmentsAt !== undefined) args[segmentsAt] ||= quality;
      return withOwnId(Manifold[name](...args));
    };

  return Object.assign(Object.create(module), {
    Manifold: Object.assign(Version3Manifold, Manifold, {
      ofMesh: Version3Manifold,
      cube: factory('cube'),
      cylinder: factory('cylinder', 3),
      sphere: factory('sphere', 1),
      extrude: factory('extrude'),
      revolve: factory('revolve', 1),
      hull: factory('hull'),
    }),
    // An operation passes this to `CrossSection.offset`. In version 3, it is undefined.
    circularQuality: quality,
    getCircularSegments: (radius: number) => module.segmentsFor(radius, quality),
    // As in version 3, a setter ignores a value that is not possible.
    setCircularSegments: (x: number) => (x === 0 || x >= 3) && (quality.segments = x),
    setMinCircularAngle: (x: number) => x > 0 && (quality.minAngle = x),
    setMinCircularEdgeLength: (x: number) => x > 0 && (quality.minEdgeLength = x),
    resetToCircularDefaults: () => Object.assign(quality, defaults),
  });
}
