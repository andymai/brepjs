import * as WebIFC from 'web-ifc';
import type { Bounds3D, Result, ValidSolid } from 'brepjs';
import { ok, err } from 'brepjs';
import type { BimError } from '../errors/bimError.js';
import { importError } from '../errors/bimError.js';
import { bodyBounds, measureBodyMaterial, type NonEmpty } from '../types/body.js';
import type { IfcGuid } from '../identity/ifcGuid.js';
import {
  issue,
  appendIssues,
  emptyReport,
  type ValidationIssue,
  type ValidationReport,
} from '../validation/severity.js';
import { SpfReader, type SpfReaderSettings } from './spfReader.js';
import { readLengthScale } from './placement.js';
import {
  buildSpatialTree,
  buildElementContainmentMap,
  buildSpaceParentMap,
  type SpatialNode,
} from './spatialTree.js';
import { readBodyItems, readSourceBody } from './geometryRead.js';
import { readSourceGraph, sourcePlacement } from './sourceGraph.js';
import { cutImportedSolids } from './cutImportedSolids.js';
import { cleanupOwnedResources, cleanupReport, type CleanupReport } from '../bodyCleanup.js';
import { reportedGeometryCleanup } from '../geometryCleanupDiagnostics.js';
import { readUnit, refList, stringValue, refValue, readOwnerHistory } from './dataRead.js';
import type {
  ImportedModel,
  ImportedElement,
  ImportedElementCategory,
  ImportedGeometry,
  ImportedBodyItem,
  ImportedSpatialNode,
} from './importedModel.js';

export type { ImportedModel } from './importedModel.js';

export interface FromIfcOptions {
  /** Activate web-ifc's large-coordinate recentering on open. Default false. */
  readonly coordinateToOrigin?: boolean | undefined;
  /** Skip body-geometry reconstruction for fast metadata-only reads. Default false. */
  readonly skipGeometry?: boolean | undefined;
}

export interface FromIfcTestHooks {
  readonly afterGeometry?: ((expressId: number, geometry: ImportedGeometry) => void) | undefined;
  readonly afterElement?:
    ((element: ImportedElement, accumulatedCount: number) => void) | undefined;
}

let testHooks: FromIfcTestHooks | null = null;

/** Package-internal deterministic failure seam for import ownership tests. */
export function setFromIfcTestHooksForTesting(hooks: FromIfcTestHooks | null): void {
  testHooks = hooks;
}

/** Known occurrence categories. Enumeration itself follows the schema hierarchy. */
const ELEMENT_TYPES: ReadonlyMap<number, ImportedElementCategory> = new Map([
  [WebIFC.IFCSIGN, 'SIGN'],
  [WebIFC.IFCMEMBER, 'MEMBER'],
  [WebIFC.IFCPLATE, 'PLATE'],
  [WebIFC.IFCWALL, 'WALL'],
  [WebIFC.IFCWALLSTANDARDCASE, 'WALL'],
  [WebIFC.IFCSLAB, 'SLAB'],
  [WebIFC.IFCBEAM, 'BEAM'],
  [WebIFC.IFCCOLUMN, 'COLUMN'],
  [WebIFC.IFCDOOR, 'DOOR'],
  [WebIFC.IFCWINDOW, 'WINDOW'],
  [WebIFC.IFCOPENINGELEMENT, 'OPENING'],
  [WebIFC.IFCSPACE, 'SPACE'],
  [WebIFC.IFCROOF, 'ROOF'],
  [WebIFC.IFCCURTAINWALL, 'CURTAIN_WALL'],
  [WebIFC.IFCFOOTING, 'FOOTING'],
  [WebIFC.IFCPILE, 'PILE'],
  [WebIFC.IFCSTAIR, 'STAIR'],
  [WebIFC.IFCSTAIRFLIGHT, 'STAIR'],
  [WebIFC.IFCRAMP, 'RAMP'],
  [WebIFC.IFCRAMPFLIGHT, 'RAMP'],
  [WebIFC.IFCRAILING, 'RAILING'],
  [WebIFC.IFCCOVERING, 'COVERING'],
  [WebIFC.IFCELEMENTASSEMBLY, 'ELEMENT_ASSEMBLY'],
  [WebIFC.IFCEARTHWORKSFILL, 'EARTHWORKS_FILL'],
  [WebIFC.IFCBUILDINGELEMENTPROXY, 'PROXY'],
]);

