import { IFC4, IFC4X3, IfcLineObject } from 'web-ifc';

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
export const IFC_SCHEMAS = ['IFC4', 'IFC4X3'] as const;

/** Union of writer-supported IFC schema identifiers. */
export type IfcSchema = (typeof IFC_SCHEMAS)[number];

/** Schema used when none is specified in model meta. */
export const DEFAULT_IFC_SCHEMA: IfcSchema = 'IFC4';

/**
 * The FILE_SCHEMA token for the STEP header and `CreateModel({ schema })`.
 *
 * web-ifc 0.0.79 maps IFC4X3_ADD2 to its IFC4X3 implementation and preserves
 * the precise token in FILE_SCHEMA. Older release candidates are incompatible aliases.
 */
export function fileSchemaString(schema: IfcSchema): string {
  return schema === 'IFC4X3' ? 'IFC4X3_ADD2' : 'IFC4';
}

/** Type guard narrowing an unknown value to a supported {@link IfcSchema}. */
export function isIfcSchema(value: unknown): value is IfcSchema {
  return typeof value === 'string' && (IFC_SCHEMAS as readonly string[]).includes(value);
}

/** Schema declaration only. A declaration does not qualify an authoring or exchange capability. */
export function schemaSupports(schema: IfcSchema, entityName: string): boolean {
  const release = schema === 'IFC4' ? IFC4 : IFC4X3;
  const declaration: unknown = Object.getOwnPropertyDescriptor(release, entityName)?.value;
  return typeof declaration === 'function' && declaration.prototype instanceof IfcLineObject;
}
