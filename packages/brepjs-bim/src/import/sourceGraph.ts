import * as WebIFC from 'web-ifc';
import type { IfcGuid } from '../identity/ifcGuid.js';
import { issue, type ValidationIssue } from '../validation/severity.js';
import {
  readPropertyDefinition,
  resolveMaterial,
  refList,
  refValue,
  stringValue,
} from './dataRead.js';
import type {
  ImportedClassificationAssociation,
  ImportedClassificationReference,
  ImportedRelationship,
  ImportedStyleAssignment,
  ImportedTypeDefinition,
  ImportedPlacement,
  ImportedMaterial,
  ImportedPset,
} from './importedModel.js';
import { composeWorldMatrix } from './placement.js';
import type { SpfReader } from './spfReader.js';

type Line = Record<string, unknown>;

export function sourcePlacement(
  reader: SpfReader,
  id: number | undefined,
  scale: number,
  diagnostics: ValidationIssue[]
): ImportedPlacement | null {
  if (id === undefined) return null;
  const line = reader.getLine<Line>(id);
  const ifcClass = reader.typeNameOf(id);
  let matrix: ReturnType<typeof composeWorldMatrix> = null;
  try {
    if (ifcClass === 'IFCLOCALPLACEMENT') matrix = composeWorldMatrix(reader, id, scale);
  } catch {
    // The recursive composer can overflow the stack on a very deep PlacementRelTo chain.
  }
  if (!matrix)
    diagnostics.push(
      issue('warning', 'UNRESOLVED_PLACEMENT', 'Cannot resolve the source placement to World', id, {
        ifcClass,
      })
    );
  return {
    expressId: id,
    ifcClass,
    parentPlacementExpressId: refValue(line?.['PlacementRelTo']),
    relativePlacementExpressId: refValue(line?.['RelativePlacement']),
    worldMatrix: matrix,
  };
}

function readAssociation(
  reader: SpfReader,
  relation: number,
  target: number,
  diagnostics: ValidationIssue[]
): ImportedClassificationAssociation {
  const references: ImportedClassificationReference[] = [];
  const seen = new Set<number>();
  let id: number | undefined = target;
  while (id !== undefined && !seen.has(id)) {
    seen.add(id);
    const line = reader.getLine<Line>(id);
    if (line === null) break;
    const text = (key: string) => stringValue(reader, line[key]);
    const kind = reader.getLineType(id);
    if (kind === WebIFC.IFCCLASSIFICATION) {
      return {
        expressId: relation,
        targetExpressId: target,
        references,
        system: {
          expressId: id,
          name: text('Name'),
          edition: text('Edition'),
          source: text('Source'),
          description: text('Description'),
          editionDate: text('EditionDate'),
          location: text('Specification') ?? text('Location'),
        },
      };
    }
    if (kind !== WebIFC.IFCCLASSIFICATIONREFERENCE) break;
    references.push({
      expressId: id,
      code: text('Identification') ?? text('ItemReference'),
      name: text('Name'),
      location: text('Location'),
      description: text('Description'),
    });
    id = refValue(line['ReferencedSource']);
  }
  diagnostics.push(
    issue(
      'warning',
      'UNRESOLVED_CLASSIFICATION',
      'Classification reference has no resolvable source system',
      relation,
      { target, unresolved: id }
    )
  );
  return { expressId: relation, targetExpressId: target, references, system: null };
}

// The EXPRESS attribute order and cardinality differ between relationship types.
// Keep ordered RelatedObjects for IfcRelNests exactly as supplied.
const ENDPOINTS: ReadonlyMap<number, readonly [string, string]> = new Map([
  [WebIFC.IFCRELSPACEBOUNDARY, ['RelatingSpace', 'RelatedBuildingElement']],
  [WebIFC.IFCRELCOVERSBLDGELEMENTS, ['RelatingBuildingElement', 'RelatedCoverings']],
  [WebIFC.IFCRELASSIGNSTOGROUP, ['RelatingGroup', 'RelatedObjects']],
  [WebIFC.IFCRELCONNECTSELEMENTS, ['RelatingElement', 'RelatedElement']],
  [WebIFC.IFCRELCONNECTSPATHELEMENTS, ['RelatingElement', 'RelatedElement']],
  [WebIFC.IFCRELAGGREGATES, ['RelatingObject', 'RelatedObjects']],
  [WebIFC.IFCRELNESTS, ['RelatingObject', 'RelatedObjects']],
  [WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE, ['RelatingStructure', 'RelatedElements']],
  [WebIFC.IFCRELVOIDSELEMENT, ['RelatingBuildingElement', 'RelatedOpeningElement']],
  [WebIFC.IFCRELFILLSELEMENT, ['RelatingOpeningElement', 'RelatedBuildingElement']],
  [WebIFC.IFCRELDEFINESBYTYPE, ['RelatingType', 'RelatedObjects']],
  [WebIFC.IFCRELDEFINESBYPROPERTIES, ['RelatingPropertyDefinition', 'RelatedObjects']],
  [WebIFC.IFCRELASSOCIATESCLASSIFICATION, ['RelatingClassification', 'RelatedObjects']],
  [WebIFC.IFCRELASSOCIATESMATERIAL, ['RelatingMaterial', 'RelatedObjects']],
]);

