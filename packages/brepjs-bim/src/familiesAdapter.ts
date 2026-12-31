/** Project declared Family intent using the document's Body and relationship commands. */

import {
  applyMatrix,
  clone,
  err,
  getSolids,
  isSolid,
  ok,
  translate,
  validSolid,
  type Result,
  type ValidSolid,
  type csg,
} from 'brepjs';
import {
  applyClassifications,
  applyOccurrenceIdentity,
  authoredOccurrenceName,
  parseElementIdentity,
  projectOccurrence,
  trimmedNonEmptyString,
  validateIdentityForCategory,
  type DeferredLink,
  type ResolvedElementIdentity,
} from './familiesOccurrence.js';
import { authoring } from './model/authoring.js';
import type { OccurrenceIntent, ResolvedElement } from 'brepjs-families';
import { frameFromOps, requireFrame, FrameProjectionError } from './familiesFrame.js';
import {
  IDENTITY_FRAME,
  decomposeFrame,
  frameToMatrix,
  type Vec3,
  frameFromPlacement,
  frameInverse,
  frameMul,
  frameOrigin,
  isPureTranslation,
  translationFrame,
  type RigidFrame,
} from './placementFrame.js';
import { BimDocument, type OpeningIdentityOptions } from './model/bimDocument.js';
import type { RecordRef } from './identity/recordRef.js';
import { parseWallSpec } from './specs/wallSpec.js';
import { parseSlabSpec } from './specs/slabSpec.js';
import { parseColumnSpec } from './specs/columnSpec.js';
import { parseBeamSpec } from './specs/beamSpec.js';
import { parseRoofSpec } from './specs/roofSpec.js';
import { parseStairSpec } from './specs/stairSpec.js';
import { parseFootingSpec, parsePileSpec } from './specs/foundationSpec.js';
import { parseRailingSpec } from './specs/railingSpec.js';
import { parseRampSpec } from './specs/rampSpec.js';
import { parseCoveringSpec } from './specs/coveringSpec.js';
import { parseCurtainWallSpec } from './specs/curtainWallSpec.js';
import { parseSpaceSpec } from './specs/spaceSpec.js';
import { parseDoorSpec, parseWindowSpec } from './specs/openingSpec.js';
import {
  parseBridgePartSpec,
  parseBridgeSpec,
  type BridgePartPredefinedType,
  type BridgePredefinedType,
  type EarthworksFillSpec,
  type EarthworksFillPredefinedType,
  type FacilityUsageType,
} from './specs/infrastructureSpec.js';
import {
  parseSiteSpec,
  type IfcElementCompositionType,
  type ProjectSpec,
} from './specs/spatialSpec.js';
import { specError, type BimError } from './errors/bimError.js';
import type { FillsOpeningRel } from './types/relationships.js';
import { disposeBody } from './types/body.js';
import { prepareFamilyBody } from './familiesBody.js';
import { extractWallFillerOffsets, extractWallOpeningSpec } from './familiesOpeningCutter.js';
import { reportedGeometryCleanup } from './geometryCleanupDiagnostics.js';
import { cleanupReport } from './bodyCleanup.js';

export interface FamiliesToBimOptions {
  readonly project: ProjectSpec;
  readonly siteName?: string | undefined;
  readonly buildingName?: string | undefined;
  /** Borrows evaluated geometry for declared authored Bodies. */
  readonly bodyEvaluator?: csg.Evaluator | undefined;
}

export interface FamiliesBimResult {
  readonly model: BimDocument;
  /** RecordRef per geometry-bearing families key path. */
  readonly idByKeyPath: ReadonlyMap<string, RecordRef>;
}

export interface FamiliesAdapterTestHooks {
  readonly afterCivilBody?:
    ((model: BimDocument, localId: RecordRef, element: ResolvedElement) => void) | undefined;
}

let testHooks: FamiliesAdapterTestHooks | null = null;

/** Package-internal deterministic failure seam for projection ownership tests. */
export function setFamiliesAdapterTestHooksForTesting(
  hooks: FamiliesAdapterTestHooks | null
): void {
  testHooks = hooks;
}

const SPEC_DEFAULTS = {
  origin: [0, 0, 0] as [number, number, number],
  axisX: [1, 0, 0] as [number, number, number],
  axisZ: [0, 0, 1] as [number, number, number],
  materialName: 'Default',
};

// Mirrors IDENTITY_PROPS (minus name/material) plus geometry props so
// brepjs-bim stays runtime-compatible with published brepjs-families (<1.0.0).
const GEOMETRY_PROPS = new Set<string>([
  'voids',
  'fuse',
  'transform',
  'psets',
  'classification',
  'appearance',
  'definition',
  'definitionKey',
  'tag',
  'description',
  'objectType',
]);

const SPEC_ROUTES = {
  wall: {
    parse: parseWallSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addWall(spec as never, { stableKey: key }),
  },
  slab: {
    parse: parseSlabSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addSlab(spec as never, { stableKey: key }),
  },
  column: {
    parse: parseColumnSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addColumn(spec as never, { stableKey: key }),
  },
  beam: {
    parse: parseBeamSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addBeam(spec as never, { stableKey: key }),
  },
  roof: {
    parse: parseRoofSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addRoof(spec as never, { stableKey: key }),
  },
  stair: {
    parse: parseStairSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addStair(spec as never, { stableKey: key }),
    input: flightsSpecInput,
  },
  footing: {
    parse: parseFootingSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addFooting(spec as never, { stableKey: key }),
  },
  pile: {
    parse: parsePileSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addPile(spec as never, { stableKey: key }),
  },
  railing: {
    parse: parseRailingSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addRailing(spec as never, { stableKey: key }),
  },
  ramp: {
    parse: parseRampSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addRamp(spec as never, { stableKey: key }),
    input: flightsSpecInput,
  },
  covering: {
    parse: parseCoveringSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addCovering(spec as never, undefined, { stableKey: key }),
  },
  curtainWall: {
    parse: parseCurtainWallSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addCurtainWall(spec as never, { stableKey: key }),
  },
  space: {
    parse: parseSpaceSpec,
    add: (m: BimDocument, spec: unknown, key: string) =>
      authoring(m).addSpace(spec as never, { stableKey: key }),
  },
} as const;

const CIVIL_PRODUCT_ROUTES: Readonly<
  Record<
    string,
    {
      readonly archetype: keyof typeof SPEC_ROUTES;
      readonly roles: readonly string[];
    }
  >
> = {
  beam: { archetype: 'beam', roles: ['beam', 'cross-girder', 'girder'] },
  column: { archetype: 'column', roles: ['pier-stem'] },
  footing: { archetype: 'footing', roles: ['pad'] },
  railing: { archetype: 'railing', roles: ['guardrail'] },
  slab: { archetype: 'slab', roles: ['deck'] },
  wall: { archetype: 'wall', roles: ['wall'] },
};

/** Stair and ramp specs have no top-level origin — placement lives per flight —
 *  so the element's folded translate lands on every flight's origin instead. */
function flightsSpecInput(el: ResolvedElement): Record<string, unknown> {
  const base = specInput(el);
  const fold = (base['origin'] as readonly [number, number, number] | undefined) ?? [0, 0, 0];
  const flights = Array.isArray(base['flights'])
    ? (base['flights'] as ReadonlyArray<Record<string, unknown>>)
    : [];
  return {
    ...base,
    flights: flights.map((f) => {
      const fo = (f['origin'] as readonly [number, number, number] | undefined) ?? [0, 0, 0];
      return { ...f, origin: [fo[0] + fold[0], fo[1] + fold[1], fo[2] + fold[2]] };
    }),
  };
}

function specRoute(
  archetype: string | undefined
): (typeof SPEC_ROUTES)[keyof typeof SPEC_ROUTES] | undefined {
  return archetype !== undefined && Object.hasOwn(SPEC_ROUTES, archetype)
    ? SPEC_ROUTES[archetype as keyof typeof SPEC_ROUTES]
    : undefined;
}

/** Own-property lookup: semantics categories and roles are free-form author
 *  strings, so Object.prototype keys must never resolve to a route. */