/**
 * Reads an IFC STEP-SPF byte buffer into an {@link ImportedModel}: schema, unit
 * scale, spatial tree, and one {@link ImportedElement} per physical product
 * (geometry + Psets + material + classification + void/fill relations).
 *
 * Robustness model: every per-element reconstruction is wrapped in try/catch; a
 * failure pushes a diagnostic (severity `error` if the element could not be read
 * at all, `warning`/`info` for partial geometry) and the import continues. Only
 * fatal failures — bad bytes, unsupported schema, WASM open failure — return
 * `err`. Inspect {@link ImportedModel.diagnostics} for per-element quality.
 *
 * The web-ifc model handle is closed before handing reconstructed owners to the caller.
 */
export async function fromIfc(
  bytes: Uint8Array,
  options: FromIfcOptions = {}
): Promise<Result<ImportedModel, BimError>> {
  const settings: SpfReaderSettings = {
    coordinateToOrigin: options.coordinateToOrigin ?? false,
  };
  const readerResult = await SpfReader.create(bytes, settings);
  if (!readerResult.ok) return err(readerResult.error);
  const reader = readerResult.value;
  const elements: ImportedElement[] = [];
  let result: Result<ImportedModel, BimError>;

  try {
    reader.buildGuidMap();
    const diagnostics: ValidationIssue[] = [];

    if (reader.schema === 'IFC2X3') {
      diagnostics.push(
        issue(
          'warning',
          'SCHEMA_PARTIAL_SUPPORT',
          'IFC2X3 input has partial reader support; some entities may not reconstruct'
        )
      );
    }

    const scale = readLengthScale(reader);
    const spatialRoot = buildSpatialTree(reader, scale);
    const containment = buildElementContainmentMap(reader);
    for (const [space, parent] of buildSpaceParentMap(reader))
      if (!containment.has(space)) containment.set(space, parent);
    const semanticDiagnostics: ValidationIssue[] = [];
    const graph = readSourceGraph(reader, semanticDiagnostics, scale);

    const byExpressId = new Map<number, ImportedElement>();
    const ids = new Set([
      ...reader.getLinesIncludingSubtypes(WebIFC.IFCELEMENT),
      ...reader.getLinesIncludingSubtypes(WebIFC.IFCSPACE),
    ]);
    for (const expressId of ids) {
      const category = ELEMENT_TYPES.get(reader.getLineType(expressId)) ?? 'UNSUPPORTED';
      if (category === 'UNSUPPORTED')
        semanticDiagnostics.push(
          issue(
            'warning',
            'UNSUPPORTED_ELEMENT_CLASS',
            'Source occurrence has no supported semantic handler',
            expressId,
            { ifcClass: reader.typeNameOf(expressId) }
          )
        );
      const element = readElement(
        reader,
        expressId,
        category,
        scale,
        containment,
        graph,
        semanticDiagnostics,
        options.skipGeometry ?? false,
        diagnostics
      );
      if (element === null) {
        semanticDiagnostics.push(
          issue('error', 'UNRESOLVED_ELEMENT', 'Could not retain the source occurrence', expressId)
        );
        continue;
      }
      elements.push(element);
      byExpressId.set(element.expressId, element);
      testHooks?.afterElement?.(element, elements.length);
    }
    const mappedSpatialRoot =
      spatialRoot === null ? null : mapSpatialNode(spatialRoot, reader, scale, semanticDiagnostics);
    // A spread push passes each issue as an argument, and a large file overflows the stack.
    for (const diagnostic of semanticDiagnostics) diagnostics.push(diagnostic);
    const report: ValidationReport = appendIssues(emptyReport(), diagnostics);
    const applicationName = readApplicationName(reader);

    const model: ImportedModel = {
      types: graph.types,
      relationships: graph.relationships,
      styles: graph.styles,
      semantics: {
        completeness: semanticDiagnostics.length ? 'PARTIAL' : 'COMPLETE',
        diagnostics: semanticDiagnostics,
      },
      schema: reader.schema,
      schemaRelease: reader.schemaRelease,
      spatialTree: mappedSpatialRoot,
      materials: graph.materials,
      lengthUnitToMm: scale * 1000,
      projectUnits: reader
        .getLinesOfType(WebIFC.IFCUNITASSIGNMENT)
        .flatMap((id) =>
          refList(reader.getLine<Record<string, unknown>>(id)?.['Units']).map((unit) =>
            readUnit(reader, unit)
          )
        ),
      elements,
      byExpressId,
      diagnostics: report,
      ...(applicationName !== undefined ? { applicationName } : {}),
    };
    result = ok(model);
  } catch (e) {
    result = err(importError('IMPORT_FAILED', 'Unexpected failure during IFC import', e));
  }
  try {
    reader.close();
  } catch (cause) {
    result = err(
      result.ok
        ? importError('IMPORT_CLOSE_FAILED', 'Failed to close IFC reader', cause)
        : { ...result.error, metadata: { ...result.error.metadata, readerCloseCause: cause } }
    );
  }
  if (!result.ok) return err(withCleanup(result.error, disposeElements(elements), 'fromIfc'));
  return result;
}

