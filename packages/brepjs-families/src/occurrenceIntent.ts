import { z, type ZodType } from 'zod';
import type { csg } from 'brepjs';

const name = z.string().trim().min(1);
export const nonEmptyTrimmedString: ZodType<string> = name;

const channel = z.number().finite().min(0).max(1);
const surfaceAppearance = z.strictObject({
  name: name.optional(),
  r: channel,
  g: channel,
  b: channel,
  transparency: channel.optional(),
});

const vec = z.tuple([z.number(), z.number(), z.number()]);
const frame = z.strictObject({ origin: vec, axisX: vec, axisZ: vec });
const sets = z.record(
  name,
  z
    .record(name, z.union([z.string(), z.number(), z.boolean()]))
    .refine(
      (set) => Object.keys(set).length > 0,
      'A property set must contain at least one property'
    )
);
const reference = z.strictObject({
  code: name,
  description: z.string().optional(),
  referenceDescription: z.string().optional(),
  referenceLocation: z.string().optional(),
  get parent(): z.ZodOptional<typeof reference> {
    return reference.optional();
  },
});
const classification = reference.extend({
  system: name,
  source: name.optional(),
  edition: name.optional(),
  editionDate: z.iso.date().optional(),
  location: name.optional(),
  systemDescription: name.optional(),
});
const typeDefinitionIntent = z.strictObject({
  key: name,
  name,
  role: name.optional(),
  objectType: name.optional(),
  propertySets: sets.optional(),
  classifications: z.array(classification).optional(),
});
const node = z.custom<csg.IRNode>(
  (v) => typeof v === 'object' && v !== null && 'structuralHash' in v && 'kind' in v
);
export const occurrenceIntent = z
  .strictObject({
    kind: z.literal('occurrence'),
    category: name,
    role: name.optional(),
    metadata: z
      .strictObject({
        name: name.optional(),
        tag: name.optional(),
        description: name.optional(),
        objectType: name.optional(),
      })
      .optional(),
    propertySets: sets.optional(),
    classifications: z.array(classification).optional(),
    definitionKey: name.optional(),
    definition: typeDefinitionIntent.optional(),
    body: z
      .strictObject({ frame: z.enum(['LOCAL', 'WORLD']), items: z.array(node).min(1) })
      .optional(),
    placementParent: name.optional(),
    container: name.optional(),
    decomposition: z.strictObject({ kind: z.enum(['aggregate', 'nest']), parent: name }).optional(),
    opening: z
      .strictObject({
        slot: name,
        frame,
        sizeX: z.number().positive(),
        sizeY: z.number().positive(),
        depth: z.number().positive(),
      })
      .optional(),
  })
  .refine(
    (v) =>
      v.definition === undefined ||
      v.definitionKey === undefined ||
      v.definition.key === v.definitionKey,
    { message: 'OccurrenceIntent definition.key must match definitionKey' }
  );

export interface SurfaceAppearance {
  readonly name?: string | undefined;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly transparency?: number | undefined;
}

export const surfaceAppearanceSchema: ZodType<SurfaceAppearance> = surfaceAppearance;

type PropertySets = Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>>;
interface ReferenceNode {
  readonly code: string;
  readonly description?: string | undefined;
  readonly referenceDescription?: string | undefined;
  readonly referenceLocation?: string | undefined;
  readonly parent?: ReferenceNode | undefined;
}
interface Classification extends ReferenceNode {
  readonly system: string;
  readonly edition?: string | undefined;
  readonly source?: string | undefined;
  readonly editionDate?: string | undefined;
  readonly location?: string | undefined;
  readonly systemDescription?: string | undefined;
}
export interface TypeDefinitionIntent {
  readonly key: string;
  readonly name: string;
  readonly role?: string | undefined;
  readonly objectType?: string | undefined;
  readonly propertySets?: PropertySets | undefined;
  readonly classifications?: readonly Classification[] | undefined;
}

export const typeDefinitionIntentSchema: ZodType<TypeDefinitionIntent> = typeDefinitionIntent;

type Vector3 = readonly [number, number, number];
export interface OccurrenceIntent {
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
  readonly decomposition?: { readonly kind: 'aggregate' | 'nest'; readonly parent: string };
  /** The rendered Roof already contains this rectangular through-opening. */
  readonly opening?: {
    readonly slot: string;
    readonly frame: { readonly origin: Vector3; readonly axisX: Vector3; readonly axisZ: Vector3 };
    readonly sizeX: number;
    readonly sizeY: number;
    readonly depth: number;
  };
}
