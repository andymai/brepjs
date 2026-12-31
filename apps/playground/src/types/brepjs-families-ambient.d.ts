/**
 * AUTO-GENERATED — do not edit manually.
 * Run `npm run generate-types` to regenerate from brepjs-families package types.
 *
 * Ambient type declarations for brepjs-families available in the playground editor.
 */

import type { AnyShape, Dimension, MeshOptions, Result, ShapeMesh, csg } from 'brepjs';

interface WithKey {
  readonly key?: string | undefined;
}

interface WithChildren {
  readonly children?: FamilyChildren;
}

interface Element {
  readonly type: string | FamilyComponent<never>;
  readonly key: string | undefined;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: readonly Element[];
}

/** What a caller (JSX or direct) may pass as children: single, nested arrays,
 *  and conditional results. Normalized to a flat Element[] before render. */
type FamilyChildren = Element | boolean | null | undefined | readonly FamilyChildren[];

/**
 * Identity-side props accepted by every family invocation, beside the
 * family's own schema. Zod object schemas strip undeclared keys, so these are
 * re-attached after validation — a semantic component carries IFC-facing data
 * without every schema declaring it. `resolve()` captures them into
 * `ResolvedElement.attributes`.
 */
declare const IDENTITY_PROPS: readonly [
  'name',
  'psets',
  'material',
  'classification',
  'appearance',
  'definition',
  'definitionKey',
  'tag',
  'description',
  'objectType',
];

interface IdentityProps {
  /** Display name an exporter may adopt (e.g. IfcBuildingStorey.Name). */
  readonly name?: string | undefined;
  /** Property sets keyed by pset name (e.g. `Pset_WallCommon`). */
  readonly psets?: Readonly<Record<string, Readonly<Record<string, unknown>>>> | undefined;
  /** Material name an exporter may adopt when the family declares none. */
  readonly material?: string | undefined;
  /** Classification reference (system/code/...); the exporter defines the shape. */
  readonly classification?: Readonly<Record<string, unknown>> | undefined;
  /** Surface appearance (normalized RGB 0..1 and optional transparency 0..1). */
  readonly appearance?: SurfaceAppearance | undefined;
  /** Shared type definition to declare and assign to this occurrence. */
  readonly definition?: TypeDefinitionIntent | undefined;
  /** Reference to a shared type definition declared elsewhere in the tree. */
  readonly definitionKey?: string | undefined;
  /** Occurrence tag / mark identifier (e.g. IfcElement.Tag). */
  readonly tag?: string | undefined;
  /** Occurrence description (e.g. IfcRoot.Description). */
  readonly description?: string | undefined;
  /** Occurrence object type label (e.g. IfcObject.ObjectType). */
  readonly objectType?: string | undefined;
}

/**
 * A family component: a callable that constructs Elements, carrying its
 * declared name and render function. The component REFERENCE is the identity
 * (copy-in files make name lookup collide); the declared name serves key-path
 * fallbacks and display only.
 *
 * `I` is the INVOCATION props type: with a schema carrying defaults or
 * transforms, callers pass the schema's input while render receives its
 * output `P`. Schema-less families use one type for both.
 */
interface FamilyComponent<P, I = P> {
  (props: I & WithKey & IdentityProps & WithChildren): Element;
  readonly familyName: string;
  /** `'fill'` marks a family whose instances fill an opening when placed in a
   *  host's `voids` (doors, windows): resolution synthesizes the Opening. */
  readonly role: 'fill' | undefined;
  /** Domain-neutral kind an adapter dispatches on, decoupled from the display
   *  name so a renamed copy of a registry family keeps its mapping. */
  readonly archetype: string | undefined;
  /** Target-independent meaning owned by the Family definition. */
  readonly resolveSemanticsErased?:
    ((props: object) => EngineeringSemantics | undefined) | undefined;
  /** Identity-side defaults owned by the Family definition. */
  readonly resolveIdentityErased?: ((props: object) => IdentityProps | undefined) | undefined;
  readonly renderErased: (props: object) => Element;
  /** Optional independent opening-cutter renderer for `role: 'fill'` families. */
  readonly renderOpeningErased?: ((props: object) => Element) | undefined;
}