/**
 * Reads one product into an {@link ImportedElement}. Returns null only when the
 * element line itself is unreadable (an `error` diagnostic is recorded). Any
 * sub-read failure is isolated by its own reader and never aborts the element.
 */
function readElement(
  reader: SpfReader,
  expressId: number,
  category: ImportedElementCategory,
  scale: number,
  containment: ReadonlyMap<number, number>,
  graph: ReturnType<typeof readSourceGraph>,
  semanticDiagnostics: ValidationIssue[],
  skipGeometry: boolean,
  diagnostics: ValidationIssue[]
): ImportedElement | null {
  let geometry: ImportedGeometry | null = null;
  try {
    const line = reader.getLine<Record<string, unknown>>(expressId);
    if (line === null) {
      diagnostics.push(
        issue(
          'error',
          'ELEMENT_READ_FAILED',
          `Element line ${expressId} could not be read`,
          expressId
        )
      );
      return null;
    }

    const guid = readGuid(line);
    const name = readName(reader, line);
    // A typed occurrence can inherit PredefinedType through IfcRelDefinesByType.
    const typeExpressId = graph.memberships.get(expressId);
    const type = typeExpressId === undefined ? undefined : graph.types.get(typeExpressId);
    const predefinedType = stringValue(reader, line['PredefinedType']) ?? type?.predefinedType;

    const voidedBy = graph.openings.get(expressId) ?? [];
    const fills = graph.fills.get(expressId);

    try {
      geometry = skipGeometry
        ? unreadGeometry(reader, expressId)
        : reconstructGeometry(reader, expressId, scale, voidedBy, diagnostics);
    } catch (cause) {
      const failure = issue(
        'error',
        'GEOMETRY_RECONSTRUCTION_FAILED',
        'Could not retain the reconstructed Body',
        expressId,
        { cause }
      );
      diagnostics.push(failure);
      geometry = unreadGeometry(reader, expressId, failure);
    }
    testHooks?.afterGeometry?.(expressId, geometry);

    const psets = graph.psets.get(expressId) ?? [];
    const materialId = graph.materialIds.get(expressId);
    const material = materialId === undefined ? null : (graph.materials.get(materialId) ?? null);
    const classifications = graph.classifications.get(expressId) ?? [];
    const association = classifications[0];
    const reference = association?.references[0];
    const classification =
      reference?.code === undefined
        ? null
        : {
            system: association?.system?.name ?? '',
            code: reference.code,
            description: reference.name,
          };
    const spatialStructureExpressId = containment.get(expressId);

    return {
      expressId,
      guid,
      ifcClass: reader.typeNameOf(expressId),
      description: stringValue(reader, line['Description']),
      objectType: stringValue(reader, line['ObjectType']),
      tag: stringValue(reader, line['Tag']),
      placement: sourcePlacement(
        reader,
        refValue(line['ObjectPlacement']),
        scale,
        semanticDiagnostics
      ),
      typeExpressId,
      classifications,
      name,
      category,
      ...(predefinedType !== undefined ? { predefinedType } : {}),
      ...(spatialStructureExpressId !== undefined ? { spatialStructureExpressId } : {}),
      geometry,
      psets,
      material,
      classification,
      voidedBy,
      ...(fills !== undefined ? { fills } : {}),
    };
  } catch (e) {
    const failure =
      geometry === null
        ? e
        : withCleanup(
            importError('ELEMENT_READ_FAILED', 'Element read failed', e),
            disposeGeometry(geometry),
            'readElement'
          );
    diagnostics.push(
      issue(
        'error',
        'ELEMENT_READ_FAILED',
        `Element ${expressId} reconstruction threw: ${errMsg(e)}`,
        expressId,
        { cause: failure }
      )
    );
    return null;
  }
}

