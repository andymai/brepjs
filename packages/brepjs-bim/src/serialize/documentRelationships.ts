import { err, ok, type Result } from 'brepjs';
import { ifcError, type BimError } from '../errors/bimError.js';
import { deriveIfcGuidSync } from '../identity/guidDerivation.js';
import type { RecordRef } from '../identity/recordRef.js';
import { writeRelNests } from '../ifc-writer/assemblyWriter.js';
import {
  writeRelConnectsElements,
  writeRelConnectsPathElements,
} from '../ifc-writer/connectivityWriter.js';
import { writeRelAssignsToGroup } from '../ifc-writer/groupWriter.js';
import type { IfcWriter } from '../ifc-writer/ifcWriter.js';
import { writeMaterialLayerSet, writeMaterialSimple } from '../ifc-writer/materialWriter.js';
import {
  writeRelAggregates,
  writeRelContainedInSpatialStructure,
} from '../ifc-writer/relWriter.js';
import { writeRelSpaceBoundary } from '../ifc-writer/spaceWriter.js';
import { relationshipEnds } from '../model/documentGraph.js';
import type { AnyBimElement } from '../types/bimTypes.js';
import type { BimRelationship } from '../types/relationships.js';

/** Emit document edges after their products exist. Never drop a missing endpoint or reorder a list. */
export function writeDocumentRelationships(
  w: IfcWriter,
  owner: number,
  edges: readonly BimRelationship[],
  ids: ReadonlyMap<RecordRef, number>,
  elements: readonly AnyBimElement[]
): Result<void, BimError> {
  const materials = new Map<string, number>();
  const spaces = new Set(elements.filter((el) => el.category === 'SPACE').map((el) => el.localId));
  const layerAxes = new Map(
    elements.map((el) => [
      el.localId,
      el.category === 'SLAB' || el.category === 'ROOF' || el.category === 'COVERING'
        ? ('AXIS3' as const)
        : ('AXIS2' as const),
    ])
  );
  for (const edge of edges) {
    const endpoints: number[] = [];
    for (const ref of relationshipEnds(edge)) {
      const id = ids.get(ref);
      if (id === undefined)
        return err(
          ifcError(
            'IFC_RELATIONSHIP_ENDPOINT_MISSING',
            'A relationship endpoint was not emitted',
            undefined,
            { relationship: edge.localId, endpoint: ref, kind: edge.kind }
          )
        );
      endpoints.push(id);
    }
    if (
      edge.kind === 'ASSOCIATES_CLASSIFICATION' ||
      edge.kind === 'VOIDS' ||
      edge.kind === 'FILLS_OPENING'
    )
      continue;
    if (edge.kind === 'ASSOCIATES_MATERIAL') {
      if (edge.materialLayers?.length) {
        const axes = new Set(edge.relatedObjects.map((ref) => layerAxes.get(ref)));
        const [axis] = axes;
        if (!axis || axes.size !== 1)
          return err(
            ifcError(
              'IFC_INCOMPATIBLE_LAYER_AXES',
              'A layered material assignment requires a common direction',
              undefined,
              { relationship: edge.localId }
            )
          );
        writeMaterialLayerSet(
          w,
          edge.guid,
          owner,
          {
            kind: 'LAYER_SET',
            layers: edge.materialLayers,
            layerSetName: edge.layerSetName ?? edge.materialName,
          },
          endpoints,
          axis
        );
      } else {
        writeMaterialSimple(w, edge.guid, owner, edge.materialName, endpoints, materials);
      }
      continue;
    }
    const [from, ...targets] = endpoints;
    const first = targets[0];
    if (from === undefined || first === undefined)
      return err(
        ifcError(
          'IFC_EMPTY_RELATIONSHIP',
          'A relationship requires a parent and at least one child',
          undefined,
          { relationship: edge.localId }
        )
      );
    switch (edge.kind) {
      case 'COVERS_ELEMENT':
      case 'AGGREGATES':
        writeRelAggregates(w, edge.guid, owner, from, targets);
        break;
      case 'NESTS':
        writeRelNests(w, edge.guid, owner, from, targets);
        break;
      case 'CONTAINED_IN': {
        // SPS007 forbids spatial containment of a space: IFC decomposes a
        // spatial structure into its spaces with IfcRelAggregates instead.
        const elementIds: number[] = [];
        const spaceIds: number[] = [];
        edge.relatedElements.forEach((ref, i) => {
          const id = targets[i];
          if (id !== undefined) (spaces.has(ref) ? spaceIds : elementIds).push(id);
        });
        if (elementIds.length)
          writeRelContainedInSpatialStructure(w, edge.guid, owner, from, elementIds);
        if (spaceIds.length)
          writeRelAggregates(
            w,
            deriveIfcGuidSync(`rel-space-decomposition:${edge.guid}`),
            owner,
            from,
            spaceIds
          );
        break;
      }
      case 'ASSIGNS_TO_GROUP':
        writeRelAssignsToGroup(w, edge.guid, owner, from, targets);
        break;
      case 'SPACE_BOUNDARY':
        writeRelSpaceBoundary(w, edge.guid, owner, from, first, edge.connectionType);
        break;
      case 'CONNECTS_ELEMENTS':
        writeRelConnectsElements(w, edge.guid, owner, from, first, edge.description ?? null);
        break;
      case 'CONNECTS_PATH_ELEMENTS':
        writeRelConnectsPathElements(
          w,
          edge.guid,
          owner,
          from,
          first,
          edge.relatingConnectionType,
          edge.relatedConnectionType,
          edge.description ?? null
        );
        break;
      default: {
        const unknown: never = edge;
        return err(
          ifcError('IFC_UNSUPPORTED_RELATIONSHIP', 'Unsupported document relationship', unknown)
        );
      }
    }
  }
  return ok(undefined);
}