function lookup<T>(map: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

function civilProductArchetype(el: ResolvedElement): keyof typeof SPEC_ROUTES | undefined {
  if (el.semantics?.kind !== 'product') return undefined;
  const definition = lookup(CIVIL_PRODUCT_ROUTES, el.semantics.category);
  if (definition === undefined || !definition.roles.includes(el.semantics.role)) return undefined;
  return definition.archetype;
}

function civilBodyCategory(
  el: ResolvedElement,
  archetype: string | undefined
): 'WALL' | 'RAILING' | null {
  if (el.semantics?.kind !== 'product') return null;
  if (archetype === 'wall') return 'WALL';
  if (archetype === 'railing') return 'RAILING';
  return null;
}

function semanticDimension(el: ResolvedElement, ...names: readonly string[]): number | undefined {
  if (el.semantics?.kind !== 'product') return undefined;
  for (const name of names) {
    const value = el.semantics.dimensionsMm[name];
    if (value !== undefined) return value;
  }
  return undefined;
}

/** Beam/column solids centre their cross-section on the placement axis, while
 *  the semantics envelope sits corner-anchored at the folded IR origin — shift
 *  the origin to the envelope centre so the exported body occupies the same
 *  space as the viewport body. */
function centreOrigin(
  base: Record<string, unknown>,
  shift: readonly [number, number, number]
): [number, number, number] {
  const origin = (base['origin'] as readonly [number, number, number] | undefined) ?? [0, 0, 0];
  return [origin[0] + shift[0], origin[1] + shift[1], origin[2] + shift[2]];
}

/** A cross-section synthesized from civil envelope dimensions, plus the
 *  placement shift that centres it on the beam/column axis. Shared by the
 *  translation path (which bakes the shift into `origin`) and the rotation path
 *  (which folds it into the placement frame), so the two never drift. */
interface SynthesizedProfile {
  readonly profile: {
    readonly kind: 'RECTANGULAR';
    readonly width: number;
    readonly height: number;
  };
  readonly shift: readonly [number, number, number];
}

function synthesizedProfile(el: ResolvedElement): SynthesizedProfile | undefined {
  if (el.semantics?.kind !== 'product' || el.props['profile'] !== undefined) return undefined;
  const length = semanticDimension(el, 'length');
  const width = semanticDimension(el, 'width');
  const height = semanticDimension(el, 'height');
  if (el.semantics.category === 'beam' && width !== undefined && height !== undefined) {
    return { profile: { kind: 'RECTANGULAR', width, height }, shift: [0, width / 2, height / 2] };
  }
  if (el.semantics.category === 'column' && length !== undefined && width !== undefined) {
    return {
      profile: { kind: 'RECTANGULAR', width: length, height: width },
      shift: [length / 2, width / 2, 0],
    };
  }
  return undefined;
}

/**
 * Adapts target-independent civil envelope dimensions onto existing typed BIM
 * spec inputs. Reference infrastructure Families intentionally author domain
 * props such as `depth`, `capOffset`, and compound railing profiles rather than
 * BIM `profile`/`thickness` fields; semantics is the stable projection seam.
 */
function civilProductSpecInput(el: ResolvedElement): Record<string, unknown> {
  const base = specInput(el);
  if (el.semantics?.kind !== 'product') return base;
  const length = semanticDimension(el, 'length');
  const width = semanticDimension(el, 'width');
  const height = semanticDimension(el, 'height');
  switch (el.semantics.category) {
    case 'beam': {
      const synthesized = synthesizedProfile(el);
      return {
        ...base,
        ...(synthesized !== undefined
          ? { origin: centreOrigin(base, synthesized.shift), profile: synthesized.profile }
          : {}),
        length: length ?? base['length'],
        predefinedType: base['predefinedType'] ?? 'BEAM',
      };
    }
    case 'column': {
      const synthesized = synthesizedProfile(el);
      return {
        ...base,
        ...(synthesized !== undefined
          ? { origin: centreOrigin(base, synthesized.shift), profile: synthesized.profile }
          : {}),
        height: height ?? base['height'],
        predefinedType: base['predefinedType'] ?? 'COLUMN',
      };
    }
    case 'footing':
      return {
        ...base,
        length: length ?? base['length'],
        width: width ?? base['width'],
        thickness: height ?? base['thickness'],
        predefinedType: base['predefinedType'] ?? 'PAD_FOOTING',
      };
    case 'railing':
      return {
        ...base,
        length: length ?? base['length'],
        thickness: width ?? base['thickness'],
        height: height ?? base['height'],
        predefinedType: base['predefinedType'] ?? 'GUARDRAIL',
      };
    case 'slab':
      return {
        ...base,
        length: length ?? base['length'],
        width: width ?? base['width'],
        thickness: height ?? base['thickness'],
        predefinedType: base['predefinedType'] ?? 'FLOOR',
      };
    case 'wall':
      return {
        ...base,
        length: length ?? base['length'],
        thickness: width ?? base['thickness'],
        height: height ?? base['height'],
        predefinedType: base['predefinedType'] ?? 'NOTDEFINED',
      };
    default:
      return base;
  }
}

/** True when the element's rendered local transform carries a rotation, which
 *  switches the walk to the rigid-frame placement path (the composed rotation
 *  folds into origin + axisX + axisZ). Only authored `transform` rotations
 *  count: a rotation a family render bakes into its own body geometry (e.g. a
 *  circular beam oriented along axisX) stays in the body, which the spec
 *  rebuilds parametrically from props. */
function hasRotateOp(el: ResolvedElement): boolean {
  return el.localTransforms.some((op) => op.op === 'rotate');
}

/** Fold the resolved geometry's outer translate chain into the spec placement
 *  origin, so IfcLocalPlacement matches the IR world frame no matter where the
 *  transform came from (family-internal or prop-level). */
function composedOrigin(el: ResolvedElement): [number, number, number] | undefined {
  const base = (el.props['origin'] as [number, number, number] | undefined) ?? [0, 0, 0];
  const ops = el.worldTransforms ?? el.localTransforms;
  if (!ops.length && el.props['origin'] === undefined) return undefined;
  const offset = frameOrigin(requireFrame(frameFromOps(ops)));
  return [base[0] + offset[0], base[1] + offset[1], base[2] + offset[2]];
}

function stripGeometryProps(props: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (!GEOMETRY_PROPS.has(k)) out[k] = v;
  }
  return out;
}

function specInput(el: ResolvedElement): Record<string, unknown> {
  // Pre-desugared props feed the spec 1:1 (geometry-only props stripped);
  // identity-side attributes carry pset-shaped fields under their spec names.
  const origin = composedOrigin(el);
  const rawProps = stripGeometryProps(el.props);
  const authoredName = authoredOccurrenceName(el);
  if (authoredName !== undefined) {
    rawProps['name'] = authoredName;
  } else if (typeof rawProps['name'] === 'string') {
    const fallbackName = trimmedNonEmptyString(rawProps['name']);
    if (fallbackName !== undefined) rawProps['name'] = fallbackName;
    else delete rawProps['name'];
  }
  return {
    ...SPEC_DEFAULTS,
    ...rawProps,
    ...(origin ? { origin } : {}),
    ...collectSpecProps(el),
  };
}

/** `Pset_<Type>Common` fields the specs model first-class: mapped onto their
 *  spec names so the writer emits them in the element's own common pset. */
const COMMON_PSET_FIELDS: Readonly<Record<string, string>> = {
  IsExternal: 'isExternal',
  FireRating: 'fireRating',
  AcousticRating: 'acousticRating',
  ThermalTransmittance: 'thermalTransmittance',
  LoadBearing: 'loadBearing',
  Status: 'status',
};

function collectSpecProps(el: ResolvedElement): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const material = el.attributes['material'];
  const semanticsMaterial = el.semantics?.kind === 'product' ? el.semantics.material : undefined;
  if (el.props['materialName'] === undefined) {
    if (typeof material === 'string') out['materialName'] = material;
    else if (semanticsMaterial !== undefined) out['materialName'] = semanticsMaterial;
  }
  const psets = el.attributes['psets'];
  const custom: Record<string, Record<string, string | number | boolean>> = {};
  if (psets && typeof psets === 'object') {
    // Only the element's OWN common pset maps onto spec fields — a foreign
    // Common pset (e.g. Pset_DoorCommon on a Wall) must not be relabeled onto
    // this element's common pset, so it flows through as a custom pset.
    const archetype = civilProductArchetype(el) ?? el.archetype;
    const ownCommonPset =
      archetype && `Pset_${archetype[0]?.toUpperCase()}${archetype.slice(1)}Common`;
    for (const [psetName, fields] of Object.entries(psets as Record<string, unknown>)) {
      if (!fields || typeof fields !== 'object') continue;
      const record = fields as Record<string, unknown>;
      if (psetName === ownCommonPset) {
        for (const [field, specKey] of Object.entries(COMMON_PSET_FIELDS)) {
          if (record[field] !== undefined) out[specKey] = record[field];
        }
      } else {
        // Non-Common psets flow through as custom properties; the writer emits
        // them verbatim. The element's own common pset stays spec-generated,
        // so it is never duplicated here.
        const values: Record<string, string | number | boolean> = {};
        for (const [field, value] of Object.entries(record)) {
          if (
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean'
          ) {
            values[field] = value;
          }
        }
        if (Object.keys(values).length > 0) custom[psetName] = values;
      }
    }
  }
  // Declared `customProperties` merge over attribute-derived psets, sanitized to
  // primitive fields so the writer never enumerates a non-pset-shaped value —
  // and they survive when no psets attribute exists.
  const declared = el.props['customProperties'];
  if (declared && typeof declared === 'object' && !Array.isArray(declared)) {
    for (const [psetName, fields] of Object.entries(declared as Record<string, unknown>)) {
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
      const values: Record<string, string | number | boolean> = {};
      for (const [field, value] of Object.entries(fields as Record<string, unknown>)) {
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          values[field] = value;
        }
      }
      if (Object.keys(values).length > 0) custom[psetName] = values;
    }
  }
  if (Object.keys(custom).length > 0) out['customProperties'] = custom;
  return out;
}