function numeric(value: unknown): number | undefined {
  if (typeof value !== 'object' || !value || !('value' in value)) return undefined;
  return typeof value.value === 'number' && Number.isFinite(value.value) ? value.value : undefined;
}

/** Unwraps IfcPresentationStyleAssignment, which every IFC2X3 styled item uses. */
function surfaceStyleIds(reader: SpfReader, targetId: number): number[] {
  if (reader.getLineType(targetId) !== WebIFC.IFCPRESENTATIONSTYLEASSIGNMENT) return [targetId];
  return refList(reader.getLine<Line>(targetId)?.['Styles']).filter(
    (id) => reader.getLineType(id) === WebIFC.IFCSURFACESTYLE
  );
}

function surfaceAppearance(
  reader: SpfReader,
  styleId: number,
  diagnostics: ValidationIssue[]
): ImportedStyleAssignment['surfaces'] {
  const style = reader.getLine<Line>(styleId);
  const surfaces = [];
  for (const id of refList(style?.['Styles'])) {
    const rendering = reader.getLine<Line>(id);
    const colourId = refValue(rendering?.['SurfaceColour']);
    const colour = colourId === undefined ? null : reader.getLine<Line>(colourId);
    const r = numeric(colour?.['Red']),
      g = numeric(colour?.['Green']),
      b = numeric(colour?.['Blue']);
    if (r === undefined || g === undefined || b === undefined) {
      diagnostics.push(
        issue('warning', 'UNSUPPORTED_STYLE', 'Cannot read surface rendering', id, { styleId })
      );
      continue;
    }
    surfaces.push({
      expressId: styleId,
      name: stringValue(reader, style?.['Name']),
      r,
      g,
      b,
      transparency: numeric(rendering?.['Transparency']),
    });
  }
  if (!surfaces.length)
    diagnostics.push(
      issue('warning', 'UNRESOLVED_STYLE', 'Style has no supported surface rendering', styleId)
    );
  return surfaces;
}

