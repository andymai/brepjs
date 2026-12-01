import { err, ok, type Result } from 'brepjs';
import { z } from 'zod';
import { specError, type BimError } from '../errors/bimError.js';
import { ClassificationRefSchema } from '../specs/materialSpec.js';
import { bodyClassifications, type BimCategory } from '../types/bimTypes.js';
import type {
  BimTypeDefinition,
  BimTypeSpec,
  OccurrenceSemantics,
} from '../types/elementSemantics.js';
import { snapshotData } from './documentGraph.js';

const name = z.string().refine((value) => value.trim().length > 0, 'Expected a nonempty name');
export const propertySetsSchema = z.record(
  name,
  z
    .record(name, z.union([z.string(), z.number(), z.boolean()]))
    .refine(
      (set) => Object.keys(set).length > 0,
      'A property set must contain at least one property'
    )
);
const occurrence = z
  .object({
    metadata: z
      .object({
        name: z.string().optional(),
        description: z.string().optional(),
        objectType: z.string().optional(),
        tag: z.string().optional(),
      })
      .strict()
      .optional(),
    role: name.optional(),
    properties: propertySetsSchema.optional(),
  })
  .strict();
const definition = z
  .object({
    definitionKey: name,
    category: z.enum([...bodyClassifications, 'CURTAIN_WALL', 'ELEMENT_ASSEMBLY']),
    name,
    role: name.optional(),
    objectType: name.optional(),
    properties: propertySetsSchema.optional(),
    classifications: z.array(ClassificationRefSchema).optional(),
  })
  .strict();

export function captureOccurrence(
  input: OccurrenceSemantics
): Result<OccurrenceSemantics, BimError> {
  const data = snapshotData(input);
  const check = occurrence.safeParse(data);
  return check.success ? ok(data) : err(specError('INVALID_OCCURRENCE_DATA', check.error.message));
}

export function captureType(input: BimTypeSpec): Result<BimTypeSpec, BimError> {
  const data = snapshotData(input);
  const check = definition.safeParse(data);
  return check.success ? ok(data) : err(specError('INVALID_TYPE_DEFINITION', check.error.message));
}

/** Property names and classification associations are unordered, unlike their reference ancestry. */
function dataKey(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    );
  });
}

function declarationKey(spec: BimTypeSpec): string {
  return dataKey([
    spec.category,
    spec.role,
    spec.name,
    spec.objectType,
    spec.properties ?? {},
    [...new Set((spec.classifications ?? []).map(dataKey))].sort(),
  ]);
}

export function sameDefinition(a: BimTypeSpec, b: BimTypeSpec): boolean {
  return declarationKey(a) === declarationKey(b);
}

export function checkAssignment(
  category: BimCategory,
  role: string | undefined,
  definition: BimTypeDefinition | undefined
): Result<void, BimError> {
  if (!definition)
    return err(specError('UNKNOWN_TYPE', 'Type definition is missing in this document'));
  if (category !== definition.category || (role !== undefined && role !== definition.role))
    return err(
      specError(
        'INCOMPATIBLE_TYPE',
        'Occurrence and BIM type must have compatible classifications and roles'
      )
    );
  return ok(undefined);
}
