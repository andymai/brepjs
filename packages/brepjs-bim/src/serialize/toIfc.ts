import { isIfcSchema } from '../ifc-writer/schemaVersion.js';
import { checkExchangeSemantics, occurrenceFields } from './occurrenceSemantics.js';
import { storeyElevations } from '../model/storeyElevations.js';
import { placementSchedule, writeDocumentPlacements } from './documentPlacements.js';
import type { BimDocument } from '../model/bimDocument.js';
import type { BimModelMeta } from '../ifc-writer/headerWriter.js';
import { IfcWriter } from '../ifc-writer/ifcWriter.js';
import {
  writeHeader,
  writeGeometricSubContext,
  writeMapConversion,
} from '../ifc-writer/headerWriter.js';
import {
  writeProject,
  writeSite,
  writeBuilding,
  writeStorey,
  writeWallEntity,
  writeSlabEntity,
  writeBeamEntity,
  writeColumnEntity,
} from '../ifc-writer/entityWriter.js';
import { writeSpaceEntity } from '../ifc-writer/spaceWriter.js';
import { writeRoofEntity } from '../ifc-writer/roofWriter.js';
import { writeCurtainWall, writeBodyProduct } from '../ifc-writer/curtainWallWriter.js';
import { writeFootingEntity, writePileEntity } from '../ifc-writer/foundationWriter.js';
import { writeStairAssembly, writeRampAssembly } from '../ifc-writer/stairWriter.js';
import { writeRailingEntity } from '../ifc-writer/railingWriter.js';
import { writeCoveringEntity } from '../ifc-writer/coveringWriter.js';
import { writeElementAssemblyEntity } from '../ifc-writer/assemblyWriter.js';
import {
  writeBridge,
  writeBridgePart,
  writeEarthworksFillEntity,
} from '../ifc-writer/infrastructureWriter.js';
import { writeZoneEntity, writeSystemEntity } from '../ifc-writer/groupWriter.js';
import { writeWallAxisRepresentation } from '../ifc-writer/tessellationWriter.js';
import { prepareBodyEncodings, applyBodyStyle } from './bodyRepresentation.js';
import { writeDocumentRelationships } from './documentRelationships.js';
import {
  writeClassificationAssignments,
  type ClassificationAssignment,
} from '../ifc-writer/classificationWriter.js';
import {
  writeWallCommonPset,
  writeManufacturerPset,
  writeWallBaseQuantities,
  writeWallBodyQuantities,
  writeSlabCommonPset,
  writeSlabBaseQuantities,
  writeBeamCommonPset,
  writeBeamBaseQuantities,
  writeColumnCommonPset,
  writeColumnBaseQuantities,
  writeSpaceCommonPset,
  writeSpaceBaseQuantities,
  writeRoofCommonPset,
  writeRoofBaseQuantities,
  writeCurtainWallCommonPset,
  writeFootingCommonPset,
  writeFootingBaseQuantities,
  writePileCommonPset,
  writePileBaseQuantities,
  writeStairCommonPset,
  writeRampCommonPset,
  writeRailingCommonPset,
  writeCoveringCommonPset,
  resolveDensityKgM3,
} from '../ifc-writer/psetWriter.js';
import {
  writeOpeningGeometry,
  writeRectangularOpening,
  writeDoorEntity,
  writeWindowEntity,
  writeRelVoidsElement,
  writeRelFillsElement,
  writeDoorCommonPset,
  writeWindowCommonPset,
} from '../ifc-writer/openingWriter.js';
import { writeProxyEntity } from '../ifc-writer/proxyWriter.js';
import { writeTypeDefinitions } from './typeDefinitions.js';
import { toIfcLengthM } from '../units/units.js';
import { checkGeometryValidity } from '../validation/geometryValidity.js';
import type { BimError } from '../errors/bimError.js';
import { ifcError } from '../errors/bimError.js';
import type { Result } from 'brepjs';
import { err, ok } from 'brepjs';
import type { RecordRef } from '../identity/recordRef.js';
import type {
  AnyBimElement,
  BimElement,
  WallOpeningSpec,
  SlabOpeningSpec,
} from '../types/bimTypes.js';
import { isWallOpening, isSlabOpening } from '../types/bimTypes.js';
import type { BimRelationship } from '../types/relationships.js';
import { checkReferentialIntegrity } from '../validation/referentialIntegrity.js';
import { checkSchema } from '../validation/schemaCheck.js';
import { checkRoundTrip } from '../validation/roundTrip.js';
import { checkGherkinRules } from '../validation/gherkinChecks.js';
import {
  hasErrors,
  issue,
  type ValidationReport,
  type ValidationIssue,
} from '../validation/severity.js';
import { bodySolids, measureBodyMaterial } from '../types/body.js';
import { deriveWallQuantities } from './wallQuantities.js';

type BodyElement = Extract<AnyBimElement, { representation: 'BODY' }>;

function writeMaterialQuantities(
  element: BodyElement,
  issues: ValidationIssue[],
  write: (netVolumeM3: number) => void
): void {
  const measured = measureBodyMaterial(element.geometry.solids);
  if (measured.ok) write(measured.value / 1_000_000_000);
  else
    issues.push(
      issue(
        'warning',
        'BODY_QUANTITY_OMITTED',
        'Could not measure the retained material',
        element.localId,
        { guid: element.guid, cause: measured.error }
      )
    );
}