/**
 * Reconstructs a host element's body geometry and, per IFC `IfcRelVoidsElement`
 * semantics, subtracts each opening's Body representation from a host whose Body
 * reconstructed completely, parametric or tessellated, so a wall with a door hole
 * comes back as the cut solid, matching the source model. Falls back to the uncut
 * solid (with a diagnostic) if a cut fails.
 */
function reconstructGeometry(
  reader: SpfReader,
  expressId: number,
  scale: number,
  voidedBy: readonly number[],
  diagnostics: ValidationIssue[]
): ImportedGeometry {
  const base = toImportedGeometry(reader, expressId, scale, diagnostics);
  if (base.completeness !== 'COMPLETE' || voidedBy.length === 0) {
    return base;
  }

  const firstHost = base.solids[0];
  if (firstHost === undefined) return base;
  const hosts = base.items.flatMap((item, sourceIndex) =>
    item.kind === 'SOLID' ? item.solids.map((solid) => ({ solid, sourceIndex })) : []
  );
  const failedCuts = new Map<number, ValidationIssue[]>();
  try {
    for (const openingId of voidedBy) {
      const opening = readBodyItems(reader, openingId, scale, diagnostics);
      // A Reference representation describes an existing aperture.
      if (!opening.hasBody) continue;
      using openingOwner = ownOpening(
        opening.items.flatMap((item) => (item.kind === 'SOLID' ? [item.solid] : [])),
        openingId
      );
      if (
        opening.unresolvedSource ||
        openingOwner.solids.length !== opening.itemCount ||
        opening.itemCount === 0
      ) {
        const unavailable = issue(
          'warning',
          'VOID_TOOL_INCOMPLETE',
          'Opening Body could not be reconstructed completely',
          openingId,
          { host: expressId }
        );
        diagnostics.push(unavailable);
        for (const host of hosts) failedCuts.set(host.sourceIndex, [unavailable]);
      }
      for (const tool of openingOwner.solids) {
        // Keep each source item's outputs together. This owner list always reflects
        // the current live hosts, including if a later cut or opening read throws.
        for (let hostIndex = 0; hostIndex < hosts.length;) {
          const host = hosts[hostIndex];
          if (host === undefined) break;
          const cutResult = cutImportedSolids(host.solid, tool);
          if (!cutResult.ok) {
            const failure = issue(
              'warning',
              'VOID_SUBTRACTION_FAILED',
              `Opening ${openingId} could not be subtracted from element ${expressId}: ${cutResult.error.message}`,
              expressId,
              { cause: cutResult.error }
            );
            diagnostics.push(failure);
            failedCuts.set(host.sourceIndex, [
              ...(failedCuts.get(host.sourceIndex) ?? []),
              failure,
            ]);
            hostIndex++;
            continue;
          }
          hosts.splice(
            hostIndex,
            1,
            ...cutResult.value.map((solid) => ({ solid, sourceIndex: host.sourceIndex }))
          );
          const cleanup = cleanupOwnedResources([{ resource: host.solid, itemIndex: hostIndex }], {
            operation: 'importOpening',
          });
          if (cleanup.kind === 'FAILED')
            diagnostics.push(
              issue(
                'warning',
                'VOID_HOST_CLEANUP_FAILED',
                'Opening result retained, but previous host release failed',
                expressId,
                { cleanup }
              )
            );
          hostIndex += cutResult.value.length;
        }
      }
    }
    const items = base.items.map((item, index) =>
      item.kind === 'SOLID'
        ? {
            ...item,
            diagnostics: [...item.diagnostics, ...(failedCuts.get(index) ?? [])],
            solids: hosts.filter((host) => host.sourceIndex === index).map((host) => host.solid),
          }
        : item
    );
    const solids = hosts.map((host) => host.solid);
    return {
      ...base,
      items,
      solids,
      completeness: failedCuts.size ? 'PARTIAL' : 'COMPLETE',
      solid: !failedCuts.size && solids.length === 1 ? (solids[0] ?? null) : null,
      ...(failedCuts.size
        ? { bounds: null, volumeMm3: null }
        : measureCompleteBody(solids, expressId, diagnostics)),
    };
  } catch (cause) {
    const failure = importError(
      'GEOMETRY_RECONSTRUCTION_FAILED',
      'Opening reconstruction failed',
      cause
    );
    const cleanup = cleanupOwnedResources(
      hosts.map(({ solid }, itemIndex) => ({ resource: solid, itemIndex })),
      { operation: 'reconstructGeometry' }
    );
    throw Object.assign(new Error(failure.message, { cause }), {
      code: failure.code,
      metadata: withCleanup(failure, cleanup, 'reconstructGeometry').metadata,
    });
  }
}

