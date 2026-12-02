/**
 * AUTO-GENERATED — do not edit manually.
 * Run `npm run generate-types` to regenerate from brepjs-bim package types.
 *
 * Ambient type declarations for brepjs-bim available in the playground editor.
 */

declare module 'brepjs-bim' {
import type { WallSpec, SlabSpec, BeamSpec, ColumnSpec, SpaceSpec, RoofSpec, CurtainWallSpec, FootingSpec, PileSpec, StairSpec, RampSpec, RailingSpec, CoveringSpec, ElementAssemblySpec, ZoneSpec, SystemSpec, DoorSpec, WindowSpec, ProxySpec, BridgeSpec, BridgePartSpec, EarthworksFillSpec, SiteSpec, BuildingSpec, StoreySpec } from 'brepjs-bim/authoring';
import type { Bounds3D, BrepError, Result, ValidSolid } from 'brepjs';

type FrameSpace = 'WORLD' | 'LOCAL' | RecordRef;

interface DocumentFrame {
    readonly source: RecordRef;
    readonly target: RecordRef | 'WORLD';
    readonly frame: RigidFrame;
}

interface ProjectSpec {
    readonly name: string;
    readonly description?: string;
    /**
     * Optional stable, globally-unique project identifier used to scope all derived
     * GlobalIds. Supply a UUID (or any stable unique string) when the model will be
     * federated/diffed/exported to COBie/BCF so its GlobalIds are unique across
     * models. When omitted, the scope falls back to the project name+description
     * (stable, but unique only per distinct name).
     */
    readonly projectId?: string;
    /**
     * Optional geodetic coordinate reference system. When present the writer
     * emits IfcProjectedCRS + IfcMapConversion against the model context, which
     * establishes proper georeferencing (buildingSMART rule GRF003 asks for a
     * CRS whenever facilities such as buildings are modelled).
     */
    readonly crs?: ProjectCrs;
}

interface ProjectCrs {
    /** CRS name, conventionally an EPSG code (e.g. "EPSG:25832"). */
    readonly name: string;
    readonly description?: string | undefined;
    readonly geodeticDatum?: string | undefined;
    readonly verticalDatum?: string | undefined;
    readonly mapProjection?: string | undefined;
    readonly mapZone?: string | undefined;
    /** Map coordinates of the model origin, in metres. Default 0. */
    readonly eastings?: number | undefined;
    readonly northings?: number | undefined;
    readonly orthogonalHeight?: number | undefined;
    /** Rotation of the model X axis in the map plane (abscissa/ordinate pair). */
    readonly xAxisAbscissa?: number | undefined;
    readonly xAxisOrdinate?: number | undefined;
    readonly scale?: number | undefined;
}

interface SurfaceStyleSpec {
    readonly name: string;
    /** Red channel, 0–1. */
    readonly r: number;
    /** Green channel, 0–1. */
    readonly g: number;
    /** Blue channel, 0–1. */
    readonly b: number;
    /** 0 = opaque (default), 1 = fully transparent. */
    readonly transparency?: number;
}

/** Prepared writes for one synchronous command, discarded on rejection. */
interface ModelCommand {
    readonly counter: ReturnType<typeof recordCounter>;
    modelScope: string;
    projectId: RecordRef | null;
    readonly elements: AnyBimElement[];
    readonly relationships: BimRelationship[];
    readonly removedEdges: Set<RecordRef>;
    readonly removedRecords: Set<RecordRef>;
    readonly stableKeys: Map<string, RecordRef>;
    readonly adoptions: Map<ValidSolid, Extract<GeometryOwner, {
        state: 'RETAINED';
    }>>;
    readonly generated: Map<ValidSolid, object | undefined>;
    readonly retired: OwnedGeometry[];
    readonly typeDefinitions: BimTypeDefinition[];
    readonly styles: Map<RecordRef, SurfaceStyleSpec>;
    readonly recipeEligibility: Map<RecordRef, boolean>;
}

type GeometryOwner = {
    readonly resource: object | undefined;
} & ({
    readonly state: 'RETIRING';
    readonly localId?: RecordRef;
    readonly itemIndex: number;
} | {
    readonly state: 'RETAINED';
    readonly localId: RecordRef;
    readonly itemIndex: number;
} | {
    readonly state: 'UNCERTAIN';
    readonly localId?: RecordRef;
    readonly itemIndex: number;
});

interface OwnedGeometry {
    readonly solid: Disposable;
    readonly resource: object | undefined;
    readonly localId?: RecordRef;
    readonly itemIndex: number;
}

type RelationshipFields = {
    [K in BimRelationship['kind']]: Omit<Extract<BimRelationship, {
        readonly kind: K;
    }>, 'guid' | 'localId'>;
}[BimRelationship['kind']];

interface BodyCommitReceipt {
    readonly kind: 'COMMITTED';
    readonly localId: RecordRef;
    readonly guid: IfcGuid;
    readonly cleanup: CleanupReport;
}

/** Optional identity override for created elements: a stable key (e.g. a
 *  families key path) that replaces the positional GlobalId derivation. */
interface ElementIdentityOptions {
    readonly stableKey?: string | undefined;
}

class BimDocument {
    #private;
    /** Monotonic revision for asynchronous consumers of borrowed geometry. */
    get revision(): number;
    frame(ref: RecordRef, target: FrameSpace): Result<import('./documentFrames.js').DocumentFrame, BimError>;
    placedSolids(ref: RecordRef, target: FrameSpace): Result<readonly ValidSolid[], BimError>;
    bounds(ref: RecordRef, target: FrameSpace): import('brepjs').Err<BimError> | import('brepjs').Ok<Readonly<{
        source: RecordRef;
        target: RecordRef | "WORLD";
        bounds: Readonly<import('brepjs').Bounds3D>;
    }>>;
    materialVolume(ref: RecordRef): import('brepjs').Err<BimError> | import('brepjs').Ok<number>;
    /** Check that durable occurrence keys were issued in this project's explicit identity scope. */
    checkStableIdentityScope(): Result<void, BimError>;
    lookupKey(key: string): Result<RecordRef, BimError>;
    record(ref: RecordRef): Result<AnyBimElement, BimError>;
    getGeometryCleanupDiagnostics(): readonly GeometryCleanupDiagnostic[];
    init(spec: ProjectSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    [Symbol.dispose](): void;
    addAuthoredBody(input: AuthoredBodyInput): Result<RecordRef, BimError>;
    /** Ownership transfers only on COMMITTED, including when retirement reports failure. */
    replaceBody(input: {
        readonly localId: RecordRef;
        readonly body: Body;
    }): Result<BodyCommitReceipt, BimError>;
    /**
     * Assigns members to a zone or system via IfcRelAssignsToGroup. Repeated calls
     * for the same group extend the single relationship in call order. Returns the
     * relationship's localId.
     */
    assignToGroup(groupId: RecordRef, memberIds: readonly RecordRef[]): Result<RecordRef, BimError>;
    /**
     * Records an order-preserving IfcRelNests decomposing `parentId` into
     * `childId`. Unlike {@link aggregate}, repeated calls extend the same nesting
     * relationship in call order.
     */
    nest(parentId: RecordRef, childId: RecordRef): Result<void, BimError>;
    /**
     * Records an IfcRelConnectsElements logical connection between two elements.
     * Returns the relationship's localId.
     */
    connectElements(relatingElementLocalId: RecordRef, relatedElementLocalId: RecordRef, description?: string): Result<RecordRef, BimError>;
    /**
     * Records an IfcRelConnectsPathElements connection between two path-based
     * elements at the given path ends. Returns the relationship's localId.
     */
    connectPathElements(relatingElementLocalId: RecordRef, relatedElementLocalId: RecordRef, relatingConnectionType: 'ATSTART' | 'ATEND' | 'ATPATH' | 'NOTDEFINED', relatedConnectionType: 'ATSTART' | 'ATEND' | 'ATPATH' | 'NOTDEFINED', description?: string): Result<RecordRef, BimError>;
    /** Register an immutable, project-scoped BIM definition. Reuse requires equal declarations. */
    defineType(input: BimTypeSpec): Result<BimTypeDefinition, BimError>;
    getTypeDefinitions(): readonly BimTypeDefinition[];
    assignType(ref: RecordRef, definitionKey: string | null): Result<void, BimError>;
    /** Replace the supplied occurrence fields. Omitted fields and shared type data stay intact. */
    setOccurrence(ref: RecordRef, fields: OccurrenceSemantics): Result<void, BimError>;
    /** Assign a material (optionally a layered build-up) directly to physical occurrences. */
    addMaterial(material: {
        readonly materialName: string;
        readonly materialLayers?: readonly MaterialLayer[];
        readonly layerSetName?: string;
    }, occurrences: readonly RecordRef[]): Result<RecordRef, BimError>;
    /**
     * Assign one appearance to the occurrence. Its own styleable items share that
     * appearance. Geometry-bearing assembly children carry their own assignments.
     */
    setSurfaceStyle(elementLocalId: RecordRef, style: SurfaceStyleSpec): Result<void, BimError>;
    detachContainment(child: RecordRef): Result<void, BimError>;
    assignContainer(child: RecordRef, container: RecordRef | null): Result<void, BimError>;
    removeRelationship(ref: RecordRef): Result<void, BimError>;
    detachDecomposition(child: RecordRef): Result<void, BimError>;
    move(ref: RecordRef, frame: FrameInput): Result<void, BimError>;
    reparent(ref: RecordRef, parent: RecordRef | 'WORLD', policy: 'KEEP_LOCAL' | 'KEEP_WORLD'): Result<void, BimError>;
    delete(ref: RecordRef): Result<BodyCommitReceipt, BimError>;
    replacePlacement(ref: RecordRef, input: PlacementDefinition): Result<void, BimError>;
    getSurfaceStyle(elementLocalId: RecordRef): SurfaceStyleSpec | null;
    /**
     * Records an IfcRelSpaceBoundary between a space and one of its bounding
     * building elements. Returns the relationship's localId.
     */
    addSpaceBoundary(spaceLocalId: RecordRef, elementLocalId: RecordRef, connectionType?: 'PHYSICAL' | 'VIRTUAL' | 'NOTDEFINED'): Result<RecordRef, BimError>;
    /**
     * Associates a classification reference with one or more elements, creating an
     * IfcRelAssociatesClassification on export. Returns the relationship's localId.
     */
    addClassification(ref: ClassificationRef, elementLocalIds: readonly RecordRef[]): Result<RecordRef, BimError>;
    getDoors(): BimElement<'DOOR'>[];
    getWindows(): BimElement<'WINDOW'>[];
    aggregate(parentId: RecordRef, childId: RecordRef): Result<void, BimError>;
    placeIn(elementId: RecordRef, containerId: RecordRef): Result<void, BimError>;
    getProject(): BimElement<'PROJECT'> | null;
    getElement(id: RecordRef): AnyBimElement;
    /** Follow explicit decomposition only. Placement parenting is a separate relation. */
    getChildren(id: RecordRef): readonly AnyBimElement[];
    /** Whether recipe commands still justify this element's recipe-derived quantities. */
    isRecipeQuantityEligible(id: RecordRef): boolean;
    /**
     * A serializable summary of the model's structure, rooted at the project and
     * walking the IFC spatial hierarchy (AGGREGATES: project → site → building →
     * storey) plus the elements contained in each storey (placeIn). Useful for a
     * read-only tree view of the model across a worker boundary.
     */
    toTreeSummary(): BimTreeSummary;
    getWalls(): BimElement<'WALL'>[];
    getSlabs(): BimElement<'SLAB'>[];
    getBeams(): BimElement<'BEAM'>[];
    getBridges(): BimElement<'BRIDGE'>[];
    getBridgeParts(): BimElement<'BRIDGE_PART'>[];
    getEarthworksFills(): BimElement<'EARTHWORKS_FILL'>[];
    getColumns(): BimElement<'COLUMN'>[];
    getProxies(): BimElement<'PROXY'>[];
    getSpaces(): BimElement<'SPACE'>[];
    getRoofs(): BimElement<'ROOF'>[];
    getCurtainWalls(): BimElement<'CURTAIN_WALL'>[];
    getFootings(): BimElement<'FOOTING'>[];
    getPiles(): BimElement<'PILE'>[];
    getStairs(): BimElement<'STAIR'>[];
    getRamps(): BimElement<'RAMP'>[];
    getRailings(): BimElement<'RAILING'>[];
    getCoverings(): BimElement<'COVERING'>[];
    getElementAssemblies(): BimElement<'ELEMENT_ASSEMBLY'>[];
    getZones(): BimElement<'ZONE'>[];
    getSystems(): BimElement<'SYSTEM'>[];
    getAllElements(): AnyBimElement[];
    getAllRelationships(): BimRelationship[];
    [prepareRecords](): {
        create: (operation: string, action: (command: ModelCommand) => Result<RecordRef, BimError>) => Result<RecordRef, BimError>;
        edit: <T>(operation: string, action: (command: ModelCommand) => Result<T, BimError>) => Result<T, BimError>;
        adopt: (command: ModelCommand, input: AuthoredBodyInput) => Result<RecordRef, BimError>;
        checkStableKey: (options: ElementIdentityOptions | undefined) => Result<void, BimError>;
        makeElement: (command: ModelCommand, fields: ElementFields, stableKey?: string) => RecordRef;
        ownGenerated: (command: ModelCommand, solids: readonly ValidSolid[]) => void;
        makeRel: (fields: RelationshipFields, command: ModelCommand) => RecordRef;
        checkFillTarget: (category: BodyClassification, opening: RecordRef) => Result<void, BimError>;
        replaceGeneratedBody: (command: ModelCommand, host: Extract<AnyBimElement, {
            representation: "BODY";
        }>, geometry: Body) => void;
    };
}

/**
 * A node in a {@link BimDocument}'s spatial/decomposition tree. Fully serializable
 * (plain numbers/strings) so it can be posted across a worker boundary.
 */
interface BimTreeNode {
    /** The element's GlobalId. */
    readonly id: string;
    /** Display label — the element's name, or its category when unnamed. */
    readonly label: string;
    /** The element's IFC category. */
    readonly category: BimCategory;
    readonly children: readonly BimTreeNode[];
}

/** A serializable summary of a model's structure, rooted at the project. */
interface BimTreeSummary {
    /** The project node and its nested spatial structure + contained elements. */
    readonly root: BimTreeNode | null;
    /** Number of nodes in the tree (the project and everything reachable from it). */
    readonly elementCount: number;
}

interface GeometryCleanupDiagnostic {
    readonly operation: string;
    readonly itemIndex: number;
    readonly resourceKind: 'SHAPE' | 'TRANSFORM';
    readonly localId?: RecordRef;
    readonly cause: unknown;
}

type CleanupReport = {
    readonly kind: 'COMPLETE';
} | {
    readonly kind: 'FAILED';
    readonly diagnostics: NonEmpty<GeometryCleanupDiagnostic>;
};

type NonEmpty<T> = readonly [T, ...T[]];

type Body = {
    readonly kind: 'PARAMETRIC';
    readonly solids: NonEmpty<ValidSolid>;
} | {
    readonly kind: 'AUTHORITATIVE';
    readonly solids: NonEmpty<ValidSolid>;
};

type BodyOperation = 'validateBody' | 'copyBody' | 'transformBody' | 'bodyBounds' | 'measureBodyMaterial';

type BodySpace = {
    readonly kind: 'LOCAL';
} | {
    readonly kind: 'RESOLVED';
    readonly tag: string;
    readonly frame: RigidFrame;
};

interface BodyBounds {
    readonly space: {
        readonly kind: 'LOCAL';
    } | {
        readonly kind: 'RESOLVED';
        readonly tag: string;
    };
    readonly bounds: Readonly<Bounds3D>;
}

/** Borrow only. Reject duplicate handles and exact wrapped resource objects.
 * Independent copies may share topology. Other external aliases remain a caller
 * ownership precondition; rejection does not disable an alias's disposer/finalizer.
 * Freezing a descriptor/collection neither clones nor transfers native handles.
 */
function validateBody(input: unknown): Result<Body, BodyError>;

/** Borrow protected Product-local items. Borrowers must not dispose the retained handles. */
function bodySolids(body: Body): NonEmpty<ValidSolid>;

/** Owner-only cleanup. COMPLETE means no failure was observable at the BIM boundary.
 * A FAILED release must not be retried: its native-release outcome can be unknown.
 */
function disposeBody(body: Body): CleanupReport;

/** Borrow a Body; return a fresh independently owned copy with unchanged authority/order. */
function copyBody(body: Body): Result<Body, BodyError>;

/** Borrow inputs; even identity placement returns fresh, independently disposable items. */
function transformBody(body: Body, frame: RigidFrame): Result<Body, BodyError>;

/** Occupied material in mm³. Borrowed imported items need no authored Body descriptor. */
function measureBodyMaterial(solids: NonEmpty<ValidSolid>): Result<number, BodyError>;

/** All-item tight bounds. A resolved tag belongs to the caller, not a document identity. */
function bodyBounds(body: Body | NonEmpty<ValidSolid>, space?: BodySpace): Result<BodyBounds, BodyError>;

type PlacementTarget = Readonly<z.infer<typeof referenceTarget>>;

const referenceTarget: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"DOCUMENT">;
    record: z.ZodInstanceOf<RecordRef>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"EXTERNAL">;
    identifier: z.ZodString;
}, z.core.$strict>], "kind">;

