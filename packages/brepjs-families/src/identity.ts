/**
 * Boundary validation and canonical comparison helpers for declarative
 * `IdentityProps`. Exported via the `brepjs-families/identity` subpath so
 * downstream adapters validate hand-built or resolved trees against the single
 * authoritative schemas without leaking Zod types on the public API.
 */

import {
  nonEmptyTrimmedString,
  surfaceAppearanceSchema,
  typeDefinitionIntentSchema,
  type SurfaceAppearance,
  type TypeDefinitionIntent,
} from './occurrenceIntent.js';

export interface ParsedIdentityAttributes {
  readonly appearance?: SurfaceAppearance | undefined;
  readonly definition?: TypeDefinitionIntent | undefined;
  readonly definitionKey?: string | undefined;
  readonly tag?: string | undefined;
  readonly description?: string | undefined;
  readonly objectType?: string | undefined;
}

export type IdentityParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly field: string;
      readonly code: 'INVALID_IDENTITY' | 'CONFLICTING_TYPE';
      readonly message: string;
    };

function canonicalDataKey(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    );
  });
}

/** Order-independent canonical equality for `TypeDefinitionIntent`. */
export function sameTypeDefinitionIntent(
  a: TypeDefinitionIntent,
  b: TypeDefinitionIntent
): boolean {
  const keyOf = (def: TypeDefinitionIntent): string =>
    canonicalDataKey([
      def.key,
      def.name,
      def.role,
      def.objectType,
      def.propertySets ?? {},
      [...new Set((def.classifications ?? []).map(canonicalDataKey))].sort(),
    ]);
  return keyOf(a) === keyOf(b);
}

/** Parse and trim a non-empty string field using the authoritative schema. */
export function parseNonEmptyTrimmedString(
  field: string,
  value: unknown
): IdentityParseResult<string> {
  const parsed = nonEmptyTrimmedString.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      field,
      code: 'INVALID_IDENTITY',
      message: parsed.error.message,
    };
  }
  return { ok: true, value: parsed.data };
}

/** Parse a `TypeDefinitionIntent` using the authoritative schema. */
export function parseTypeDefinitionIntent(
  value: unknown
): IdentityParseResult<TypeDefinitionIntent> {
  const parsed = typeDefinitionIntentSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      field: 'definition',
      code: 'INVALID_IDENTITY',
      message: parsed.error.message,
    };
  }
  return { ok: true, value: parsed.data };
}

/** Parse and cross-check the 6 strict declarative identity attributes. */
export function parseIdentityAttributes(
  attributes: Readonly<Record<string, unknown>>
): IdentityParseResult<ParsedIdentityAttributes> {
  let appearance: SurfaceAppearance | undefined;
  if (attributes['appearance'] !== undefined) {
    const parsed = surfaceAppearanceSchema.safeParse(attributes['appearance']);
    if (!parsed.success) {
      return {
        ok: false,
        field: 'appearance',
        code: 'INVALID_IDENTITY',
        message: parsed.error.message,
      };
    }
    appearance = parsed.data;
  }

  let definition: TypeDefinitionIntent | undefined;
  if (attributes['definition'] !== undefined) {
    const parsed = parseTypeDefinitionIntent(attributes['definition']);
    if (!parsed.ok) return parsed;
    definition = parsed.value;
  }

  const parseOptionalString = (
    field: 'definitionKey' | 'tag' | 'description' | 'objectType'
  ): IdentityParseResult<string | undefined> => {
    const raw = attributes[field];
    if (raw === undefined) return { ok: true, value: undefined };
    return parseNonEmptyTrimmedString(field, raw);
  };

  const definitionKey = parseOptionalString('definitionKey');
  if (!definitionKey.ok) return definitionKey;
  const tag = parseOptionalString('tag');
  if (!tag.ok) return tag;
  const description = parseOptionalString('description');
  if (!description.ok) return description;
  const objectType = parseOptionalString('objectType');
  if (!objectType.ok) return objectType;

  if (
    definition !== undefined &&
    definitionKey.value !== undefined &&
    definition.key !== definitionKey.value
  ) {
    return {
      ok: false,
      field: 'definitionKey',
      code: 'CONFLICTING_TYPE',
      message: `conflicting definition.key ('${definition.key}') and definitionKey ('${definitionKey.value}')`,
    };
  }

  return {
    ok: true,
    value: {
      appearance,
      definition,
      definitionKey: definitionKey.value,
      tag: tag.value,
      description: description.value,
      objectType: objectType.value,
    },
  };
}