function ownOpening(
  solids: readonly ValidSolid[],
  openingId: number
): Disposable & { readonly solids: readonly ValidSolid[] } {
  return {
    solids,
    [Symbol.dispose]() {
      const cleanup = cleanupOwnedResources(
        solids.map((resource, itemIndex) => ({ resource, itemIndex })),
        {
          operation: 'importOpeningTool',
        }
      );
      if (cleanup.kind === 'FAILED')
        throw new Error(`Opening ${openingId} cleanup failed`, {
          cause: {
            ...importError('OPENING_CLEANUP_FAILED', 'Temporary opening release failed'),
            metadata: { cleanup },
          },
        });
    },
  };
}

function withCleanup(error: BimError, cleanup: CleanupReport, operation: string): BimError {
  return {
    ...error,
    metadata: {
      ...error.metadata,
      cleanup: cleanupReport([
        ...reportedGeometryCleanup(error, operation),
        ...(cleanup.kind === 'FAILED' ? cleanup.diagnostics : []),
      ]),
    },
  };
}

function toImportedGeometry(
  reader: SpfReader,
  expressId: number,
  scale: number,
  diagnostics: ValidationIssue[]
): ImportedGeometry {
  const firstDiagnostic = diagnostics.length;
  const body = readBodyItems(reader, expressId, scale, diagnostics);
  const solids: ValidSolid[] = [];
  let hasTessellatedSolid = false;
  let lossyMesh: { readonly vertices: number[]; readonly indices: number[] } | null = null;
  const issuesByItem = new Map<number, ValidationIssue[]>();
  for (const diagnostic of diagnostics.slice(firstDiagnostic)) {
    if (typeof diagnostic.entity !== 'number') continue;
    const existing = issuesByItem.get(diagnostic.entity);
    if (existing) existing.push(diagnostic);
    else issuesByItem.set(diagnostic.entity, [diagnostic]);
  }
  const items: ImportedBodyItem[] = [];
  for (const [index, source] of body.sourceItems.entries()) {
    const item = body.items[index] ?? { kind: 'NONE' };
    const itemIssues = source.expressId === null ? [] : (issuesByItem.get(source.expressId) ?? []);
    if (item.kind === 'SOLID') {
      solids.push(item.solid);
      hasTessellatedSolid ||= item.lossy;
      items.push({
        ...source,
        kind: 'SOLID',
        fidelity: item.lossy ? 'TESSELLATED_MANIFOLD' : 'PARAMETRIC',
        solids: [item.solid],
        diagnostics: itemIssues,
      });
    } else if (item.kind === 'MESH') {
      const meshAccumulator: { vertices: number[]; indices: number[] } = lossyMesh ?? {
        vertices: [],
        indices: [],
      };
      lossyMesh = meshAccumulator;
      const vertexOffset = meshAccumulator.vertices.length / 3;
      for (const vertex of item.vertices) meshAccumulator.vertices.push(vertex);
      for (const i of item.indices) meshAccumulator.indices.push(vertexOffset + i);
      items.push({
        ...source,
        kind: 'MESH',
        vertices: item.vertices,
        indices: item.indices,
        diagnostics: itemIssues,
      });
    } else {
      if (!itemIssues.length) {
        const failure = issue(
          'warning',
          'BODY_ITEM_FAILED',
          'Could not reconstruct source Body item',
          source.expressId ?? source.representationExpressId,
          { productExpressId: expressId, sourceItemIndex: index }
        );
        diagnostics.push(failure);
        itemIssues.push(failure);
      }
      items.push({ ...source, kind: 'FAILED', diagnostics: itemIssues });
    }
  }

  const completeness = !body.hasBody
    ? 'ABSENT'
    : !body.unresolvedSource && body.itemCount > 0 && solids.length === body.itemCount
      ? 'COMPLETE'
      : solids.length > 0
        ? 'PARTIAL'
        : 'NONE';
  if (completeness === 'PARTIAL') {
    diagnostics.push(
      issue(
        'warning',
        'PARTIAL_BODY_RECONSTRUCTION',
        `Reconstructed ${solids.length} of ${body.itemCount} Body items`,
        expressId,
        { reconstructedItems: solids.length, bodyItems: body.itemCount }
      )
    );
  } else if (completeness === 'NONE' && body.hasBody) {
    diagnostics.push(
      issue(
        'warning',
        'BODY_RECONSTRUCTION_NONE',
        `The Product has ${body.itemCount} Body item(s), but none reconstructed as solids`,
        expressId,
        { bodyItems: body.itemCount }
      )
    );
  }

  const fidelity =
    lossyMesh !== null
      ? 'TESSELLATED_LOSSY'
      : hasTessellatedSolid
        ? 'TESSELLATED_MANIFOLD'
        : solids.length > 0
          ? 'PARAMETRIC'
          : 'NONE';
  const aggregate =
    completeness === 'COMPLETE'
      ? measureCompleteBody(solids, expressId, diagnostics)
      : { bounds: null, volumeMm3: null };
  return {
    coordinateSpace: 'WORLD',
    items,
    fidelity,
    completeness,
    solids,
    solid: completeness === 'COMPLETE' && solids.length === 1 ? (solids[0] ?? null) : null,
    ...aggregate,
    ...(lossyMesh !== null
      ? {
          meshVertices: new Float32Array(lossyMesh.vertices),
          meshIndices: new Uint32Array(lossyMesh.indices),
        }
      : {}),
  };
}

