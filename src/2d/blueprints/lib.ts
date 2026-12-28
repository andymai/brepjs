import Flatbush from 'flatbush';

import { safeIndex } from '@/core/errors.js';

import type { Point2D, BoundingBox2d } from '@/2d/lib/index.js';
import type { Face, Wire } from '@/core/shapeTypes.js';

import type { Plane, PlaneName } from '@/core/planeTypes.js';
import type { Vec3, PointInput } from '@/core/types.js';

import type { ScaleMode } from '@/2d/curves.js';
import type Blueprint from './blueprint.js';
import Blueprints from './blueprints.js';
import CompoundBlueprint from './compoundBlueprint.js';

/**
 * Groups blueprints by bounding box overlap using a spatial index.
 * Uses Flatbush for O(n log n) performance instead of O(n²) pairwise comparison.
 */
export const groupByBoundingBoxOverlap = (blueprints: Blueprint[]): Blueprint[][] => {
  if (blueprints.length === 0) return [];
  if (blueprints.length === 1) return [[safeIndex(blueprints, 0, 'groupByBoundingBoxOverlap')]];

  // Build spatial index
  const index = new Flatbush(blueprints.length);
  for (const bp of blueprints) {
    const [[xMin, yMin], [xMax, yMax]] = bp.boundingBox.bounds;
    index.add(xMin, yMin, xMax, yMax);
  }
  index.finish();

  // Find overlaps using spatial queries
  const overlaps: number[][] = blueprints.map((blueprint, i) => {
    const [[xMin, yMin], [xMax, yMax]] = blueprint.boundingBox.bounds;
    const candidates = index.search(xMin, yMin, xMax, yMax);
    // Filter to indices > i (to avoid duplicates) and verify overlap
    return candidates.filter(
      (j: number) =>
        j > i &&
        !blueprint.boundingBox.isOut(
          safeIndex(blueprints, j, 'groupByBoundingBoxOverlap').boundingBox
        )
    );
  });

  // Union-find to group overlapping blueprints
  const groups: Blueprint[][] = [];
  const groupsInOverlaps: Blueprint[][] = new Array(overlaps.length);

  overlaps.forEach((indices, i) => {
    let myGroup = groupsInOverlaps[i];
    if (!myGroup) {
      myGroup = [];
      groups.push(myGroup);
    }

    myGroup.push(safeIndex(blueprints, i, 'groupByBoundingBoxOverlap'));

    if (indices.length) {
      indices.forEach((idx) => {
        const other = groupsInOverlaps[idx];
        if (other && other !== myGroup) {
          // The two groups meet at this blueprint, so they are one group.
          myGroup.push(...other.splice(0));
          groupsInOverlaps.forEach((group, k) => {
            if (group === other) groupsInOverlaps[k] = myGroup;
          });
        }
        groupsInOverlaps[idx] = myGroup;
      });
    }
  });

  return groups.filter((group) => group.length);
};

interface ContainedBlueprint {
  blueprint: Blueprint;
  isIn: Blueprint[];
}

const addContainmentInfo = (groupedBlueprints: Blueprint[]): ContainedBlueprint[] => {
  return groupedBlueprints.map((blueprint, index) => {
    const firstCurve = safeIndex(blueprint.curves, 0, 'addContainmentInfo');
    const point = firstCurve.value((firstCurve.lastParameter + firstCurve.firstParameter) / 2);

    const isIn = groupedBlueprints.filter((potentialOuterBlueprint, j) => {
      if (index === j) return false;
      return potentialOuterBlueprint.isInside(point);
    });

    return {
      blueprint,
      isIn,
    };
  });
};

const splitMultipleOuterBlueprints = (
  outerBlueprints: ContainedBlueprint[],
  allBlueprints: ContainedBlueprint[]
): ContainedBlueprint[][] => {
  return outerBlueprints.flatMap(({ blueprint: outerBlueprint }) => {
    return cleanEdgeCases(
      allBlueprints.filter(
        ({ blueprint, isIn }) => blueprint === outerBlueprint || isIn.indexOf(outerBlueprint) !== -1
      )
    );
  });
};

