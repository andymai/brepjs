import { describe, it, expect } from 'vitest';
import type { AnyBimElement, BimCategory } from '../src/types/bimTypes.js';
import type {
  BimRelationship,
  ContainedInRel,
  AggregatesRel,
  VoidsRel,
  FillsOpeningRel,
} from '../src/types/relationships.js';
import { RecordRef } from '../src/identity/recordRef.js';
import type { IfcGuid } from '../src/identity/ifcGuid.js';
import { checkReferentialIntegrity } from '../src/validation/referentialIntegrity.js';
import { hasErrors, countBySeverity } from '../src/validation/severity.js';

const ids = new Map<number, RecordRef>();
function id(n: number) {
  const ref = ids.get(n) ?? new RecordRef(n);
  ids.set(n, ref);
  return ref;
}
const guid = (s: string): IfcGuid => s as unknown as IfcGuid;

// Minimal element stub — the integrity checker only reads category + localId,
// never geometry, so casting through unknown keeps tests free of WASM init.
function elem(localId: number, category: BimCategory): AnyBimElement {
  return {
    guid: guid(`g-${localId}`),
    localId: id(localId),
    category,
    spec: {},
    geometry: null,
  } as unknown as AnyBimElement;
}

function containedIn(localId: number, structure: number, elements: number[]): ContainedInRel {
  return {
    kind: 'CONTAINED_IN',
    guid: guid(`rel-${localId}`),
    localId: id(localId),
    relatingStructure: id(structure),
    relatedElements: elements.map(id),
  };
}

function aggregates(localId: number, parent: number, children: number[]): AggregatesRel {
  return {
    kind: 'AGGREGATES',
    guid: guid(`rel-${localId}`),
    localId: id(localId),
    relatingObject: id(parent),
    relatedObjects: children.map(id),
  };
}

function voidsWall(localId: number, wall: number, opening: number): VoidsRel {
  return {
    kind: 'VOIDS',
    hostCategory: 'WALL',
    guid: guid(`rel-${localId}`),
    localId: id(localId),
    hostLocalId: id(wall),
    openingLocalId: id(opening),
  };
}

function voidsSlab(localId: number, slab: number, opening: number): VoidsRel {
  return {
    kind: 'VOIDS',
    hostCategory: 'SLAB',
    guid: guid(`rel-${localId}`),
    localId: id(localId),
    hostLocalId: id(slab),
    openingLocalId: id(opening),
  };
}

function fillsOpening(localId: number, opening: number, filler: number): FillsOpeningRel {
  return {
    kind: 'FILLS_OPENING',
    guid: guid(`rel-${localId}`),
    localId: id(localId),
    openingLocalId: id(opening),
    fillerLocalId: id(filler),
  };
}

// A fully wired clean model: project→site→building→storey, one wall + slab
// each contained once, a wall opening filled by a door.
function cleanModel(): {
  elements: AnyBimElement[];
  relationships: BimRelationship[];
} {
  const elements: AnyBimElement[] = [
    elem(1, 'PROJECT'),
    elem(2, 'SITE'),
    elem(3, 'BUILDING'),
    elem(4, 'STOREY'),
    elem(5, 'WALL'),
    elem(6, 'SLAB'),
    elem(7, 'OPENING'),
    elem(8, 'DOOR'),
  ];
  const relationships: BimRelationship[] = [
    aggregates(100, 1, [2]),
    aggregates(101, 2, [3]),
    aggregates(102, 3, [4]),
    containedIn(103, 4, [5, 6, 8]),
    voidsWall(104, 5, 7),
    fillsOpening(105, 7, 8),
  ];
  return { elements, relationships };
}

