import type { IfcGuid } from '../identity/ifcGuid.js';
import type { BodyClassification } from './bimTypes.js';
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
