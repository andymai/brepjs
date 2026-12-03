import * as WebIFC from 'web-ifc';
import type { SpfReader } from './spfReader.js';

/**
 * A reconstructed spatial-structure node. The tree mirrors the IFC spatial
 * containment hierarchy (including building and IFC4X3 civil spatial nodes)
 * rebuilt from `IfcRelAggregates`, with physical elements attached to their
 * direct spatial structure via `IfcRelContainedInSpatialStructure`.
 *
 * Nodes are addressable by {@link SpatialNode.guid} (the IFC `GlobalId`).
 */
export interface SpatialNode {
  readonly expressId: number;
  readonly guid: string;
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
  /** Storey elevation in mm; present on `STOREY` nodes only. */
  readonly elevation?: number | undefined;
  readonly children: readonly SpatialNode[];
  /** Express ids of elements directly in this node, including the spaces it aggregates. */
  readonly containedElements: readonly number[];
}

/** Reference wrapper as returned by `GetLine` with `flatten=false`. */
interface IfcRef {
  readonly value?: number;
}

/** Typed value wrapper (`IfcLabel`, `IfcLengthMeasure`, …). */
interface IfcValue {
  readonly value?: unknown;
}

const CATEGORY_BY_TYPE: ReadonlyMap<number, SpatialNode['category']> = new Map([
  [WebIFC.IFCPROJECT, 'PROJECT'],
  [WebIFC.IFCSITE, 'SITE'],
  [WebIFC.IFCBUILDING, 'BUILDING'],
  [WebIFC.IFCBUILDINGSTOREY, 'STOREY'],
  [WebIFC.IFCROAD, 'ROAD'],
  [WebIFC.IFCROADPART, 'ROAD_PART'],
  [WebIFC.IFCRAILWAY, 'RAILWAY'],
  [WebIFC.IFCRAILWAYPART, 'RAILWAY_PART'],
  [WebIFC.IFCBRIDGE, 'BRIDGE'],
  [WebIFC.IFCBRIDGEPART, 'BRIDGE_PART'],
]);

function refId(ref: unknown): number | undefined {
  const v = (ref as IfcRef | null | undefined)?.value;
  return typeof v === 'number' ? v : undefined;
}

function refList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const out: number[] = [];
  for (const entry of value) {
    const id = refId(entry);
    if (id !== undefined) out.push(id);
  }
  return out;
}

function readName(reader: SpfReader, line: Record<string, unknown>): string {
  const raw = (line['Name'] as IfcValue | null | undefined)?.value;
  return typeof raw === 'string' ? reader.decodeText(raw) : '';
}

function readGuid(line: Record<string, unknown>): string {
  const raw = (line['GlobalId'] as IfcValue | null | undefined)?.value;
  return typeof raw === 'string' ? raw : '';
}

/**
 * Maps each parent spatial-container express id to its directly aggregated
 * child express ids, by walking every `IfcRelAggregates` line.
 */
function buildAggregatesIndex(reader: SpfReader): Map<number, number[]> {
  const index = new Map<number, number[]>();
  for (const relId of reader.getLinesOfType(WebIFC.IFCRELAGGREGATES)) {
    const rel = reader.getLine<Record<string, unknown>>(relId);
    if (rel === null) continue;
    const parent = refId(rel['RelatingObject']);
    if (parent === undefined) continue;
    const children = refList(rel['RelatedObjects']);
    if (children.length === 0) continue;
    const existing = index.get(parent);
    if (existing === undefined) index.set(parent, [...children]);
    else existing.push(...children);
  }
  return index;
}

/**
 * Maps each spatial container express id to the element express ids contained
 * in it, by walking every `IfcRelContainedInSpatialStructure` line.
 */
