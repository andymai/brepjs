import * as WebIFC from 'web-ifc';
import type { IfcWriter } from './ifcWriter.js';
import type { ProjectCrs } from '../specs/spatialSpec.js';
import { writeOwnerHistory } from './ownerHistoryWriter.js';
import type { OwnerHistoryAuthor } from './ownerHistoryWriter.js';
import type { IfcSchema } from './schemaVersion.js';

export interface HeaderIds {
  ownerHistoryId: number;
  geomContextId: number;
  geomSubContextId: number;
  unitAssignmentId: number;
  lengthUnitId: number;
}

export interface BimModelMeta {
  applicationName: string;
  applicationVersion: string;
  /** MVD ViewDefinition declared in the STEP FILE_DESCRIPTION header. */
  mvdViewDefinition?: string | undefined;
  /** Authoring person for the IfcOwnerHistory chain. Defaults to an empty person. */
  author?: OwnerHistoryAuthor | undefined;
  /** Owning organization name for the IfcOwnerHistory chain. Defaults to "Unknown". */
  organizationName?: string | undefined;
  /**
   * Unix epoch seconds for IfcOwnerHistory.CreationDate. Defaults to 0 (epoch)
   * so serialized output stays byte-deterministic; pass a real timestamp to
   * record authoring time.
   */
  creationTimestamp?: number | undefined;
  /** Preserve missing type assignments unless delivery requires an explicit type on every physical record. */
  typePolicy?: 'PRESERVE' | 'REQUIRE_EXPLICIT';
  /** Require explicit occurrence identity for durable delivery. */
  requireStableKeys?: boolean;
  /** IFC4 or IFC4X3_ADD2, respectively. Defaults to IFC4. */
  ifcSchema?: IfcSchema | undefined;
}

export function writeHeader(w: IfcWriter, meta: BimModelMeta): HeaderIds {
  const ownerHistoryId = writeOwnerHistory(w, {
    author: meta.author ?? {},
    organizationName: meta.organizationName ?? 'Unknown',
    applicationName: meta.applicationName,
    applicationVersion: meta.applicationVersion,
    creationTimestamp: meta.creationTimestamp ?? 0,
  });

  const lengthUnitId = w.nextId();
  w.writeLine({
    expressID: lengthUnitId,
    type: WebIFC.IFCSIUNIT,
    Dimensions: null,
    UnitType: { type: 3, value: 'LENGTHUNIT' },
    Prefix: null,
    Name: { type: 3, value: 'METRE' },
  });

  const areaUnitId = w.nextId();
  w.writeLine({
    expressID: areaUnitId,
    type: WebIFC.IFCSIUNIT,
    Dimensions: null,
    UnitType: { type: 3, value: 'AREAUNIT' },
    Prefix: null,
    Name: { type: 3, value: 'SQUARE_METRE' },
  });

  const volumeUnitId = w.nextId();
  w.writeLine({
    expressID: volumeUnitId,
    type: WebIFC.IFCSIUNIT,
    Dimensions: null,
    UnitType: { type: 3, value: 'VOLUMEUNIT' },
    Prefix: null,
    Name: { type: 3, value: 'CUBIC_METRE' },
  });

  const unitAssignmentId = w.nextId();
  w.writeLine({
    expressID: unitAssignmentId,
    type: WebIFC.IFCUNITASSIGNMENT,
    Units: [w.ref(lengthUnitId), w.ref(areaUnitId), w.ref(volumeUnitId)],
  });

  const worldCoordinateSystem = writeAxis2Placement3D(w);
  const geomContextId = w.nextId();
  w.writeLine({
    expressID: geomContextId,
    type: WebIFC.IFCGEOMETRICREPRESENTATIONCONTEXT,
    ContextIdentifier: null,
    ContextType: w.mkType(WebIFC.IFCLABEL, 'Model'),
    CoordinateSpaceDimension: w.mkType(WebIFC.IFCDIMENSIONCOUNT, 3),
    Precision: w.mkType(WebIFC.IFCREAL, 1e-5),
    WorldCoordinateSystem: w.ref(worldCoordinateSystem),
    TrueNorth: null,
  });

  const geomSubContextId = writeGeometricSubContext(w, geomContextId, 'Body');
  return { ownerHistoryId, geomContextId, geomSubContextId, unitAssignmentId, lengthUnitId };
}

/**
 * Separates display Body geometry from non-subtractive Reference geometry and from the Wall Axis.
 * Readers find a representation by its sub-context, so `identifier` must equal the
 * RepresentationIdentifier of each representation in it.
 */