function addFill(
  model: BimDocument,
  fill: ResolvedElement,
  input: Record<string, unknown>,
  identity: OpeningIdentityOptions
): Result<RecordRef, BimError> {
  const archetype = fill.archetype;
  if (archetype === 'door') {
    const parsed = parseDoorSpec(input);
    if (!parsed.ok) return parsed;
    return model.getElement(parsed.value.wallLocalId)?.geometry?.kind === 'AUTHORITATIVE'
      ? authoring(model).fillRetainedWall('DOOR', parsed.value, identity)
      : authoring(model).addDoorAndCutWall(parsed.value, identity);
  }
  if (archetype === 'window') {
    const parsed = parseWindowSpec(input);
    if (!parsed.ok) return parsed;
    return model.getElement(parsed.value.wallLocalId)?.geometry?.kind === 'AUTHORITATIVE'
      ? authoring(model).fillRetainedWall('WINDOW', parsed.value, identity)
      : authoring(model).addWindowAndCutWall(parsed.value, identity);
  }
  return err(
    specError(
      'FAMILIES_UNSUPPORTED_FILL',
      `familiesToBim: no fill mapping for element type '${fill.type}' at '${fill.keyPath}' (archetype: ${archetype ?? 'none'}) — a filler needs archetype: 'door' or 'window'`
    )
  );
}

interface BodyMaterializationErrors {
  readonly evalCode: string;
  readonly notSolidCode: string;
  readonly invalidCode: string;
  readonly routeName: string;
}

function materializeOwnedSolid(
  el: ResolvedElement,
  evaluator: csg.Evaluator,
  errors: BodyMaterializationErrors
): Result<ValidSolid, BimError> {
  const evaluated = evaluator.evaluate(el.geometry);
  if (!evaluated.ok) {
    return err(
      specError(
        errors.evalCode,
        `familiesToBim: '${el.keyPath}' failed to materialize for the ${errors.routeName} route: ${evaluated.error.message}`,
        evaluated.error
      )
    );
  }
  // Booleans can materialize as a compound wrapping one solid; accept that,
  // reject anything that is not exactly one solid body.
  let source = evaluated.value;
  if (!isSolid(source)) {
    const solids = getSolids(source);
    const only = solids.length === 1 ? solids[0] : undefined;
    if (only === undefined) {
      return err(
        specError(
          errors.notSolidCode,
          `familiesToBim: '${el.keyPath}' materialized to ${solids.length} solids — the ${errors.routeName} body must be exactly one`
        )
      );
    }
    source = only;
  }
  // The evaluator (or its topology cache) owns `source`; addProxy takes
  // ownership of what it is handed, so give the model an independent copy.
  const copy = clone(source);
  if (!copy.ok) {
    return err(
      specError(
        errors.evalCode,
        `familiesToBim: '${el.keyPath}' could not copy the materialized body`,
        copy.error
      )
    );
  }
  const valid = validSolid(copy.value);
  if (!valid.ok) {
    copy.value[Symbol.dispose]();
    return err(
      specError(
        errors.invalidCode,
        `familiesToBim: '${el.keyPath}' materialized to an invalid solid: ${valid.error}`
      )
    );
  }
  return ok(valid.value);
}

function addOpenings(
  model: BimDocument,
  host: ResolvedElement,
  wallId: RecordRef,
  containerId: RecordRef,
  idByKeyPath: Map<string, RecordRef>,
  links: DeferredLink[]
): Result<void, BimError> {
  const wallRecord = model.getElement(wallId);
  if (wallRecord === null || wallRecord.category !== 'WALL' || wallRecord.spec === null) {
    return err(
      specError(
        'FAMILIES_OPENING_HOST_MISSING',
        `familiesToBim: wall '${host.keyPath}' has no recipe dimensions for opening projection`
      )
    );
  }
  const wall = wallRecord.spec;
  const hostPlacement = authoredPlacement(host);
  const axisX = hostPlacement.axisX;
  const axisZ = hostPlacement.axisZ;

  for (const opening of host.children) {
    if (opening.archetype !== 'opening') continue;
    const fill = opening.children[0];
    if (fill === undefined) {
      return err(
        specError(
          'FAMILIES_OPENING_NO_FILL',
          `familiesToBim: opening '${opening.keyPath}' has no fill element`
        )
      );
    }
    const keyed = requireKeyed(opening);
    if (!keyed.ok) return keyed;
    const openingSpec = extractWallOpeningSpec({ host, opening, wall });
    if (!openingSpec.ok) return openingSpec;
    const { offsetAlongWall, offsetFromFloor } = extractWallFillerOffsets(
      fill,
      axisX,
      axisZ,
      openingSpec.value
    );

    const input = {
      materialName: SPEC_DEFAULTS.materialName,
      ...stripGeometryProps(fill.props),
      ...collectSpecProps(fill),
      wallLocalId: wallId,
      offsetAlongWall,
      offsetFromFloor,
    };
    const added = addFill(model, fill, input, {
      stableKey: fill.keyPath,
      openingStableKey: opening.keyPath,
      opening: openingSpec.value,
    });
    if (!added.ok) return added;
    const applied = applyOccurrenceIdentity(model, added.value, fill, links);
    if (!applied.ok) return applied;
    // Fillers are spatially contained like any element (openings are not:
    // they relate to the wall through IfcRelVoidsElement alone).
    const contained = model.placeIn(added.value, containerId);
    if (!contained.ok) return contained;
    idByKeyPath.set(fill.keyPath, added.value);
    const fillsRel = model
      .getAllRelationships()
      .find(
        (r): r is FillsOpeningRel => r.kind === 'FILLS_OPENING' && r.fillerLocalId === added.value
      );
    if (fillsRel !== undefined) idByKeyPath.set(opening.keyPath, fillsRel.openingLocalId);
  }
  return ok(undefined);
}

/** The first element below `el` with meaning of its own; an Opening is only the link to its fill. */
function declaredDescendant(el: ResolvedElement): ResolvedElement | undefined {
  for (const child of el.children) {
    if (child.semantics || (child.archetype && child.archetype !== 'opening')) return child;
    const nested = declaredDescendant(child);
    if (nested) return nested;
  }
  return undefined;
}

/** Reject identity attributes on an unrouted subtree (such as an anonymous fill baked into a Proxy). */
function validateUnroutedSubtreeIdentity(el: ResolvedElement): Result<void, BimError> {
  const valid = validateSpatialIdentity(el, 'unrouted element', []);
  if (!valid.ok) return valid;
  for (const child of el.children) {
    const r = validateUnroutedSubtreeIdentity(child);
    if (!r.ok) return r;
  }
  return ok(undefined);
}

/** Every element that mints an IFC identity needs an explicit key: an
 *  index-fallback path is order-dependent, which would silently break the
 *  reorder-stable GlobalId contract. */
function requireKeyed(el: ResolvedElement): Result<void, BimError> {
  if (el.keyed) return ok(undefined);
  return err(
    specError(
      'FAMILIES_UNKEYED_ELEMENT',
      `familiesToBim: '${el.keyPath}' has no explicit key — IFC identity needs order-independent key paths (add a key to the element)`
    )
  );
}

function noStoreyMessage(keyPath: string): string {
  return `familiesToBim: '${keyPath}' has no Storey ancestor. IFC elements need spatial containment, and a container family needs archetype: 'storey' to be recognised under any name`;
}

type CivilSpatialKind = 'site' | 'bridge' | 'bridge-part';
type CivilParentKind = 'project' | 'storey' | CivilSpatialKind;

const BRIDGE_ROLE: Readonly<Record<string, BridgePredefinedType>> = {
  arched: 'ARCHED',
  'cable-stayed': 'CABLE_STAYED',
  cantilever: 'CANTILEVER',
  culvert: 'CULVERT',
  framework: 'FRAMEWORK',
  girder: 'GIRDER',
  suspension: 'SUSPENSION',
  truss: 'TRUSS',
};

const BRIDGE_PART_ROLE: Readonly<Record<string, BridgePartPredefinedType>> = {
  abutment: 'ABUTMENT',
  deck: 'DECK',
  'deck-segment': 'DECK_SEGMENT',
  foundation: 'FOUNDATION',
  pier: 'PIER',
  'pier-segment': 'PIER_SEGMENT',
  pylon: 'PYLON',
  substructure: 'SUBSTRUCTURE',
  superstructure: 'SUPERSTRUCTURE',
  'surface-structure': 'SURFACESTRUCTURE',
};