export function readSourceGraph(reader: SpfReader, diagnostics: ValidationIssue[], scale: number) {
  const materials = new Map<number, ImportedMaterial>();
  const relationships: ImportedRelationship[] = [];
  const classifications = new Map<number, ImportedClassificationAssociation[]>();
  const memberships = new Map<number, number>();
  const psets = new Map<number, ImportedPset[]>();
  const materialIds = new Map<number, number>();
  const openings = new Map<number, number[]>();
  const fills = new Map<number, number>();
  const append = <T>(map: Map<number, T[]>, id: number, value: T) => {
    const entries = map.get(id);
    if (entries) entries.push(value);
    else map.set(id, [value]);
  };
  for (const id of reader.getLinesIncludingSubtypes(WebIFC.IFCRELATIONSHIP)) {
    const kind = reader.getLineType(id);
    const ifcClass = reader.typeNameOf(id);
    const line = reader.getLine<Line>(id);
    const endpoints = ENDPOINTS.get(kind);
    if (line === null || endpoints === undefined) {
      diagnostics.push(
        issue(
          'warning',
          'UNSUPPORTED_RELATIONSHIP',
          'Unsupported or unresolved IFC relationship',
          id,
          { ifcClass }
        )
      );
      continue;
    }
    const relating = refValue(line[endpoints[0]]);
    const rawRelated = line[endpoints[1]];
    const related = refList(Array.isArray(rawRelated) ? rawRelated : [rawRelated]);
    if (
      relating === undefined ||
      !related.length ||
      (Array.isArray(rawRelated) && rawRelated.length !== related.length)
    ) {
      diagnostics.push(
        issue(
          'warning',
          'INVALID_RELATIONSHIP_ENDPOINT',
          'Relationship requires identifiable endpoints',
          id,
          { ifcClass }
        )
      );
      continue;
    }
    const text = (key: string) => stringValue(reader, line[key]);
    relationships.push({
      name: text('Name'),
      description: text('Description'),
      relatingConnectionType: text('RelatingConnectionType'),
      relatedConnectionType: text('RelatedConnectionType'),
      physicalOrVirtualBoundary: text('PhysicalOrVirtualBoundary'),
      internalOrExternalBoundary: text('InternalOrExternalBoundary'),
      expressId: id,
      ifcClass,
      guid: (stringValue(reader, line['GlobalId']) ?? '') as IfcGuid,
      relating,
      related,
    });
    for (const endpoint of [relating, ...related]) {
      if (!reader.getLineType(endpoint))
        diagnostics.push(
          issue(
            'warning',
            'UNRESOLVED_RELATIONSHIP_ENDPOINT',
            'Referenced entity does not exist',
            id,
            { endpoint }
          )
        );
    }
    if (kind === WebIFC.IFCRELVOIDSELEMENT)
      for (const child of related) append(openings, relating, child);
    if (kind === WebIFC.IFCRELFILLSELEMENT)
      for (const filler of related) fills.set(filler, relating);
    if (kind === WebIFC.IFCRELDEFINESBYPROPERTIES) {
      const definition = readPropertyDefinition(reader, relating, diagnostics);
      if (definition) for (const subject of related) append(psets, subject, definition);
    }
    if (kind === WebIFC.IFCRELASSOCIATESMATERIAL) {
      for (const subject of related)
        if (!materialIds.has(subject)) materialIds.set(subject, relating);
      if (materials.has(relating)) continue;
      const material = resolveMaterial(reader, relating, scale);
      if (material) materials.set(relating, material);
      else
        diagnostics.push(
          issue(
            'warning',
            'UNSUPPORTED_MATERIAL',
            'Could not retain the associated source material',
            relating,
            { relation: id }
          )
        );
    }
    if (kind === WebIFC.IFCRELASSOCIATESCLASSIFICATION) {
      const association = readAssociation(reader, id, relating, diagnostics);
      for (const subject of related) append(classifications, subject, association);
    }
    if (kind === WebIFC.IFCRELDEFINESBYTYPE) {
      for (const subject of related) {
        if (memberships.has(subject))
          diagnostics.push(
            issue(
              'warning',
              'MULTIPLE_TYPE_MEMBERSHIPS',
              'Multiple type relationships on one occurrence',
              id,
              { subject }
            )
          );
        else memberships.set(subject, relating);
      }
    }
  }

  const types = readTypes(reader, classifications, diagnostics);
  for (const [subject, typeId] of memberships) {
    if (!types.has(typeId))
      diagnostics.push(
        issue(
          'warning',
          'UNRESOLVED_TYPE_MEMBERSHIP',
          'The referenced source type could not be read',
          subject,
          { typeId }
        )
      );
  }
  return {
    relationships,
    memberships,
    types,
    classifications,
    styles: readStyles(reader, diagnostics),
    materials,
    psets,
    materialIds,
    openings,
    fills,
  };
}

function readTypes(
  reader: SpfReader,
  classifications: ReadonlyMap<number, ImportedClassificationAssociation[]>,
  diagnostics: ValidationIssue[]
) {
  const types = new Map<number, ImportedTypeDefinition>();
  for (const id of reader.getLinesIncludingSubtypes(WebIFC.IFCTYPEOBJECT)) {
    const line = reader.getLine<Line>(id);
    if (line === null) {
      diagnostics.push(issue('warning', 'UNRESOLVED_TYPE', 'Could not read source type', id));
      continue;
    }
    const text = (key: string) => stringValue(reader, line[key]);
    types.set(id, {
      expressId: id,
      ifcClass: reader.typeNameOf(id),
      guid: (text('GlobalId') ?? '') as IfcGuid,
      name: text('Name'),
      description: text('Description'),
      predefinedType: text('PredefinedType'),
      elementType: text('ElementType'),
      psets: refList(line['HasPropertySets']).flatMap(
        (ref) => readPropertyDefinition(reader, ref, diagnostics) ?? []
      ),
      classifications: classifications.get(id) ?? [],
    });
  }

  return types;
}
function readStyles(reader: SpfReader, diagnostics: ValidationIssue[]) {
  const styles: ImportedStyleAssignment[] = [];
  for (const id of reader.getLinesOfType(WebIFC.IFCSTYLEDITEM)) {
    const line = reader.getLine<Line>(id);
    const item = refValue(line?.['Item']);
    const targets = refList(line?.['Styles']);
    if (item !== undefined && targets.length)
      styles.push({
        expressId: id,
        itemExpressId: item,
        styleExpressIds: targets,
        surfaces: targets
          .flatMap((target) => surfaceStyleIds(reader, target))
          .flatMap((styleId) => surfaceAppearance(reader, styleId, diagnostics)),
      });
    else
      diagnostics.push(
        issue(
          'warning',
          'UNRESOLVED_STYLE',
          'Could not resolve the styled item or style assignments',
          id
        )
      );
  }
  return styles;
}