export async function toIfc(
  model: BimDocument,
  meta: BimModelMeta
): Promise<Result<Uint8Array, BimError>> {
  const delivered = await toIfcValidated(model, meta);
  return delivered.ok ? ok(delivered.value.bytes) : delivered;
}

interface SerializedIfc {
  readonly bytes: Uint8Array;
  readonly issues: readonly ValidationIssue[];
}

async function serializeIfc(
  model: BimDocument,
  meta: BimModelMeta
): Promise<Result<SerializedIfc, BimError>> {
  try {
    return await writeDocument(model, meta);
  } catch (cause) {
    return err(ifcError('IFC_WRITE_FAILED', 'Could not encode the document', cause));
  }
}

async function writeDocument(
  model: BimDocument,
  meta: BimModelMeta
): Promise<Result<SerializedIfc, BimError>> {
  if (meta.ifcSchema !== undefined && !isIfcSchema(meta.ifcSchema))
    return err(
      ifcError('IFC_UNSUPPORTED_SCHEMA', 'Unsupported exchange schema', undefined, {
        schema: meta.ifcSchema,
      })
    );
  const revision = model.revision;
  const issues: ValidationIssue[] = [];
  const project = model.getProject();
  if (!project) {
    return err(ifcError('NO_PROJECT', 'BimDocument has no project — call model.init() first'));
  }
  const live = model.record(project.localId);
  if (!live.ok) return live;
  const elements = model.getAllElements();
  const relationships = model.getAllRelationships();
  if ((meta.ifcSchema ?? 'IFC4') !== 'IFC4X3') {
    const civil = elements.find(
      (el) =>
        el.category === 'BRIDGE' ||
        el.category === 'BRIDGE_PART' ||
        el.category === 'EARTHWORKS_FILL'
    );
    if (civil) {
      const edge = relationships.find(
        (edge) => edge.kind === 'CONTAINED_IN' && edge.relatingStructure === civil.localId
      );
      return err(
        ifcError(
          'IFC4X3_REQUIRED',
          'Bridge, Bridge Part, and Earthworks Fill entities require IFC4X3 serialization',
          undefined,
          {
            record: civil.localId,
            ...(edge?.kind === 'CONTAINED_IN'
              ? { container: edge.relatingStructure, children: edge.relatedElements }
              : {}),
          }
        )
      );
    }
  }
  const schedule = placementSchedule(elements);
  if (!schedule.ok) return schedule;
  const unsupportedStandalone = elements.find(
    (element) => element.category === 'SIGN' && (meta.ifcSchema ?? 'IFC4') === 'IFC4'
  );
  if (unsupportedStandalone) {
    const dependent = schedule.value.find(
      (entry) => entry.parent === unsupportedStandalone.localId
    );
    if (dependent)
      return err(
        ifcError(
          'IFC_UNREPRESENTABLE_PLACEMENT_PARENT',
          'Authored placement parent has no supported IFC encoding',
          undefined,
          { record: dependent.record, parent: dependent.parent }
        )
      );
    return err(
      ifcError(
        'IFC_UNSUPPORTED_CLASSIFICATION',
        `Standalone ${unsupportedStandalone.category} export has no qualified IFC encoding`,
        undefined,
        { localId: unsupportedStandalone.localId, category: unsupportedStandalone.category }
      )
    );
  }

  const semantics = checkExchangeSemantics(model, meta);
  if (!semantics.ok) return semantics;
  const integrity = checkReferentialIntegrity(model);
  if (hasErrors(integrity)) {
    return err(
      ifcError(
        'INTEGRITY_FAILURE',
        'Model failed referential integrity check',
        integrity.issues.filter((i) => i.severity === 'error')
      )
    );
  }

  issues.push(...integrity.issues);
  const authorName = [meta.author?.givenName, meta.author?.familyName]
    .filter((p): p is string => Boolean(p))
    .join(' ');
  const writerResult = await IfcWriter.create(meta.mvdViewDefinition, meta.ifcSchema, {
    author: authorName,
    organization: meta.organizationName,
  });
  if (!writerResult.ok) return writerResult;
  using w = writerResult.value;
  if (model.revision !== revision)
    return err(
      ifcError(
        'DOCUMENT_CHANGED_DURING_EXPORT',
        'Document changed during IFC writer initialization'
      )
    );
  // Scope writer-minted GUIDs (psets/quantities/rels) to this model.
  w.setModelScope(project.guid);

  const walls = model.getWalls();
  const slabs = model.getSlabs();
  const beams = model.getBeams();
  const bridges = model.getBridges();
  const bridgeParts = model.getBridgeParts();
  const earthworksFills = model.getEarthworksFills();
  const columns = model.getColumns();
  const doors = model.getDoors();
  const windows = model.getWindows();
  const proxies = model.getProxies();
  const spaces = model.getSpaces();
  const roofs = model.getRoofs();
  const curtainWalls = model.getCurtainWalls();
  const footings = model.getFootings();
  const piles = model.getPiles();
  const stairs = model.getStairs();
  const ramps = model.getRamps();
  const railings = model.getRailings();
  const coverings = model.getCoverings();
  const assemblies = model.getElementAssemblies();
  const zones = model.getZones();
  const systems = model.getSystems();

  const plan = prepareBodyEncodings(model, elements);
  if (!plan.ok) return plan;
  const writeBody = plan.value;

  const { ownerHistoryId, geomContextId, geomSubContextId, unitAssignmentId, lengthUnitId } =
    writeHeader(w, meta);

  // Georeference the model context when the project declares a CRS (GRF003).
  if (project.spec.crs !== undefined) {
    writeMapConversion(w, project.spec.crs, geomContextId, lengthUnitId);
  }

  const densityByElement = buildDensityMap(relationships);

  const idMap = new Map<RecordRef, number>();
  const placementOf = writeDocumentPlacements(w, schedule.value);

  const projectExpressId = writeProject(
    w,
    project.guid,
    project.spec.name,
    ownerHistoryId,
    unitAssignmentId,
    geomContextId
  );
  idMap.set(project.localId, projectExpressId);

  for (const el of elements) {
    if (el.category !== 'SITE') continue;
    const placementId = placementOf(el.localId);
    const { entityId } = writeSite(w, el.guid, el.spec, ownerHistoryId, placementId);
    idMap.set(el.localId, entityId);
  }

  for (const bridge of bridges) {
    const placementId = placementOf(bridge.localId);
    const { entityId } = writeBridge(w, bridge.guid, bridge.spec, ownerHistoryId, placementId);
    idMap.set(bridge.localId, entityId);
  }

  for (const part of bridgeParts) {
    const placementId = placementOf(part.localId);
    const { entityId } = writeBridgePart(w, part.guid, part.spec, ownerHistoryId, placementId);
    idMap.set(part.localId, entityId);
  }

  for (const el of elements) {
    if (el.category !== 'BUILDING') continue;
    const placementId = placementOf(el.localId);
    const { entityId } = writeBuilding(w, el.guid, el.spec.name, ownerHistoryId, placementId);
    idMap.set(el.localId, entityId);
  }

  const elevations = storeyElevations(model);
  for (const el of elements) {
    if (el.category !== 'STOREY') continue;
    const height = elevations.get(el.localId);
    const localZ = el.placement?.kind === 'LOCAL_FRAME' ? el.placement.frame.origin[2] : undefined;
    // IFC4 requires the optional building-relative height to agree with local placement Z.
    const elevation =
      meta.ifcSchema !== 'IFC4X3' &&
      height !== undefined &&
      localZ !== undefined &&
      Math.abs(height - localZ) <= 1e-6
        ? localZ
        : undefined;
    const placementId = placementOf(el.localId);
    const { entityId } = writeStorey(
      w,
      el.guid,
      el.spec.name,
      elevation,
      ownerHistoryId,
      placementId
    );
    idMap.set(el.localId, entityId);
  }

  const openingsByWall = new Map<RecordRef, WallOpeningSpec[]>();
  for (const rel of relationships) {
    if (rel.kind !== 'VOIDS' || rel.hostCategory !== 'WALL') continue;
    const opening = elements.find((el) => el.localId === rel.openingLocalId);
    if (opening === undefined || opening.category !== 'OPENING')
      return err(
        ifcError('UNSUPPORTED_OPENING_DEFINITION', 'Void relationship requires an Opening')
      );
    if (!isWallOpening(opening.spec))
      return err(ifcError('UNSUPPORTED_OPENING_DEFINITION', 'Unsupported wall Opening'));
    const list = openingsByWall.get(rel.hostLocalId) ?? [];
    list.push(opening.spec);
    openingsByWall.set(rel.hostLocalId, list);
  }

  const openingsBySlab = new Map<RecordRef, SlabOpeningSpec[]>();
  for (const rel of relationships) {
    if (rel.kind !== 'VOIDS' || rel.hostCategory !== 'SLAB') continue;
    const opening = elements.find((el) => el.localId === rel.openingLocalId);
    if (opening === undefined || opening.category !== 'OPENING')
      return err(
        ifcError('UNSUPPORTED_OPENING_DEFINITION', 'Void relationship requires an Opening')
      );
    if (!isSlabOpening(opening.spec))
      return err(ifcError('UNSUPPORTED_OPENING_DEFINITION', 'Unsupported slab Opening'));
    const list = openingsBySlab.get(rel.hostLocalId) ?? [];
    list.push(opening.spec);
    openingsBySlab.set(rel.hostLocalId, list);
  }

  let axisContextId: number | undefined;
  for (const [i, wall] of walls.entries()) {
    const productPlacement = placementOf(wall.localId);
    const bodyQuantities = deriveWallQuantities({
      spec: wall.spec,
      solids: bodySolids(wall.geometry),
    });

    // A Wall keeps its spec after a Body replacement, so the spec alone does not prove the length.
    let axisId: number | undefined;
    if (wall.spec !== null && model.isRecipeQuantityEligible(wall.localId)) {
      axisContextId ??= writeGeometricSubContext(w, geomContextId, 'Axis');
      axisId = writeWallAxisRepresentation(w, wall.spec.length, axisContextId);
    }
    const { localPlacementId, productDefinitionShapeId } = writeBody(
      w,
      wall,
      geomSubContextId,
      productPlacement,
      axisId
    );
    const wallExpressId = writeWallEntity(
      w,
      wall.guid,
      `Wall ${i + 1}`,
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, wall)
    );
    idMap.set(wall.localId, wallExpressId);
    if (wall.spec !== null) writeWallCommonPset(w, ownerHistoryId, wallExpressId, wall.spec);
    if (wall.spec !== null) writeManufacturerPset(w, ownerHistoryId, wallExpressId, wall.spec);
    if (!bodyQuantities.ok) {
      issues.push(
        issue(
          'warning',
          'WALL_QUANTITY_OMITTED',
          'Wall quantities omitted because occupied material volume could not be measured',
          wall.localId,
          { guid: wall.guid, cause: bodyQuantities.error }
        )
      );
    } else if (wall.spec !== null && model.isRecipeQuantityEligible(wall.localId)) {
      writeWallBaseQuantities(
        w,
        ownerHistoryId,
        wallExpressId,
        wall.spec,
        openingsByWall.get(wall.localId) ?? [],
        bodyQuantities.value.netVolumeM3,
        densityByElement.get(wall.localId)
      );
    } else {
      writeWallBodyQuantities(w, ownerHistoryId, wallExpressId, bodyQuantities.value);
    }
  }

  for (const [i, slab] of slabs.entries()) {
    const productPlacement = placementOf(slab.localId);
    const geometry = writeBody(w, slab, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const slabExpressId = writeSlabEntity(
      w,
      slab.guid,
      `Slab ${i + 1}`,
      slab.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, slab)
    );
    idMap.set(slab.localId, slabExpressId);
    if (slab.spec !== null) writeSlabCommonPset(w, ownerHistoryId, slabExpressId, slab.spec);
    if (slab.spec !== null) writeManufacturerPset(w, ownerHistoryId, slabExpressId, slab.spec);
    writeMaterialQuantities(slab, issues, (netM3) =>
      writeSlabBaseQuantities(
        w,
        ownerHistoryId,
        slabExpressId,
        model.isRecipeQuantityEligible(slab.localId) ? slab.spec : null,
        netM3,
        openingsBySlab.get(slab.localId) ?? [],
        densityByElement.get(slab.localId)
      )
    );
  }

  for (const [i, beam] of beams.entries()) {
    const productPlacement = placementOf(beam.localId);
    const geometry = writeBody(w, beam, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const beamExpressId = writeBeamEntity(
      w,
      beam.guid,
      `Beam ${i + 1}`,
      beam.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, beam)
    );
    idMap.set(beam.localId, beamExpressId);
    if (beam.spec !== null) writeBeamCommonPset(w, ownerHistoryId, beamExpressId, beam.spec);
    if (beam.spec !== null) writeManufacturerPset(w, ownerHistoryId, beamExpressId, beam.spec);
    writeMaterialQuantities(beam, issues, (netM3) =>
      writeBeamBaseQuantities(
        w,
        ownerHistoryId,
        beamExpressId,
        model.isRecipeQuantityEligible(beam.localId) ? beam.spec : null,
        netM3
      )
    );
  }

  for (const [i, column] of columns.entries()) {
    const productPlacement = placementOf(column.localId);
    const geometry = writeBody(w, column, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const columnExpressId = writeColumnEntity(
      w,
      column.guid,
      `Column ${i + 1}`,
      column.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, column)
    );
    idMap.set(column.localId, columnExpressId);
    if (column.spec !== null)
      writeColumnCommonPset(w, ownerHistoryId, columnExpressId, column.spec);
    if (column.spec !== null)
      writeManufacturerPset(w, ownerHistoryId, columnExpressId, column.spec);
    writeMaterialQuantities(column, issues, (netM3) =>
      writeColumnBaseQuantities(
        w,
        ownerHistoryId,
        columnExpressId,
        model.isRecipeQuantityEligible(column.localId) ? column.spec : null,
        netM3
      )
    );
  }

  for (const [i, proxy] of proxies.entries()) {
    const productPlacement = placementOf(proxy.localId);
    const geometry = writeBody(w, proxy, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const proxyExpressId = writeProxyEntity(
      w,
      proxy.guid,
      proxy.spec?.name || `Proxy ${i + 1}`,
      proxy.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, proxy)
    );
    idMap.set(proxy.localId, proxyExpressId);
  }

  for (const fill of earthworksFills) {
    const productPlacement = placementOf(fill.localId);
    const geometry = writeBody(w, fill, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const expressId = writeEarthworksFillEntity(
      w,
      fill.guid,
      fill.spec ?? { name: 'Earthworks Fill' },
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, fill)
    );
    idMap.set(fill.localId, expressId);
  }

  for (const [i, space] of spaces.entries()) {
    const productPlacement = placementOf(space.localId);
    const geometry = writeBody(w, space, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const spaceExpressId = writeSpaceEntity(
      w,
      space.guid,
      space.spec?.name || `Space ${i + 1}`,
      space.spec?.longName ?? null,
      space.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, space)
    );
    idMap.set(space.localId, spaceExpressId);
    if (space.spec !== null) writeSpaceCommonPset(w, ownerHistoryId, spaceExpressId, space.spec);
    writeMaterialQuantities(space, issues, (netM3) =>
      writeSpaceBaseQuantities(
        w,
        ownerHistoryId,
        spaceExpressId,
        model.isRecipeQuantityEligible(space.localId) ? space.spec : null,
        netM3
      )
    );
  }

  for (const [i, roof] of roofs.entries()) {
    const productPlacement = placementOf(roof.localId);
    const geometry = writeBody(w, roof, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const roofExpressId = writeRoofEntity(
      w,
      roof.guid,
      `Roof ${i + 1}`,
      roof.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, roof)
    );
    idMap.set(roof.localId, roofExpressId);
    if (roof.spec !== null) writeRoofCommonPset(w, ownerHistoryId, roofExpressId, roof.spec);
    if (roof.spec !== null) writeManufacturerPset(w, ownerHistoryId, roofExpressId, roof.spec);
    if (roof.spec !== null && model.isRecipeQuantityEligible(roof.localId))
      writeRoofBaseQuantities(w, ownerHistoryId, roofExpressId, roof.spec);
  }

  for (const [i, curtainWall] of curtainWalls.entries()) {
    const productPlacement = placementOf(curtainWall.localId);
    if (!curtainWall.placement)
      return err(ifcError('MISSING_PLACEMENT', 'Curtain Wall requires placement'));
    const wallPlacement = productPlacement;
    const curtainWallId = writeCurtainWall(
      w,
      curtainWall.spec,
      curtainWall.guid,
      `Curtain Wall ${i + 1}`,
      ownerHistoryId,
      wallPlacement,
      occurrenceFields(w, curtainWall)
    );
    idMap.set(curtainWall.localId, curtainWallId);
    writeCurtainWallCommonPset(w, ownerHistoryId, curtainWallId, curtainWall.spec);
  }

  for (const child of elements) {
    if (child.category !== 'MEMBER' && child.category !== 'PLATE' && child.category !== 'SIGN')
      continue;
    const placement = placementOf(child.localId);
    const geometry = writeBody(w, child, geomSubContextId, placement);
    const id = writeBodyProduct(
      w,
      child.category,
      child.guid,
      child.spec?.name,
      ownerHistoryId,
      placement,
      geometry.productDefinitionShapeId,
      occurrenceFields(w, child)
    );
    idMap.set(child.localId, id);
  }

  for (const [i, footing] of footings.entries()) {
    const productPlacement = placementOf(footing.localId);
    const geometry = writeBody(w, footing, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const footingExpressId = writeFootingEntity(
      w,
      footing.guid,
      `Footing ${i + 1}`,
      footing.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, footing)
    );
    idMap.set(footing.localId, footingExpressId);
    if (footing.spec !== null)
      writeFootingCommonPset(w, ownerHistoryId, footingExpressId, footing.spec);
    writeMaterialQuantities(footing, issues, (netM3) =>
      writeFootingBaseQuantities(
        w,
        ownerHistoryId,
        footingExpressId,
        model.isRecipeQuantityEligible(footing.localId) ? footing.spec : null,
        netM3
      )
    );
  }

  for (const [i, pile] of piles.entries()) {
    const productPlacement = placementOf(pile.localId);
    const geometry = writeBody(w, pile, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const pileExpressId = writePileEntity(
      w,
      pile.guid,
      `Pile ${i + 1}`,
      pile.spec?.predefinedType ?? 'NOTDEFINED',
      pile.spec?.constructionType ?? null,
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, pile)
    );
    idMap.set(pile.localId, pileExpressId);
    if (pile.spec !== null) writePileCommonPset(w, ownerHistoryId, pileExpressId, pile.spec);
    writeMaterialQuantities(pile, issues, (netM3) =>
      writePileBaseQuantities(
        w,
        ownerHistoryId,
        pileExpressId,
        model.isRecipeQuantityEligible(pile.localId) ? pile.spec : null,
        netM3
      )
    );
  }

  for (const [i, assembly] of assemblies.entries()) {
    const productPlacement = placementOf(assembly.localId);
    const assemblyExpressId = writeElementAssemblyEntity(
      w,
      assembly.guid,
      assembly.spec.name ?? `Assembly ${i + 1}`,
      assembly.spec.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      productPlacement,
      null,
      assembly.spec.assemblyPlace ?? 'NOTDEFINED',
      occurrenceFields(w, assembly)
    );
    idMap.set(assembly.localId, assemblyExpressId);
  }

  for (const zone of zones) {
    const zoneExpressId = writeZoneEntity(
      w,
      zone.guid,
      zone.spec.name,
      zone.spec.longName ?? null,
      zone.spec.objectType ?? null,
      ownerHistoryId
    );
    idMap.set(zone.localId, zoneExpressId);
  }

  for (const system of systems) {
    const systemExpressId = writeSystemEntity(
      w,
      system.guid,
      system.spec.name,
      system.spec.longName ?? null,
      system.spec.objectType ?? null,
      ownerHistoryId
    );
    idMap.set(system.localId, systemExpressId);
  }

  for (const stair of stairs) {
    const productPlacement = placementOf(stair.localId);
    if (stair.spec === null)
      return err(
        ifcError(
          'FLIGHT_ASSOCIATION_REQUIRED',
          'Typed flight export requires the original generated flights'
        )
      );
    const result = writeStairAssembly(
      w,
      stair.spec,
      stair.guid,
      stair.geometry,
      stair.localId,
      stair.guid,
      ownerHistoryId,
      geomSubContextId,
      productPlacement,
      occurrenceFields(w, stair)
    );
    if (!result.ok) return err(result.error);
    idMap.set(stair.localId, result.value.assemblyExpressId);
    applyBodyStyle(w, model, stair.localId, result.value.bodyItemIds);
    writeStairCommonPset(w, ownerHistoryId, result.value.assemblyExpressId, stair.spec);
  }

  for (const ramp of ramps) {
    const productPlacement = placementOf(ramp.localId);
    if (ramp.spec === null)
      return err(
        ifcError(
          'FLIGHT_ASSOCIATION_REQUIRED',
          'Typed flight export requires the original generated flights'
        )
      );
    const result = writeRampAssembly(
      w,
      ramp.spec,
      ramp.guid,
      ramp.geometry,
      ramp.localId,
      ramp.guid,
      ownerHistoryId,
      geomSubContextId,
      productPlacement,
      occurrenceFields(w, ramp)
    );
    if (!result.ok) return err(result.error);
    idMap.set(ramp.localId, result.value.assemblyExpressId);
    applyBodyStyle(w, model, ramp.localId, result.value.bodyItemIds);
    writeRampCommonPset(w, ownerHistoryId, result.value.assemblyExpressId, ramp.spec);
  }

  for (const [i, railing] of railings.entries()) {
    const productPlacement = placementOf(railing.localId);
    const { localPlacementId, productDefinitionShapeId } = writeBody(
      w,
      railing,
      geomSubContextId,
      productPlacement
    );
    const railingExpressId = writeRailingEntity(
      w,
      railing.guid,
      `Railing ${i + 1}`,
      railing.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, railing)
    );
    idMap.set(railing.localId, railingExpressId);
    if (railing.spec !== null)
      writeRailingCommonPset(w, ownerHistoryId, railingExpressId, railing.spec);
    if (railing.spec !== null)
      writeManufacturerPset(w, ownerHistoryId, railingExpressId, railing.spec);
  }

  for (const [i, covering] of coverings.entries()) {
    const productPlacement = placementOf(covering.localId);
    const geometry = writeBody(w, covering, geomSubContextId, productPlacement);
    const { localPlacementId, productDefinitionShapeId } = geometry;
    const coveringExpressId = writeCoveringEntity(
      w,
      covering.guid,
      `Covering ${i + 1}`,
      covering.spec?.predefinedType ?? 'NOTDEFINED',
      ownerHistoryId,
      localPlacementId,
      productDefinitionShapeId,
      occurrenceFields(w, covering)
    );
    idMap.set(covering.localId, coveringExpressId);
    if (covering.spec !== null)
      writeCoveringCommonPset(w, ownerHistoryId, coveringExpressId, covering.spec);
    if (covering.spec !== null)
      writeManufacturerPset(w, ownerHistoryId, coveringExpressId, covering.spec);
  }

  let referenceContextId: number | undefined;

  for (const rel of relationships) {
    if (rel.kind !== 'VOIDS' || rel.hostCategory !== 'WALL') continue;
    const wallElement = elements.find(
      (el): el is BimElement<'WALL'> => el.category === 'WALL' && el.localId === rel.hostLocalId
    );
    if (wallElement === undefined) continue;
    const wallExpressId = idMap.get(rel.hostLocalId);
    if (wallExpressId === undefined)
      return err(ifcError('IFC_OPENING_HOST_UNSUPPORTED', 'Opening host was not emitted'));

    const openingElement = elements.find((el) => el.localId === rel.openingLocalId);
    if (openingElement === undefined || openingElement.category !== 'OPENING') continue;
    if (!isWallOpening(openingElement.spec)) continue;
    if (openingElement.placement?.kind !== 'LOCAL_FRAME')
      return err(
        ifcError('PLACEMENT_REFERENCE_UNRESOLVED', 'Opening export requires a local frame')
      );
    if (wallElement.spec === null)
      return err(
        ifcError(
          'OPENING_HOST_FACTS_MISSING',
          'Opening reference requires a supported host thickness'
        )
      );

    // The retained Wall Body already contains its apertures. IFC Reference
    // openings preserve the void/fill relationships without requesting a cut.
    referenceContextId ??= writeGeometricSubContext(w, geomContextId, 'Reference');
    const { openingEntityId } = writeOpeningGeometry(
      w,
      openingElement.guid,
      openingElement.spec,
      wallElement.spec,
      placementOf(rel.openingLocalId),
      referenceContextId,
      ownerHistoryId,
      'Reference'
    );
    idMap.set(rel.openingLocalId, openingEntityId);

    writeRelVoidsElement(w, rel.guid, ownerHistoryId, wallExpressId, openingEntityId);
  }

  for (const rel of relationships) {
    if (rel.kind !== 'VOIDS' || rel.hostCategory !== 'SLAB') continue;
    const slabElement = elements.find(
      (el): el is BimElement<'SLAB'> => el.category === 'SLAB' && el.localId === rel.hostLocalId
    );
    if (slabElement === undefined) continue;
    const slabExpressId = idMap.get(rel.hostLocalId);
    if (slabExpressId === undefined)
      return err(ifcError('IFC_OPENING_HOST_UNSUPPORTED', 'Opening host was not emitted'));

    const openingElement = elements.find((el) => el.localId === rel.openingLocalId);
    if (openingElement === undefined || openingElement.category !== 'OPENING') continue;
    if (!isSlabOpening(openingElement.spec)) continue;
    if (openingElement.placement?.kind !== 'LOCAL_FRAME')
      return err(
        ifcError('PLACEMENT_REFERENCE_UNRESOLVED', 'Opening export requires a local frame')
      );

    if (slabElement.spec === null)
      return err(
        ifcError('OPENING_HOST_RECIPE_REQUIRED', 'Slab opening requires retained thickness')
      );
    const alreadyCut = !model.isRecipeQuantityEligible(slabElement.localId);
    if (alreadyCut) referenceContextId ??= writeGeometricSubContext(w, geomContextId, 'Reference');
    const { openingEntityId } = writeRectangularOpening(
      w,
      openingElement.guid,
      openingElement.spec,
      slabElement.spec.thickness,
      placementOf(rel.openingLocalId),
      alreadyCut ? (referenceContextId ?? geomSubContextId) : geomSubContextId,
      ownerHistoryId,
      alreadyCut ? 'Reference' : 'Body'
    );
    idMap.set(rel.openingLocalId, openingEntityId);

    writeRelVoidsElement(w, rel.guid, ownerHistoryId, slabExpressId, openingEntityId);
  }

  for (const edge of relationships) {
    if (edge.kind !== 'VOIDS' || edge.hostCategory !== 'ROOF') continue;
    const opening = elements.find((el) => el.localId === edge.openingLocalId);
    const host = idMap.get(edge.hostLocalId);
    if (
      host === undefined ||
      opening?.category !== 'OPENING' ||
      opening.spec.kind !== 'ROOF_OPENING'
    )
      return err(ifcError('UNSUPPORTED_OPENING_DEFINITION', 'Invalid roof Opening endpoints'));
    referenceContextId ??= writeGeometricSubContext(w, geomContextId, 'Reference');
    const { openingEntityId } = writeRectangularOpening(
      w,
      opening.guid,
      opening.spec,
      opening.spec.depth,
      placementOf(opening.localId),
      referenceContextId,
      ownerHistoryId,
      'Reference'
    );
    idMap.set(opening.localId, openingEntityId);
    writeRelVoidsElement(w, edge.guid, ownerHistoryId, host, openingEntityId);
  }

  for (const fillers of [doors, windows]) {
    for (const [index, filler] of fillers.entries()) {
      const fill = relationships.find(
        (rel) => rel.kind === 'FILLS_OPENING' && rel.fillerLocalId === filler.localId
      );
      const opening = fill?.kind === 'FILLS_OPENING' ? fill.openingLocalId : undefined;
      const placementId = placementOf(filler.localId);
      if (opening !== undefined && !idMap.has(opening))
        return err(
          ifcError('UNSUPPORTED_OPENING_DEFINITION', 'Missing exported Opening for filler')
        );
      const width = filler.spec ? toIfcLengthM(filler.spec.width) : null;
      const height = filler.spec ? toIfcLengthM(filler.spec.height) : null;
      const geometry = writeBody(w, filler, geomSubContextId, placementId);
      const writeEntity = filler.category === 'DOOR' ? writeDoorEntity : writeWindowEntity;
      const label = filler.category === 'DOOR' ? 'Door' : 'Window';
      const id = writeEntity(
        w,
        filler.guid,
        `${label} ${index + 1}`,
        ownerHistoryId,
        geometry.localPlacementId,
        geometry.productDefinitionShapeId,
        width,
        height,
        occurrenceFields(w, filler)
      );
      idMap.set(filler.localId, id);
      if (fill?.kind === 'FILLS_OPENING') {
        const openingEntityId = idMap.get(fill.openingLocalId);
        if (openingEntityId === undefined)
          return err(ifcError('OPENING_NOT_FOUND', 'Filler Opening missing'));
        writeRelFillsElement(w, fill.guid, ownerHistoryId, openingEntityId, id);
      }
      if (filler.spec)
        (filler.category === 'DOOR' ? writeDoorCommonPset : writeWindowCommonPset)(
          w,
          ownerHistoryId,
          id,
          filler.spec
        );
    }
  }

  for (const element of elements) {
    if (!idMap.has(element.localId))
      return err(
        ifcError(
          'IFC_PRODUCT_NOT_EMITTED',
          'No IFC representation for authored record',
          undefined,
          { record: element.localId, category: element.category }
        )
      );
  }
  const graph = writeDocumentRelationships(w, ownerHistoryId, relationships, idMap, elements);
  if (!graph.ok) return graph;

  const classifications: ClassificationAssignment[] = [];
  for (const edge of relationships) {
    if (edge.kind !== 'ASSOCIATES_CLASSIFICATION') continue;
    const targets: number[] = [];
    for (const record of edge.relatedObjects) {
      const id = idMap.get(record);
      if (id === undefined)
        return err(
          ifcError(
            'IFC_RELATIONSHIP_ENDPOINT_MISSING',
            'Classification target was not emitted',
            undefined,
            { record }
          )
        );
      targets.push(id);
    }
    classifications.push({ ref: edge.ref, guid: edge.guid, targets });
  }
  writeTypeDefinitions(w, ownerHistoryId, model, idMap, classifications);
  writeClassificationAssignments(w, ownerHistoryId, classifications, meta.ifcSchema);

  const saved = w.save();
  return saved.ok ? ok({ bytes: saved.value, issues }) : saved;
}

