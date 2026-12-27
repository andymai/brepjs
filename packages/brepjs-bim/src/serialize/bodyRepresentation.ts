import { err, ok, type Result } from 'brepjs';
import type { AnyBimElement } from '../types/bimTypes.js';
import type { BimDocument } from '../model/bimDocument.js';
import type { BimError } from '../errors/bimError.js';
import type { RecordRef } from '../identity/recordRef.js';
import type { IfcWriter } from '../ifc-writer/ifcWriter.js';
import {
  writeBodyGeometry,
  writeWallAxisRepresentation,
  type BodyRepresentationIds,
} from '../ifc-writer/tessellationWriter.js';
import {
  writeSlabGeometry,
  writeBeamGeometry,
  writeColumnGeometry,
  writeRoofGeometry,
} from '../ifc-writer/geometryWriter.js';
import { writeComponentGeometry } from '../ifc-writer/curtainWallWriter.js';
import { writeSpaceGeometry } from '../ifc-writer/spaceWriter.js';
import { writeCoveringGeometry } from '../ifc-writer/coveringWriter.js';
import { writeFootingGeometry, writePileGeometry } from '../ifc-writer/foundationWriter.js';
import { writePanelBody } from '../ifc-writer/openingWriter.js';
import { writeSurfaceStyle, writeStyledItem } from '../ifc-writer/styleWriter.js';
import { toIfcLengthM } from '../units/units.js';
import { preflightBody } from './bodyPreflight.js';

type BodyElement = Extract<AnyBimElement, { representation: 'BODY' }>;
type Encode = (w: IfcWriter, context: number, placement: number) => BodyRepresentationIds;

/** Recognize only retained recipes whose geometry has a supported analytic encoding. */
function analyticEncoding(element: BodyElement): Encode | undefined {
  if (!element.spec) return undefined;
  switch (element.category) {
    case 'SLAB': {
      const spec = element.spec;
      return (w, ctx, p) => writeSlabGeometry(w, spec, ctx, p);
    }
    case 'BEAM': {
      const spec = element.spec;
      return (w, ctx, p) => writeBeamGeometry(w, spec, ctx, p);
    }
    case 'COLUMN': {
      const spec = element.spec;
      return (w, ctx, p) => writeColumnGeometry(w, spec, ctx, p);
    }
    case 'SPACE': {
      const spec = element.spec;
      return (w, ctx, p) => writeSpaceGeometry(w, spec, ctx, p);
    }
    case 'COVERING': {
      const spec = element.spec;
      return (w, ctx, p) => writeCoveringGeometry(w, spec, ctx, p);
    }
    case 'FOOTING': {
      const spec = element.spec;
      return (w, ctx, p) => writeFootingGeometry(w, spec, ctx, p);
    }
    case 'PILE': {
      const spec = element.spec;
      return (w, ctx, p) => writePileGeometry(w, spec, ctx, p);
    }
    case 'ROOF': {
      const spec = element.spec;
      return spec.pitch === undefined
        ? (w, ctx, p) => writeRoofGeometry(w, spec, element.geometry.solids[0], ctx, p)
        : undefined;
    }
    case 'MEMBER':
    case 'PLATE': {
      const size = element.spec.size;
      return (w, ctx, p) => writeComponentGeometry(w, size, ctx, p);
    }
    case 'DOOR':
    case 'WINDOW': {
      const { width, height } = element.spec;
      return (w, ctx, p) => ({
        localPlacementId: p,
        ...writePanelBody(w, toIfcLengthM(width), toIfcLengthM(height), toIfcLengthM(100), ctx),
      });
    }
    default:
      return undefined;
  }
}

/** Prepare every direct Body before emitting entities. Flights have independent IFC child placements. */
export function prepareBodyEncodings(
  model: BimDocument,
  elements: readonly AnyBimElement[]
): Result<
  (w: IfcWriter, el: BodyElement, ctx: number, placement: number) => BodyRepresentationIds,
  BimError
> {
  const encoders = new Map<RecordRef, Encode>();
  for (const el of elements) {
    if (el.representation !== 'BODY' || el.category === 'STAIR' || el.category === 'RAMP') continue;
    const followsRecipe = model.isRecipeQuantityEligible(el.localId);
    const analytic = followsRecipe ? analyticEncoding(el) : undefined;
    if (analytic) encoders.set(el.localId, analytic);
    else {
      const prepared = preflightBody({ localId: el.localId, solids: el.geometry.solids });
      if (!prepared.ok) return err(prepared.error);
      // A Wall keeps its spec after a Body replacement, so the spec alone does not prove the length.
      const axisLengthMm = el.category === 'WALL' && followsRecipe ? el.spec?.length : undefined;
      encoders.set(el.localId, (w, ctx, p) => {
        const axisId =
          axisLengthMm === undefined
            ? undefined
            : writeWallAxisRepresentation(w, axisLengthMm, ctx);
        return writeBodyGeometry(w, prepared.value, ctx, p, axisId);
      });
    }
  }
  return ok((w, el, ctx, p) => {
    const encode = encoders.get(el.localId);
    if (!encode) throw new Error('No planned IFC Body for physical occurrence');
    const body = encode(w, ctx, p);
    applyBodyStyle(w, model, el.localId, body.bodyItemIds);
    return body;
  });
}

export function applyBodyStyle(
  w: IfcWriter,
  model: BimDocument,
  ref: RecordRef,
  targets: readonly number[]
) {
  const style = model.getSurfaceStyle(ref);
  if (!style) return;
  const id = writeSurfaceStyle(w, style);
  for (const target of targets) writeStyledItem(w, target, id);
}