const CIVIL_COMPOSITION: Readonly<Record<string, IfcElementCompositionType>> = {
  collection: 'COMPLEX',
  element: 'ELEMENT',
  partial: 'PARTIAL',
};

const CIVIL_USAGE: Readonly<Record<string, FacilityUsageType>> = {
  lateral: 'LATERAL',
  longitudinal: 'LONGITUDINAL',
  regional: 'REGION',
  vertical: 'VERTICAL',
};

const EARTHWORKS_FILL_ROLE: Readonly<Record<string, EarthworksFillPredefinedType>> = {
  backfill: 'BACKFILL',
  counterweight: 'COUNTERWEIGHT',
  embankment: 'EMBANKMENT',
  'slope-fill': 'SLOPEFILL',
  subgrade: 'SUBGRADE',
  'subgrade-bed': 'SUBGRADEBED',
  'transition-section': 'TRANSITIONSECTION',
};

function unsupportedCivilRole(
  el: ResolvedElement,
  entity: 'Site' | 'Bridge' | 'Bridge Part' | 'Earthworks Fill'
): Result<never, BimError> {
  return err(
    specError(
      'FAMILIES_UNSUPPORTED_CIVIL_SEMANTICS',
      `familiesToBim: unsupported ${entity} role '${el.semantics?.role ?? ''}' at '${el.keyPath}'`
    )
  );
}

function civilSpatialKind(el: ResolvedElement): CivilSpatialKind | undefined {
  const semantics = el.semantics;
  if (semantics?.kind === 'site' && semantics.category === 'site') return 'site';
  if (semantics?.kind === 'facility' && semantics.category === 'bridge') return 'bridge';
  if (semantics?.kind === 'spatial-part' && semantics.category === 'bridge-part') {
    return 'bridge-part';
  }
  return undefined;
}

function isCivilSpatialIntent(el: ResolvedElement): boolean {
  return (
    el.semantics?.kind === 'site' ||
    el.semantics?.kind === 'facility' ||
    el.semantics?.kind === 'spatial-part'
  );
}

function isEarthworksFillOccurrence(el: ResolvedElement): boolean {
  return el.semantics?.kind === 'product' && el.semantics.category === 'earthworks-fill';
}

function validateSpatialIdentity(
  el: ResolvedElement,
  kindLabel: string,
  supported: readonly ('classification' | 'description')[]
): Result<ResolvedElementIdentity, BimError> {
  const parsed = parseElementIdentity(el);
  if (!parsed.ok) return parsed;
  const id = parsed.value;
  const unsupported: string[] = [];
  if (id.definition !== undefined) unsupported.push('definition');
  if (id.definitionKey !== undefined) unsupported.push('definitionKey');
  if (id.appearance !== undefined) unsupported.push('appearance');
  if (id.classification !== undefined && !supported.includes('classification'))
    unsupported.push('classification');
  if (id.tag !== undefined) unsupported.push('tag');
  if (id.objectType !== undefined) unsupported.push('objectType');
  if (id.description !== undefined && !supported.includes('description'))
    unsupported.push('description');
  if (unsupported.length > 0) {
    return err({
      ...specError(
        'FAMILIES_UNSUPPORTED_SPATIAL_IDENTITY',
        `familiesToBim: ${kindLabel} '${el.keyPath}' does not support ${unsupported.join(', ')}`
      ),
      metadata: { keyPath: el.keyPath },
    });
  }
  return parsed;
}

function classifySpatial(
  model: BimDocument,
  ref: RecordRef,
  el: ResolvedElement,
  identity: ResolvedElementIdentity
): Result<void, BimError> {
  return applyClassifications(
    model,
    ref,
    el.keyPath,
    identity.classification === undefined ? [] : [identity.classification]
  );
}

function semanticName(el: ResolvedElement): string {
  return authoredOccurrenceName(el) ?? el.keyPath;
}

type Translation = readonly [number, number, number];

const ZERO_TRANSLATION: Translation = [0, 0, 0];

function addTranslation(a: Translation, b: Translation): Translation {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function subtractTranslation(a: Translation, b: Translation): Translation {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function hasTranslation(value: Translation): boolean {
  return value[0] !== 0 || value[1] !== 0 || value[2] !== 0;
}

const DEFAULT_AXIS_X: Translation = [1, 0, 0];
const DEFAULT_AXIS_Z: Translation = [0, 0, 1];

function axisEquals(value: unknown, axis: Translation): boolean {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((component, i) => typeof component === 'number' && component === axis[i])
  );
}

/** True when a civil node authors non-default `axisX`/`axisZ` props: like a
 *  tRotate, this puts the node (and its subtree) on the rigid-frame placement
 *  path so descendants relativize against the rotated parent frame. */
function hasRotatedAxes(el: ResolvedElement): boolean {
  const axisX = el.props['axisX'];
  const axisZ = el.props['axisZ'];
  return (
    (axisX !== undefined && !axisEquals(axisX, DEFAULT_AXIS_X)) ||
    (axisZ !== undefined && !axisEquals(axisZ, DEFAULT_AXIS_Z))
  );
}

function authoredPlacement(el: ResolvedElement) {
  return decomposeFrame(
    requireFrame(
      frameFromPlacement({
        origin: el.props['origin'] === undefined ? ZERO_TRANSLATION : el.props['origin'],
        axisX: el.props['axisX'] === undefined ? DEFAULT_AXIS_X : el.props['axisX'],
        axisZ: el.props['axisZ'] === undefined ? DEFAULT_AXIS_Z : el.props['axisZ'],
      })
    )
  );
}
function authoredSpecOrigin(el: ResolvedElement): Translation {
  return authoredPlacement(el).origin;
}

function localizeOwnedSolid(
  el: ResolvedElement,
  body: ValidSolid,
  projectedSpatialTranslation: Translation,
  errorCode: string,
  frameName: string
): Result<ValidSolid, BimError> {
  if (!hasTranslation(projectedSpatialTranslation)) return ok(body);
  try {
    const localized = translate(body, [
      -projectedSpatialTranslation[0],
      -projectedSpatialTranslation[1],
      -projectedSpatialTranslation[2],
    ]);
    body[Symbol.dispose]();
    return ok(localized);
  } catch (cause) {
    body[Symbol.dispose]();
    return err(
      specError(
        errorCode,
        `familiesToBim: '${el.keyPath}' could not move its body into the ${frameName} frame`,
        cause
      )
    );
  }
}

function authoredTranslation(el: ResolvedElement): Translation {
  const total: [number, number, number] = [0, 0, 0];
  for (const op of el.localTransforms) {
    if (op.op !== 'translate') continue;
    total[0] += op.v[0];
    total[1] += op.v[1];
    total[2] += op.v[2];
  }
  return total;
}

function authoredAxisX(el: ResolvedElement): Vec3 {
  return authoredPlacement(el).axisX;
}
function authoredAxisZ(el: ResolvedElement): Vec3 {
  return authoredPlacement(el).axisZ;
}

/** The placement shift that centres a synthesized beam/column cross-section on
 *  its axis, in the element's own (body) frame. Zero for every other route. */
function specLocalShift(el: ResolvedElement): Vec3 {
  return synthesizedProfile(el)?.shift ?? [0, 0, 0];
}

/** World frame of an element's own body: the walk's cumulative frame (all
 *  authored transforms, ancestors + own) composed with the body's authored axes
 *  (`axisX`/`axisZ` props) and its local origin (`origin` prop + literal Body
 *  Datum + centring shift). Under no rotation this reduces to `composedOrigin`
 *  + shift. */
function elementBodyFrame(el: ResolvedElement, cumulativeFrame: RigidFrame): RigidFrame {
  const axes = requireFrame(
    frameFromPlacement({
      origin: authoredSpecOrigin(el),
      axisX: authoredAxisX(el),
      axisZ: authoredAxisZ(el),
    })
  );
  return requireFrame(
    frameMul(
      requireFrame(frameMul(cumulativeFrame, axes)),
      requireFrame(translationFrame(specLocalShift(el)))
    )
  );
}

/** World frame of a civil spatial node: cumulative transforms composed with any
 *  authored `origin`/`axisX`/`axisZ` props (identity when default). */
function civilNodeFrame(el: ResolvedElement, cumulativeFrame: RigidFrame): RigidFrame {
  return requireFrame(
    frameMul(
      cumulativeFrame,
      requireFrame(
        frameFromPlacement({
          origin: authoredSpecOrigin(el),
          axisX: authoredAxisX(el),
          axisZ: authoredAxisZ(el),
        })
      )
    )
  );
}

/** Places a routed element's spec input through the composed placement frame:
 *  the flat spec input keeps its dimensions/profile/psets, but `origin`/`axisX`/
 *  `axisZ` are recomputed from the element's world frame relative to its spatial
 *  container. Stair/ramp flights, which carry their own per-flight frame, are
 *  each re-placed the same way. */
function rotatedRoutedInput(
  flatInput: Record<string, unknown>,
  el: ResolvedElement,
  cumulativeFrame: RigidFrame,
  spatialFrame: RigidFrame
): Record<string, unknown> {
  const toSpatial = requireFrame(frameInverse(spatialFrame));
  if (Array.isArray(flatInput['flights'])) {
    // The spec has no top-level placement, so each flight's authored frame
    // composes under the element's full body frame — cumulative transforms plus
    // the element's own `origin`/`axisX`/`axisZ` props, matching what
    // flightsSpecInput folds into flight origins on the unrotated path.
    const elementFrame = elementBodyFrame(el, cumulativeFrame);
    const flights: readonly unknown[] = flatInput['flights'];
    return {
      ...flatInput,
      origin: [0, 0, 0],
      axisX: [1, 0, 0],
      axisZ: [0, 0, 1],
      flights: flights.map((flight): unknown => {
        if (typeof flight !== 'object' || flight === null) return flight;
        const f = flight as Record<string, unknown>;
        const world = requireFrame(
          frameMul(
            elementFrame,
            requireFrame(
              frameFromPlacement({
                origin: (f['origin'] as Vec3 | undefined) ?? [0, 0, 0],
                axisX: (f['axisX'] as Vec3 | undefined) ?? DEFAULT_AXIS_X,
                axisZ: (f['axisZ'] as Vec3 | undefined) ?? DEFAULT_AXIS_Z,
              })
            )
          )
        );
        const placed = decomposeFrame(requireFrame(frameMul(toSpatial, world)));
        return { ...f, origin: placed.origin, axisX: placed.axisX, axisZ: placed.axisZ };
      }),
    };
  }
  const placed = decomposeFrame(
    requireFrame(frameMul(toSpatial, elementBodyFrame(el, cumulativeFrame)))
  );
  return { ...flatInput, origin: placed.origin, axisX: placed.axisX, axisZ: placed.axisZ };
}

/** Moves an owned world-baked body into its spatial container's local frame.
 *  A pure translation keeps the fast `translate` path (identical to the prior
 *  behaviour); a rotated container applies the inverse frame via `applyMatrix`. */
function localizeBodyToFrame(
  el: ResolvedElement,
  body: ValidSolid,
  spatialFrame: RigidFrame,
  errorCode: string,
  frameName: string
): Result<ValidSolid, BimError> {
  if (isPureTranslation(spatialFrame)) {
    return localizeOwnedSolid(el, body, frameOrigin(spatialFrame), errorCode, frameName);
  }
  try {
    const inverse = requireFrame(frameInverse(spatialFrame));
    const localized = applyMatrix(body, frameToMatrix(inverse));
    if (!localized.ok) {
      body[Symbol.dispose]();
      return err(
        specError(
          errorCode,
          `familiesToBim: '${el.keyPath}' could not move its body into the ${frameName} frame`,
          localized.error
        )
      );
    }
    body[Symbol.dispose]();
    return ok(localized.value);
  } catch (cause) {
    body[Symbol.dispose]();
    return err(
      specError(
        errorCode,
        `familiesToBim: '${el.keyPath}' could not move its body into the ${frameName} frame`,
        cause
      )
    );
  }
}

function civilSpatialInput(
  el: ResolvedElement,
  localTranslation: Translation
): Record<string, unknown> {
  const semantics = el.semantics;
  const composition =
    semantics !== undefined && 'composition' in semantics
      ? CIVIL_COMPOSITION[semantics.composition]
      : undefined;
  const explicitOrigin = (el.props['origin'] as Translation | undefined) ?? ZERO_TRANSLATION;
  const origin = addTranslation(explicitOrigin, localTranslation);
  return {
    name: semanticName(el),
    ...(el.props['origin'] !== undefined || hasTranslation(localTranslation) ? { origin } : {}),
    ...(el.props['axisX'] !== undefined ? { axisX: el.props['axisX'] } : {}),
    ...(el.props['axisZ'] !== undefined ? { axisZ: el.props['axisZ'] } : {}),
    ...(composition !== undefined ? { compositionType: composition } : {}),
  };
}

/** Preserve the already resolved origin while using the same canonical axes as geometry. */
function canonicalPlacementInput(input: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(input['flights'])) {
    const flights: readonly unknown[] = input['flights'];
    return {
      ...input,
      flights: flights.map((flight) => {
        if (typeof flight !== 'object' || flight === null)
          throw new FrameProjectionError(
            specError('INVALID_RIGID_FRAME', 'Expected a flight placement')
          );
        return { ...flight, ...decomposeFrame(requireFrame(frameFromPlacement(flight))) };
      }),
    };
  }
  return { ...input, ...decomposeFrame(requireFrame(frameFromPlacement(input))) };
}

