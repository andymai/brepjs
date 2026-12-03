import { cleanupOwnedResources } from '../bodyCleanup.js';
import type { Bounds3D, ValidSolid } from 'brepjs';
import type { ValidationIssue, ValidationReport } from '../validation/severity.js';
import type { IfcGuid } from '../identity/ifcGuid.js';
import type { Mat4x4 } from '../placementFrame.js';
import type { ImportedSchema, ImportedSchemaRelease } from './spfReader.js';

export type { ImportedSchema, ImportedSchemaRelease } from './spfReader.js';

/**
 * How faithfully the least faithful retained Body item was reconstructed:
 * - `PARAMETRIC` — rebuilt losslessly from a swept solid (extrude/revolve).
 * - `TESSELLATED_MANIFOLD` — a tessellated mesh was recovered as a closed solid
 *   by sewing its triangles; geometrically faithful but topology was re-derived.
 * - `TESSELLATED_LOSSY` — at least one item exists only as raw triangles because
 *   its mesh did not close into a solid. More faithful siblings may remain in `solids`.
 * - `NONE` — no recognised body representation was found.
 */
export type GeometryFidelity = 'PARAMETRIC' | 'TESSELLATED_MANIFOLD' | 'TESSELLATED_LOSSY' | 'NONE';
export type ImportedBodyCompleteness = 'COMPLETE' | 'PARTIAL' | 'NONE' | 'ABSENT' | 'SKIPPED';

/** Borrows any solids from the imported document, including split host material. */
export type ImportedBodyItem = {
  /** Null only for a malformed source item without a reference. */
  readonly expressId: number | null;
  readonly representationExpressId: number;
  readonly diagnostics: readonly ValidationIssue[];
} & (
  | {
      readonly kind: 'SOLID';
      readonly fidelity: 'PARAMETRIC' | 'TESSELLATED_MANIFOLD';
      readonly solids: readonly ValidSolid[];
    }
  | { readonly kind: 'MESH'; readonly vertices: Float64Array; readonly indices: Uint32Array }
  | { readonly kind: 'FAILED' | 'SKIPPED' }
);

export interface ImportedGeometry {
  readonly coordinateSpace: 'WORLD';
  readonly items: readonly ImportedBodyItem[];
  readonly fidelity: GeometryFidelity;
  /** Whether every IFC Body item reconstructed into an owned solid. */
  readonly completeness: ImportedBodyCompleteness;
  /**
   * Owned World-placed handles, in source-item order. Opening cuts can leave zero
   * or more independent solids per source item. Dispose through disposeImportedModel().
   */
  readonly solids: readonly ValidSolid[];
  /** Borrowed alias for a COMPLETE one-solid Body. Otherwise null. */
  readonly solid: ValidSolid | null;
  /** All surviving item bounds for a COMPLETE Body. Null for no survivors or measurement failure. */
  readonly bounds: Bounds3D | null;
  /** Occupied-union mm³ for a COMPLETE Body. Null for no survivors or measurement failure. */
  readonly volumeMm3: number | null;
  /** Combined raw triangle vertices (interleaved xyz), present for `TESSELLATED_LOSSY`. */
  readonly meshVertices?: Float32Array | undefined;
  /** Combined raw triangle indices, present for `TESSELLATED_LOSSY`. */
  readonly meshIndices?: Uint32Array | undefined;
}

export interface ImportedUnit {
  readonly expressId: number;
  readonly ifcClass: string;
  readonly name?: string | undefined;
  readonly unitType?: string | undefined;
  readonly prefix?: string | undefined;
}

export interface ImportedPset {
  readonly expressId: number;
  /** Source property values use these explicit unit overrides, otherwise project units. */
  readonly units: Readonly<Record<string, ImportedUnit>>;
  readonly name: string;
  /** `true` when sourced from an IfcElementQuantity rather than an IfcPropertySet. */
  readonly isQuantity: boolean;
  readonly properties: Readonly<Record<string, string | number | boolean>>;
  /**
   * Per-property IFC measure-type codes (web-ifc type constants), keyed by the
   * same property name as `properties`. Lets callers distinguish e.g. an
   * IfcThermalTransmittanceMeasure from a plain IfcReal. Absent entries fall back
   * to the value's JS type.
   */
  readonly measureTypes: Readonly<Record<string, number>>;
}

export interface ImportedPropertyValue {
  readonly scope: 'TYPE' | 'OCCURRENCE';
  readonly sourceExpressId: number;
  readonly unit?: ImportedUnit | undefined;
  readonly value: string | number | boolean;
  readonly measureType?: number | undefined;
}