function buildContainmentIndex(reader: SpfReader): Map<number, number[]> {
  const index = new Map<number, number[]>();
  for (const relId of reader.getLinesOfType(WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const rel = reader.getLine<Record<string, unknown>>(relId);
    if (rel === null) continue;
    const structure = refId(rel['RelatingStructure']);
    if (structure === undefined) continue;
    const elements = refList(rel['RelatedElements']);
    const existing = index.get(structure);
    if (existing === undefined) index.set(structure, [...elements]);
    else existing.push(...elements);
  }
  return index;
}

function readNode(
  reader: SpfReader,
  expressId: number,
  scale: number,
  aggregates: Map<number, number[]>,
  containment: Map<number, number[]>,
  visited: Set<number>
): SpatialNode | null {
  if (visited.has(expressId)) return null;
  visited.add(expressId);

  const category = CATEGORY_BY_TYPE.get(reader.getLineType(expressId));
  if (category === undefined) return null;

  const line = reader.getLine<Record<string, unknown>>(expressId);
  if (line === null) return null;

  const children: SpatialNode[] = [];
  for (const childId of aggregates.get(expressId) ?? []) {
    const child = readNode(reader, childId, scale, aggregates, containment, visited);
    if (child !== null) children.push(child);
  }

  let elevation: number | undefined;
  if (category === 'STOREY') {
    const raw = (line['Elevation'] as IfcValue | null | undefined)?.value;
    // Writer emits Elevation in metres; scale converts file units → metres,
    // then ×1000 yields mm to match the BimDocument input contract.
    if (typeof raw === 'number') elevation = raw * scale * 1000;
  }

  return {
    expressId,
    guid: readGuid(line),
    name: readName(reader, line),
    category,
    elevation,
    children,
    containedElements: containment.get(expressId) ?? [],
  };
}

/**
 * Reconstructs the spatial-structure tree from `IfcRelAggregates` and attaches
 * the members of each node from {@link buildSpatialIndex}. Walks top-down
 * from the single `IfcProject`. Returns `null` when no `IfcProject` is present.
 *
 * @param scale metres-per-file-unit; storey elevations are scaled to mm as
 *   `Elevation × scale × 1000` to match the `BimDocument` input contract.
 */
export function buildSpatialTree(
  reader: SpfReader,
  scale: number,
  index: SpatialIndex = buildSpatialIndex(reader)
): SpatialNode | null {
  const projectIds = reader.getLinesOfType(WebIFC.IFCPROJECT);
  const rootId = projectIds[0];
  if (rootId === undefined) return null;

  return readNode(reader, rootId, scale, index.aggregates, index.members, new Set<number>());
}

/** The `IfcRelAggregates` and element membership indexes of one file, read once. */
export interface SpatialIndex {
  readonly aggregates: Map<number, number[]>;
  /**
   * Spatial structure express id → the element express ids directly in it:
   * its `IfcRelContainedInSpatialStructure` elements, then each `IfcSpace`
   * that it aggregates and that no relation contains. IFC places a space in
   * its storey, building or site by `IfcRelAggregates`.
   */
  readonly members: Map<number, number[]>;
}

export function buildSpatialIndex(reader: SpfReader): SpatialIndex {
  const aggregates = buildAggregatesIndex(reader);
  const members = buildContainmentIndex(reader);
  const contained = new Set([...members.values()].flat());
  const spaces = new Set(reader.getLinesIncludingSubtypes(WebIFC.IFCSPACE));
  for (const [parent, children] of aggregates) {
    for (const child of children) {
      if (!spaces.has(child) || contained.has(child)) continue;
      const existing = members.get(parent);
      if (existing === undefined) members.set(parent, [child]);
      else existing.push(child);
    }
  }
  return { aggregates, members };
}

/**
 * Returns a flat map of element express id → spatial-structure express id,
 * from the membership index of {@link buildSpatialIndex}. When an element
 * appears in multiple containment relations, the last one wins.
 */
export function buildElementContainmentMap(
  reader: SpfReader,
  index: SpatialIndex = buildSpatialIndex(reader)
): Map<number, number> {
  const map = new Map<number, number>();
  for (const [structure, elements] of index.members) {
    for (const elementId of elements) map.set(elementId, structure);
  }
  return map;
}