describe('checkReferentialIntegrity', () => {
  describe('clean model', () => {
    it('produces no issues', () => {
      const { elements, relationships } = cleanModel();
      const report = checkReferentialIntegrity({ elements, relationships });
      expect(report.issues).toEqual([]);
      expect(hasErrors(report)).toBe(false);
    });
  });

  describe('orphaned elements', () => {
    it('flags a wall not contained in any spatial structure', () => {
      const { elements, relationships } = cleanModel();
      // Drop the wall (5) from the only containment rel.
      const broken = relationships.map((r) =>
        r.kind === 'CONTAINED_IN' ? containedIn(103, 4, [6, 8]) : r
      );
      const report = checkReferentialIntegrity({ elements, relationships: broken });
      expect(hasErrors(report)).toBe(true);
      const orphan = report.issues.find((i) => i.code === 'ELEMENT_NOT_CONTAINED');
      expect(orphan).toBeDefined();
      expect(orphan?.severity).toBe('error');
      expect(orphan?.entity).toBe(id(5));
    });

    it('does not flag spatial structure elements as orphans', () => {
      const elements: AnyBimElement[] = [
        elem(1, 'PROJECT'),
        elem(2, 'SITE'),
        elem(3, 'BUILDING'),
        elem(4, 'STOREY'),
      ];
      // No CONTAINED_IN at all, but no physical elements either.
      const relationships: BimRelationship[] = [
        aggregates(100, 1, [2]),
        aggregates(101, 2, [3]),
        aggregates(102, 3, [4]),
      ];
      const report = checkReferentialIntegrity({ elements, relationships });
      expect(report.issues).toEqual([]);
    });
  });

  describe('duplicate containment', () => {
    it('flags an element contained in more than one structure', () => {
      const { elements, relationships } = cleanModel();
      // Wall 5 contained again by a second storey rel.
      const broken: BimRelationship[] = [...relationships, containedIn(106, 4, [5])];
      const report = checkReferentialIntegrity({ elements, relationships: broken });
      expect(hasErrors(report)).toBe(true);
      const dup = report.issues.find((i) => i.code === 'ELEMENT_DOUBLE_CONTAINED');
      expect(dup).toBeDefined();
      expect(dup?.severity).toBe('error');
      expect(dup?.entity).toBe(id(5));
    });
  });

  // buildingSMART SPS007 (ifc-gherkin-rules, features/rules/SPS/SPS007_Spatial-containment.feature).
  describe('SPS007 spatial containment', () => {
    const codes = (elements: AnyBimElement[], relationships: BimRelationship[]) =>
      checkReferentialIntegrity({ elements, relationships }).issues.map((i) => [
        i.code,
        i.entity,
      ]);
    const nests = (localId: number, parent: number, children: number[]): BimRelationship => ({
      kind: 'NESTS',
      guid: guid(`rel-${localId}`),
      localId: id(localId),
      relatingObject: id(parent),
      relatedObjects: children.map(id),
    });
    const covers = (localId: number, host: number, covering: number): BimRelationship => ({
      kind: 'COVERS_ELEMENT',
      guid: guid(`rel-${localId}`),
      localId: id(localId),
      hostLocalId: id(host),
      coveringLocalId: id(covering),
    });

    it('requires containment for every element category, not only walls and slabs', () => {
      const categories: BimCategory[] = [
        'PROXY',
        'MEMBER',
        'RAILING',
        'ROOF',
        'STAIR',
        'COVERING',
        'CURTAIN_WALL',
        'ELEMENT_ASSEMBLY',
      ];
      const elements = [elem(1, 'STOREY'), ...categories.map((c, i) => elem(10 + i, c))];
      expect(codes(elements, [])).toEqual(
        categories.map((_, i) => ['ELEMENT_NOT_CONTAINED', id(10 + i)])
      );
    });

    it('does not require containment for spaces or openings', () => {
      expect(codes([elem(1, 'STOREY'), elem(2, 'SPACE'), elem(3, 'WALL'), elem(4, 'OPENING')], [
        containedIn(10, 1, [3]),
        voidsWall(11, 3, 4),
      ])).toEqual([]);
    });

    it('lets an aggregated part or a hosted covering go uncontained, but not a nested part', () => {
      const elements = [
        elem(1, 'STOREY'),
        elem(2, 'ELEMENT_ASSEMBLY'),
        elem(3, 'MEMBER'),
        elem(4, 'WALL'),
        elem(5, 'COVERING'),
        elem(6, 'MEMBER'),
      ];
      expect(
        codes(elements, [
          containedIn(10, 1, [2, 4]),
          aggregates(11, 2, [3]),
          covers(12, 4, 5),
          nests(13, 2, [6]),
        ])
      ).toEqual([['ELEMENT_NOT_CONTAINED', id(6)]]);
    });

    it('requires a container for an element that a spatial structure aggregates', () => {
      expect(codes([elem(1, 'STOREY'), elem(2, 'PROXY')], [aggregates(10, 1, [2])])).toEqual([
        ['ELEMENT_NOT_CONTAINED', id(2)],
      ]);
    });

    it('rejects containment of an aggregated part or a hosted covering', () => {
      const elements = [
        elem(1, 'STOREY'),
        elem(2, 'ELEMENT_ASSEMBLY'),
        elem(3, 'MEMBER'),
        elem(4, 'WALL'),
        elem(5, 'COVERING'),
      ];
      expect(
        codes(elements, [
          containedIn(10, 1, [2, 3, 4, 5]),
          aggregates(11, 2, [3]),
          covers(12, 4, 5),
        ])
      ).toEqual([
        ['AGGREGATED_PART_CONTAINED', id(3)],
        ['AGGREGATED_PART_CONTAINED', id(5)],
      ]);
    });
  });

  describe('voids/fills inconsistencies', () => {
    it('flags a VOIDS_WALL referencing a missing host wall', () => {
      const { elements, relationships } = cleanModel();
      // Opening 7 voids a nonexistent wall (99).
      const broken = relationships.map((r) => (r.kind === 'VOIDS' ? voidsWall(104, 99, 7) : r));
      const report = checkReferentialIntegrity({ elements, relationships: broken });
      const issue = report.issues.find((i) => i.code === 'VOID_HOST_MISSING');
      expect(issue).toBeDefined();
      expect(issue?.severity).toBe('error');
      expect(issue?.entity).toBe(id(99));
    });

    it('flags a VOIDS_SLAB referencing a missing host slab', () => {
      const elements: AnyBimElement[] = [elem(1, 'OPENING')];
      const relationships: BimRelationship[] = [voidsSlab(10, 42, 1)];
      const report = checkReferentialIntegrity({ elements, relationships });
      const issue = report.issues.find((i) => i.code === 'VOID_HOST_MISSING');
      expect(issue).toBeDefined();
      expect(issue?.entity).toBe(id(42));
    });

    it('flags a VOIDS rel referencing a missing opening', () => {
      const elements: AnyBimElement[] = [elem(1, 'WALL')];
      // Opening 88 does not exist as an element.
      const relationships: BimRelationship[] = [voidsWall(10, 1, 88)];
      const report = checkReferentialIntegrity({ elements, relationships });
      const issue = report.issues.find((i) => i.code === 'VOID_OPENING_MISSING');
      expect(issue).toBeDefined();
      expect(issue?.entity).toBe(id(88));
    });

    it('flags a FILLS_OPENING referencing a missing opening', () => {
      const elements: AnyBimElement[] = [elem(1, 'DOOR')];
      const relationships: BimRelationship[] = [fillsOpening(10, 77, 1)];
      const report = checkReferentialIntegrity({ elements, relationships });
      const issue = report.issues.find((i) => i.code === 'FILL_OPENING_MISSING');
      expect(issue).toBeDefined();
      expect(issue?.entity).toBe(id(77));
    });

    it('flags a FILLS_OPENING referencing a missing filler', () => {
      const elements: AnyBimElement[] = [elem(1, 'OPENING')];
      const relationships: BimRelationship[] = [fillsOpening(10, 1, 66)];
      const report = checkReferentialIntegrity({ elements, relationships });
      const issue = report.issues.find((i) => i.code === 'FILL_FILLER_MISSING');
      expect(issue).toBeDefined();
      expect(issue?.entity).toBe(id(66));
    });
  });

  describe('orphaned openings', () => {
    it('warns about an OPENING referenced by no VOIDS rel', () => {
      const { elements, relationships } = cleanModel();
      // Drop the VOIDS_WALL rel so opening 7 is orphaned. Keep the fill so the
      // opening is still referenced by FILLS (must NOT be treated as void-orphan
      // suppression — orphan is specifically "no VOIDS rel").
      const broken = relationships.filter((r) => r.kind !== 'VOIDS');
      const report = checkReferentialIntegrity({ elements, relationships: broken });
      const warn = report.issues.find((i) => i.code === 'ORPHANED_OPENING');
      expect(warn).toBeDefined();
      expect(warn?.severity).toBe('warning');
      expect(warn?.entity).toBe(id(7));
    });
  });

  describe('accepts a BimDocument-like accessor object', () => {
    it('reads via getAllElements / getAllRelationships', () => {
      const { elements, relationships } = cleanModel();
      const modelLike = {
        getAllElements: () => elements,
        getAllRelationships: () => relationships,
      };
      const report = checkReferentialIntegrity(modelLike);
      expect(report.issues).toEqual([]);
    });
  });

  describe('combined breakage', () => {
    it('accumulates multiple distinct issues', () => {
      const elements: AnyBimElement[] = [
        elem(1, 'STOREY'),
        elem(2, 'WALL'), // orphan: never contained
        elem(3, 'OPENING'), // orphan opening: no VOIDS rel
      ];
      const relationships: BimRelationship[] = [
        voidsWall(10, 99, 3), // missing host wall 99
      ];
      const report = checkReferentialIntegrity({ elements, relationships });
      const counts = countBySeverity(report);
      expect(counts.error).toBeGreaterThanOrEqual(2); // orphan wall + missing host
      expect(counts.warning).toBeGreaterThanOrEqual(0);
      expect(report.issues.some((i) => i.code === 'ELEMENT_NOT_CONTAINED')).toBe(true);
      expect(report.issues.some((i) => i.code === 'VOID_HOST_MISSING')).toBe(true);
    });
  });
});