/** Relativizes a civil node's world frame against its parent civil frame into
 *  the origin/axisX/axisZ the spatial specs consume. */
function civilSpatialFrameInput(
  el: ResolvedElement,
  nodeFrame: RigidFrame,
  parentFrame: RigidFrame
): Record<string, unknown> {
  const semantics = el.semantics;
  const composition =
    semantics !== undefined && 'composition' in semantics
      ? CIVIL_COMPOSITION[semantics.composition]
      : undefined;
  const local = decomposeFrame(
    requireFrame(frameMul(requireFrame(frameInverse(parentFrame)), nodeFrame))
  );
  return {
    name: semanticName(el),
    origin: local.origin,
    axisX: local.axisX,
    axisZ: local.axisZ,
    ...(composition !== undefined ? { compositionType: composition } : {}),
  };
}

function civilParentAccepts(kind: CivilSpatialKind, parent: CivilParentKind): boolean {
  if (kind === 'site') return parent === 'project';
  if (kind === 'bridge') return parent === 'site';
  return parent === 'bridge' || parent === 'bridge-part';
}

function addCivilSpatialOccurrence(
  model: BimDocument,
  el: ResolvedElement,
  kind: CivilSpatialKind,
  input: Record<string, unknown>
): Result<RecordRef, BimError> {
  if (kind === 'site') {
    if (el.semantics?.role !== 'transport-site') return unsupportedCivilRole(el, 'Site');
    const parsed = parseSiteSpec(input);
    return parsed.ok ? authoring(model).addSite(parsed.value, { stableKey: el.keyPath }) : parsed;
  }
  if (kind === 'bridge') {
    const predefinedType = lookup(BRIDGE_ROLE, el.semantics?.role ?? '');
    if (predefinedType === undefined) return unsupportedCivilRole(el, 'Bridge');
    const parsed = parseBridgeSpec({ ...input, predefinedType });
    return parsed.ok ? authoring(model).addBridge(parsed.value, { stableKey: el.keyPath }) : parsed;
  }
  const subdivision = el.semantics?.kind === 'spatial-part' ? el.semantics.subdivision : undefined;
  const predefinedType = lookup(BRIDGE_PART_ROLE, el.semantics?.role ?? '');
  if (predefinedType === undefined) return unsupportedCivilRole(el, 'Bridge Part');
  const parsed = parseBridgePartSpec({
    ...input,
    predefinedType,
    usageType: subdivision !== undefined ? CIVIL_USAGE[subdivision] : 'NOTDEFINED',
  });
  return parsed.ok
    ? authoring(model).addBridgePart(parsed.value, { stableKey: el.keyPath })
    : parsed;
}

function relativeSpecInput(
  input: Record<string, unknown>,
  projectedSpatialTranslation: Translation
): Record<string, unknown> {
  const relativeOrigin = (origin: unknown): unknown =>
    Array.isArray(origin) &&
    origin.length === 3 &&
    origin.every((value) => typeof value === 'number')
      ? subtractTranslation(origin as [number, number, number], projectedSpatialTranslation)
      : origin;
  if (Array.isArray(input['flights'])) {
    const flights: readonly unknown[] = input['flights'];
    return {
      ...input,
      flights: flights.map((flight): unknown => {
        if (typeof flight !== 'object' || flight === null) return flight;
        const flightInput = flight as Record<string, unknown>;
        return {
          ...flightInput,
          origin: relativeOrigin(flightInput['origin']),
        };
      }),
    };
  }
  return { ...input, origin: relativeOrigin(input['origin']) };
}