function unreadGeometry(
  reader: SpfReader,
  expressId: number,
  failure?: ValidationIssue
): ImportedGeometry {
  const { sourceItems, unresolvedSource } = readSourceBody(reader, expressId);
  return {
    coordinateSpace: 'WORLD',
    items: (sourceItems ?? []).map((source) => ({
      ...source,
      kind: failure ? 'FAILED' : 'SKIPPED',
      diagnostics: failure ? [failure] : [],
    })),
    fidelity: 'NONE',
    completeness:
      unresolvedSource || failure ? 'NONE' : sourceItems === null ? 'ABSENT' : 'SKIPPED',
    solids: [],
    solid: null,
    bounds: null,
    volumeMm3: null,
  };
}

function measureCompleteBody(
  solids: readonly ValidSolid[],
  expressId: number,
  diagnostics: ValidationIssue[]
): { readonly bounds: Bounds3D | null; readonly volumeMm3: number | null } {
  const unavailable = (cause: unknown, message = errMsg(cause)) => {
    diagnostics.push(
      issue(
        'warning',
        'BODY_AGGREGATE_MEASUREMENT_FAILED',
        `Complete Body aggregate measurement failed: ${message}`,
        expressId,
        { cause }
      )
    );
    return { bounds: null, volumeMm3: null };
  };
  try {
    const [first, ...rest] = solids;
    if (first === undefined) return { bounds: null, volumeMm3: null };
    const items: NonEmpty<ValidSolid> = [first, ...rest];
    // These borrowed inputs are already World-placed. No further Placement is applied.
    const bounds = bodyBounds(items);
    if (!bounds.ok) return unavailable(bounds.error, bounds.error.message);
    const volume = measureBodyMaterial(items);
    if (!volume.ok) return unavailable(volume.error, volume.error.message);
    return { bounds: bounds.value.bounds, volumeMm3: volume.value };
  } catch (cause) {
    return unavailable(cause);
  }
}

