import { bodyClassifications } from '../types/bimTypes.js';
import type { AnyBimElement, BimCategory } from '../types/bimTypes.js';
import type { BimRelationship } from '../types/relationships.js';
import type { RecordRef } from '../identity/recordRef.js';
import type { ValidationIssue, ValidationReport } from './severity.js';
import { issue, emptyReport, appendIssues } from './severity.js';

/**
 * Categories written as an IfcElement. buildingSMART SPS007 requires each one
 * to have exactly one spatial container unless it is an aggregated part. A
 * SPACE is a spatial structure and an OPENING is a feature element, so neither
 * is in this set.
 */
const ELEMENT_CATEGORIES: ReadonlySet<BimCategory> = new Set<BimCategory>([
  ...bodyClassifications.filter((category) => category !== 'SPACE'),
  'CURTAIN_WALL',
  'ELEMENT_ASSEMBLY',
]);

export interface ModelGraph {
  readonly elements: readonly AnyBimElement[];
  readonly relationships: readonly BimRelationship[];
}

interface ModelAccessor {
  getAllElements(): readonly AnyBimElement[];
  getAllRelationships(): readonly BimRelationship[];
}

export type IntegrityInput = ModelGraph | ModelAccessor;

function isAccessor(input: IntegrityInput): input is ModelAccessor {
  return (
    typeof (input as ModelAccessor).getAllElements === 'function' &&
    typeof (input as ModelAccessor).getAllRelationships === 'function'
  );
}

function toGraph(input: IntegrityInput): ModelGraph {
  if (isAccessor(input)) {
    return {
      elements: input.getAllElements(),
      relationships: input.getAllRelationships(),
    };
  }
  return input;
}

/**
 * Validates the in-memory model graph for referential integrity and spatial
 * containment completeness, returning a ValidationReport. Flags:
 *
 *  - elements not contained in any spatial structure,
 *  - elements contained in more than one structure,
 *  - aggregated parts that also have a spatial container (SPS007),
 *  - voids/fills inconsistencies (a void referencing a missing host or opening,
 *    a fill referencing a missing opening or filler),
 *  - openings referenced by no void rel (warning).
 */
export function checkReferentialIntegrity(input: IntegrityInput): ValidationReport {
  const { elements, relationships } = toGraph(input);

  const elementsById = new Map<RecordRef, AnyBimElement>();
  for (const el of elements) elementsById.set(el.localId, el);

  // Count how many CONTAINED_IN rels reference each element.
  const containmentCount = new Map<RecordRef, number>();
  // Track which openings are referenced by at least one VOIDS rel.
  const voidedOpenings = new Set<RecordRef>();
  // Parts of an element. A spatial structure aggregates only spatial children, so an element
  // under one still needs a container. A hosted covering is an IfcRelAggregates part of its host.
  const elementParts = new Set<RecordRef>();
  const addPart = (parent: RecordRef, part: RecordRef) => {
    const whole = elementsById.get(parent);
    if (whole !== undefined && ELEMENT_CATEGORIES.has(whole.category)) elementParts.add(part);
  };

  for (const rel of relationships) {
    if (rel.kind === 'CONTAINED_IN') {
      for (const elementId of rel.relatedElements) {
        containmentCount.set(elementId, (containmentCount.get(elementId) ?? 0) + 1);
      }
    } else if (rel.kind === 'VOIDS') {
      voidedOpenings.add(rel.openingLocalId);
    } else if (rel.kind === 'AGGREGATES') {
      for (const part of rel.relatedObjects) addPart(rel.relatingObject, part);
    } else if (rel.kind === 'COVERS_ELEMENT') {
      addPart(rel.hostLocalId, rel.coveringLocalId);
    }
  }

  const issues: ValidationIssue[] = [];

  // Rule 1: an element has exactly one container, and an aggregated part has none.
  for (const el of elements) {
    if (!ELEMENT_CATEGORIES.has(el.category)) continue;
    const count = containmentCount.get(el.localId) ?? 0;
    if (elementParts.has(el.localId)) {
      if (count > 0)
        issues.push(
          issue(
            'error',
            'AGGREGATED_PART_CONTAINED',
            `${el.category} (${el.guid}) is an aggregated part of another element, so it must not have a spatial container`,
            el.localId
          )
        );
    } else if (count === 0) {
      issues.push(
        issue(
          'error',
          'ELEMENT_NOT_CONTAINED',
          `${el.category} (${el.guid}) is not contained in any spatial structure`,
          el.localId
        )
      );
    } else if (count > 1) {
      issues.push(
        issue(
          'error',
          'ELEMENT_DOUBLE_CONTAINED',
          `${el.category} (${el.guid}) is contained in ${count} spatial structures (expected 1)`,
          el.localId,
          { count }
        )
      );
    }
  }

  // Rule 2 — voids/fills referential consistency.
  for (const rel of relationships) {
    if (rel.kind === 'VOIDS') {
      checkVoidHost(issues, elementsById, rel.hostLocalId, rel.hostCategory);
      checkOpeningExists(issues, elementsById, rel.openingLocalId, 'VOID_OPENING_MISSING');
    } else if (rel.kind === 'FILLS_OPENING') {
      checkOpeningExists(issues, elementsById, rel.openingLocalId, 'FILL_OPENING_MISSING');
      const filler = elementsById.get(rel.fillerLocalId);
      if (filler === undefined) {
        issues.push(
          issue(
            'error',
            'FILL_FILLER_MISSING',
            'Fill relationship references a missing filler',
            rel.fillerLocalId
          )
        );
      }
    }
  }

  // Rule 3 — orphaned openings: an OPENING element referenced by no void rel.
  for (const el of elements) {
    if (el.category !== 'OPENING') continue;
    if (!voidedOpenings.has(el.localId)) {
      issues.push(
        issue(
          'warning',
          'ORPHANED_OPENING',
          `OPENING (${el.guid}) is not referenced by any void relationship`,
          el.localId
        )
      );
    }
  }

  return appendIssues(emptyReport(), issues);
}

function checkVoidHost(
  issues: ValidationIssue[],
  elementsById: ReadonlyMap<RecordRef, AnyBimElement>,
  hostId: RecordRef,
  expected: BimCategory
): void {
  const host = elementsById.get(hostId);
  if (host === undefined) {
    issues.push(issue('error', 'VOID_HOST_MISSING', 'Void references a missing host', hostId));
    return;
  }
  if (host.category !== expected) {
    issues.push(
      issue(
        'error',
        'VOID_HOST_WRONG_CATEGORY',
        `Invalid void host, expected ${expected} but found ${host.category}`,
        hostId,
        { expected, actual: host.category }
      )
    );
  }
}

function checkOpeningExists(
  issues: ValidationIssue[],
  elementsById: ReadonlyMap<RecordRef, AnyBimElement>,
  openingId: RecordRef,
  code: 'VOID_OPENING_MISSING' | 'FILL_OPENING_MISSING'
): void {
  const opening = elementsById.get(openingId);
  if (opening === undefined) {
    issues.push(issue('error', code, 'Relationship references a missing Opening', openingId));
    return;
  }
  if (opening.category !== 'OPENING') {
    issues.push(
      issue(
        'error',
        code === 'VOID_OPENING_MISSING'
          ? 'VOID_OPENING_WRONG_CATEGORY'
          : 'FILL_OPENING_WRONG_CATEGORY',
        `Invalid Opening reference, expected OPENING but found ${opening.category}`,
        openingId,
        { actual: opening.category }
      )
    );
  }
}
