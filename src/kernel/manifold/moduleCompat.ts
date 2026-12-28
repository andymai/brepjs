// The adapter uses the functions of manifold-3d 3. This file adds them to a version 4
// module. The README of this directory gives the reason for each one.

import type { ManifoldModule } from './helpers.js';
import type { ManifoldSolid } from './meshHandle.js';

function replaceSolid(solid: ManifoldSolid, next: ManifoldSolid): ManifoldSolid {
  solid.delete();
  return next;
}

// Version 3 gives each new solid an ID of its own. Version 4 gives 0, so the mesh of a
// boolean cannot tell the inputs apart.
export function withOwnId(solid: ManifoldSolid): ManifoldSolid {
  return typeof solid.getMesh64 === 'function' ? replaceSolid(solid, solid.asOriginal()) : solid;
}

export function withVersion3Functions(module: ManifoldModule): ManifoldModule {
  if (typeof module.getCircularSegments === 'function') return module;

  const { Manifold } = module;
  const quality: { segments?: number; minAngle?: number; minEdgeLength?: number } = {};

  // Works with and without `new`, because it returns an object.
  function Version3Manifold(mesh: unknown): ManifoldSolid {
    const solid = new Manifold(mesh);
    return withOwnId(replaceSolid(solid, solid.removeDegenerates()));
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
    setCircularSegments: (segments: number) => (quality.segments = segments),
    setMinCircularAngle: (degrees: number) => (quality.minAngle = degrees),
    setMinCircularEdgeLength: (length: number) => (quality.minEdgeLength = length),
    // A value of 0 selects the default.
    resetToCircularDefaults: () =>
      Object.assign(quality, { segments: 0, minAngle: 0, minEdgeLength: 0 }),
  });
}