type PlacementDefinition = {
    readonly kind: 'LOCAL_FRAME';
    readonly frame: FrameInput;
    readonly relativeTo?: RecordRef;
} | {
    readonly kind: 'GRID_REFERENCE' | 'LINEAR_REFERENCE';
    readonly references: readonly PlacementTarget[];
    readonly parameters: Readonly<Record<string, number>>;
};

type Vec3 = readonly [number, number, number];

type Mat4x4 = readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number
];

interface FrameInput {
    readonly origin: Vec3;
    readonly axisX: Vec3;
    readonly axisZ: Vec3;
}

/** Construction is private; every exposed matrix is an immutable snapshot. */
class RigidFrame {
    #private;
    private constructor();
    get matrix(): Mat4x4;
    static fromMatrix(input: unknown): Result<RigidFrame, BimError>;
}

function frameFromMatrix(input: unknown): Result<RigidFrame, BimError>;

function frameFromPlacement(input: unknown): Result<RigidFrame, BimError>;

function decomposeFrame(frame: RigidFrame): FrameInput;

function rotationFrame(angleDeg: number, axis?: unknown, at?: unknown): Result<RigidFrame, BimError>;

const IDENTITY_FRAME: RigidFrame;

function translationFrame(v: unknown): Result<RigidFrame, BimError>;

/** Right operand acts first. Revalidate the result, including translation overflow. */
function frameMul(a: RigidFrame, b: RigidFrame): Result<RigidFrame, BimError>;

function frameInverse(frame: RigidFrame): Result<RigidFrame, BimError>;

type IfcGuid = string & {
    readonly [__ifcGuidBrand]: true;
};

function newIfcGuid(): IfcGuid;

function isValidIfcGuid(s: string): s is IfcGuid;

/**
 * Synchronously derives a stable IFC GlobalId from an arbitrary stable key.
 * Re-running with the same key always yields the same GUID, so serializing an
 * identical model twice produces byte-for-byte identical GlobalIds. Distinct
 * keys yield distinct, format-valid (22-char) GlobalIds.
 */
function deriveIfcGuidSync(stableKey: string): IfcGuid;

/**
 * Async wrapper over {@link deriveIfcGuidSync} for callers that prefer a Promise
 * surface. The derivation itself is synchronous and deterministic.
 */
function deriveIfcGuid(stableKey: string): Promise<IfcGuid>;

type LengthUnit = 'mm' | 'm' | 'in' | 'ft';

interface UnitSystem {
    readonly length: LengthUnit;
}

const DEFAULT_UNITS: UnitSystem;

function toLengthMm(value: number, unit: LengthUnit): number;

type BimErrorKind = 'BIM_SPEC' | 'BIM_IFC' | 'BIM_GEOMETRY' | 'BIM_IMPORT' | 'BIM_BCF' | 'BIM_IDS';

interface BimError {
    readonly kind: BimErrorKind;
    readonly code: string;
    readonly message: string;
    readonly cause?: unknown;
    readonly metadata?: Readonly<Record<string, unknown>>;
}

function specError(code: string, message: string, cause?: unknown): BimError;

function geometryError(code: string, message: string, cause?: unknown): BimError;

function fromBrepError(inner: BrepError, code: string, message: string): BimError;

type BodyClassification = (typeof bodyClassifications)[number];

const bodyClassifications: readonly ["WALL", "RAILING", "MEMBER", "PLATE", "SIGN", "DOOR", "WINDOW", "STAIR", "RAMP", "SLAB", "ROOF", "SPACE", "COVERING", "BEAM", "COLUMN", "FOOTING", "PILE", "PROXY", "EARTHWORKS_FILL"];

interface RoofOpeningSpec {
    readonly kind: 'ROOF_OPENING';
    readonly sizeX: number;
    readonly sizeY: number;
    readonly depth: number;
}

interface ClassificationSpecs {
    WALL: WallSpec;
    SLAB: SlabSpec;
    BEAM: BeamSpec;
    COLUMN: ColumnSpec;
    OPENING: OpeningSpec;
    DOOR: Omit<DoorSpec, 'wallLocalId' | 'offsetFromFloor' | 'offsetAlongWall'>;
    WINDOW: Omit<WindowSpec, 'wallLocalId' | 'offsetFromFloor' | 'offsetAlongWall'>;
    PROXY: Omit<ProxySpec, 'solid'>;
    SPACE: SpaceSpec;
    ROOF: RoofSpec;
    CURTAIN_WALL: CurtainWallSpec;
    FOOTING: FootingSpec;
    PILE: PileSpec;
    STAIR: StairSpec;
    RAMP: RampSpec;
    RAILING: RailingSpec;
    COVERING: CoveringSpec;
    ELEMENT_ASSEMBLY: ElementAssemblySpec;
    ZONE: ZoneSpec;
    SYSTEM: SystemSpec;
    PROJECT: ProjectSpec;
    SITE: SiteSpec;
    BRIDGE: BridgeSpec;
    BRIDGE_PART: BridgePartSpec;
    EARTHWORKS_FILL: Omit<EarthworksFillSpec, 'solid'>;
    BUILDING: BuildingSpec;
    STOREY: StoreySpec;
    MEMBER: CurtainComponentSpec;
    PLATE: CurtainComponentSpec;
    SIGN: never;
}

interface CurtainComponentSpec {
    readonly name: string;
    readonly size: readonly [number, number, number];
}

type BimCategory = BodyClassification | 'OPENING' | 'CURTAIN_WALL' | 'ELEMENT_ASSEMBLY' | 'ZONE' | 'SYSTEM' | 'PROJECT' | 'SITE' | 'BRIDGE' | 'BRIDGE_PART' | 'BUILDING' | 'STOREY';

type WallOpeningSpec = {
    readonly kind: 'WALL_OPENING';
    readonly width: number;
    readonly height: number;
    readonly offsetAlongWall: number;
    readonly offsetFromFloor: number;
};

type SlabOpeningSpec = {
    readonly kind: 'SLAB_OPENING';
    readonly sizeX: number;
    readonly sizeY: number;
    readonly offsetX: number;
    readonly offsetY: number;
};

type OpeningSpec = WallOpeningSpec | SlabOpeningSpec | RoofOpeningSpec;

function isWallOpening(spec: OpeningSpec): spec is WallOpeningSpec;

function isSlabOpening(spec: OpeningSpec): spec is SlabOpeningSpec;

type AnyBimElement = {
    [C in BimCategory]: BimElement<C>;
}[BimCategory];

interface AggregatesRel {
    readonly kind: 'AGGREGATES';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly relatingObject: RecordRef;
    readonly relatedObjects: readonly RecordRef[];
}

interface ContainedInRel {
    readonly kind: 'CONTAINED_IN';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly relatingStructure: RecordRef;
    readonly relatedElements: readonly RecordRef[];
}