/** Resolves occurrence overrides without flattening or modifying either source property set. */
export function effectiveImportedProperty(
  model: ImportedModel,
  element: ImportedElement,
  setName: string,
  propertyName: string
): ImportedPropertyValue | undefined {
  const read = (
    sets: readonly ImportedPset[],
    scope: ImportedPropertyValue['scope'],
    sourceExpressId: number
  ) => {
    for (const set of sets) {
      if (set.name !== setName || !Object.hasOwn(set.properties, propertyName)) continue;
      const value = set.properties[propertyName];
      if (value !== undefined)
        return {
          scope,
          sourceExpressId,
          value,
          measureType: set.measureTypes[propertyName],
          unit: set.units[propertyName],
        };
    }
    return undefined;
  };
  const occurrence = read(element.psets, 'OCCURRENCE', element.expressId);
  if (occurrence || element.typeExpressId === undefined) return occurrence;
  const type = model.types.get(element.typeExpressId);
  return type && read(type.psets, 'TYPE', type.expressId);
}

export interface ImportedMaterialLayer {
  readonly expressId: number;
  readonly name: string;
  readonly materialExpressId?: number | undefined;
  readonly materialName?: string | undefined;
  readonly thicknessMm: number;
  readonly priority?: number | undefined;
  readonly isVentilated?: boolean | undefined;
}

export interface ImportedMaterial {
  readonly kind: 'SIMPLE' | 'LAYER_SET' | 'PROFILE_SET';
  readonly profiles?: readonly {
    readonly expressId: number;
    readonly name?: string | undefined;
    readonly materialName?: string | undefined;
  }[];
  readonly name: string;
  readonly layers?: readonly ImportedMaterialLayer[] | undefined;
  readonly layerSetDirection?: string | undefined;
  readonly directionSense?: string | undefined;
  readonly offsetFromReferenceLineMm?: number | undefined;
}

export interface ImportedClassification {
  readonly system: string;
  readonly code: string;
  readonly description?: string | undefined;
}

export type ImportedElementCategory =
  | 'WALL'
  | 'SLAB'
  | 'BEAM'
  | 'COLUMN'
  | 'DOOR'
  | 'WINDOW'
  | 'OPENING'
  | 'SPACE'
  | 'ROOF'
  | 'CURTAIN_WALL'
  | 'FOOTING'
  | 'PILE'
  | 'STAIR'
  | 'RAMP'
  | 'RAILING'
  | 'COVERING'
  | 'ELEMENT_ASSEMBLY'
  | 'EARTHWORKS_FILL'
  | 'PLATE'
  | 'MEMBER'
  | 'SIGN'
  | 'UNSUPPORTED'
  | 'PROXY';

/** Unresolved source placements remain identifiable even when no World frame is available. */
export interface ImportedPlacement {
  readonly ifcClass: string;
  readonly expressId: number;
  readonly parentPlacementExpressId?: number | undefined;
  readonly relativePlacementExpressId?: number | undefined;
  /** Column-major World matrix with translation in mm. Geometry is already in this frame. */
  readonly worldMatrix: Mat4x4 | null;
}

export interface ImportedClassificationReference {
  readonly expressId: number;
  readonly code?: string | undefined;
  readonly name?: string | undefined;
  readonly description?: string | undefined;
  readonly location?: string | undefined;
}

export interface ImportedClassificationAssociation {
  readonly expressId: number;
  readonly targetExpressId: number;
  /** Leaf first. A direct association to an IfcClassification has an empty chain. */
  readonly references: readonly ImportedClassificationReference[];
  readonly system: {
    readonly expressId: number;
    readonly name?: string | undefined;
    readonly edition?: string | undefined;
    readonly source?: string | undefined;
    readonly editionDate?: string | undefined;
    readonly description?: string | undefined;
    readonly location?: string | undefined;
  } | null;
}

export interface ImportedTypeDefinition {
  readonly expressId: number;
  readonly guid: IfcGuid;
  readonly ifcClass: string;
  readonly name?: string | undefined;
  readonly description?: string | undefined;
  readonly elementType?: string | undefined;
  readonly predefinedType?: string | undefined;
  readonly psets: readonly ImportedPset[];
  readonly classifications: readonly ImportedClassificationAssociation[];
}