const handleNestedBlueprints = (
  nestedBlueprints: ContainedBlueprint[],
  allBlueprints: ContainedBlueprint[]
): ContainedBlueprint[][] => {
  const firstLevelOuterBlueprints = allBlueprints.filter(({ isIn }) => isIn.length <= 1);

  const innerLevelsBlueprints = cleanEdgeCases(
    addContainmentInfo(nestedBlueprints.map(({ blueprint }) => blueprint))
  );
  return [firstLevelOuterBlueprints, ...innerLevelsBlueprints];
};

const cleanEdgeCases = (groupedBlueprints: ContainedBlueprint[]): ContainedBlueprint[][] => {
  if (!groupedBlueprints.length) return [];

  const outerBlueprints = groupedBlueprints.filter(({ isIn }) => !isIn.length);
  const nestedBlueprints = groupedBlueprints.filter(({ isIn }) => isIn.length > 1);

  if (outerBlueprints.length === 1 && nestedBlueprints.length === 0) {
    return [groupedBlueprints];
  } else if (outerBlueprints.length > 1) {
    return splitMultipleOuterBlueprints(outerBlueprints, groupedBlueprints);
  } else {
    return handleNestedBlueprints(nestedBlueprints, groupedBlueprints);
  }
};

/**
 * Groups an array of blueprints such that blueprints that correspond to holes
 * in other blueprints are set in a `CompoundBlueprint`.
 *
 * The current algorithm does not handle cases where blueprints cross each
 * other
 */
export const organiseBlueprints = (blueprints: Blueprint[]): Blueprints => {
  const basicGrouping = groupByBoundingBoxOverlap(blueprints).map(addContainmentInfo);
  return new Blueprints(
    basicGrouping.flatMap(cleanEdgeCases).map((compounds) => {
      if (compounds.length === 1) return safeIndex(compounds, 0, 'organiseBlueprints').blueprint;

      compounds.sort((a, b) => a.isIn.length - b.isIn.length);
      return new CompoundBlueprint(compounds.map(({ blueprint }) => blueprint));
    })
  );
};

/** Plain data returned by blueprint sketchOnPlane/sketchOnFace (Layer 2).
 *  Layer 3 wraps this in a Sketch class. */
export interface SketchData {
  wire: Wire;
  defaultOrigin?: Vec3;
  defaultDirection?: Vec3;
  baseFace?: Face | null;
}

export interface DrawingInterface {
  clone(): DrawingInterface;

  /**
   * Release the resources held by this drawing, cascading to child blueprints
   * and their curves. The `boundingBox` handed out earlier dies with it.
   */
  delete(): void;
  [Symbol.dispose](): void;

  boundingBox: BoundingBox2d;
  stretch(ratio: number, direction: Point2D, origin: Point2D): DrawingInterface;

  rotate(angle: number, center: Point2D): DrawingInterface;

  translate(xDist: number, yDist: number): DrawingInterface;
  translate(translationVector: Point2D): DrawingInterface;

  /**
   * Returns the mirror image of this drawing made with a single point (in
   * center mode, the default, or a plane, (plane mode, with both direction and
   * origin of the plane).
   */
  mirror(centerOrDirection: Point2D, origin?: Point2D, mode?: 'center' | 'plane'): DrawingInterface;

  /**
   * Returns sketch data for the drawing on a plane.
   */
  sketchOnPlane(
    inputPlane?: PlaneName | Plane,
    origin?: PointInput | number
  ): SketchData | SketchData[] | (SketchData | SketchData[])[];

  /**
   * Returns sketch data for the drawing on a face.
   *
   * The scale mode corresponds to the way the coordinates of the drawing are
   * interpreted match with the face:
   *
   * - `original` uses global coordinates (1mm in the drawing is 1mm on the
   *   face). This is the default, but currently supported only for planar
   *   and circular faces
   * - `bounds` normalises the UV parameters on the face to [0,1] intervals.
   * - `native` uses the default UV parameters of kernel
   */
  sketchOnFace(
    face: Face,
    scaleMode: ScaleMode
  ): SketchData | SketchData[] | (SketchData | SketchData[])[];

  /**
   * Formats the drawing as an SVG image
   */
  toSVG(margin: number): string;

  /**
   * Returns the SVG viewbox that corresponds to this drawing
   */
  toSVGViewBox(margin?: number): string;

  /**
   * Formats the drawing as a list of SVG paths
   */
  toSVGPaths(): string[] | string[][];
}