interface AssociatesMaterialRel {
    readonly kind: 'ASSOCIATES_MATERIAL';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly materialName: string;
    readonly relatedObjects: readonly RecordRef[];
    /**
     * When present, the element is associated via an IfcMaterialLayerSet built from
     * these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
}

interface AssociatesClassificationRel {
    readonly kind: 'ASSOCIATES_CLASSIFICATION';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly ref: ClassificationRef;
    readonly relatedObjects: readonly RecordRef[];
}

interface VoidsRel {
    readonly kind: 'VOIDS';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly hostLocalId: RecordRef;
    readonly hostCategory: 'WALL' | 'SLAB' | 'ROOF';
    readonly openingLocalId: RecordRef;
}

interface FillsOpeningRel {
    readonly kind: 'FILLS_OPENING';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly openingLocalId: RecordRef;
    readonly fillerLocalId: RecordRef;
}

interface SpaceBoundaryRel {
    readonly kind: 'SPACE_BOUNDARY';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly spaceLocalId: RecordRef;
    readonly elementLocalId: RecordRef;
    readonly connectionType: 'PHYSICAL' | 'VIRTUAL' | 'NOTDEFINED';
}

/** Element-level decomposition of an IfcElementAssembly into its parts. */
interface NestsRel {
    readonly kind: 'NESTS';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly relatingObject: RecordRef;
    readonly relatedObjects: readonly RecordRef[];
}

/** Logical connection between two elements (IfcRelConnectsElements). */
interface ConnectsElementsRel {
    readonly kind: 'CONNECTS_ELEMENTS';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly relatingElementLocalId: RecordRef;
    readonly relatedElementLocalId: RecordRef;
    readonly description?: string | undefined;
}

/** Connection between two path-based elements at specified ends (IfcRelConnectsPathElements). */
interface ConnectsPathElementsRel {
    readonly kind: 'CONNECTS_PATH_ELEMENTS';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly relatingElementLocalId: RecordRef;
    readonly relatedElementLocalId: RecordRef;
    readonly relatingConnectionType: 'ATSTART' | 'ATEND' | 'ATPATH' | 'NOTDEFINED';
    readonly relatedConnectionType: 'ATSTART' | 'ATEND' | 'ATPATH' | 'NOTDEFINED';
    readonly description?: string | undefined;
}

/** Links a covering to its host as a physical part (IfcRelAggregates in IFC4 and later). */
interface CoversElementRel {
    readonly kind: 'COVERS_ELEMENT';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly hostLocalId: RecordRef;
    readonly coveringLocalId: RecordRef;
}

/**
 * Assigns members to a grouping object — a zone or system (IfcRelAssignsToGroup).
 * `groupLocalId` is the IfcZone/IfcSystem; `memberLocalIds` are the assigned
 * spaces or elements.
 */
interface AssignsToGroupRel {
    readonly kind: 'ASSIGNS_TO_GROUP';
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly groupLocalId: RecordRef;
    readonly memberLocalIds: readonly RecordRef[];
}

type BimRelationship = AggregatesRel | ContainedInRel | AssociatesMaterialRel | AssociatesClassificationRel | VoidsRel | FillsOpeningRel | SpaceBoundaryRel | NestsRel | ConnectsElementsRel | ConnectsPathElementsRel | CoversElementRel | AssignsToGroupRel;

/**
 * Shared material-association value types. Pure data, no imports, so they are
 * safe to reference from both the type layer (relationships, specs) and the
 * ifc-writer layer without risking a circular import.
 */
/** One physical layer in a layered material set (e.g. a wall build-up). */
interface MaterialLayer {
    readonly name: string;
    readonly thicknessMm: number;
    readonly isVentilated?: boolean | undefined;
    readonly priority?: number | undefined;
    /** Bulk density (kg/m³) for analytic weight quantities; nominal lookup used when absent. */
    readonly densityKgM3?: number | undefined;
}

/** One reference within a system. A parent chain terminates at that same system. */
interface ClassificationReferenceNode {
    readonly code: string;
    /** The reference label (IfcClassificationReference.Name). */
    readonly description?: string | undefined;
    readonly referenceDescription?: string | undefined;
    readonly referenceLocation?: string | undefined;
    readonly parent?: ClassificationReferenceNode | undefined;
}

type BimPropertySets = Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>>;

interface ElementMetadata {
    readonly name?: string;
    readonly description?: string;
    readonly objectType?: string;
    readonly tag?: string;
}

interface OccurrenceSemantics {
    readonly metadata?: ElementMetadata;
    readonly role?: string;
    readonly properties?: BimPropertySets;
}

interface BimTypeSpec {
    readonly definitionKey: string;
    readonly category: BodyClassification | 'CURTAIN_WALL' | 'ELEMENT_ASSEMBLY';
    readonly name: string;
    readonly role?: string;
    /** Authored type label for a user-defined role. */
    readonly objectType?: string;
    readonly properties?: BimPropertySets;
    readonly classifications?: readonly ClassificationRef[];
}

class RecordRef {
    private readonly documentRecord;
    constructor(ordinal: number);
}

/** Identity options for adders that create TWO elements: `stableKey` names
 *  the filler (door/window), `openingStableKey` the synthesized opening. */
interface OpeningIdentityOptions extends ElementIdentityOptions {
    readonly openingStableKey?: string | undefined;
    readonly solids?: NonEmpty<ValidSolid>;
}

interface BodyError extends BimError {
    readonly operation: BodyOperation;
    readonly itemIndex?: number;
    readonly cleanup: CleanupReport;
}

type RecordGeometry<C extends BimCategory> = BimGeometryFor<C> extends Body ? {
    readonly representation: 'BODY';
    readonly placement: PlacementDefinition;
    readonly geometry: BimGeometryFor<C>;
} : {
    readonly representation: 'NONE';
    readonly reason: 'ASSEMBLY' | 'OPENING_REFERENCE' | 'SPATIAL' | 'GROUP';
    readonly geometry: null;
    readonly placement: PlacementDefinition | null;
};

type BimGeometryFor<C extends BimCategory> = C extends BodyClassification ? Body : null;

type BodySpec<C extends BimCategory> = BimGeometryFor<C> extends Body ? BimSpecFor<C> | null : BimSpecFor<C>;

type BimSpecFor<C extends BimCategory> = ClassificationSpecs[C];

type BimElement<C extends BimCategory> = RecordGeometry<C> & OccurrenceSemantics & {
    readonly stableKey?: string;
    readonly definitionKey?: string;
    readonly guid: IfcGuid;
    readonly localId: RecordRef;
    readonly category: C;
    readonly spec: BodySpec<C>;
};

interface ClassificationRef extends ClassificationReferenceNode {
    readonly system: string;
    readonly source?: string | undefined;
    readonly edition?: string | undefined;
    readonly editionDate?: string | undefined;
    /** Classification system URI, separate from an individual reference's URI. */
    readonly location?: string | undefined;
    readonly systemDescription?: string | undefined;
}

interface AuthoredBodyInput extends OccurrenceSemantics {
    readonly category: BodyClassification;
    readonly placement: PlacementDefinition;
    readonly solids: Extract<Body, {
        kind: 'AUTHORITATIVE';
    }>['solids'];
    readonly stableKey?: string;
    readonly definitionKey?: string;
    readonly openingLocalId?: RecordRef;
}

interface BimTypeDefinition extends BimTypeSpec {
    readonly guid: IfcGuid;
}
export { type FrameSpace, type DocumentFrame, type ProjectSpec, type ProjectCrs, type SurfaceStyleSpec, BimDocument, type AuthoredBodyInput, type BodyCommitReceipt, type ElementIdentityOptions, type OpeningIdentityOptions, type BimTreeNode, type BimTreeSummary, bodySolids, validateBody, copyBody, transformBody, bodyBounds, measureBodyMaterial, disposeBody, type NonEmpty, type Body, type BodyError, type BodyOperation, type BodyBounds, type BodySpace, type CleanupReport, type GeometryCleanupDiagnostic, type PlacementDefinition, type FrameInput, type RigidFrame, type Mat4x4, frameFromPlacement, frameFromMatrix, decomposeFrame, frameMul, frameInverse, translationFrame, rotationFrame, IDENTITY_FRAME, newIfcGuid, isValidIfcGuid, type IfcGuid, deriveIfcGuid, deriveIfcGuidSync, DEFAULT_UNITS, toLengthMm, type UnitSystem, type LengthUnit, specError, geometryError, fromBrepError, type BimError, type BimErrorKind, type BimCategory, type BimElement, type AnyBimElement, type OpeningSpec, type WallOpeningSpec, type SlabOpeningSpec, isWallOpening, isSlabOpening, type BimRelationship, type AssociatesMaterialRel, type AssociatesClassificationRel, type VoidsRel, type FillsOpeningRel, type SpaceBoundaryRel, type NestsRel, type ConnectsElementsRel, type ConnectsPathElementsRel, type CoversElementRel, type AssignsToGroupRel, type MaterialLayer, type ClassificationRef, type ClassificationReferenceNode, type BimPropertySets, type ElementMetadata, type OccurrenceSemantics, type BimTypeSpec, type BimTypeDefinition, type RecordRef };
}
declare module 'brepjs-bim/authoring' {
import type { BimDocument, AuthoredBodyInput, ElementIdentityOptions, OpeningIdentityOptions, Body, PlacementDefinition, FrameInput, MaterialLayer, ClassificationRef, BimError, RecordRef } from 'brepjs-bim';
import type { OrientedFace, PlanarFace, Result, ValidSolid } from 'brepjs';

const roofOpening: z.ZodObject<{
    kind: z.ZodLiteral<"ROOF_OPENING">;
    sizeX: z.ZodNumber;
    sizeY: z.ZodNumber;
    depth: z.ZodNumber;
}, z.core.$strict>;

class BimAuthoring {
    #private;
    private readonly document;
    /** The supplied solids already contain the void. Its definition records intent only. */
    addRoofWithOpening(input: Omit<AuthoredBodyInput, 'category' | 'openingLocalId' | 'stableKey'> & {
        readonly stableKey: string;
        readonly opening: {
            readonly slot: string;
            readonly frame: FrameInput;
            readonly definition: z.infer<typeof roofOpening>;
        };
    }): Result<{
        readonly roof: RecordRef;
        readonly opening: RecordRef;
    }, BimError>;
    constructor(document: BimDocument);
    addSite(spec: SiteSpec, options?: ElementIdentityOptions & {
        readonly placementParent?: RecordRef;
    }): Result<RecordRef, BimError>;
    addBridge(spec: BridgeSpec, options?: ElementIdentityOptions & {
        readonly placementParent?: RecordRef;
    }): Result<RecordRef, BimError>;
    addBridgePart(spec: BridgePartSpec, options?: ElementIdentityOptions & {
        readonly placementParent?: RecordRef;
    }): Result<RecordRef, BimError>;
    /** Adds a typed IfcEarthworksFill body. Ownership of `spec.solid` transfers
     * to the model only when this call succeeds. */
    addEarthworksFill(spec: EarthworksFillSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addBuilding(spec: BuildingSpec, options?: ElementIdentityOptions & {
        readonly placementParent?: RecordRef;
    }): Result<RecordRef, BimError>;
    addStorey(spec: StoreySpec, options?: ElementIdentityOptions & {
        readonly placementParent?: RecordRef;
    }): Result<RecordRef, BimError>;
    addWall(spec: WallSpec, options?: ElementIdentityOptions & {
        readonly body?: Extract<Body, {
            kind: 'AUTHORITATIVE';
        }>;
    }): Result<RecordRef, BimError>;
    addSlab(spec: SlabSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addBeam(spec: BeamSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addColumn(spec: ColumnSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addSpace(spec: SpaceSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addRoof(spec: RoofSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addCurtainWall(spec: CurtainWallSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addFooting(spec: FootingSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addPile(spec: PileSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    /** Realize each stair flight once in assembly coordinates. */
    addStair(spec: StairSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    /** Realize each ramp flight once in assembly coordinates. */
    addRamp(spec: RampSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addRailing(spec: RailingSpec, options?: ElementIdentityOptions & {
        readonly body?: Extract<Body, {
            kind: 'AUTHORITATIVE';
        }>;
    }): Result<RecordRef, BimError>;
    /**
     * Adds an IfcCovering. When `hostLocalId` is supplied, a
     * covering relationship linking the covering to its host (e.g. a slab it
     * finishes) is recorded for export.
     */
    addCovering(spec: CoveringSpec, hostLocalId?: RecordRef, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    /**
     * Adds an IfcElementAssembly grouping container. The assembly has no geometry;
     * attach parts with {@link aggregate} (IfcRelAggregates) or {@link nest}
     * (IfcRelNests, order-preserving). Returns the assembly's localId.
     */
    addElementAssembly(spec: ElementAssemblySpec, options?: ElementIdentityOptions & {
        readonly placementParent?: RecordRef;
    }): Result<RecordRef, BimError>;
    /**
     * Adds an IfcZone grouping object (a thermal/fire/occupancy zone). The zone
     * carries no geometry; attach members (spaces or other elements) with
     * {@link assignToGroup}. Returns the zone's localId as a Result.
     */
    addZone(spec: ZoneSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    /**
     * Adds an IfcSystem grouping object (an HVAC/electrical/plumbing system). The
     * system carries no geometry; attach members with {@link assignToGroup}.
     * Returns the system's localId as a Result.
     */
    addSystem(spec: SystemSpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    /**
     * Adds an IfcBuildingElementProxy. The model TAKES OWNERSHIP of `spec.solid`
     * and disposes it on model disposal; the caller must not dispose it (see
     * {@link ProxySpec.solid}).
     */
    addProxy(spec: ProxySpec, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
    addFillerPanel(input: {
        category: 'DOOR' | 'WINDOW';
        width: number;
        height: number;
        materialName: string;
        placement: PlacementDefinition;
        stableKey?: string;
        openingLocalId?: RecordRef;
    }): Result<RecordRef, BimError>;
    addDoorAndCutWall(spec: DoorSpec, options?: OpeningIdentityOptions): Result<RecordRef, BimError>;
    addWindowAndCutWall(spec: WindowSpec, options?: OpeningIdentityOptions): Result<RecordRef, BimError>;
    /** Record a rectangular Opening and its filler in an already-cut authored Wall. */
    fillRetainedWall(category: 'DOOR' | 'WINDOW', spec: DoorSpec | WindowSpec, options?: OpeningIdentityOptions): Result<RecordRef, BimError>;
    addSlabOpening(input: SlabOpeningInput, options?: ElementIdentityOptions): Result<RecordRef, BimError>;
}

/** Recipe commands operate on the supplied document's transaction. */
function authoring(document: BimDocument): BimAuthoring;

/** A straight wall aligned along an arbitrary axis in 3D. All dimensions in mm. */
interface WallSpec {
    readonly length: number;
    readonly height: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly acousticRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly loadBearing?: boolean | undefined;
    readonly status?: string | undefined;
    /**
     * When present, the wall is associated via a layered IfcMaterialLayerSet built
     * from these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the wall with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseWallSpec(input: unknown): Result<WallSpec, BimError>;

type SlabPredefinedType = 'FLOOR' | 'ROOF' | 'LANDING' | 'BASESLAB';

interface SlabSpec {
    readonly length: number;
    readonly width: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType: SlabPredefinedType;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly acousticRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly loadBearing?: boolean | undefined;
    readonly combustible?: boolean | undefined;
    readonly compartmentation?: boolean | undefined;
    readonly status?: string | undefined;
    /**
     * When present, the slab is associated via a layered IfcMaterialLayerSet built
     * from these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the slab with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseSlabSpec(input: unknown): Result<SlabSpec, BimError>;

type BeamPredefinedType = 'BEAM' | 'JOIST' | 'LINTEL' | 'HOLLOWCORE' | 'PURLIN' | 'RAFTER' | 'SPANDREL' | 'T_BEAM' | 'NOTDEFINED';

interface BeamSpec {
    readonly length: number;
    readonly profile: Profile;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType?: BeamPredefinedType | undefined;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly loadBearing?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly acousticRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly status?: string | undefined;
    /**
     * When present, the beam is associated via a layered IfcMaterialLayerSet built
     * from these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the beam with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseBeamSpec(input: unknown): Result<BeamSpec, BimError>;

type ColumnPredefinedType = 'COLUMN' | 'PILASTER' | 'NOTDEFINED';

interface ColumnSpec {
    readonly height: number;
    readonly profile: Profile;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType?: ColumnPredefinedType | undefined;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly loadBearing?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly acousticRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly status?: string | undefined;
    /**
     * When present, the column is associated via a layered IfcMaterialLayerSet
     * built from these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the column with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseColumnSpec(input: unknown): Result<ColumnSpec, BimError>;

type RectangularProfile = {
    readonly kind: 'RECTANGULAR';
    readonly width: number;
    readonly height: number;
};

type CircularProfile = {
    readonly kind: 'CIRCULAR';
    readonly radius: number;
};

type IShapeProfile = {
    readonly kind: 'I_BEAM';
    readonly overallWidth: number;
    readonly overallDepth: number;
    readonly flangeThickness: number;
    readonly webThickness: number;
    readonly filletRadius?: number | undefined;
};

type CoreProfile = RectangularProfile | CircularProfile | IShapeProfile;

type Profile = CoreProfile | ExtendedProfile;

/** Narrows a profile to the extended (non-core) variants. */
function isExtendedProfile(profile: Profile): profile is ExtendedProfile;

function parseProfile(input: unknown): Result<Profile, BimError>;

type Pt2 = readonly [number, number];

interface LShapeProfile {
    readonly kind: 'L_SHAPE';
    readonly depth: number;
    readonly width: number;
    readonly legThickness: number;
    readonly filletRadius?: number | undefined;
}

interface TShapeProfile {
    readonly kind: 'T_SHAPE';
    readonly depth: number;
    readonly flangeWidth: number;
    readonly webThickness: number;
    readonly flangeThickness: number;
    readonly filletRadius?: number | undefined;
}

interface UShapeProfile {
    readonly kind: 'U_SHAPE';
    readonly depth: number;
    readonly flangeWidth: number;
    readonly webThickness: number;
    readonly flangeThickness: number;
}

interface ZShapeProfile {
    readonly kind: 'Z_SHAPE';
    readonly depth: number;
    readonly flangeWidth: number;
    readonly webThickness: number;
    readonly flangeThickness: number;
}

interface CShapeProfile {
    readonly kind: 'C_SHAPE';
    readonly depth: number;
    readonly width: number;
    readonly wallThickness: number;
    readonly girth: number;
    readonly internalFilletRadius?: number | undefined;
}

interface AsymmetricIShapeProfile {
    readonly kind: 'ASYMMETRIC_I';
    readonly overallDepth: number;
    readonly webThickness: number;
    readonly topFlangeWidth: number;
    readonly topFlangeThickness: number;
    readonly bottomFlangeWidth: number;
    readonly bottomFlangeThickness: number;
}

interface EllipseProfile {
    readonly kind: 'ELLIPSE';
    readonly semiAxis1: number;
    readonly semiAxis2: number;
}

interface TrapeziumProfile {
    readonly kind: 'TRAPEZIUM';
    readonly bottomXDim: number;
    readonly topXDim: number;
    readonly yDim: number;
    readonly topXOffset: number;
}

interface RectangleHollowProfile {
    readonly kind: 'RECTANGLE_HOLLOW';
    readonly xDim: number;
    readonly yDim: number;
    readonly wallThickness: number;
    readonly innerFilletRadius?: number | undefined;
    readonly outerFilletRadius?: number | undefined;
}

interface CircleHollowProfile {
    readonly kind: 'CIRCLE_HOLLOW';
    readonly radius: number;
    readonly wallThickness: number;
}

interface ArbitraryClosedProfile {
    readonly kind: 'ARBITRARY_CLOSED';
    readonly points: ReadonlyArray<Pt2>;
}

interface ArbitraryProfileWithVoids {
    readonly kind: 'ARBITRARY_WITH_VOIDS';
    readonly outerPoints: ReadonlyArray<Pt2>;
    readonly voids: ReadonlyArray<ReadonlyArray<Pt2>>;
}

type ExtendedProfile = LShapeProfile | TShapeProfile | UShapeProfile | ZShapeProfile | CShapeProfile | AsymmetricIShapeProfile | EllipseProfile | TrapeziumProfile | RectangleHollowProfile | CircleHollowProfile | ArbitraryClosedProfile | ArbitraryProfileWithVoids;

function extendedProfileArea(profile: ExtendedProfile): number;

function extendedProfileToFace(profile: ExtendedProfile): Result<OrientedFace & PlanarFace, BimError>;

type SpacePredefinedType = 'SPACE' | 'PARKING' | 'GFA' | 'INTERNAL' | 'EXTERNAL' | 'NOTDEFINED';

interface SpaceSpec {
    readonly name: string;
    readonly length: number;
    readonly width: number;
    readonly height: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly materialName: string;
    readonly predefinedType?: SpacePredefinedType | undefined;
    readonly longName?: string | undefined;
    readonly isExternal?: boolean | undefined;
    readonly status?: string | undefined;
    readonly finishCeiling?: string | undefined;
    readonly finishFloor?: string | undefined;
    /** When present, associates the space with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseSpaceSpec(input: unknown): Result<SpaceSpec, BimError>;

type RoofPredefinedType = 'FLAT_ROOF' | 'SHED_ROOF' | 'GABLE_ROOF' | 'HIP_ROOF' | 'HIPPED_GABLE_ROOF' | 'GAMBREL_ROOF' | 'MANSARD_ROOF' | 'BARREL_ROOF' | 'RAINBOW_ROOF' | 'BUTTERFLY_ROOF' | 'PAVILION_ROOF' | 'DOME_ROOF' | 'FREEFORM' | 'NOTDEFINED';

interface RoofSpec {
    readonly length: number;
    readonly width: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType: RoofPredefinedType;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly status?: string | undefined;
    /**
     * Optional roof slope in degrees (0 < pitch < 90). Its PRESENCE opts the roof
     * into shaped geometry built for `predefinedType` (shed/gable/hip/dome); when
     * absent the roof is a flat slab regardless of predefinedType (backward-
     * compatible). Ignored geometrically for DOME_ROOF (a hemisphere).
     */
    readonly pitch?: number | undefined;
    /**
     * When present, the roof is associated via a layered IfcMaterialLayerSet built
     * from these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the roof with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseRoofSpec(input: unknown): Result<RoofSpec, BimError>;

/**
 * Enumeration literals transcribed verbatim from `IfcCurtainWallTypeEnum` in
 * the buildingSMART IFC 4.3 ADD2 (`IFC4X3_ADD2`) EXPRESS schema:
 * https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/IFC4X3_ADD2.exp
 */
type CurtainWallPredefinedType = 'NOTDEFINED' | 'USERDEFINED';

/**
 * A planar curtain wall, modelled as a rectangular grid of glazing panels
 * (IfcPlate) framed by mullions (IfcMember). The wall spans `width` (along the
 * local X axis) by `height` (local Z), and is subdivided into `columns` × `rows`
 * panels. Mullions run along every internal and boundary grid line.
 *
 * All dimensions in mm. Geometry is unplaced template geometry built in the
 * local XY/XZ plane; origin/axisX/axisZ place the assembly in world space via
 * IfcLocalPlacement.
 */
interface CurtainWallSpec {
    readonly width: number;
    readonly height: number;
    readonly columns: number;
    readonly rows: number;
    readonly panelThickness: number;
    readonly mullionWidth: number;
    readonly mullionDepth: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly materialName: string;
    readonly predefinedType?: CurtainWallPredefinedType | undefined;
    readonly panelMaterialName?: string | undefined;
    readonly mullionMaterialName?: string | undefined;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly status?: string | undefined;
    readonly classification?: ClassificationRef | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseCurtainWallSpec(input: unknown): Result<CurtainWallSpec, BimError>;

type FootingPredefinedType = 'CAISSON_FOUNDATION' | 'FOOTING_BEAM' | 'PAD_FOOTING' | 'PILE_CAP' | 'STRIP_FOOTING' | 'NOTDEFINED';

type PilePredefinedType = 'BORED' | 'DRIVEN' | 'JETGROUTING' | 'NOTDEFINED';

type PileConstructionType = 'CAST_IN_PLACE' | 'COMPOSITE' | 'PRECAST_CONCRETE' | 'PREFAB_STEEL';

interface FootingSpec {
    readonly length: number;
    readonly width: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType?: FootingPredefinedType | undefined;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly loadBearing?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly status?: string | undefined;
    /**
     * When present, the footing is associated via a layered IfcMaterialLayerSet
     * built from these layers instead of the bare `materialName` IfcMaterial.
     */
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the footing with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

interface PileSpec {
    readonly length: number;
    readonly profile: Profile;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType?: PilePredefinedType | undefined;
    readonly constructionType?: PileConstructionType | undefined;
    readonly materialName: string;
    readonly loadBearing?: boolean | undefined;
    readonly status?: string | undefined;
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    /** When present, associates the pile with an external classification code. */
    readonly classification?: ClassificationRef | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseFootingSpec(input: unknown): Result<FootingSpec, BimError>;

function parsePileSpec(input: unknown): Result<PileSpec, BimError>;

type StairPredefinedType = 'STRAIGHT_RUN_STAIR' | 'TWO_STRAIGHT_RUN_STAIR' | 'QUARTER_WINDING_STAIR' | 'QUARTER_TURN_STAIR' | 'HALF_WINDING_STAIR' | 'HALF_TURN_STAIR' | 'TWO_QUARTER_WINDING_STAIR' | 'TWO_QUARTER_TURN_STAIR' | 'THREE_QUARTER_WINDING_STAIR' | 'THREE_QUARTER_TURN_STAIR' | 'SPIRAL_STAIR' | 'DOUBLE_RETURN_STAIR' | 'CURVED_RUN_STAIR' | 'TWO_CURVED_RUN_STAIR' | 'NOTDEFINED';

interface StairFlightSpec {
    readonly width: number;
    readonly riserHeight: number;
    readonly treadLength: number;
    readonly numberOfRisers: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly materialName: string;
}

interface StairSpec {
    readonly name?: string | undefined;
    readonly predefinedType?: StairPredefinedType | undefined;
    readonly flights: readonly StairFlightSpec[];
    readonly materialName: string;
    readonly status?: string | undefined;
    readonly classification?: ClassificationRef | undefined;
}

function parseStairFlightSpec(input: unknown): Result<StairFlightSpec, BimError>;

function parseStairSpec(input: unknown): Result<StairSpec, BimError>;

type RampPredefinedType = 'STRAIGHT_RUN_RAMP' | 'TWO_STRAIGHT_RUN_RAMP' | 'QUARTER_TURN_RAMP' | 'TWO_QUARTER_TURN_RAMP' | 'HALF_TURN_RAMP' | 'SPIRAL_RAMP' | 'NOTDEFINED';

type RampFlightPredefinedType = 'STRAIGHT' | 'SPIRAL' | 'NOTDEFINED';

interface RampFlightSpec {
    readonly width: number;
    readonly length: number;
    readonly slope: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly materialName: string;
    readonly predefinedType?: RampFlightPredefinedType | undefined;
}

interface RampSpec {
    readonly name?: string | undefined;
    readonly predefinedType?: RampPredefinedType | undefined;
    readonly flights: readonly RampFlightSpec[];
    readonly materialName: string;
    readonly status?: string | undefined;
    readonly classification?: ClassificationRef | undefined;
}

function parseRampFlightSpec(input: unknown): Result<RampFlightSpec, BimError>;

function parseRampSpec(input: unknown): Result<RampSpec, BimError>;

type RailingPredefinedType = 'BALUSTRADE' | 'GUARDRAIL' | 'HANDRAIL' | 'NOTDEFINED';

/**
 * A straight railing run: a rail of rectangular cross-section (thickness × height)
 * swept along the run length. All dimensions in mm. The cross-section profile lies
 * in the local YZ plane and is swept along local +X by `length`.
 * origin/axisX/axisZ position the railing in world space via IfcLocalPlacement.
 */
interface RailingSpec {
    readonly length: number;
    readonly height: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType?: RailingPredefinedType | undefined;
    readonly materialName: string;
    /**
     * Geometric infill style. 'PANEL' (default) is a single swept panel; 'POSTED'
     * is vertical posts plus top & bottom rails. Orthogonal to `predefinedType`
     * (which is the IFC usage role, not a geometry descriptor).
     */
    readonly infill?: 'PANEL' | 'POSTED' | undefined;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly status?: string | undefined;
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseRailingSpec(input: unknown): Result<RailingSpec, BimError>;

type CoveringPredefinedType = 'CEILING' | 'FLOORING' | 'CLADDING' | 'ROOFING' | 'MOLDING' | 'SKIRTINGBOARD' | 'INSULATION' | 'MEMBRANE' | 'SLEEVING' | 'WRAPPING' | 'NOTDEFINED';

/**
 * A thin rectangular covering sheet (floor finish, ceiling, cladding panel).
 * All dimensions in mm. The footprint rectangle (length × width) lies in the
 * local XY plane and extrudes along local +Z by `thickness`.
 * origin/axisX/axisZ position the covering in world space via IfcLocalPlacement.
 */
interface CoveringSpec {
    readonly length: number;
    readonly width: number;
    readonly thickness: number;
    readonly origin: [number, number, number];
    readonly axisX: [number, number, number];
    readonly axisZ: [number, number, number];
    readonly predefinedType?: CoveringPredefinedType | undefined;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
    readonly status?: string | undefined;
    readonly materialLayers?: readonly MaterialLayer[] | undefined;
    readonly layerSetName?: string | undefined;
    readonly classification?: ClassificationRef | undefined;
    readonly manufacturerName?: string | undefined;
    readonly manufacturerModel?: string | undefined;
    readonly manufacturerProductionYear?: number | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseCoveringSpec(input: unknown): Result<CoveringSpec, BimError>;

type AssemblyPredefinedType = 'ACCESSORY_ASSEMBLY' | 'ARCH' | 'BEAM_GRID' | 'BRACED_FRAME' | 'GIRDER' | 'REINFORCEMENT_UNIT' | 'RIGID_FRAME' | 'SLAB_FIELD' | 'TRUSS' | 'USERDEFINED' | 'NOTDEFINED';

/**
 * Enumeration literals transcribed verbatim from `IfcAssemblyPlaceEnum` in the
 * buildingSMART IFC 4.3 ADD2 (`IFC4X3_ADD2`) EXPRESS schema:
 * https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/IFC4X3_ADD2.exp
 */
type AssemblyPlace = 'SITE' | 'FACTORY' | 'NOTDEFINED';

/**
 * A grouping container (IfcElementAssembly). Carries no geometry of its own;
 * parts are attached via {@link BimDocument.aggregate} (IfcRelAggregates) or
 * {@link BimDocument.nest} (IfcRelNests, order-preserving).
 */
interface ElementAssemblySpec {
    readonly name?: string | undefined;
    readonly predefinedType?: AssemblyPredefinedType | undefined;
    readonly assemblyPlace?: AssemblyPlace | undefined;
}

function parseElementAssemblySpec(input: unknown): Result<ElementAssemblySpec, BimError>;

/**
 * A spatial zone — an IfcZone grouping spaces (or other zones) that share a
 * functional purpose such as a thermal, fire, or occupancy zone. Membership is
 * established separately via an ASSIGNS_TO_GROUP relationship referencing the
 * member localIds; the zone itself carries no geometry.
 */
interface ZoneSpec {
    readonly name: string;
    readonly longName?: string | undefined;
    readonly description?: string | undefined;
    readonly objectType?: string | undefined;
}

/**
 * A system — an IfcSystem grouping elements that together provide a service
 * (HVAC supply, electrical circuit, plumbing run). Like a zone, the system is a
 * pure grouping object; members are linked via an ASSIGNS_TO_GROUP relationship.
 */
interface SystemSpec {
    readonly name: string;
    readonly longName?: string | undefined;
    readonly description?: string | undefined;
    readonly objectType?: string | undefined;
}

function parseZoneSpec(input: unknown): Result<ZoneSpec, BimError>;

function parseSystemSpec(input: unknown): Result<SystemSpec, BimError>;

interface SurfaceStyleSpec {
    readonly name: string;
    /** Red channel, 0–1. */
    readonly r: number;
    /** Green channel, 0–1. */
    readonly g: number;
    /** Blue channel, 0–1. */
    readonly b: number;
    /** 0 = opaque (default), 1 = fully transparent. */
    readonly transparency?: number;
}

function parseSurfaceStyleSpec(input: unknown): Result<SurfaceStyleSpec, BimError>;

/** A door opening in a wall. All dimensions in mm. */
interface DoorSpec {
    readonly width: number;
    readonly height: number;
    readonly offsetAlongWall: number;
    readonly offsetFromFloor: number;
    readonly wallLocalId: RecordRef;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly acousticRating?: string | undefined;
}

/** A window opening in a wall. All dimensions in mm. */
interface WindowSpec {
    readonly width: number;
    readonly height: number;
    readonly offsetAlongWall: number;
    readonly offsetFromFloor: number;
    readonly wallLocalId: RecordRef;
    readonly materialName: string;
    readonly isExternal?: boolean | undefined;
    readonly fireRating?: string | undefined;
    readonly acousticRating?: string | undefined;
    readonly thermalTransmittance?: number | undefined;
}

function parseDoorSpec(input: unknown): Result<DoorSpec, BimError>;

function parseWindowSpec(input: unknown): Result<WindowSpec, BimError>;

/**
 * Input for BimAuthoring.addSlabOpening — a vertical through-hole in a slab.
 * All dimensions in mm, offsets in the slab's local XY frame.
 */
interface SlabOpeningInput {
    readonly sizeX: number;
    readonly sizeY: number;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly slabLocalId: RecordRef;
}

function parseSlabOpeningInput(input: unknown): Result<SlabOpeningInput, BimError>;

/**
 * IFC enumeration literals in this module are transcribed verbatim from the
 * buildingSMART IFC 4.3 ADD2 (`IFC4X3_ADD2`) EXPRESS schema, specifically
 * `IfcBridgeTypeEnum`, `IfcBridgePartTypeEnum`, `IfcFacilityUsageEnum`, and
 * `IfcEarthworksFillTypeEnum`:
 * https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/IFC4X3_ADD2.exp
 *
 * The Families-facing civil vocabulary stays target-independent; projection
 * into these IFC-owned keywords occurs in `familiesAdapter.ts`.
 */
type BridgePredefinedType = 'ARCHED' | 'CABLE_STAYED' | 'CANTILEVER' | 'CULVERT' | 'FRAMEWORK' | 'GIRDER' | 'SUSPENSION' | 'TRUSS' | 'USERDEFINED' | 'NOTDEFINED';

type BridgePartPredefinedType = 'ABUTMENT' | 'DECK' | 'DECK_SEGMENT' | 'FOUNDATION' | 'PIER' | 'PIER_SEGMENT' | 'PYLON' | 'SUBSTRUCTURE' | 'SUPERSTRUCTURE' | 'SURFACESTRUCTURE' | 'USERDEFINED' | 'NOTDEFINED';

type FacilityUsageType = 'LATERAL' | 'LONGITUDINAL' | 'REGION' | 'VERTICAL' | 'USERDEFINED' | 'NOTDEFINED';

type EarthworksFillPredefinedType = 'BACKFILL' | 'COUNTERWEIGHT' | 'EMBANKMENT' | 'SLOPEFILL' | 'SUBGRADE' | 'SUBGRADEBED' | 'TRANSITIONSECTION' | 'USERDEFINED' | 'NOTDEFINED';

/** Typed arbitrary body for IfcEarthworksFill. The model takes ownership of
 * `solid` on a successful add and disposes it with the model. */
interface EarthworksFillSpec {
    readonly name: string;
    readonly solid: ValidSolid;
    readonly materialName: string;
    readonly predefinedType?: EarthworksFillPredefinedType | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

function parseBridgeSpec(input: unknown): Result<BridgeSpec, BimError>;

function parseBridgePartSpec(input: unknown): Result<BridgePartSpec, BimError>;

interface SingleValueTemplate {
    readonly name: string;
    readonly measureType: PsetMeasureType;
    readonly kind: 'single';
}

interface EnumeratedValueTemplate {
    readonly name: string;
    readonly measureType: PsetMeasureType;
    readonly kind: 'enumerated';
    /** Legal values for the enumeration, in canonical IFC order. */
    readonly enumValues: readonly string[];
}

/**
 * IFC measure types used by the standard Pset_*Common property sets.
 * Each maps to a web-ifc defined-type constant via {@link webIfcConstantFor}.
 */
type PsetMeasureType = 'IFCBOOLEAN' | 'IFCIDENTIFIER' | 'IFCLABEL' | 'IFCTEXT' | 'IFCREAL' | 'IFCINTEGER' | 'IFCLENGTHMEASURE' | 'IFCPOSITIVELENGTHMEASURE' | 'IFCAREAMEASURE' | 'IFCVOLUMEMEASURE' | 'IFCRATIOMEASURE' | 'IFCPOSITIVERATIOMEASURE' | 'IFCPLANEANGLEMEASURE' | 'IFCTHERMALTRANSMITTANCEMEASURE';

/** The element categories that carry a standard Pset_*Common set. */
type PsetCategory = 'WALL' | 'SLAB' | 'BEAM' | 'COLUMN' | 'DOOR' | 'WINDOW' | 'SPACE' | 'ROOF' | 'CURTAIN_WALL' | 'FOOTING' | 'PILE' | 'STAIR' | 'RAMP' | 'RAILING' | 'COVERING';

type PsetPropertyTemplate = SingleValueTemplate | EnumeratedValueTemplate;

interface PsetTemplate {
    readonly psetName: string;
    readonly properties: readonly PsetPropertyTemplate[];
}

/**
 * Per-property IFC measure type for every property appearing in the standard
 * Pset_*Common sets. The psetWriter consults this to emit the correct measure
 * type instead of the legacy everything-is-IFCREAL heuristic. Properties absent
 * from this table have no standard measure type and the writer falls back to its
 * JS-type heuristic.
 */
const PSET_PROPERTY_TYPE_TABLE: Readonly<Record<string, PsetMeasureType>>;

/** Standard Pset_*Common template keyed by element category. */
const PSET_TEMPLATES: Readonly<Record<PsetCategory, PsetTemplate>>;

/** Looks up the standard IFC measure type for a Pset property name. */
function measureTypeFor(propertyName: string): PsetMeasureType | undefined;

/** Returns the standard Pset_*Common template for an element category. */
function templateFor(category: PsetCategory): PsetTemplate;

/**
 * A placed box component of the curtain wall. `origin` is the corner of the box
 * in the wall's local frame (X across the wall, Y through its depth, Z up);
 * `size` is its extent along each local axis (all mm). The owning IfcPlate /
 * IfcMember placement carries `origin`; `solid` is the local-origin template
 * geometry (corner at 0,0,0).
 */
interface CurtainWallComponent {
    readonly origin: readonly [number, number, number];
    readonly size: readonly [number, number, number];
    readonly solid: ValidSolid;
}

/** A curtain wall decomposed into glazing panels (plates) and mullions (members). */
interface CurtainWallGrid {
    readonly panels: readonly CurtainWallComponent[];
    readonly mullions: readonly CurtainWallComponent[];
}

/**
 * Specification for an IfcBuildingElementProxy — arbitrary geometry that does
 * not map to a typed element (wall/slab/beam/column). The solid is exported via
 * the tessellation path (IfcTriangulatedFaceSet). All custom-property values are
 * grouped by pset name. The solid is a brepjs ValidSolid handle, so this spec is
 * not a plain serializable object and is validated structurally, not via Zod.
 */
interface ProxySpec {
    readonly name: string;
    /**
     * The proxy body. Its coordinates are written as supplied under an identity
     * placement relative to its containing spatial structure. OWNERSHIP TRANSFERS
     * to the BimDocument on addProxy(): the model disposes this handle when it is
     * disposed, so the caller MUST NOT dispose it itself (no `using`) — doing so
     * double-frees the underlying WASM shape.
     */
    readonly solid: ValidSolid;
    readonly materialName?: string | undefined;
    readonly predefinedType?: 'COMPLEX' | 'ELEMENT' | 'NOTDEFINED' | 'PARTIAL' | undefined;
    readonly customProperties?: Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

/**
 * Enumeration literals transcribed verbatim from `IfcElementCompositionEnum`
 * in the buildingSMART IFC 4.3 ADD2 (`IFC4X3_ADD2`) EXPRESS schema:
 * https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/IFC4X3_ADD2.exp
 */
type IfcElementCompositionType = 'COMPLEX' | 'ELEMENT' | 'PARTIAL';

interface SpatialPlacementSpec {
    readonly origin?: [number, number, number] | undefined;
    readonly axisX?: [number, number, number] | undefined;
    readonly axisZ?: [number, number, number] | undefined;
}

interface MaterialLayerSetSpec {
    readonly kind: 'LAYER_SET';
    readonly layerSetName: string;
    readonly layers: readonly MaterialLayer[];
    /** Offset of the layer set from the element reference line, in mm (default 0). */
    readonly offsetFromReferenceLine?: number | undefined;
}

interface MaterialProfileSpec {
    readonly kind: 'PROFILE_SET';
    readonly profileSetName: string;
    /** Name of the profile; the profile geometry is referenced by name only. */
    readonly profileName: string;
    readonly materialName: string;
}

type MaterialSpec = MaterialLayerSetSpec | MaterialProfileSpec;

interface CivilSpatialSpec extends SpatialPlacementSpec {
    readonly name: string;
    readonly description?: string | undefined;
    readonly compositionType?: IfcElementCompositionType | undefined;
}

interface SiteSpec extends SpatialPlacementSpec {
    readonly name: string;
    readonly description?: string;
    readonly compositionType?: IfcElementCompositionType | undefined;
}

interface BuildingSpec extends SpatialPlacementSpec {
    readonly name: string;
    readonly description?: string;
}

interface StoreySpec extends SpatialPlacementSpec {
    readonly name: string;
    readonly elevation: number;
}

interface BridgeSpec extends CivilSpatialSpec {
    readonly predefinedType?: BridgePredefinedType | undefined;
}

interface BridgePartSpec extends CivilSpatialSpec {
    readonly usageType: FacilityUsageType;
    readonly predefinedType?: BridgePartPredefinedType | undefined;
}
export { BimAuthoring, authoring, parseWallSpec, type WallSpec, parseSlabSpec, type SlabSpec, type SlabPredefinedType, parseBeamSpec, type BeamSpec, type BeamPredefinedType, parseColumnSpec, type ColumnSpec, type ColumnPredefinedType, parseProfile, isExtendedProfile, type Profile, type CoreProfile, type RectangularProfile, type CircularProfile, type IShapeProfile, extendedProfileToFace, extendedProfileArea, type ExtendedProfile, type LShapeProfile, type TShapeProfile, type UShapeProfile, type ZShapeProfile, type CShapeProfile, type AsymmetricIShapeProfile, type EllipseProfile, type TrapeziumProfile, type RectangleHollowProfile, type CircleHollowProfile, type ArbitraryClosedProfile, type ArbitraryProfileWithVoids, parseSpaceSpec, type SpaceSpec, type SpacePredefinedType, parseRoofSpec, type RoofSpec, type RoofPredefinedType, parseCurtainWallSpec, type CurtainWallSpec, type CurtainWallPredefinedType, parseFootingSpec, parsePileSpec, type FootingSpec, type PileSpec, type FootingPredefinedType, type PilePredefinedType, type PileConstructionType, parseStairSpec, parseStairFlightSpec, type StairSpec, type StairFlightSpec, type StairPredefinedType, parseRampSpec, parseRampFlightSpec, type RampSpec, type RampFlightSpec, type RampPredefinedType, type RampFlightPredefinedType, parseRailingSpec, type RailingSpec, type RailingPredefinedType, parseCoveringSpec, type CoveringSpec, type CoveringPredefinedType, parseElementAssemblySpec, type ElementAssemblySpec, type AssemblyPredefinedType, type AssemblyPlace, parseZoneSpec, parseSystemSpec, type ZoneSpec, type SystemSpec, parseSurfaceStyleSpec, parseDoorSpec, parseWindowSpec, parseSlabOpeningInput, type DoorSpec, type WindowSpec, type SlabOpeningInput, parseBridgeSpec, parseBridgePartSpec, type BridgeSpec, type BridgePartSpec, type CivilSpatialSpec, type BridgePredefinedType, type BridgePartPredefinedType, type EarthworksFillSpec, type EarthworksFillPredefinedType, type FacilityUsageType, PSET_TEMPLATES, PSET_PROPERTY_TYPE_TABLE, measureTypeFor, templateFor, type PsetCategory, type PsetMeasureType, type PsetTemplate, type PsetPropertyTemplate, type CurtainWallGrid, type CurtainWallComponent, type ProxySpec, type IfcElementCompositionType, type SpatialPlacementSpec, type SiteSpec, type BuildingSpec, type StoreySpec, type MaterialLayerSetSpec, type MaterialProfileSpec, type MaterialSpec };
}
declare module 'brepjs-bim/ifc' {
import type { authoring } from 'brepjs-bim/authoring';
import type { BimDocument, Body, Mat4x4, AnyBimElement, BimRelationship, IfcGuid, RecordRef } from 'brepjs-bim';
import type { Bounds3D, Result, ValidSolid } from 'brepjs';

function toIfc(model: BimDocument, meta: BimModelMeta): Promise<Result<Uint8Array, BimError>>;

interface ValidatedIfcResult {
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
function toIfcValidated(model: BimDocument, meta: BimModelMeta): Promise<Result<ValidatedIfcResult, BimError>>;

/**
 * Override how web-ifc finds its `.wasm` file. Applied by every web-ifc entry
 * point in this package — IFC export ({@link toIfc}), import ({@link fromIfc})
 * and validation. Required when brepjs-bim is bundled into a worker that serves
 * the wasm itself; not needed in Node.
 */
function setIfcWasmLocateFile(locate: ((path: string, prefix: string) => string) | undefined): void;

interface FromIfcOptions {
    /** Activate web-ifc's large-coordinate recentering on open. Default false. */
    readonly coordinateToOrigin?: boolean | undefined;
    /** Skip body-geometry reconstruction for fast metadata-only reads. Default false. */
    readonly skipGeometry?: boolean | undefined;
}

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
function fromIfc(bytes: Uint8Array, options?: FromIfcOptions): Promise<Result<ImportedModel, BimError>>;

/** Schema strings web-ifc reports and this reader supports. */
type ImportedSchema = 'IFC2X3' | 'IFC4' | 'IFC4X3';

type ImportedSchemaRelease = ImportedSchema | 'IFC4X3_ADD2';

/**
 * How faithfully the least faithful retained Body item was reconstructed:
 * - `PARAMETRIC` — rebuilt losslessly from a swept solid (extrude/revolve).
 * - `TESSELLATED_MANIFOLD` — a tessellated mesh was recovered as a closed solid
 *   by sewing its triangles; geometrically faithful but topology was re-derived.
 * - `TESSELLATED_LOSSY` — at least one item exists only as raw triangles because
 *   its mesh did not close into a solid. More faithful siblings may remain in `solids`.
 * - `NONE` — no recognised body representation was found.
 */
type GeometryFidelity = 'PARAMETRIC' | 'TESSELLATED_MANIFOLD' | 'TESSELLATED_LOSSY' | 'NONE';

type ImportedBodyCompleteness = 'COMPLETE' | 'PARTIAL' | 'NONE' | 'ABSENT' | 'SKIPPED';

/** Borrows any solids from the imported document, including split host material. */
type ImportedBodyItem = {
    /** Null only for a malformed source item without a reference. */
    readonly expressId: number | null;
    readonly representationExpressId: number;
    readonly diagnostics: readonly ValidationIssue[];
} & ({
    readonly kind: 'SOLID';
    readonly fidelity: 'PARAMETRIC' | 'TESSELLATED_MANIFOLD';
    readonly solids: readonly ValidSolid[];
} | {
    readonly kind: 'MESH';
    readonly vertices: Float64Array;
    readonly indices: Uint32Array;
} | {
    readonly kind: 'FAILED' | 'SKIPPED';
});

interface ImportedGeometry {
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

interface ImportedUnit {
    readonly expressId: number;
    readonly ifcClass: string;
    readonly name?: string | undefined;
    readonly unitType?: string | undefined;
    readonly prefix?: string | undefined;
}

interface ImportedPset {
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

interface ImportedPropertyValue {
    readonly scope: 'TYPE' | 'OCCURRENCE';
    readonly sourceExpressId: number;
    readonly unit?: ImportedUnit | undefined;
    readonly value: string | number | boolean;
    readonly measureType?: number | undefined;
}

/** Resolves occurrence overrides without flattening or modifying either source property set. */
function effectiveImportedProperty(model: ImportedModel, element: ImportedElement, setName: string, propertyName: string): ImportedPropertyValue | undefined;

interface ImportedMaterialLayer {
    readonly expressId: number;
    readonly name: string;
    readonly materialExpressId?: number | undefined;
    readonly materialName?: string | undefined;
    readonly thicknessMm: number;
    readonly priority?: number | undefined;
    readonly isVentilated?: boolean | undefined;
}

interface ImportedMaterial {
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

interface ImportedClassification {
    readonly system: string;
    readonly code: string;
    readonly description?: string | undefined;
}

type ImportedElementCategory = 'WALL' | 'SLAB' | 'BEAM' | 'COLUMN' | 'DOOR' | 'WINDOW' | 'OPENING' | 'SPACE' | 'ROOF' | 'CURTAIN_WALL' | 'FOOTING' | 'PILE' | 'STAIR' | 'RAMP' | 'RAILING' | 'COVERING' | 'ELEMENT_ASSEMBLY' | 'EARTHWORKS_FILL' | 'PLATE' | 'MEMBER' | 'SIGN' | 'UNSUPPORTED' | 'PROXY';

/** Unresolved source placements remain identifiable even when no World frame is available. */
interface ImportedPlacement {
    readonly ifcClass: string;
    readonly expressId: number;
    readonly parentPlacementExpressId?: number | undefined;
    readonly relativePlacementExpressId?: number | undefined;
    /** Column-major World matrix with translation in mm. Geometry is already in this frame. */
    readonly worldMatrix: Mat4x4 | null;
}

interface ImportedClassificationReference {
    readonly expressId: number;
    readonly code?: string | undefined;
    readonly name?: string | undefined;
    readonly description?: string | undefined;
    readonly location?: string | undefined;
}

interface ImportedClassificationAssociation {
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

interface ImportedTypeDefinition {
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

interface ImportedRelationship {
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

interface ImportedStyleAssignment {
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

interface ImportedElement {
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
    /** Express id of the directly containing spatial structure. */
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

interface ImportedSpatialNode {
    readonly placement: ImportedPlacement | null;
    readonly expressId: number;
    readonly guid: IfcGuid;
    readonly name: string;
    readonly category: 'PROJECT' | 'SITE' | 'BUILDING' | 'STOREY' | 'BRIDGE' | 'BRIDGE_PART' | 'ROAD' | 'ROAD_PART' | 'RAILWAY' | 'RAILWAY_PART';
    readonly elevationMm?: number | undefined;
    readonly children: readonly ImportedSpatialNode[];
    readonly containedElements: readonly number[];
}

/**
 * Frees every reconstructed solid handle held by an imported model. The
 * geometry are live WASM handles, so callers MUST call this once they are done
 * with the model (it is not reclaimed automatically when the model is GC'd).
 */
function disposeImportedModel(model: ImportedModel): void;

/**
 * The reconstructed model. Holds live WASM solid handles in `elements[].geometry`;
 * call {@link disposeImportedModel} when finished to avoid leaking them.
 */
interface ImportedModel {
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

interface SpfReaderSettings {
    /**
     * Activate web-ifc's built-in large-coordinate recentering on open. Defaults
     * to false; set true for georeferenced models with far-from-origin geometry.
     */
    readonly coordinateToOrigin?: boolean;
}

class SpfReader {
    #private;
    readonly schema: ImportedSchema;
    readonly schemaRelease: ImportedSchemaRelease;
    readonly modelId: number;
    private constructor();
    static create(bytes: Uint8Array, settings?: SpfReaderSettings): Promise<Result<SpfReader, BimError>>;
    /** Always issues CloseModel; safe to call more than once. */
    close(): void;
    [Symbol.dispose](): void;
    /**
     * Raw line object for an express id. With `flatten=false` (default) references
     * appear as `{ type, value }` wrappers and nested entities are not resolved;
     * pass `flatten=true` to recursively inline referenced lines.
     */
    getLine<T = unknown>(expressId: number, flatten?: boolean): T | null;
    /** Express ids of every line whose type equals `type` (no inherited types). */
    getLinesOfType(type: number): number[];
    /** Includes every schema-defined subtype, even when no category handler exists. */
    getLinesIncludingSubtypes(type: number): number[];
    /** Express ids of every line in the model. */
    getAllLines(): number[];
    typeCodeFor(name: string): number;
    /** Uppercased IFC entity name of the instance (e.g. `IFCWALL`). */
    typeNameOf(expressId: number): string;
    getLineType(expressId: number): number;
    /** Builds a JS-owned index without web-ifc's unreleased per-type native vectors. */
    buildGuidMap(): void;
    /** expressId for a GlobalId, or undefined. Builds the index on first lookup. */
    expressIdFromGuid(guid: string): number | undefined;
    /** GlobalId for an express id, or undefined. Builds the index on first lookup. */
    guidFromExpressId(expressId: number): string | undefined;
    /**
     * Composed world transform (column-major 16-float matrix) for a placement
     * express id, resolving the full IfcLocalPlacement chain.
     */
    getWorldTransform(placementExpressId: number): number[];
    /** Streams placed meshes for the given product express ids. */
    streamMeshes(expressIds: number[], cb: (mesh: FlatMesh, index: number, total: number) => void): void;
    /** Geometry buffers for a geometry express id; caller MUST call `.delete()`. */
    getGeometry(geometryExpressId: number): IfcGeometry;
    /** Reads a Float32Array view of vertex data from a WASM pointer. */
    getVertexArray(ptr: number, size: number): Float32Array;
    /** Reads a Uint32Array view of index data from a WASM pointer. */
    getIndexArray(ptr: number, size: number): Uint32Array;
    /** Decodes IFC STEP string escapes (`\X2\`, `\S\`, `\X\`) in a raw value. */
    decodeText(s: string): string;
}

interface ModelAccessor {
    getAllElements(): readonly AnyBimElement[];
    getAllRelationships(): readonly BimRelationship[];
}

interface ModelGraph {
    readonly elements: readonly AnyBimElement[];
    readonly relationships: readonly BimRelationship[];
}

type IntegrityInput = ModelGraph | ModelAccessor;

/**
 * Validates the in-memory model graph for referential integrity and spatial
 * containment completeness, returning a ValidationReport. Flags:
 *
 *  - orphaned physical elements (not contained in any spatial structure),
 *  - elements contained in more than one structure,
 *  - voids/fills inconsistencies (a void referencing a missing host or opening,
 *    a fill referencing a missing opening or filler),
 *  - openings referenced by no void rel (warning).
 */
function checkReferentialIntegrity(input: IntegrityInput): ValidationReport;

/**
 * EXPRESS/STEP self-validation gate.
 *
 * Re-opens produced IFC bytes with a fresh web-ifc model and checks that:
 *  - the model parses and is non-empty;
 *  - the required roots exist (one IfcProject and a spatial structure element);
 *  - every IfcRoot.GlobalId is a valid 22-character IFC GUID;
 *  - GlobalIds are unique across the model (a collision is an error).
 *
 * The web-ifc model lifecycle is fully owned here: it is always closed before
 * returning, even when a check throws.
 */
function checkSchema(bytes: Uint8Array): Promise<ValidationReport>;

interface EntityCounts {
    /** Total number of entity lines in the model. */
    readonly totalCount: number;
    /** Count per key entity, keyed by IFC entity name. */
    readonly typeCounts: Readonly<Record<string, number>>;
}

/**
 * Write→read→re-write round-trip self-check. Opens the produced IFC bytes,
 * re-saves them, re-opens the re-saved bytes, and reports any count delta in the
 * total entity-line count or the key per-type counts (per the severity model).
 */
function checkRoundTrip(bytes: Uint8Array): Promise<RoundTripReport>;

/**
 * GEOMETRY-VALIDITY gate.
 *
 * Validates one or more brepjs ValidSolids for IFC export readiness:
 *  - Valid topology on the retained solid itself, before geometry is delivered.
 *  - Non-zero volume (measureVolume > MIN_VOLUME_MM3). Zero/negative volume
 *    is an error — such a solid carries no usable geometry.
 *
 * The brand `ValidSolid` only asserts validity at construction time; transforms
 * (scaling, boolean ops, sweeps) can still yield degenerate or invalid results,
 * so the runtime checks here are not redundant with the type.
 *
 * `entity` is the human-readable identifier surfaced on each ValidationIssue.
 * When validating a list it is appended with the element index.
 */
function checkGeometryValidity(solids: ValidSolid | readonly ValidSolid[], entity?: string): ValidationReport;

/**
 * Local implementations of the buildingSMART Validation Service's gherkin
 * normative rules that apply to the entity vocabulary this writer emits:
 *
 * - IFC102 — absence of deprecated entities and attributes (IFC4 lists from
 *   the official rule definition).
 * - QTY001 — every `Qto_*` element quantity uses the standard set name,
 *   quantity names, quantity entity types, applicable element, and
 *   `MethodOfMeasurement='BaseQuantities'` (table generated from the official
 *   qto_definitions.csv).
 * - GRF003 — a model containing facilities (IfcBuilding) declares a
 *   coordinate reference system (warning severity, like the service).
 *
 * These run inside `toIfcValidated`, so the local gate covers the gherkin
 * layer before anything is uploaded.
 */
function checkGherkinRules(bytes: Uint8Array): Promise<readonly ValidationIssue[]>;

type ValidationSeverity = 'error' | 'warning' | 'info';

interface ValidationIssue {
    readonly code: string;
    readonly severity: ValidationSeverity;
    readonly message: string;
    readonly entity?: string | number | RecordRef;
    readonly context?: Readonly<Record<string, unknown>>;
}

interface ValidationReport {
    readonly issues: readonly ValidationIssue[];
}

function issue(severity: ValidationSeverity, code: string, message: string, entity?: string | number | RecordRef, context?: Readonly<Record<string, unknown>>): ValidationIssue;

function emptyReport(): ValidationReport;

function hasErrors(report: ValidationReport): boolean;

type SeverityCounts = Readonly<Record<ValidationSeverity, number>>;

function countBySeverity(report: ValidationReport): SeverityCounts;

/**
 * IFC schema-version abstraction for the writer.
 *
 * The writer targets a single IFC schema per model. This module is the single
 * source of truth for which schemas are supported, the FILE_SCHEMA token that
 * goes into the STEP header (and into web-ifc's `CreateModel({ schema })`), and
 * a guard helper for entities that exist only in a given schema.
 *
 * Selection is wired in by the writer integrator via `BimModelMeta.ifcSchema`;
 * the default is {@link DEFAULT_IFC_SCHEMA}.
 */
/** Writer-supported IFC schemas, in declared order. */
const IFC_SCHEMAS: readonly ["IFC4", "IFC4X3"];

/** Union of writer-supported IFC schema identifiers. */
type IfcSchema = (typeof IFC_SCHEMAS)[number];

/** Schema used when none is specified in model meta. */
const DEFAULT_IFC_SCHEMA: IfcSchema;

/**
 * The FILE_SCHEMA token for the STEP header and `CreateModel({ schema })`.
 *
 * web-ifc 0.0.79 maps IFC4X3_ADD2 to its IFC4X3 implementation and preserves
 * the precise token in FILE_SCHEMA. Older release candidates are incompatible aliases.
 */
function fileSchemaString(schema: IfcSchema): string;

/** Type guard narrowing an unknown value to a supported {@link IfcSchema}. */
function isIfcSchema(value: unknown): value is IfcSchema;

/** Schema declaration only. A declaration does not qualify an authoring or exchange capability. */
function schemaSupports(schema: IfcSchema, entityName: string): boolean;

interface BimError {
    readonly kind: BimErrorKind;
    readonly code: string;
    readonly message: string;
    readonly cause?: unknown;
    readonly metadata?: Readonly<Record<string, unknown>>;
}

type BimErrorKind = 'BIM_SPEC' | 'BIM_IFC' | 'BIM_GEOMETRY' | 'BIM_IMPORT' | 'BIM_BCF' | 'BIM_IDS';

function ifcError(code: string, message: string, cause?: unknown, metadata?: Readonly<Record<string, unknown>>): BimError;

/**
 * IFC-import error factory. Codes used by the reader subsystem:
 * - `OPEN_MODEL_FAILED` — web-ifc returned an invalid model id on OpenModel
 * - `SCHEMA_UNSUPPORTED` — schema string not in `['IFC2X3', 'IFC4', 'IFC4X3']`
 * - `UNSUPPORTED_PROFILE` — profile entity type not in the supported set
 * - `GEOMETRY_RECONSTRUCTION_FAILED` — parametric reconstruction threw
 * - `TESSELLATION_NOT_MANIFOLD` — STL round-trip did not produce a closed solid
 * - `PLACEMENT_READ_FAILED` — placement chain produced a degenerate matrix
 * - `UNIT_ASSIGNMENT_MISSING` — no IfcUnitAssignment found (assume metres, warn)
 */
function importError(code: string, message: string, cause?: unknown): BimError;

/**
 * Enumeration literals transcribed verbatim from `IfcAssemblyPlaceEnum` in the
 * buildingSMART IFC 4.3 ADD2 (`IFC4X3_ADD2`) EXPRESS schema:
 * https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/IFC4X3_ADD2.exp
 * SITE denotes in-place assemblies; FACTORY denotes prefabricated assemblies.
 */
type AssemblyPlaceIfc = 'SITE' | 'FACTORY' | 'NOTDEFINED';

/** IfcElementAssemblyTypeEnum values (IFC4). */
type ElementAssemblyPredefinedTypeIfc = 'ACCESSORY_ASSEMBLY' | 'ARCH' | 'BEAM_GRID' | 'BRACED_FRAME' | 'GIRDER' | 'REINFORCEMENT_UNIT' | 'RIGID_FRAME' | 'SLAB_FIELD' | 'TRUSS' | 'USERDEFINED' | 'NOTDEFINED';

/**
 * Enumeration literals transcribed verbatim from `IfcConnectionTypeEnum` in
 * the buildingSMART IFC 4.3 ADD2 (`IFC4X3_ADD2`) EXPRESS schema:
 * https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/IFC4X3_ADD2.exp
 * These values identify the path ends used by `IfcRelConnectsPathElements`.
 */
type PathConnectionTypeIfc = 'ATSTART' | 'ATEND' | 'ATPATH' | 'NOTDEFINED';

interface BimModelMeta {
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

type IfcTypeName = 'IFCSIGNTYPE' | 'IFCMEMBERTYPE' | 'IFCPLATETYPE' | 'IFCROOFTYPE' | 'IFCRAMPTYPE' | 'IFCSTAIRTYPE' | 'IFCELEMENTASSEMBLYTYPE' | 'IFCCURTAINWALLTYPE' | 'IFCBUILDINGELEMENTPROXYTYPE' | 'IFCWALLTYPE' | 'IFCSLABTYPE' | 'IFCBEAMTYPE' | 'IFCCOLUMNTYPE' | 'IFCDOORTYPE' | 'IFCWINDOWTYPE' | 'IFCSPACETYPE' | 'IFCFOOTINGTYPE' | 'IFCPILETYPE' | 'IFCRAILINGTYPE' | 'IFCCOVERINGTYPE';

/** Authoring person for the IfcOwnerHistory chain. */
interface OwnerHistoryAuthor {
    readonly givenName?: string | undefined;
    readonly familyName?: string | undefined;
    /** Optional contact email; emitted as an IfcTelecomAddress on the person. */
    readonly email?: string | undefined;
}

/**
 * Configurable owner-history metadata. All identity values are passed in so the
 * writer never reads wall-clock time — `creationTimestamp` defaults to 0 (epoch)
 * to keep serialized output byte-deterministic.
 */
interface OwnerHistoryMeta {
    readonly author: OwnerHistoryAuthor;
    readonly organizationName: string;
    readonly applicationName: string;
    readonly applicationVersion: string;
    /** Unix epoch seconds for IfcOwnerHistory.CreationDate. Default 0 (epoch). */
    readonly creationTimestamp?: number | undefined;
}

function toIfcLengthM(mm: number): number;

interface RoundTripReport extends ValidationReport {
    readonly firstPass: EntityCounts;
    readonly secondPass: EntityCounts;
}
export { toIfc, toIfcValidated, type ValidatedIfcResult, setIfcWasmLocateFile, fromIfc, type FromIfcOptions, disposeImportedModel, effectiveImportedProperty, type ImportedModel, type ImportedSchema, type ImportedSchemaRelease, type ImportedElement, type ImportedElementCategory, type ImportedGeometry, type ImportedBodyCompleteness, type ImportedBodyItem, type ImportedPlacement, type ImportedTypeDefinition, type ImportedClassificationAssociation, type ImportedClassificationReference, type ImportedRelationship, type ImportedStyleAssignment, type GeometryFidelity, type ImportedPset, type ImportedUnit, type ImportedPropertyValue, type ImportedMaterial, type ImportedMaterialLayer, type ImportedClassification, type ImportedSpatialNode, SpfReader, type SpfReaderSettings, checkReferentialIntegrity, type ModelGraph, type IntegrityInput, checkSchema, checkRoundTrip, type RoundTripReport, type EntityCounts, checkGeometryValidity, checkGherkinRules, issue, emptyReport, hasErrors, countBySeverity, type ValidationSeverity, type ValidationIssue, type ValidationReport, type SeverityCounts, IFC_SCHEMAS, DEFAULT_IFC_SCHEMA, fileSchemaString, isIfcSchema, schemaSupports, type IfcSchema, ifcError, importError, type AssemblyPlaceIfc, type ElementAssemblyPredefinedTypeIfc, type PathConnectionTypeIfc, type BimModelMeta, type IfcTypeName, type OwnerHistoryAuthor, type OwnerHistoryMeta, toIfcLengthM };
}
declare module 'brepjs-bim/families' {
import type { ResolvedElement } from 'brepjs-families';
import type { ProjectSpec, BimDocument, BimError, RecordRef } from 'brepjs-bim';
import type { Result, csg } from 'brepjs';

interface FamiliesToBimOptions {
    readonly project: ProjectSpec;
    readonly siteName?: string | undefined;
    readonly buildingName?: string | undefined;
    /** Borrows evaluated geometry for declared authored Bodies. */
    readonly bodyEvaluator?: csg.Evaluator | undefined;
}

interface FamiliesBimResult {
    readonly model: BimDocument;
    /** RecordRef per geometry-bearing families key path. */
    readonly idByKeyPath: ReadonlyMap<string, RecordRef>;
}

/**
 * Project a resolved families tree into an eager BimDocument. The caller owns
 * the returned model (`using`); families stays domain-neutral — this adapter
 * is where families types meet the IFC vocabulary.
 */
function familiesToBim(root: ResolvedElement, options: FamiliesToBimOptions): Result<FamiliesBimResult, BimError>;
export { familiesToBim, type FamiliesToBimOptions, type FamiliesBimResult };
}
declare module 'brepjs-bim/ids' {
import type { ValidationIssue } from 'brepjs-bim/ifc';
import type { Result } from 'brepjs';

/**
 * Parses an IDS 1.0 XML document string into a typed {@link IdsDocument}.
 *
 * Value fields accept a `<simpleValue>` or an `<xs:restriction>` carrying any
 * combination of `xs:enumeration`, `xs:pattern`, numeric bounds
 * (`xs:minInclusive` / `xs:maxInclusive` / `xs:minExclusive` /
 * `xs:maxExclusive`), and length constraints (`xs:length` / `xs:minLength` /
 * `xs:maxLength`).
 *
 * Specification cardinality reads the applicability's `minOccurs`/`maxOccurs`:
 * `prohibited` when `maxOccurs="0"`, `optional` when `minOccurs="0"`, else
 * `required`. Requirement facets carry their own `cardinality` attribute.
 * A prohibited specification with requirement facets is rejected as invalid,
 * matching the official audit tool.
 *
 * Never throws — malformed XML or an invalid structure returns `err(...)`.
 */
function parseIdsXml(xml: string): Result<IdsDocument, BimError>;

/**
 * Checks IFC file bytes against an IDS document, evaluating every entity
 * instance in the file against each specification. This is the
 * conformance-grade checker validated against the official buildingSMART IDS
 * test suite; see `scripts/idsConformance.ts`.
 */
function checkIdsData(bytes: Uint8Array, ids: IdsDocument): Promise<Result<IdsCheckReport, BimError>>;

/**
 * A value constraint on an IDS facet field: a literal `<simpleValue>` or an
 * `<xs:restriction>` carrying any combination of enumeration, pattern, numeric
 * bounds, and length constraints. `base` is the xs type the restriction
 * declares (e.g. `xs:double`), which drives typed comparison.
 */
interface IdsRestrictionConstraints {
    readonly base: string | undefined;
    readonly values?: readonly string[] | undefined;
    readonly pattern?: readonly string[] | undefined;
    readonly minInclusive?: number | undefined;
    readonly maxInclusive?: number | undefined;
    readonly minExclusive?: number | undefined;
    readonly maxExclusive?: number | undefined;
    readonly length?: number | undefined;
    readonly minLength?: number | undefined;
    readonly maxLength?: number | undefined;
}

type IdsPartOfRelation = 'IFCRELAGGREGATES' | 'IFCRELASSIGNSTOGROUP' | 'IFCRELCONTAINEDINSPATIALSTRUCTURE' | 'IFCRELNESTS';

type IdsRestriction = {
    readonly kind: 'simple';
    readonly value: string;
} | ({
    readonly kind: 'restriction';
} & IdsRestrictionConstraints);

/** Cardinality of a specification or of an individual requirement facet. */
type IdsCardinality = 'required' | 'optional' | 'prohibited';

type IdsFacet = {
    readonly kind: 'Entity';
    readonly name: IdsRestriction;
    readonly predefinedType?: IdsRestriction | undefined;
} | {
    readonly kind: 'Attribute';
    readonly name: IdsRestriction;
    readonly value?: IdsRestriction | undefined;
    readonly cardinality: IdsCardinality;
} | {
    readonly kind: 'Property';
    readonly psetName: IdsRestriction;
    readonly baseName: IdsRestriction;
    readonly value?: IdsRestriction | undefined;
    readonly dataType?: string | undefined;
    readonly cardinality: IdsCardinality;
} | {
    readonly kind: 'Classification';
    readonly system?: IdsRestriction | undefined;
    readonly value?: IdsRestriction | undefined;
    readonly cardinality: IdsCardinality;
} | {
    readonly kind: 'Material';
    readonly value?: IdsRestriction | undefined;
    readonly cardinality: IdsCardinality;
} | {
    readonly kind: 'PartOf';
    readonly entity?: {
        readonly name: IdsRestriction;
        readonly predefinedType?: IdsRestriction | undefined;
    } | undefined;
    readonly relation?: IdsPartOfRelation | undefined;
    readonly cardinality: IdsCardinality;
};

interface IdsSpecification {
    readonly name: string;
    /** Declared schema versions. Purely metadata: never filters checking. */
    readonly ifcVersion: readonly string[];
    /**
     * Cardinality of the applicability set:
     * - `required` — at least one element must be applicable, and every
     *   applicable element must satisfy the requirements.
     * - `optional` — applicable elements must satisfy the requirements, but an
     *   empty applicability set still passes.
     * - `prohibited` — no element may match the applicability at all.
     */
    readonly cardinality: IdsCardinality;
    readonly applicability: readonly IdsFacet[];
    readonly requirements: readonly IdsFacet[];
}

interface IdsDocument {
    readonly title: string;
    readonly specifications: readonly IdsSpecification[];
}

interface IdsCheckResult {
    readonly specificationName: string;
    readonly pass: boolean;
    /** Number of model entity instances matched by the applicability facets. */
    readonly applicableCount: number;
    /** Applicable instances that satisfied every requirement. */
    readonly passedCount: number;
    /** Applicable instances that violated at least one requirement. */
    readonly failedCount: number;
    readonly issues: readonly ValidationIssue[];
}

interface IdsCheckReport {
    readonly pass: boolean;
    readonly results: readonly IdsCheckResult[];
    /**
     * Human-readable identifiers of facet features that were encountered but not
     * evaluated. Their presence never aborts the check; the affected requirement
     * is skipped with a warning.
     */
    readonly unsupportedFacets: readonly string[];
}

interface BimError {
    readonly kind: BimErrorKind;
    readonly code: string;
    readonly message: string;
    readonly cause?: unknown;
    readonly metadata?: Readonly<Record<string, unknown>>;
}

type BimErrorKind = 'BIM_SPEC' | 'BIM_IFC' | 'BIM_GEOMETRY' | 'BIM_IMPORT' | 'BIM_BCF' | 'BIM_IDS';

/**
 * IDS (Information Delivery Specification) error factory. Codes used by the IDS
 * subsystem:
 * - `IDS_PARSE_FAILED` — the IDS XML could not be parsed into a document tree
 * - `IDS_INVALID_SCHEMA` — the root element is not `<ids>` or has no specifications
 * - `IDS_UNSUPPORTED_VERSION` — the document declares an IDS version this subset rejects
 */
function idsError(code: string, message: string, cause?: unknown): BimError;

// ── Aliases ──

const checkIds: typeof checkIdsData;
export { parseIdsXml, checkIdsData, checkIds, type IdsDocument, type IdsSpecification, type IdsFacet, type IdsRestriction, type IdsCardinality, type IdsCheckReport, type IdsCheckResult, idsError };
}
declare module 'brepjs-bim/bcf' {
import type { Result } from 'brepjs';

/**
 * BCF 3.0 (BIM Collaboration Format) typed data model.
 *
 * Container packaging note (`FLAG: BCF_ZIP_PACKAGING_ABSENT`): a real `.bcfzip`
 * is a ZIP archive of these XML files. No declared ZIP dependency exists in the
 * brepjs-bim workspace, so this module's stable interchange surface is the
 * unzipped structure: `BcfFiles = Map<path, xml-string>`. Callers that need the
 * binary `.bcfzip` must bring their own ZIP library and pack/unpack the map.
 */
/** Unzipped BCF container: archive path → XML file contents. */
type BcfFiles = Map<string, string>;

interface BcfContainerData {
    readonly version: BcfVersion;
    readonly project: BcfProject;
    readonly topics: readonly BcfTopic[];
}

interface BcfVersion {
    readonly versionId: '3.0';
    /** BCF 2.1's element, outside the 3.0 schema; written only when set. */
    readonly detailedVersion?: string | undefined;
}

interface BcfProject {
    readonly projectId: string;
    readonly name: string;
}

interface BcfTopic {
    readonly guid: string;
    readonly title: string;
    /** Required by the BCF 3.0 schema, as are `topicStatus`, `creationDate` and `creationAuthor`. */
    readonly topicType?: string | undefined;
    readonly topicStatus?: string | undefined;
    readonly priority?: string | undefined;
    readonly index?: number | undefined;
    readonly labels?: readonly string[] | undefined;
    /** ISO 8601 timestamp. */
    readonly creationDate?: string | undefined;
    readonly creationAuthor?: string | undefined;
    readonly modifiedDate?: string | undefined;
    readonly modifiedAuthor?: string | undefined;
    readonly description?: string | undefined;
    readonly assignedTo?: string | undefined;
    readonly dueDate?: string | undefined;
    readonly comments: readonly BcfComment[];
    readonly viewpoints: readonly BcfViewpoint[];
    readonly relatedTopics?: readonly string[] | undefined;
}

interface BcfComment {
    readonly guid: string;
    readonly date: string;
    readonly author: string;
    readonly comment: string;
    /** GUID of a viewpoint owned by the same topic. */
    readonly viewpointRef?: string | undefined;
    readonly modifiedDate?: string | undefined;
    readonly modifiedAuthor?: string | undefined;
}

interface BcfViewpoint {
    readonly guid: string;
    readonly viewpointFile?: string | undefined;
    readonly snapshotFile?: string | undefined;
    readonly index?: number | undefined;
    readonly components?: BcfComponents | undefined;
    /** Required by the BCF 3.0 schema in every viewpoint file. */
    readonly camera?: BcfCamera | undefined;
}

/** A point or direction in model coordinates, in metres. */
type BcfVector = readonly [number, number, number];

type BcfCamera = BcfOrthogonalCamera | BcfPerspectiveCamera;

interface BcfOrthogonalCamera {
    readonly kind: 'ORTHOGONAL';
    readonly viewPoint: BcfVector;
    readonly direction: BcfVector;
    readonly upVector: BcfVector;
    /** The view's visible height, in metres. */
    readonly viewToWorldScale: number;
    /** Width over height of the view. */
    readonly aspectRatio: number;
}

interface BcfPerspectiveCamera {
    readonly kind: 'PERSPECTIVE';
    readonly viewPoint: BcfVector;
    readonly direction: BcfVector;
    readonly upVector: BcfVector;
    /** Vertical field of view, in degrees. */
    readonly fieldOfView: number;
    /** Width over height of the view. */
    readonly aspectRatio: number;
}

interface BcfComponents {
    readonly selection?: readonly BcfComponent[] | undefined;
    readonly coloring?: readonly BcfColoring[] | undefined;
    readonly visibility?: BcfVisibility | undefined;
}

interface BcfComponent {
    /** IFC GlobalId of the referenced element. */
    readonly ifcGuid?: string | undefined;
    readonly originatingSystem?: string | undefined;
    readonly authoringToolId?: string | undefined;
}

interface BcfColoring {
    /** Hex ARGB colour, e.g. `FFFF0000`. */
    readonly color: string;
    readonly components: readonly BcfComponent[];
}

interface BcfVisibility {
    readonly defaultVisibility: boolean;
    readonly exceptions?: readonly BcfComponent[] | undefined;
}

/**
 * Serialize a BCF 3.0 container into its unzipped file structure
 * (`Map<path, xml-string>`):
 *
 * - `bcf.version` — container version marker
 * - `project.bcfp` — project metadata
 * - `{topicGuid}/markup.bcf` — one markup file per topic (topic, comments, viewpoints)
 * - `{topicGuid}/{viewpoint}.bcfv`: one visualization file per viewpoint (components, camera)
 *
 * `FLAG: BCF_ZIP_PACKAGING_ABSENT` — to produce an actual `.bcfzip`, ZIP these
 * entries with an external library; no ZIP dependency is declared in the
 * workspace.
 */
function serializeBcfFiles(data: BcfContainerData): BcfFiles;

/**
 * Parse an unzipped BCF 3.0 container (`Map<path, xml-string>`) back into the
 * typed data model. The inverse of `serializeBcfFiles`.
 *
 * `FLAG: BCF_ZIP_PACKAGING_ABSENT` — callers holding a `.bcfzip` binary must
 * unzip it into a `Map<path, string>` (external ZIP library) before calling.
 */
function parseBcfFiles(files: BcfFiles): Result<BcfContainerData, BimError>;

interface BimError {
    readonly kind: BimErrorKind;
    readonly code: string;
    readonly message: string;
    readonly cause?: unknown;
    readonly metadata?: Readonly<Record<string, unknown>>;
}

type BimErrorKind = 'BIM_SPEC' | 'BIM_IFC' | 'BIM_GEOMETRY' | 'BIM_IMPORT' | 'BIM_BCF' | 'BIM_IDS';

/**
 * BCF (BIM Collaboration Format) error factory. Codes used by the BCF subsystem:
 * - `BCF_PARSE_FAILED` — an XML file could not be parsed into the BCF data model
 * - `BCF_VERSION_UNSUPPORTED` — `bcf.version` declares a version other than 3.0
 * - `BCF_MISSING_FILE` — a required container file (`bcf.version`, `project.bcfp`) is absent
 */
function bcfError(code: string, message: string, cause?: unknown): BimError;
export { type BcfCamera, type BcfColoring, type BcfComment, type BcfComponent, type BcfComponents, type BcfContainerData, type BcfFiles, type BcfOrthogonalCamera, type BcfPerspectiveCamera, type BcfProject, type BcfTopic, type BcfVector, type BcfVersion, type BcfViewpoint, type BcfVisibility, serializeBcfFiles, parseBcfFiles, bcfError };
}
declare module 'brepjs-bim/cobie' {
import type { toIfc } from 'brepjs-bim/ifc';
import type { BimDocument } from 'brepjs-bim';
/**
 * Derives a {@link CobieModel} from an in-memory {@link BimDocument}, reading only
 * its public getters. The derivation is a single O(N) pass that mirrors the
 * spatial-tree and type-layer conventions of {@link toIfc} so that COBie
 * Component/Type names line up with the exported IFC.
 *
 * Optional element categories from later phases (ZONE, SYSTEM) are picked up
 * generically when present; their absence is not an error.
 */
function deriveCobieModel(model: BimDocument, meta?: CobieExportMeta): CobieModel;

/**
 * Serializes a {@link CobieModel} to CSV — one sheet per COBie table, keyed by
 * sheet name. Each sheet is a CRLF-delimited RFC 4180 document with a header row
 * followed by one row per record.
 */
function serializeCobieToCsv(model: CobieModel): Map<string, string>;

/** Serializes a {@link CobieModel} to a JSON object — one array per sheet. */
function serializeCobieToJson(model: CobieModel): CobieJson;

/**
 * COBie (Construction-Operations Building information exchange) table row types.
 *
 * Each interface models one COBie sheet. Column names follow the COBie 2.4
 * spreadsheet schema (camelCased). Rows are derived from a {@link BimDocument} by
 * {@link deriveCobieModel}; the resulting {@link CobieModel} is a pure value
 * object that can be serialized to CSV or JSON.
 *
 * Several required-but-not-yet-modelled COBie columns (CreatedBy, CreatedOn,
 * Category) are emitted as empty strings rather than omitted, because COBie
 * validators expect the columns to be present. The fields that brepjs-bim can
 * populate from a {@link BimDocument} carry real data.
 */
/** Minimal contact metadata used to populate the COBie Contact sheet. */
interface CobieContactMeta {
    readonly email?: string | undefined;
    readonly givenName?: string | undefined;
    readonly familyName?: string | undefined;
    readonly organizationName?: string | undefined;
    readonly company?: string | undefined;
    readonly phone?: string | undefined;
}

/** Optional metadata consumed by {@link deriveCobieModel}. */
interface CobieExportMeta {
    readonly contact?: CobieContactMeta | undefined;
}

interface CobieContactRow {
    /** COBie Contact key — the contact's email address. */
    readonly email: string;
    readonly givenName: string;
    readonly familyName: string;
    readonly company: string;
    readonly phone: string;
}

interface CobieFacilityRow {
    readonly name: string;
    readonly createdBy: string;
    readonly category: string;
    readonly projectName: string;
    readonly siteName: string;
    readonly description: string;
    /** IfcProject GlobalId. */
    readonly externalIdentifier: string;
}

interface CobieFloorRow {
    readonly name: string;
    readonly createdBy: string;
    readonly category: string;
    readonly description: string;
    /** Millimetres above the enclosing Building datum, or null when unresolved. */
    readonly elevation: number | null;
    /** IfcBuildingStorey GlobalId. */
    readonly externalIdentifier: string;
}

interface CobieSpaceRow {
    readonly name: string;
    readonly createdBy: string;
    readonly category: string;
    /** Name of the Floor this space sits on (resolved via the spatial tree). */
    readonly floorName: string;
    readonly description: string;
    readonly roomTag: string;
    /** IfcSpace GlobalId. */
    readonly externalIdentifier: string;
}

interface CobieZoneRow {
    readonly name: string;
    readonly createdBy: string;
    readonly category: string;
    /** Name of a space that is a member of this zone. */
    readonly spaceName: string;
    readonly externalIdentifier: string;
}

interface CobieTypeRow {
    readonly name: string;
    readonly createdBy: string;
    readonly category: string;
    readonly description: string;
    readonly assetType: string;
}

interface CobieComponentRow {
    readonly name: string;
    readonly createdBy: string;
    /** Name of the Type row this component is an occurrence of. */
    readonly typeName: string;
    /** Name of the Space this component is contained in, when resolvable. */
    readonly space: string;
    readonly description: string;
    /** Element GlobalId. */
    readonly externalIdentifier: string;
}

interface CobieSystemRow {
    readonly name: string;
    readonly createdBy: string;
    readonly category: string;
    /** Name of a component that is a member of this system. */
    readonly componentNames: string;
    readonly externalIdentifier: string;
}

interface CobieAttributeRow {
    readonly name: string;
    readonly createdBy: string;
    /** Name of the sheet row this attribute belongs to (e.g. a component name). */
    readonly sheetName: string;
    readonly rowName: string;
    readonly value: string;
}

/** All populated COBie sheets derived from a model. */
interface CobieModel {
    readonly contact: readonly CobieContactRow[];
    readonly facility: readonly CobieFacilityRow[];
    readonly floor: readonly CobieFloorRow[];
    readonly space: readonly CobieSpaceRow[];
    readonly zone: readonly CobieZoneRow[];
    readonly type: readonly CobieTypeRow[];
    readonly component: readonly CobieComponentRow[];
    readonly system: readonly CobieSystemRow[];
    readonly attribute: readonly CobieAttributeRow[];
}

/** JSON serialization of a {@link CobieModel} — one array per sheet name. */
interface CobieJson {
    readonly Contact: readonly CobieContactRow[];
    readonly Facility: readonly CobieFacilityRow[];
    readonly Floor: readonly CobieFloorRow[];
    readonly Space: readonly CobieSpaceRow[];
    readonly Zone: readonly CobieZoneRow[];
    readonly Type: readonly CobieTypeRow[];
    readonly Component: readonly CobieComponentRow[];
    readonly System: readonly CobieSystemRow[];
    readonly Attribute: readonly CobieAttributeRow[];
}

// ── Aliases ──

const exportCobie: typeof deriveCobieModel;
export { deriveCobieModel, exportCobie, serializeCobieToCsv, serializeCobieToJson, type CobieModel, type CobieJson, type CobieExportMeta, type CobieContactMeta, type CobieContactRow, type CobieFacilityRow, type CobieFloorRow, type CobieSpaceRow, type CobieZoneRow, type CobieTypeRow, type CobieComponentRow, type CobieSystemRow, type CobieAttributeRow };
}