export interface ValidatedIfcResult {
  readonly bytes: Uint8Array;
  readonly report: ValidationReport;
}

/**
 * Serializes the model to IFC and runs the full validation suite: a
 * pre-serialization referential-integrity gate, then the post-save EXPRESS/STEP
 * schema gate and the write→read→re-write round-trip check. Returns both the
 * bytes and a combined report. A model that fails the integrity gate returns an
 * INTEGRITY_FAILURE before serialization. Both paths preserve the authored
 * containment and placement edges.
 */
export async function toIfcValidated(
  model: BimDocument,
  meta: BimModelMeta
): Promise<Result<ValidatedIfcResult, BimError>> {
  const revision = model.revision;
  const serialized = await serializeIfc(model, meta);
  if (!serialized.ok) return serialized;
  if (model.revision !== revision)
    return err(
      ifcError('DOCUMENT_CHANGED_DURING_EXPORT', 'Document changed during IFC validation')
    );
  const { bytes } = serialized.value;

  try {
    const geometry = collectGeometryIssues(model);
    const schema = await checkSchema(bytes);
    const roundTrip = await checkRoundTrip(bytes);
    const gherkin = await checkGherkinRules(bytes);

    const report: ValidationReport = {
      issues: [
        ...serialized.value.issues,
        ...geometry.issues,
        ...schema.issues,
        ...roundTrip.issues,
        ...gherkin,
      ],
    };
    if (model.revision !== revision)
      return err(
        ifcError('DOCUMENT_CHANGED_DURING_EXPORT', 'Document changed during IFC validation')
      );
    return hasErrors(report)
      ? err(
          ifcError(
            'IFC_VALIDATION_FAILED',
            `IFC validation failed: ${report.issues
              .filter((i) => i.severity === 'error')
              .map((i) => i.code + ' ' + i.message)
              .join('; ')}`,
            report.issues
          )
        )
      : ok({ bytes, report });
  } catch (cause) {
    return err(
      ifcError('IFC_VALIDATION_FAILED', 'Required IFC validation could not complete', cause)
    );
  }
}