function addEarthworksFillElement(
  model: BimDocument,
  el: ResolvedElement,
  evaluator: csg.Evaluator,
  spatialFrame: RigidFrame
): Result<RecordRef, BimError> {
  if (el.semantics?.kind !== 'product') {
    return err(
      specError(
        'FAMILIES_UNSUPPORTED_CIVIL_SEMANTICS',
        `familiesToBim: '${el.keyPath}' is not authored as a civil Product`
      )
    );
  }
  const predefinedType = lookup(EARTHWORKS_FILL_ROLE, el.semantics.role);
  if (predefinedType === undefined) return unsupportedCivilRole(el, 'Earthworks Fill');
  const inverseCheck = frameInverse(spatialFrame);
  if (!inverseCheck.ok) return inverseCheck;
  const body = materializeOwnedSolid(el, evaluator, {
    evalCode: 'FAMILIES_EARTHWORKS_EVAL_FAILED',
    notSolidCode: 'FAMILIES_EARTHWORKS_NOT_SOLID',
    invalidCode: 'FAMILIES_EARTHWORKS_INVALID',
    routeName: 'Earthworks Fill',
  });
  if (!body.ok) return body;

  const localized = localizeBodyToFrame(
    el,
    body.value,
    spatialFrame,
    'FAMILIES_EARTHWORKS_LOCALIZE_FAILED',
    'Bridge Part'
  );
  if (!localized.ok) return localized;

  const specProps = collectSpecProps(el);
  const authoredMaterial = el.props['materialName'];
  const added = authoring(model).addEarthworksFill(
    {
      name: semanticName(el),
      solid: localized.value,
      materialName:
        typeof authoredMaterial === 'string'
          ? authoredMaterial
          : ((specProps['materialName'] as string | undefined) ?? el.semantics.material),
      predefinedType,
      customProperties: specProps['customProperties'] as EarthworksFillSpec['customProperties'],
    },
    { stableKey: el.keyPath }
  );
  if (!added.ok) localized.value[Symbol.dispose]();
  return added;
}

function addCivilBody(
  model: BimDocument,
  el: ResolvedElement,
  data: Record<string, unknown>,
  category: 'WALL' | 'RAILING',
  evaluator: csg.Evaluator,
  productWorldFrame: RigidFrame
): Result<RecordRef, BimError> {
  const prepared = prepareFamilyBody({ element: el, category, evaluator, productWorldFrame });
  if (!prepared.ok) return prepared;
  const options = { stableKey: el.keyPath, body: prepared.value };
  const api = authoring(model);
  function adopt() {
    if (category === 'WALL') {
      const parsed = parseWallSpec(data);
      return parsed.ok ? api.addWall(parsed.value, options) : parsed;
    }
    const parsed = parseRailingSpec(data);
    return parsed.ok ? api.addRailing(parsed.value, options) : parsed;
  }
  const added = adopt();
  if (added.ok) return added;
  const cleanup = disposeBody(prepared.value);
  return err({
    ...added.error,
    metadata: {
      ...added.error.metadata,
      keyPath: el.keyPath,
      category,
      cleanup: cleanupReport([
        ...reportedGeometryCleanup(added.error, 'addCivilBody'),
        ...(cleanup.kind === 'FAILED' ? cleanup.diagnostics : []),
      ]),
    },
  });
}

interface ProjectionWalkState {
  readonly spatialStructureId: RecordRef | null;
  readonly civilParent: CivilParentKind;
  readonly rotated: boolean;
  readonly cumulativeTranslation: Translation;
  readonly projectedSpatialTranslation: Translation;
  /** World frame of the current element's parent: every authored transform
   *  (ancestors, composed) as a rigid motion. Drives the rotation-aware
   *  placement path; its translation column equals `cumulativeTranslation`. */
  readonly cumulativeFrame: RigidFrame;
  /** World frame of the nearest enclosing spatial container (Storey / Site /
   *  Bridge / Bridge Part). A routed element's IfcLocalPlacement is its world
   *  frame relative to this. Pure translation on the building path. */
  readonly spatialFrame: RigidFrame;
}

/**
 * Project a resolved families tree into an eager BimDocument. The caller owns
 * the returned model (`using`); families stays domain-neutral — this adapter
 * is where families types meet the IFC vocabulary.
 */
export function familiesToBim(
  root: ResolvedElement,
  options: FamiliesToBimOptions
): Result<FamiliesBimResult, BimError> {
  const model = new BimDocument();
  let projected: Result<FamiliesBimResult, BimError>;
  try {
    preflightFamilyFrames(root, IDENTITY_FRAME, IDENTITY_FRAME);
    projected = projectFamiliesToBim(root, options, model);
  } catch (cause) {
    projected = err(
      cause instanceof FrameProjectionError
        ? cause.error
        : specError(
            'FAMILIES_PROJECTION_FAILED',
            `familiesToBim: unexpected projection failure at '${root.keyPath}'`,
            cause
          )
    );
  }
  if (projected.ok) return projected;
  try {
    model[Symbol.dispose]();
  } catch {
    // The model records each failed attempt before throwing and never retries it.
    // Preserve the projection error; attach cleanup diagnostics below.
  }
  const cleanup = reportedGeometryCleanup(
    {
      ...projected.error,
      cause: projected.error,
      metadata: { cleanup: cleanupReport(model.getGeometryCleanupDiagnostics()) },
    },
    'familiesToBim'
  );
  return err({
    ...projected.error,
    metadata: { ...projected.error.metadata, cleanup: cleanupReport(cleanup) },
  });
}

/** Validate the existing Families placement tree before any eager recipe or evaluator work. */
function preflightFamilyFrames(el: ResolvedElement, parent: RigidFrame, spatial: RigidFrame): void {
  authoredPlacement(el);
  const cumulative = requireFrame(frameMul(parent, requireFrame(frameFromOps(el.localTransforms))));
  const node = civilSpatialKind(el) === undefined ? cumulative : civilNodeFrame(el, cumulative);
  const nextSpatial = civilSpatialKind(el) === undefined ? spatial : node;
  requireFrame(frameInverse(node));
  const archetype = el.semantics?.kind === 'product' ? civilProductArchetype(el) : el.archetype;
  const route = specRoute(archetype);
  if (route !== undefined) {
    const body = elementBodyFrame(el, cumulative);
    requireFrame(frameInverse(body));
    const relative = requireFrame(frameMul(requireFrame(frameInverse(spatial)), body));
    const flights = el.props['flights'];
    if (Array.isArray(flights))
      for (const flight of flights) {
        const local = requireFrame(frameFromPlacement(flight));
        requireFrame(frameMul(relative, local));
      }
  }
  for (const child of el.children) preflightFamilyFrames(child, node, nextSpatial);
}

