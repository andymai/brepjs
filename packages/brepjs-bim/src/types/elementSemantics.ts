import type { IfcGuid } from '../identity/ifcGuid.js';
import type { AnyBimElement, BodyClassification } from './bimTypes.js';
import type { ClassificationRef } from './classificationTypes.js';

export type BimPropertySets = Readonly<
  Record<string, Readonly<Record<string, string | number | boolean>>>
>;

export interface ElementMetadata {
  readonly name?: string;
  readonly description?: string;
  readonly objectType?: string;
  readonly tag?: string;
}

export interface OccurrenceSemantics {
  readonly metadata?: ElementMetadata;
  readonly role?: string;
  readonly properties?: BimPropertySets;
}

export interface BimTypeSpec {
  readonly definitionKey: string;
  readonly category: BodyClassification | 'CURTAIN_WALL' | 'ELEMENT_ASSEMBLY';
  readonly name: string;
  readonly role?: string;
  /** Authored type label for a user-defined role. */
  readonly objectType?: string;
  readonly properties?: BimPropertySets;
  readonly classifications?: readonly ClassificationRef[];
}

export interface BimTypeDefinition extends BimTypeSpec {
  readonly guid: IfcGuid;
}

/** The PredefinedType to write, with an authored or default NOTDEFINED kept. */
export function authoredRole(element: AnyBimElement): string | undefined {
  if (element.role !== undefined) return element.role;
  if (element.spec && 'predefinedType' in element.spec) return element.spec.predefinedType;
  return undefined;
}

/** The role that an assigned type must agree with. NOTDEFINED in a spec agrees with every role. */
export function declaredRole(element: AnyBimElement): string | undefined {
  const role = authoredRole(element);
  return element.role === undefined && role === 'NOTDEFINED' ? undefined : role;
}
