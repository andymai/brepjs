import type { KernelBuilderOps } from '@/kernel/interfaces/builderOps.js';
import type { KernelShape } from '@/kernel/types.js';
import type { ManifoldModule } from './helpers.js';
import { notImplemented } from './helpers.js';
import { makeNode } from './opGraph.js';
import { cloneSolid, nodeOf, occtOrThrow, unwrap, wrap } from './meshHandle.js';
import { makeProfileBuilders } from './profileOps.js';

export function makeBuilderOps(module: ManifoldModule): KernelBuilderOps {
  const Manifold = module.Manifold;
  const profile = makeProfileBuilders(module);

  function hullFromPoints(
    points: Array<{ x: number; y: number; z: number }>,
    tolerance: number
  ): KernelShape {
    const coords = points.map((p) => [p.x, p.y, p.z] as [number, number, number]);
    const solid = Manifold.hull(coords);
    return wrap(solid, makeNode('hullFromPoints', { points: coords, tolerance }, []));
  }

  function hull(shapes: KernelShape[], tolerance: number): KernelShape {
    const operands = shapes.map((s) => unwrap(s));
    const solid = Manifold.hull(operands);
    return wrap(
      solid,
      makeNode(
        'hull',
        { tolerance },
        shapes.map((s) => nodeOf(s))
      )
    );
  }

  function makeCompound(shapes: KernelShape[]): KernelShape {
    // Mesh CSG has no non-fused grouping, so an n-ary union is the closest
    // valid semantic. Disjoint members (the common case — pattern compounds)
    // become a multi-component manifold, geometrically identical to an OCCT
    // compound; overlapping members merge, which downstream booleans can't
    // distinguish anyway (cutting by a compound ≡ cutting by the union of its
    // members). What this can't support is iterating members back out as
    // separate sub-shapes.
    const operands = shapes.map((s) => unwrap(s));
    const first = operands[0];
    if (!first) {
      throw new Error('manifold: makeCompound requires at least one input shape');
    }
    // Callers dispose their inputs (Sketches.extrude does so right after this
    // call), so a lone member is copied, never wrapped. Not a one-member union:
    // a face or wire carries a placeholder that Manifold.union rejects.
    const solid = operands.length === 1 ? cloneSolid(first) : Manifold.union(operands);
    return wrap(
      solid,
      makeNode(
        'makeCompound',
        {},
        shapes.map((s) => nodeOf(s))
      )
    );
  }

  function sewAndSolidify(faces: KernelShape[], tolerance: number): KernelShape {
    // Manifold meshes are already watertight solids; sewing is the identity over
    // the incoming solid. We accept a single operand and record the intent so an
    // OCCT replay can perform the real sew when exporting B-rep.
    const first = faces[0];
    if (!first) {
      notImplemented('sewAndSolidify (no input faces on manifold kernel)');
    }
    return wrap(
      cloneSolid(unwrap(first)),
      makeNode(
        'sewAndSolidify',
        { tolerance },
        faces.map((f) => nodeOf(f))
      )
    );
  }

  return {
    makeVertex: (x, y, z) => profile.makeVertex(x, y, z),
    makeEdge: () => notImplemented('makeEdge'),
    makeWire: (edges) => profile.makeWire(edges),
    makeFace: (wire, planar) => profile.makeFace(wire, planar),
    makeLineEdge: (p1, p2) => profile.makeLineEdge(p1, p2),
    makeCircleEdge: (center, normal, radius) => profile.makeCircleEdge(center, normal, radius),
    makeCircleArc: (center, normal, radius, startAngle, endAngle) =>
      profile.makeCircleArc(center, normal, radius, startAngle, endAngle),
    makeArcEdge: (p1, p2, p3) => profile.makeArcEdge(p1, p2, p3),
    makeEllipseEdge: (center, normal, majorRadius, minorRadius, xDir) =>
      profile.makeEllipseEdge(center, normal, majorRadius, minorRadius, xDir),
    makeEllipseArc: (center, normal, majorRadius, minorRadius, startAngle, endAngle, xDir) =>
      profile.makeEllipseArc(center, normal, majorRadius, minorRadius, startAngle, endAngle, xDir),
    makeBezierEdge: (points) => profile.makeBezierEdge(points),
    makeTangentArc: (startPoint, startTangent, endPoint) =>
      profile.makeTangentArc(startPoint, startTangent, endPoint),
    makeHelixWire: (pitch, height, radius, center, direction, leftHanded) =>
      profile.makeHelixWire(pitch, height, radius, center, direction, leftHanded),
    makeWireFromMixed: (items) => profile.makeWireFromMixed(items),
    makeCompound,
    solidFromShell: () => notImplemented('solidFromShell'),
    hull,
    hullFromPoints,
    buildSolidFromFaces: () => notImplemented('buildSolidFromFaces'),
    makeNonPlanarFace: () => notImplemented('makeNonPlanarFace'),
    fillNSided: () => notImplemented('fillNSided'),
    edgeOnSurface: () => notImplemented('edgeOnSurface'),
    nurbsSurface: () => notImplemented('nurbsSurface'),
    addHolesInFace: (face, holeWires) => profile.addHolesInFace(face, holeWires),
    removeHolesFromFace: () => notImplemented('removeHolesFromFace'),
    makeFaceOnSurface: () => notImplemented('makeFaceOnSurface'),
    bsplineSurface: (points, rows, cols) =>
      occtOrThrow('bsplineSurface').bsplineSurface(points, rows, cols),
    triangulatedSurface: (points, rows, cols) =>
      occtOrThrow('triangulatedSurface').triangulatedSurface(points, rows, cols),
    buildTriFace: () => notImplemented('buildTriFace'),
    sewAndSolidify,
    createPoint3d: () => notImplemented('createPoint3d'),
    createDirection3d: () => notImplemented('createDirection3d'),
    createVector3d: () => notImplemented('createVector3d'),
    createAxis1: () => notImplemented('createAxis1'),
    createAxis2: () => notImplemented('createAxis2'),
    createAxis3: () => notImplemented('createAxis3'),
  };
}