interface FamilyOptions<P = unknown, I = P> {
  readonly role?: 'fill' | undefined;
  /** Optional opening-cutter renderer for `role: 'fill'` families. When set,
   *  resolution cuts the host and builds the synthesized `Opening` from this
   *  element in the host's local frame instead of reusing the fill solid,
   *  keeping the fill's own geometry intact on the child fill node. */
  readonly opening?: ((props: P) => Element) | undefined;
  /**
   * What kind of thing this family is, independent of what it is called.
   * Adapters route on this instead of `familyName`, so copy-in families
   * survive being renamed (`Storey` -> `Level` -> `Etage`). Values are the
   * adapter's vocabulary, not this layer's: brepjs-families never interprets
   * one, which is what keeps it domain-neutral. The starter registry uses its
   * own manifest names (`'wall'`, `'storey'`, ...).
   */
  readonly archetype?: string | undefined;
  /** Target-independent meaning shared by, or derived for, Family Occurrences. */
  readonly semantics?: EngineeringSemantics | ((props: P) => EngineeringSemantics) | undefined;
  /** Identity-side defaults shared by, or derived for, Family Occurrences.
   *  Outer JSX and wrapper layers override `name`, `material`, `psets`,
   *  `classification`, `appearance`, `tag`, `description`, and `objectType`;
   *  `definition` and `definitionKey` require non-conflicting agreement across
   *  all layers. */
  readonly identity?: IdentityProps | ((props: P) => IdentityProps | undefined) | undefined;
  /** Optional Zod schema validated at element construction (the earliest
   *  point with a useful stack). Schema output replaces the props, so
   *  defaults and transforms apply before render — the output type must be
   *  assignable to the render props `P`, enforced by this parameter.
   *  `key` is not validated. */
  readonly props?: ZodType<P, I> | undefined;
}

declare function family<P extends object, I extends object = P>(
  name: string,
  render: (props: P) => Element,
  options?: FamilyOptions<P, I>
): FamilyComponent<P, I>;

/** Construct an intrinsic element (`'Box'`, `'Group'`, ...). */
declare function el(
  type: string,
  props: Readonly<Record<string, unknown>>,
  children?: readonly Element[]
): Element;

declare function jsx(
  type: string | FamilyComponent<never>,
  props: Readonly<Record<string, unknown>>,
  key?: string
): Element;

declare const jsxs: typeof jsx;

/** Development-runtime entry (`jsx: "react-jsxdev"`): same construction, the
 *  extra dev metadata (source/self) is not used. */
declare function jsxDEV(
  type: string | FamilyComponent<never>,
  props: Readonly<Record<string, unknown>>,
  key?: string
): Element;

/** Fragment renders nothing itself; resolution inlines its children into the
 *  parent, so it never contributes a key-path segment. */
declare const Fragment = 'Fragment';

interface IntrinsicProps {
  readonly key?: string | undefined;
  readonly voids?: readonly Element[] | undefined;
  readonly fuse?: readonly Element[] | undefined;
  readonly transform?: readonly TransformOp[] | undefined;
  readonly children?: FamilyChildren;
}

declare function Box(
  props: IntrinsicProps & {
    readonly size: readonly [number, number, number];
  }
): Element;

declare function Cylinder(
  props: IntrinsicProps & {
    readonly radius: number;
    readonly height: number;
  }
): Element;

declare function Geometry(
  props: IntrinsicProps & {
    readonly node: csg.IRNode;
  }
): Element;

declare function Group(props?: IntrinsicProps): Element;

/**
 * Optional record of where each element was created, for tools that point from an element back to
 * the line that authored it. Off by default: capturing costs one stack trace per element.
 */