export function writeGeometricSubContext(
  w: IfcWriter,
  geomContextId: number,
  identifier: 'Body' | 'Reference' | 'Axis'
): number {
  const geomSubContextId = w.nextId();
  w.writeLine({
    expressID: geomSubContextId,
    type: WebIFC.IFCGEOMETRICREPRESENTATIONSUBCONTEXT,
    ContextIdentifier: w.mkType(WebIFC.IFCLABEL, identifier),
    ContextType: w.mkType(WebIFC.IFCLABEL, 'Model'),
    CoordinateSpaceDimension: null,
    Precision: null,
    WorldCoordinateSystem: null,
    TrueNorth: null,
    ParentContext: w.ref(geomContextId),
    TargetScale: null,
    TargetView: { type: 3, value: identifier === 'Axis' ? 'GRAPH_VIEW' : 'MODEL_VIEW' },
    UserDefinedTargetView: null,
  });

  return geomSubContextId;
}

/**
 * Writes IfcProjectedCRS + IfcMapConversion georeferencing the model context
 * (GRF003). Coordinates are metres; rotation defaults to identity.
 */
export function writeMapConversion(
  w: IfcWriter,
  crs: ProjectCrs,
  geomContextId: number,
  lengthUnitId: number
): number {
  const crsId = w.nextId();
  w.writeLine({
    expressID: crsId,
    type: WebIFC.IFCPROJECTEDCRS,
    Name: w.mkType(WebIFC.IFCLABEL, crs.name),
    Description: crs.description !== undefined ? w.mkType(WebIFC.IFCTEXT, crs.description) : null,
    GeodeticDatum:
      crs.geodeticDatum !== undefined ? w.mkType(WebIFC.IFCIDENTIFIER, crs.geodeticDatum) : null,
    VerticalDatum:
      crs.verticalDatum !== undefined ? w.mkType(WebIFC.IFCIDENTIFIER, crs.verticalDatum) : null,
    MapProjection:
      crs.mapProjection !== undefined ? w.mkType(WebIFC.IFCIDENTIFIER, crs.mapProjection) : null,
    MapZone: crs.mapZone !== undefined ? w.mkType(WebIFC.IFCIDENTIFIER, crs.mapZone) : null,
    MapUnit: w.ref(lengthUnitId),
  });
  const conversionId = w.nextId();
  w.writeLine({
    expressID: conversionId,
    type: WebIFC.IFCMAPCONVERSION,
    SourceCRS: w.ref(geomContextId),
    TargetCRS: w.ref(crsId),
    Eastings: w.mkType(WebIFC.IFCLENGTHMEASURE, crs.eastings ?? 0),
    Northings: w.mkType(WebIFC.IFCLENGTHMEASURE, crs.northings ?? 0),
    OrthogonalHeight: w.mkType(WebIFC.IFCLENGTHMEASURE, crs.orthogonalHeight ?? 0),
    XAxisAbscissa:
      crs.xAxisAbscissa !== undefined ? w.mkType(WebIFC.IFCREAL, crs.xAxisAbscissa) : null,
    XAxisOrdinate:
      crs.xAxisOrdinate !== undefined ? w.mkType(WebIFC.IFCREAL, crs.xAxisOrdinate) : null,
    Scale: crs.scale !== undefined ? w.mkType(WebIFC.IFCREAL, crs.scale) : null,
  });
  return crsId;
}

export function writeAxis2Placement3D(
  w: IfcWriter,
  origin: [number, number, number] = [0, 0, 0],
  axisZ: [number, number, number] = [0, 0, 1],
  axisX: [number, number, number] = [1, 0, 0]
): number {
  const originId = writeCartesianPoint(w, origin);
  const axisZId = writeDirection(w, axisZ);
  const axisXId = writeDirection(w, axisX);
  const id = w.nextId();
  w.writeLine({
    expressID: id,
    type: WebIFC.IFCAXIS2PLACEMENT3D,
    Location: w.ref(originId),
    Axis: w.ref(axisZId),
    RefDirection: w.ref(axisXId),
  });
  return id;
}

export function writeCartesianPoint(w: IfcWriter, coords: [number, number, number]): number {
  const id = w.nextId();
  w.writeLine({
    expressID: id,
    type: WebIFC.IFCCARTESIANPOINT,
    Coordinates: coords.map((v) => w.mkType(WebIFC.IFCLENGTHMEASURE, v)),
  });
  return id;
}

export function writeDirection(w: IfcWriter, dir: [number, number, number]): number {
  const id = w.nextId();
  w.writeLine({
    expressID: id,
    type: WebIFC.IFCDIRECTION,
    DirectionRatios: dir.map((v) => w.mkType(WebIFC.IFCREAL, v)),
  });
  return id;
}