function projectFamiliesToBim(
  root: ResolvedElement,
  options: FamiliesToBimOptions,
  model: BimDocument
): Result<FamiliesBimResult, BimError> {
  const keyedRoot = root.keyed;

  // A root that is itself the civil Site would otherwise collide with the
  // Project's stableKey.
  const initResult = model.init(
    options.project,
    keyedRoot
      ? {
          stableKey:
            root.semantics !== undefined || root.archetype !== undefined
              ? `${root.keyPath}#project`
              : root.keyPath,
        }
      : undefined
  );
  if (!initResult.ok) return initResult;
  const projectId = initResult.value;
  let buildingId: RecordRef | null = null;
  function ensureBuilding(): Result<RecordRef, BimError> {
    if (buildingId !== null) return ok(buildingId);
    const siteResult = authoring(model).addSite({ name: options.siteName ?? 'Site' });
    if (!siteResult.ok) return siteResult;
    const buildingResult = authoring(model).addBuilding(
      { name: options.buildingName ?? 'Building' },
      { placementParent: siteResult.value }
    );
    if (!buildingResult.ok) return buildingResult;
    buildingId = buildingResult.value;
    const siteEdge = model.aggregate(projectId, siteResult.value);
    if (!siteEdge.ok) return siteEdge;
    const buildingEdge = model.aggregate(siteResult.value, buildingId);
    if (!buildingEdge.ok) return buildingEdge;
    return ok(buildingId);
  }

  const idByKeyPath = new Map<string, RecordRef>(keyedRoot ? [[root.keyPath, projectId]] : []);
  const links: DeferredLink[] = [];
  const walk = (el: ResolvedElement, state: ProjectionWalkState): Result<void, BimError> => {
    // A rotate op anywhere on the ancestor chain taints every routed
    // descendant: inherited transforms carry it into their geometry.
    authoredPlacement(el); // Reject supplied invalid axes/origins before any recipe allocation.
    const rotatedHere = state.rotated || hasRotateOp(el);
    const cumulativeTranslationHere = addTranslation(
      state.cumulativeTranslation,
      authoredTranslation(el)
    );
    const cumulativeFrameHere = requireFrame(
      frameMul(state.cumulativeFrame, requireFrame(frameFromOps(el.localTransforms)))
    );
    let nextRotated = rotatedHere;
    let nextSpatialStructureId = state.spatialStructureId;
    let nextCivilParent = state.civilParent;
    let nextProjectedSpatialTranslation = state.projectedSpatialTranslation;
    let nextCumulativeFrame = cumulativeFrameHere;
    let nextSpatialFrame = state.spatialFrame;
    const archetype = el.archetype;
    // An explicitly authored civil Product is routed by its semantic category.
    // Do not let a coincidental legacy archetype silently change its IFC class.
    const effectiveArchetype =
      el.semantics?.kind === 'product' ? civilProductArchetype(el) : archetype;
    const route = specRoute(effectiveArchetype);
    const civilKind = civilSpatialKind(el);
    const civilBody = civilBodyCategory(el, effectiveArchetype);
    const directDefaultObjectType =
      el.semantics?.kind === 'product' &&
      effectiveArchetype &&
      !civilBody &&
      el.semantics.authority !== 'recipe'
        ? el.semantics.role
        : undefined;
    const direct: OccurrenceIntent | undefined =
      el.semantics?.kind === 'occurrence'
        ? el.semantics
        : directDefaultObjectType !== undefined && effectiveArchetype
          ? {
              kind: 'occurrence',
              category: effectiveArchetype.toUpperCase(),
              role: String(civilProductSpecInput(el)['predefinedType']),
            }
          : undefined;
    if (civilKind !== undefined) {
      if (!civilParentAccepts(civilKind, state.civilParent) || state.spatialStructureId === null) {
        return err(
          specError(
            'FAMILIES_INVALID_CIVIL_HIERARCHY',
            `familiesToBim: civil '${civilKind}' at '${el.keyPath}' cannot occur under '${state.civilParent}'`
          )
        );
      }
      const keyed = requireKeyed(el);
      if (!keyed.ok) return keyed;
      const spatialIdentity = validateSpatialIdentity(el, `spatial ${civilKind}`, [
        'classification',
        'description',
      ]);
      if (!spatialIdentity.ok) return spatialIdentity;
      if (el.geometry.kind !== 'Empty') {
        return err(
          specError(
            'FAMILIES_UNSUPPORTED_CIVIL_SEMANTICS',
            `familiesToBim: civil spatial element '${el.keyPath}' carries its own geometry — Site/Bridge/Bridge Part export no body, so author it as a child Product (e.g. Earthworks Fill)`
          )
        );
      }
      const nodeFrame = civilNodeFrame(el, cumulativeFrameHere);
      // A rotated frame (from a tRotate ancestor/self or authored axisX/axisZ)
      // relativizes this node against its parent civil frame; a pure translation
      // keeps the exact-subtraction path. Either way descendants inherit the full
      // frame, so a rotated Site/Bridge/Bridge Part orients its children.
      const rotatedFrame = rotatedHere || hasRotatedAxes(el);
      const input = rotatedFrame
        ? civilSpatialFrameInput(el, nodeFrame, state.spatialFrame)
        : civilSpatialInput(
            el,
            subtractTranslation(cumulativeTranslationHere, state.projectedSpatialTranslation)
          );
      const added = addCivilSpatialOccurrence(model, el, civilKind, {
        ...input,
        ...(spatialIdentity.value.description !== undefined
          ? { description: spatialIdentity.value.description }
          : {}),
        ...decomposeFrame(requireFrame(frameFromPlacement({ ...authoredPlacement(el), ...input }))),
      });
      if (!added.ok) return added;
      const classified = classifySpatial(model, added.value, el, spatialIdentity.value);
      if (!classified.ok) return classified;
      const edge = model.aggregate(state.spatialStructureId, added.value);
      if (!edge.ok) return edge;
      if (state.spatialStructureId !== projectId) {
        const placed = model.reparent(added.value, state.spatialStructureId, 'KEEP_LOCAL');
        if (!placed.ok) return placed;
      }
      idByKeyPath.set(el.keyPath, added.value);
      nextSpatialStructureId = added.value;
      nextCivilParent = civilKind;
      nextRotated = rotatedFrame;
      // Descendants inherit the node's full frame (transforms + authored axes +
      // origin prop), so their own transforms compose in the node's coordinate
      // system and relativize against it.
      nextCumulativeFrame = nodeFrame;
      nextSpatialFrame = nodeFrame;
      // The frame's IfcLocalPlacement origin includes the spec `origin` prop on
      // top of the walk's translates, so translation-path descendants relativize
      // by both.
      nextProjectedSpatialTranslation = addTranslation(
        cumulativeTranslationHere,
        authoredSpecOrigin(el)
      );
    } else if (direct) {
      const intent = direct;
      const keyed = requireKeyed(el);
      if (!keyed.ok) return keyed;
      const spatial = state.spatialStructureId === projectId ? null : state.spatialStructureId;
      // buildingSMART SPS007: an aggregated part is contained through its whole and must not
      // have its own container, but a nested part needs one.
      const aggregatedPart = intent.decomposition?.kind === 'aggregate';
      if (aggregatedPart && typeof intent.container === 'string')
        return err({
          ...specError(
            'FAMILIES_AGGREGATED_PART_CONTAINED',
            `familiesToBim: '${el.keyPath}' is an aggregated part, so it takes its containment from its whole. Remove container, or use a nest decomposition`
          ),
          metadata: { keyPath: el.keyPath },
        });
      if (spatial === null && intent.container === undefined && !aggregatedPart)
        return err({
          ...specError(
            'FAMILIES_NO_STOREY',
            `${noStoreyMessage(el.keyPath)}. To contain it elsewhere, set container to a spatial structure's key path`
          ),
          metadata: { keyPath: el.keyPath },
        });
      let world = cumulativeFrameHere;
      if (spatial) {
        // A Storey elevation belongs to the document placement, outside the Family transforms.
        const parent = model.frame(spatial, 'WORLD');
        if (!parent.ok) return parent;
        const local = requireFrame(frameMul(requireFrame(frameInverse(state.spatialFrame)), world));
        world = requireFrame(frameMul(parent.value.frame, local));
      }
      const projected = projectOccurrence(model, el, intent, world, options.bodyEvaluator, {
        defaultObjectType: directDefaultObjectType,
      });
      if (!projected.ok)
        return err({
          ...projected.error,
          metadata: { ...projected.error.metadata, keyPath: el.keyPath },
        });
      const { ref, definitionKey } = projected.value;
      idByKeyPath.set(el.keyPath, ref);
      links.push({
        keyPath: el.keyPath,
        apply: () => {
          if (definitionKey !== undefined) {
            const assigned = model.assignType(ref, definitionKey);
            if (!assigned.ok) return assigned;
          }
          const parent =
            intent.placementParent === undefined
              ? spatial
              : idByKeyPath.get(intent.placementParent);
          const container =
            typeof intent.container === 'string'
              ? idByKeyPath.get(intent.container)
              : aggregatedPart
                ? null
                : spatial;
          const assembly = intent.decomposition && idByKeyPath.get(intent.decomposition.parent);
          if (
            parent === undefined ||
            container === undefined ||
            (intent.decomposition && !assembly)
          )
            return err(
              specError('FAMILIES_MISSING_TARGET', 'Unknown relationship target at ' + el.keyPath)
            );
          if (parent) {
            const placed = model.reparent(ref, parent, 'KEEP_WORLD');
            if (!placed.ok) return placed;
          }
          if (assembly && intent.decomposition) {
            const relation =
              intent.decomposition.kind === 'nest'
                ? model.nest(assembly, ref)
                : model.aggregate(assembly, ref);
            if (!relation.ok) return relation;
          }
          if (container) return model.assignContainer(ref, container);
          return ok(undefined);
        },
      });
    } else if (isCivilSpatialIntent(el)) {
      return err(
        specError(
          'FAMILIES_UNSUPPORTED_CIVIL_SEMANTICS',
          `familiesToBim: unsupported civil '${el.semantics?.kind ?? 'unknown'}' category '${el.semantics?.category ?? ''}' at '${el.keyPath}'`
        )
      );
    } else if (archetype === 'storey') {
      if (state.civilParent !== 'project')
        return err(
          specError('FAMILIES_INVALID_CIVIL_HIERARCHY', 'Storey under ' + state.civilParent)
        );
      const building = ensureBuilding();
      if (!building.ok) return building;
      const keyed = requireKeyed(el);
      if (!keyed.ok) return keyed;
      const storeyIdentity = validateSpatialIdentity(el, 'spatial storey', ['classification']);
      if (!storeyIdentity.ok) return storeyIdentity;
      const elevation = (el.props['elevation'] as number | undefined) ?? 0;
      const storeyPose = requireFrame(
        frameMul(cumulativeFrameHere, requireFrame(translationFrame([0, 0, elevation])))
      );
      const { origin, axisX, axisZ } = decomposeFrame(storeyPose);
      const storeyResult = authoring(model).addStorey(
        {
          name: semanticName(el),
          elevation,
          origin: [...origin],
          axisX: [...axisX],
          axisZ: [...axisZ],
        },
        { stableKey: el.keyPath, placementParent: building.value }
      );
      if (!storeyResult.ok) return storeyResult;
      const classified = classifySpatial(model, storeyResult.value, el, storeyIdentity.value);
      if (!classified.ok) return classified;
      const edge = model.aggregate(building.value, storeyResult.value);
      if (!edge.ok) return edge;
      nextCivilParent = 'storey';
      nextSpatialFrame = cumulativeFrameHere;
      nextProjectedSpatialTranslation = cumulativeTranslationHere;
      idByKeyPath.set(el.keyPath, storeyResult.value);
      nextSpatialStructureId = storeyResult.value;
    } else if (isEarthworksFillOccurrence(el)) {
      if (
        nextSpatialStructureId === null ||
        nextSpatialStructureId === projectId ||
        state.civilParent !== 'bridge-part'
      ) {
        return err(
          specError(
            'FAMILIES_INVALID_CIVIL_HIERARCHY',
            `familiesToBim: Earthworks Fill '${el.keyPath}' needs a Bridge Part ancestor`
          )
        );
      }
      const bodyEvaluator = options.bodyEvaluator;
      if (bodyEvaluator === undefined) {
        return err(
          specError(
            'FAMILIES_EARTHWORKS_EVALUATOR_REQUIRED',
            `familiesToBim: Earthworks Fill '${el.keyPath}' needs bodyEvaluator to materialize its exact Body`
          )
        );
      }
      const keyed = requireKeyed(el);
      if (!keyed.ok) return keyed;
      const earthworksIdentity = parseElementIdentity(el);
      if (!earthworksIdentity.ok) return earthworksIdentity;
      const earthworksValid = validateIdentityForCategory(
        el.keyPath,
        'EARTHWORKS_FILL',
        earthworksIdentity.value
      );
      if (!earthworksValid.ok) return earthworksValid;
      const added = addEarthworksFillElement(model, el, bodyEvaluator, state.spatialFrame);
      if (!added.ok) return added;
      const applied = applyOccurrenceIdentity(
        model,
        added.value,
        el,
        links,
        earthworksIdentity.value
      );
      if (!applied.ok) return applied;
      const contained = model.placeIn(added.value, nextSpatialStructureId);
      if (!contained.ok) return contained;
      const placed = model.reparent(added.value, nextSpatialStructureId, 'KEEP_LOCAL');
      if (!placed.ok) return placed;
      idByKeyPath.set(el.keyPath, added.value);
    } else if (route !== undefined) {
      const keyed = requireKeyed(el);
      if (!keyed.ok) return keyed;
      const bodyCategory = civilBodyCategory(el, effectiveArchetype);
      const bodyEvaluator = bodyCategory === null ? undefined : options.bodyEvaluator;
      if (bodyCategory !== null && bodyEvaluator === undefined) {
        return err({
          ...specError(
            'FAMILIES_PRODUCT_BODY_EVALUATOR_REQUIRED',
            `familiesToBim: civil Product '${el.keyPath}' mapped to ${bodyCategory} needs bodyEvaluator to verify its authoritative Body`
          ),
          metadata: { keyPath: el.keyPath, category: bodyCategory },
        });
      }
      // The spec path rebuilds the body parametrically: an anonymous
      // (non-fill) void cuts only the IR/viewport geometry, so exporting it
      // silently would diverge the IFC body from what the user sees.
      const voids = el.props['voids'];
      if (!bodyCategory && Array.isArray(voids)) {
        const openings = el.children.filter((c) => c.archetype === 'opening').length;
        if (voids.length > openings) {
          return err(
            specError(
              'FAMILIES_ANONYMOUS_VOID',
              `familiesToBim: '${el.keyPath}' has ${voids.length - openings} anonymous void(s) the IFC body cannot carry — use a fill-role family (Door/Window) for each void`
            )
          );
        }
      }
      const routedInput =
        el.semantics?.kind === 'product'
          ? civilProductSpecInput(el)
          : ('input' in route ? route.input : specInput)(el);
      // A tRotate on the element or its ancestors folds into the IfcLocalPlacement
      // frame (origin + axisX + axisZ); the translation-only path stays the exact
      // subtraction so unrotated placements are byte-identical. Flight routes
      // re-place off the UNFOLDED flights (specInput): flightsSpecInput already
      // adds the element origin to each flight, which the frame would double-count.
      const rotatedBase = Array.isArray(routedInput['flights']) ? specInput(el) : routedInput;
      const placedInput = rotatedHere
        ? rotatedRoutedInput(rotatedBase, el, cumulativeFrameHere, state.spatialFrame)
        : relativeSpecInput(routedInput, state.projectedSpatialTranslation);
      const productFrame = elementBodyFrame(el, cumulativeFrameHere);
      requireFrame(frameInverse(productFrame));
      const input = canonicalPlacementInput(placedInput);
      let added: Result<RecordRef, BimError>;
      if (bodyCategory && bodyEvaluator) {
        added = addCivilBody(model, el, input, bodyCategory, bodyEvaluator, productFrame);
      } else {
        const parsed = route.parse(input);
        if (!parsed.ok) return parsed;
        added = route.add(model, parsed.value, el.keyPath);
      }
      if (!added.ok) return added;
      const applied = applyOccurrenceIdentity(model, added.value, el, links);
      if (!applied.ok) return applied;
      idByKeyPath.set(el.keyPath, added.value);
      if (
        nextSpatialStructureId === null ||
        nextSpatialStructureId === projectId ||
        (state.civilParent !== 'storey' && state.civilParent !== 'bridge-part')
      ) {
        return err(
          specError(
            state.civilParent !== 'project'
              ? 'FAMILIES_INVALID_CIVIL_HIERARCHY'
              : 'FAMILIES_NO_STOREY',
            state.civilParent !== 'project'
              ? `familiesToBim: physical product '${el.keyPath}' needs a Bridge Part ancestor`
              : noStoreyMessage(el.keyPath)
          )
        );
      }
      const contained = model.placeIn(added.value, nextSpatialStructureId);
      if (!contained.ok) return contained;
      const placed = model.reparent(added.value, nextSpatialStructureId, 'KEEP_LOCAL');
      if (!placed.ok) return placed;
      if (effectiveArchetype === 'wall') {
        const opened = addOpenings(
          model,
          el,
          added.value,
          nextSpatialStructureId,
          idByKeyPath,
          links
        );
        if (!opened.ok) return opened;
      }
      if (bodyCategory !== null && bodyEvaluator !== undefined) {
        testHooks?.afterCivilBody?.(model, added.value, el);
      }
    } else if (el.archetype === 'opening') {
      return err(
        specError(
          'FAMILIES_OPENING_OUTSIDE_WALL',
          `familiesToBim: opening '${el.keyPath}' is not hosted by a Wall — only wall openings are mapped`
        )
      );
    } else if (el.semantics || el.archetype) {
      return err(
        specError('FAMILIES_UNSUPPORTED_TYPE', 'Unsupported Family intent at ' + el.keyPath)
      );
    } else {
      const unrouted = validateSpatialIdentity(el, 'unrouted element', []);
      if (!unrouted.ok) return unrouted;
    }
    for (const child of el.children) {
      // A wall's openings were mapped by addOpenings; a proxy's are baked
      // into its authoritative tessellated body — neither wants the
      // outside-wall rejection on the synthesized Opening child.
      if (child.archetype === 'opening') {
        if (effectiveArchetype === 'wall') continue;
        if (el.semantics?.kind === 'occurrence' && el.semantics.category === 'PROXY') {
          const lost = declaredDescendant(child);
          if (!lost) {
            const unrouted = validateUnroutedSubtreeIdentity(child);
            if (!unrouted.ok) return unrouted;
            continue;
          }
          return err({
            ...specError(
              'FAMILIES_UNSUPPORTED_FILL',
              `familiesToBim: '${lost.keyPath}' is in a void of the Proxy '${el.keyPath}', which can export the cut but not the element. Host it in a Wall, or remove its archetype and semantics to keep only the cut`
            ),
            metadata: { keyPath: lost.keyPath },
          });
        }
      }
      const r = walk(child, {
        spatialStructureId: nextSpatialStructureId,
        civilParent: nextCivilParent,
        rotated: nextRotated,
        cumulativeTranslation: cumulativeTranslationHere,
        projectedSpatialTranslation: nextProjectedSpatialTranslation,
        cumulativeFrame: nextCumulativeFrame,
        spatialFrame: nextSpatialFrame,
      });
      if (!r.ok) return r;
    }
    return ok(undefined);
  };

  const walked = walk(root, {
    spatialStructureId: projectId,
    civilParent: 'project',
    rotated: false,
    cumulativeTranslation: ZERO_TRANSLATION,
    projectedSpatialTranslation: ZERO_TRANSLATION,
    cumulativeFrame: IDENTITY_FRAME,
    spatialFrame: IDENTITY_FRAME,
  });
  if (!walked.ok) {
    return walked;
  }
  for (const link of links) {
    const linked = link.apply();
    if (!linked.ok)
      return err({
        ...linked.error,
        metadata: { ...linked.error.metadata, keyPath: link.keyPath },
      });
  }
  return ok({ model, idByKeyPath });
}