interface SourceLocation {
  /** A filesystem path for file modules, else the module URL. */
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

/**
 * Record, from now on, where each element is created, so `sourceOf()` can name the family call,
 * `el()` call or JSX tag that made a resolved element. Stack traces only name original lines when
 * source maps are on for transpiled code.
 */
declare function captureSourceLocations(on: boolean): void;

/**
 * Where an element was authored, if capture was on when it was created. Takes an authored or a
 * resolved element; a synthesized Opening answers with its fill's location.
 */
declare function sourceOf(element: object): SourceLocation | undefined;

type TransformOp =
  | {
      readonly op: 'translate';
      readonly v: readonly [number, number, number];
    }
  | {
      readonly op: 'rotate';
      readonly angleDeg: number;
      readonly axis?: readonly [number, number, number] | undefined;
      readonly at?: readonly [number, number, number] | undefined;
    };

declare function tTranslate(v: readonly [number, number, number]): TransformOp;

/** Rotation in degrees about `axis` (default Z) through `at` (default origin).
 *  A parametric BIM projection folds the composed rotation into the
 *  IfcLocalPlacement frame (origin + axisX + axisZ), so the IFC placement
 *  matches the viewport transform. */
declare function tRotate(
  angleDeg: number,
  options?: {
    readonly axis?: readonly [number, number, number] | undefined;
    readonly at?: readonly [number, number, number] | undefined;
  }
): TransformOp;

interface Relationship {
  readonly kind: 'Voids' | 'Fills' | 'Contains';
  readonly target: string;
}

interface ResolvedElement {
  /** Geometry before authored and inherited placement operations. */
  readonly localGeometry?: csg.IRNode;
  readonly worldTransforms?: readonly TransformOp[];
  readonly type: string;
  /** The family's declared `archetype`, or undefined for intrinsics. Adapters
   *  route on this so a renamed family keeps its mapping. */
  readonly archetype: string | undefined;
  /** Target-independent meaning declared by the outermost Family. */
  readonly semantics: EngineeringSemantics | undefined;
  /** Ancestor chain joined with '/'; prop-embedded elements use
   *  `${hostPath}/${propName}:${slotKey}`. */
  readonly keyPath: string;
  /** True when the element (or, for synthesized openings/fills, its void
   *  slot) carried an explicit key. Index-fallback paths are order-dependent,
   *  so identity consumers reject unkeyed elements. */
  readonly keyed: boolean;
  readonly geometry: csg.IRNode;
  /** Transform operations authored by this rendered intrinsic, before any
   *  inherited ancestor operations. Empty Groups retain them here even though
   *  their geometry deliberately remains `Empty`. */
  readonly localTransforms: readonly TransformOp[];
  /** The element's own pre-desugared props (dimensions, placement, ...) — an
   *  adapter feeds these into parametric spec paths (e.g. IFC) that cannot
   *  recover parameters from baked geometry. */
  readonly props: Readonly<Record<string, unknown>>;
  /** Identity-side data (psets, appearance, type definition, metadata, ...) — beside the geometry, never inside it. */
  readonly attributes: Readonly<IdentityProps & Record<string, unknown>>;
  readonly relationships: readonly Relationship[];
  readonly children: readonly ResolvedElement[];
}

declare function resolve(root: Element): ResolvedElement;

interface EvaluatedNode {
  readonly keyPath: string;
  readonly type: string;
  readonly attributes: Readonly<IdentityProps & Record<string, unknown>>;
  readonly relationships: readonly Relationship[];
  /** Borrowed from the Evaluator's mesh cache — do not mutate. */
  readonly mesh: Result<ShapeMesh>;
  /** Present only with `shapes: true`. Borrowed from the Evaluator — do not
   *  dispose; valid per its cache contract. */
  readonly shape?: Result<AnyShape<Dimension>> | undefined;
}

interface EvaluateModelOptions {
  /** Also materialize a B-rep handle per element (export paths). Off by
   *  default so viewport consumers never pin kernel lifetimes. */
  readonly shapes?: boolean | undefined;
  readonly mesh?: MeshOptions | undefined;
}

interface EvaluatedModel {
  readonly root: ResolvedElement;
  /** Geometry-bearing elements only: pure containers (Empty geometry) exist
   *  for identity/containment and have no entry. */
  readonly byKeyPath: ReadonlyMap<string, EvaluatedNode>;
}

declare function evaluateModel(
  root: ResolvedElement,
  evaluator: csg.Evaluator,
  env?: csg.Env,
  options?: EvaluateModelOptions
): EvaluatedModel;

type EngineeringProperty = string | number | boolean;

type EngineeringProperties = Readonly<Record<string, EngineeringProperty>>;

type SpatialComposition = 'collection' | 'element' | 'partial';

type SpatialSubdivision = 'lateral' | 'longitudinal' | 'vertical' | 'regional';

interface CivilSemanticsBase<K extends string> {
  readonly kind: K;
  readonly category: string;
  readonly role: string;
  readonly properties?: EngineeringProperties | undefined;
}

type CivilEngineeringSemantics =
  | SiteEngineeringSemantics
  | FacilityEngineeringSemantics
  | SpatialPartEngineeringSemantics
  | ProductEngineeringSemantics;

type EngineeringSemantics = CivilEngineeringSemantics | OccurrenceIntent;

type PropertySets = Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>>;

interface ReferenceNode {
  readonly code: string;
  readonly description?: string | undefined;
  readonly referenceDescription?: string | undefined;
  readonly referenceLocation?: string | undefined;
  readonly parent?: ReferenceNode | undefined;
}

type Vector3 = readonly [number, number, number];

interface SurfaceAppearance {
  readonly name?: string | undefined;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly transparency?: number | undefined;
}

interface TypeDefinitionIntent {
  readonly key: string;
  readonly name: string;
  readonly role?: string | undefined;
  readonly objectType?: string | undefined;
  readonly propertySets?: PropertySets | undefined;
  readonly classifications?: readonly Classification[] | undefined;
}

interface OccurrenceIntent {
  readonly kind: 'occurrence';
  readonly category: string;
  readonly role?: string;
  readonly metadata?: {
    readonly name?: string;
    readonly tag?: string;
    readonly objectType?: string;
    readonly description?: string;
  };
  readonly propertySets?: PropertySets;
  readonly classifications?: readonly Classification[];
  readonly definitionKey?: string;
  readonly definition?: TypeDefinitionIntent;
  /** Omit to retain this invocation's rendered, placement-local geometry. */
  readonly body?: {
    readonly frame: 'WORLD' | 'LOCAL';
    readonly items: readonly [csg.IRNode, ...csg.IRNode[]];
  };
  /** Targets are stable invocation key paths within this projection. */
  readonly placementParent?: string;
  /** Omit to inherit the spatial ancestor. Omit it on an aggregated part too: the part takes its containment from its whole. */
  readonly container?: string;
  readonly decomposition?: {
    readonly kind: 'aggregate' | 'nest';
    readonly parent: string;
  };
  /** The rendered Roof already contains this rectangular through-opening. */
  readonly opening?: {
    readonly slot: string;
    readonly frame: {
      readonly origin: Vector3;
      readonly axisX: Vector3;
      readonly axisZ: Vector3;
    };
    readonly sizeX: number;
    readonly sizeY: number;
    readonly depth: number;
  };
}

interface SiteEngineeringSemantics extends CivilSemanticsBase<'site'> {
  readonly composition: SpatialComposition;
}

interface FacilityEngineeringSemantics extends CivilSemanticsBase<'facility'> {
  readonly composition: SpatialComposition;
}

interface SpatialPartEngineeringSemantics extends CivilSemanticsBase<'spatial-part'> {
  readonly composition: SpatialComposition;
  readonly subdivision?: SpatialSubdivision | undefined;
}

interface ProductEngineeringSemantics extends CivilSemanticsBase<'product'> {
  readonly authority?: 'recipe';
  readonly material: string;
  readonly dimensionsMm: Readonly<Record<string, number>>;
}

/** Retain target-independent civil meaning for a Family definition. */
declare function civilSemantics<T extends CivilEngineeringSemantics>(semantics: T): T;

interface Classification extends ReferenceNode {
  readonly system: string;
  readonly edition?: string | undefined;
  readonly source?: string | undefined;
  readonly editionDate?: string | undefined;
  readonly location?: string | undefined;
  readonly systemDescription?: string | undefined;
}

export {
  family,
  el,
  IDENTITY_PROPS,
  type Element,
  type FamilyComponent,
  type FamilyChildren,
  type FamilyOptions,
  type IdentityProps,
  jsx,
  jsxs,
  jsxDEV,
  Fragment,
  Box,
  Cylinder,
  Geometry,
  Group,
  type IntrinsicProps,
  captureSourceLocations,
  sourceOf,
  type SourceLocation,
  resolve,
  tTranslate,
  tRotate,
  type TransformOp,
  type Relationship,
  type ResolvedElement,
  evaluateModel,
  type EvaluatedModel,
  type EvaluatedNode,
  type EvaluateModelOptions,
  civilSemantics,
  type CivilSemanticsBase,
  type CivilEngineeringSemantics,
  type EngineeringProperties,
  type EngineeringProperty,
  type EngineeringSemantics,
  type FacilityEngineeringSemantics,
  type ProductEngineeringSemantics,
  type SiteEngineeringSemantics,
  type SpatialComposition,
  type SpatialPartEngineeringSemantics,
  type SpatialSubdivision,
  type OccurrenceIntent,
  type SurfaceAppearance,
  type TypeDefinitionIntent,
};