function disposeGeometry(geometry: ImportedGeometry): CleanupReport {
  return cleanupOwnedResources(
    geometry.solids.map((resource, itemIndex) => ({ resource, itemIndex })),
    { operation: 'disposeImportedGeometry' }
  );
}

function disposeElements(elements: readonly ImportedElement[]): CleanupReport {
  return cleanupOwnedResources(
    elements
      .flatMap(({ geometry }) => geometry.solids)
      .map((resource, itemIndex) => ({ resource, itemIndex })),
    { operation: 'disposeImportedElements' }
  );
}

function mapSpatialNode(
  node: SpatialNode,
  reader: SpfReader,
  scale: number,
  diagnostics: ValidationIssue[]
): ImportedSpatialNode {
  return {
    expressId: node.expressId,
    placement: sourcePlacement(
      reader,
      refValue(reader.getLine<Record<string, unknown>>(node.expressId)?.['ObjectPlacement']),
      scale,
      diagnostics
    ),
    guid: brandGuid(node.guid),
    name: node.name,
    category: node.category,
    ...(node.elevation !== undefined ? { elevationMm: node.elevation } : {}),
    children: node.children.map((child) => mapSpatialNode(child, reader, scale, diagnostics)),
    containedElements: node.containedElements,
  };
}

/** Reads the owning application name from the first IfcOwnerHistory present. */
function readApplicationName(reader: SpfReader): string | undefined {
  const histories = reader.getLinesOfType(WebIFC.IFCOWNERHISTORY);
  const first = histories[0];
  if (first === undefined) return undefined;
  return readOwnerHistory(reader, first)?.applicationName;
}

// --- line-value extraction helpers ------------------------------------------

function readGuid(line: Record<string, unknown>): IfcGuid {
  const raw = (line['GlobalId'] as { value?: unknown } | null | undefined)?.value;
  return brandGuid(typeof raw === 'string' ? raw : '');
}

// GlobalIds round-tripped from the writer are valid 22-char IFC GUIDs; for
// third-party files we preserve the incoming string verbatim under the brand.
function brandGuid(s: string): IfcGuid {
  return s as IfcGuid;
}

function readName(reader: SpfReader, line: Record<string, unknown>): string {
  const raw = (line['Name'] as { value?: unknown } | null | undefined)?.value;
  return typeof raw === 'string' ? reader.decodeText(raw) : '';
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