/**
 * Run the geometry gate for every retained Body item before returning bytes.
 */
function collectGeometryIssues(model: BimDocument): ValidationReport {
  const issues: ValidationIssue[] = [];
  for (const element of model.getAllElements()) {
    if (element.representation !== 'BODY') continue;
    bodySolids(element.geometry).forEach((solid, itemIndex) => {
      const report = checkGeometryValidity(
        solid,
        `${element.category} ${element.guid} Body item ${itemIndex + 1}`
      );
      issues.push(...report.issues);
    });
  }

  // Ramp flights are emitted as simplified-but-valid inclined-slab solids; surface
  // this as an info-level note (does not block export). Stair flights are real
  // stepped solids and are not flagged here.
  model.getRamps().forEach((ramp, index) => {
    if (!ramp.spec?.flights.length) return;
    issues.push(
      issue(
        'info',
        'SIMPLIFIED_GEOMETRY',
        `Ramp ${index + 1} uses simplified inclined-slab flight geometry`
      )
    );
  });

  return { issues };
}

/**
 * Resolves an analytic bulk density (kg/m³) per element from its material
 * association: a layered material uses the first layer that yields a density
 * (explicit `densityKgM3`, else a nominal lookup by layer name); a bare material
 * uses an explicit value if any, else a nominal lookup by material name. Elements
 * whose material has no resolvable density are absent from the map and emit no
 * weight quantity.
 */
function buildDensityMap(
  relationships: readonly BimRelationship[]
): ReadonlyMap<RecordRef, number> {
  const map = new Map<RecordRef, number>();
  for (const rel of relationships) {
    if (rel.kind !== 'ASSOCIATES_MATERIAL') continue;
    let density: number | undefined;
    if (rel.materialLayers !== undefined && rel.materialLayers.length > 0) {
      for (const layer of rel.materialLayers) {
        density = resolveDensityKgM3(layer.name, layer.densityKgM3);
        if (density !== undefined) break;
      }
    } else {
      density = resolveDensityKgM3(rel.materialName, undefined);
    }
    if (density === undefined) continue;
    for (const objectId of rel.relatedObjects) {
      map.set(objectId, density);
    }
  }
  return map;
}