export interface ImportedRelationship {
  readonly expressId: number;
  readonly guid: IfcGuid;
  readonly ifcClass: string;
  readonly description?: string | undefined;
  readonly name?: string | undefined;
  readonly relatingConnectionType?: string | undefined;
  readonly relatedConnectionType?: string | undefined;
  readonly physicalOrVirtualBoundary?: string | undefined;
  readonly internalOrExternalBoundary?: string | undefined;
  readonly relating: number;
  /** Preserves source order, significant for IfcRelNests. */
  readonly related: readonly number[];
}

export interface ImportedStyleAssignment {
  readonly expressId: number;
  readonly itemExpressId: number;
  readonly styleExpressIds: readonly number[];
  readonly surfaces: readonly {
    readonly expressId: number;
    readonly name?: string | undefined;
    readonly r: number;
    readonly g: number;
    readonly b: number;
    readonly transparency?: number | undefined;
  }[];
}

export interface ImportedElement {
  readonly ifcClass: string;
  readonly description?: string | undefined;
  readonly objectType?: string | undefined;
  readonly tag?: string | undefined;
  readonly placement: ImportedPlacement | null;
  readonly typeExpressId?: number | undefined;
  readonly classifications: readonly ImportedClassificationAssociation[];
  readonly expressId: number;
  readonly guid: IfcGuid;
  readonly name: string;
  readonly category: ImportedElementCategory;
  readonly predefinedType?: string | undefined;
  /**
   * Express id of the directly containing spatial structure. For a space with
   * no containment, the express id that aggregates it.
   */
  readonly spatialStructureExpressId?: number | undefined;
  readonly geometry: ImportedGeometry;
  readonly psets: readonly ImportedPset[];
  readonly material: ImportedMaterial | null;
  readonly classification: ImportedClassification | null;
  /** Express ids of opening elements that void this element. */
  readonly voidedBy: readonly number[];
  /** Express id of the opening this element fills (doors/windows only). */
  readonly fills?: number | undefined;
}

export interface ImportedSpatialNode {
  readonly placement: ImportedPlacement | null;
  readonly expressId: number;
  readonly guid: IfcGuid;
  readonly name: string;
  readonly category:
    | 'PROJECT'
    | 'SITE'
    | 'BUILDING'
    | 'STOREY'
    | 'BRIDGE'
    | 'BRIDGE_PART'
    | 'ROAD'
    | 'ROAD_PART'
    | 'RAILWAY'
    | 'RAILWAY_PART';
  readonly elevationMm?: number | undefined;
  readonly children: readonly ImportedSpatialNode[];
  /** Express ids of elements directly in this node, including the spaces it aggregates. */
  readonly containedElements: readonly number[];
}

/**
 * Frees every reconstructed solid handle held by an imported model. The
 * geometry are live WASM handles, so callers MUST call this once they are done
 * with the model (it is not reclaimed automatically when the model is GC'd).
 */
export function disposeImportedModel(model: ImportedModel): void {
  const cleanup = cleanupOwnedResources(
    model.elements.flatMap((el) =>
      el.geometry.solids.map((resource, itemIndex) => ({ resource, itemIndex }))
    ),
    { operation: 'disposeImportedModel' }
  );
  if (cleanup.kind === 'FAILED')
    throw new AggregateError(
      cleanup.diagnostics.map((d) => d.cause),
      'Could not release every imported solid'
    );
}

/**
 * The reconstructed model. Holds live WASM solid handles in `elements[].geometry`;
 * call {@link disposeImportedModel} when finished to avoid leaking them.
 */
export interface ImportedModel {
  readonly lengthUnitToMm: number;
  readonly projectUnits: readonly ImportedUnit[];
  readonly materials: ReadonlyMap<number, ImportedMaterial>;
  readonly types: ReadonlyMap<number, ImportedTypeDefinition>;
  readonly relationships: readonly ImportedRelationship[];
  readonly styles: readonly ImportedStyleAssignment[];
  /** Completeness within the supported semantic subset, independent of Body fidelity. */
  readonly semantics: {
    readonly completeness: 'COMPLETE' | 'PARTIAL';
    readonly diagnostics: readonly ValidationIssue[];
  };
  readonly schema: ImportedSchema;
  readonly schemaRelease: ImportedSchemaRelease;
  readonly spatialTree: ImportedSpatialNode | null;
  readonly elements: readonly ImportedElement[];
  /** Express id → ImportedElement for fast lookup. */
  readonly byExpressId: ReadonlyMap<number, ImportedElement>;
  readonly diagnostics: ValidationReport;
  readonly applicationName?: string | undefined;
}
