import { describe, it, expect, beforeAll } from 'vitest';
import { currentKernel, initKernel } from '../../../tests/setup.js';
import { type Result, type Solid, getSolids, isValid, measureVolume, unwrap } from 'brepjs';
import {
  addCutouts,
  addHole,
  addPolygonCutout,
  addSlot,
  addTab,
  author,
  autoReliefs,
  bendRelief,
  contourFlange,
  emboss,
  fold,
  fromPart,
  fromSolid,
  hem,
  jog,
  loftedFlange,
  louver,
  miter,
  miterCorner,
  partToFlatInput,
  relieveCorner,
  report,
  tabAndSlot,
  unfold,
  unfoldSolid,
  validate,
} from '../src/index.js';
import type {
  AuthorSpec,
  BendRule,
  FlangeSpec,
  FlatInput,
  FlatPattern,
  SheetMetalPart,
} from '../src/index.js';
import { BuildScope } from '../src/internal.js';
import { leakedShapes } from './helpers/nativeArena.js';

// Only occt-wasm has a counter for the shapes in its arena.
const describeWithArena = describe.runIf(currentKernel === 'occt-wasm');

beforeAll(async () => {
  await initKernel();
}, 30000);

const rule: BendRule = { innerRadius: 2, kFactor: 0.44 };

function flange(id: string, more: Partial<FlangeSpec> = {}): FlangeSpec {
  return { id, length: 20, angleDeg: 90, rule, ...more };
}

function partWith(flanges: FlangeSpec[], more: Partial<AuthorSpec> = {}): SheetMetalPart {
  return unwrap(author({ thickness: 1, base: { length: 60, width: 40 }, flanges, ...more }));
}

const flat = () => partWith([]);
const bracket = () => partWith([flange('east')]);
const corner = () => partWith([flange('east'), flange('north', { side: 'ymax' })]);
const centredFlange = () => partWith([flange('east', { offset: 10, width: 20 })]);

function solidOf(part: SheetMetalPart): Solid {
  if (part.solid === undefined) throw new Error('the part has no solid');
  return part.solid;
}

const volume = (part: SheetMetalPart): number => unwrap(measureVolume(solidOf(part)));

function free(part: SheetMetalPart): void {
  part.solid?.[Symbol.dispose]();
}

function freePattern(pattern: FlatPattern): void {
  for (const shape of [
    pattern.outline,
    ...pattern.bendLines.map((bend) => bend.line),
    ...pattern.holes,
    ...pattern.formCuts,
    ...pattern.formMarkers,
    ...pattern.formHinges,
    ...pattern.loftedDevelopments,
  ]) {
    shape[Symbol.dispose]();
  }
}

type Operation = (part: SheetMetalPart) => Result<SheetMetalPart>;

const operations: Record<string, [() => SheetMetalPart, Operation]> = {
  'miter by a tilted plane': [
    bracket,
    (part) => miter(part, { origin: [50, 0, 0], normal: [1, 1, 0] }),
  ],
  'miter by a plane that needs no rotation': [
    bracket,
    (part) => miter(part, { origin: [0, 0, 15], normal: [0, 0, 1] }),
  ],
  miterCorner: [corner, (part) => miterCorner(part, 'east', 'north', 0.5)],
  'bendRelief at both ends': [centredFlange, (part) => bendRelief(part, 'east')],
  'autoReliefs on two flanges': [
    () =>
      partWith([
        flange('east', { offset: 10, width: 20 }),
        flange('north', { side: 'ymax', offset: 15, width: 25 }),
      ]),
    (part) => autoReliefs(part),
  ],
  relieveCorner: [corner, (part) => relieveCorner(part, 'east', 'north')],
  addHole: [bracket, (part) => addHole(part, 'east', 20, 10, 6)],
  'addSlot with round ends': [
    flat,
    (part) => addSlot(part, 'base', { x: 30, y: 20, length: 12, width: 4, round: true }),
  ],
  addPolygonCutout: [
    flat,
    (part) =>
      addPolygonCutout(part, 'base', [
        [10, 10],
        [20, 10],
        [15, 20],
      ]),
  ],
  'addCutouts with two specs': [
    flat,
    (part) =>
      addCutouts(part, [
        { kind: 'hole', region: 'base', x: 10, y: 10, diameter: 5 },
        { kind: 'hole', region: 'base', x: 30, y: 10, diameter: 5 },
      ]),
  ],
  addTab: [
    bracket,
    (part) => addTab(part, { region: 'east', side: 'ymax', offset: 10, width: 8, length: 5 }),
  ],
  tabAndSlot: [
    bracket,
    (part) =>
      tabAndSlot(
        part,
        { region: 'east', side: 'ymax', offset: 10, width: 8, length: 5 },
        { region: 'base', x: 30, y: 20 }
      ),
  ],
  'louver on the base': [
    flat,
    (part) => louver(part, { region: 'base', x: 30, y: 20, length: 14, width: 8, height: 4 }),
  ],
  'louver on a flange': [
    bracket,
    (part) => louver(part, { region: 'east', x: 20, y: 10, length: 14, width: 8, height: 4 }),
  ],
  'raised emboss': [
    flat,
    (part) =>
      emboss(part, { region: 'base', x: 30, y: 20, diameter: 8, height: 2, kind: 'emboss' }),
  ],
  dimple: [
    flat,
    (part) =>
      emboss(part, { region: 'base', x: 30, y: 20, diameter: 8, height: 0.5, kind: 'dimple' }),
  ],
  contourFlange: [
    flat,
    (part) =>
      contourFlange(part, {
        id: 'hat',
        side: 'xmax',
        profile: [
          { kind: 'line', length: 10 },
          { kind: 'arc', radius: 2, angleDeg: 90, direction: 'up' },
          { kind: 'line', length: 15 },
          { kind: 'arc', radius: 0, angleDeg: 45, direction: 'down' },
          { kind: 'line', length: 8 },
        ],
      }),
  ],
  hem: [
    flat,
    (part) => hem(part, { region: 'base', side: 'ymax', type: 'open', length: 8, gap: 2 }),
  ],
  jog: [flat, (part) => jog(part, { region: 'base', side: 'xmin', position: 10, offsetHeight: 6 })],
  'loftedFlange onto a solid': [
    flat,
    (part) =>
      loftedFlange(part, {
        id: 'chute',
        profileA: [
          [0, 0],
          [20, 0],
          [40, 5],
        ],
        profileB: [
          [5, 0],
          [20, 0],
          [30, 8],
        ],
        height: 20,
      }),
  ],
};

describe('BuildScope', () => {
  it('frees the newest shape first, and not the one that it released', () => {
    const freed: string[] = [];
    const shape = (name: string) => ({ [Symbol.dispose]: () => void freed.push(name) });
    {
      using scope = new BuildScope();
      scope.register(shape('edge'));
      const kept = scope.register(shape('part'));
      scope.register(shape('wire'));
      scope.register(shape('face'));
      scope.release(kept);
    }
    expect(freed).toEqual(['face', 'wire', 'edge']);
  });
});

describeWithArena('an operation keeps only the solid of its result', () => {
  it.each(Object.entries(operations))('%s', (_name, [makePart, operation]) => {
    const part = makePart();
    const inputVolume = volume(part);
    let resultVolume = 0;

    const leaked = leakedShapes(() => {
      const result = unwrap(operation(part));
      expect(isValid(solidOf(result))).toBe(true);
      resultVolume = volume(result);
      free(result);
    });
    expect(leaked).toBe(0);
    expect(volume(part)).toBe(inputVolume);

    const result = unwrap(operation(part));
    free(part);
    expect(getSolids(solidOf(result))).toHaveLength(1);
    expect(volume(result)).toBeCloseTo(resultVolume, 9);
    free(result);
  });

  it('author', () => {
    const specs: Record<string, FlangeSpec[]> = {
      none: [],
      one: [flange('east')],
      sharp: [flange('east', { rule: { innerRadius: 0, kFactor: 0.44 } })],
      chained: [
        flange('east'),
        flange('lip', { parent: 'east', side: 'ymax', direction: 'down', length: 8 }),
        flange('west', { side: 'xmin', direction: 'down' }),
      ],
    };
    const leaked = Object.entries(specs).map(([name, flanges]) => [
      name,
      leakedShapes(() => {
        free(partWith(flanges));
      }),
    ]);
    expect(leaked).toEqual(Object.keys(specs).map((name) => [name, 0]));
  });

  it('gives the input back, still live, when there is nothing to do', () => {
    const part = bracket();
    const before = volume(part);
    for (const same of [unwrap(autoReliefs(part)), unwrap(addCutouts(part, []))]) {
      expect(same.solid).toBe(part.solid);
    }
    expect(volume(part)).toBe(before);
    free(part);
  });

  it('loftedFlange as the first solid of a part', () => {
    const base = flat();
    const empty: SheetMetalPart = { ...base, solid: undefined };
    free(base);
    expect(
      leakedShapes(() => {
        const chute = unwrap(
          loftedFlange(empty, {
            id: 'chute',
            profileA: [
              [0, 0],
              [40, 0],
            ],
            profileB: [
              [10, 0],
              [30, 0],
            ],
            height: 20,
          })
        );
        expect(volume(chute)).toBeCloseTo(600, 6);
        free(chute);
      })
    ).toBe(0);
  });

  it('fold with each recorded feature', () => {
    const input: FlatInput = {
      thickness: 1,
      baseLength: 60,
      width: 40,
      regions: [
        {
          id: 'east',
          length: 20,
          angleDeg: 90,
          direction: 'up',
          rule,
          offset: 10,
          width: 20,
          bendRelief: { shape: 'rectangular' },
          cutouts: [{ kind: 'hole', region: 'east', x: 10, y: 10, diameter: 4 }],
          tabs: [{ region: 'east', side: 'ymax', offset: 5, width: 5, length: 5 }],
          forms: [
            {
              kind: 'emboss',
              region: 'east',
              x: 10,
              y: 16,
              diameter: 3,
              height: 0.4,
              form: 'dimple',
            },
          ],
        },
      ],
      baseCutouts: [{ kind: 'hole', region: 'base', x: 10, y: 10, diameter: 4 }],
      baseTabs: [{ region: 'base', side: 'ymin', offset: 5, width: 5, length: 5 }],
      baseForms: [
        { kind: 'louver', region: 'base', x: 25, y: 25, length: 10, width: 6, height: 3 },
      ],
    };
    expect(
      leakedShapes(() => {
        const part = unwrap(fold(input));
        expect(getSolids(solidOf(part))).toHaveLength(1);
        free(part);
      })
    ).toBe(0);
  });
});

function featuredPart(): SheetMetalPart {
  const steps: Operation[] = [
    (part) => bendRelief(part, 'east'),
    (part) => addHole(part, 'base', 10, 10, 4),
    (part) => louver(part, { region: 'base', x: 30, y: 20, length: 10, width: 6, height: 3 }),
    (part) =>
      emboss(part, { region: 'base', x: 45, y: 30, diameter: 6, height: 1, kind: 'emboss' }),
    (part) => hem(part, { region: 'base', side: 'ymin', type: 'open', length: 8, gap: 2 }),
    (part) => jog(part, { region: 'base', side: 'xmin', position: 10, offsetHeight: 6 }),
    (part) =>
      contourFlange(part, {
        id: 'lip',
        side: 'ymax',
        profile: [
          { kind: 'arc', radius: 2, angleDeg: 90, direction: 'up' },
          { kind: 'line', length: 10 },
        ],
      }),
  ];
  return steps.reduce((part, step) => {
    const next = unwrap(step(part));
    free(part);
    return next;
  }, centredFlange());
}

describeWithArena('an unfold keeps only the shapes of its pattern', () => {
  it('unfold', () => {
    const part = featuredPart();
    expect(
      leakedShapes(() => {
        const { pattern } = unwrap(unfold(part));
        expect(pattern.holes).toHaveLength(1);
        expect(pattern.formCuts).toHaveLength(1);
        expect(pattern.formMarkers).toHaveLength(1);
        freePattern(pattern);
      })
    ).toBe(0);
    free(part);
  });

  it('unfold of a lofted flange', () => {
    const base = flat();
    const [, addChute] = operations['loftedFlange onto a solid'] ?? [];
    if (addChute === undefined) throw new Error('the lofted flange operation is missing');
    const part = unwrap(addChute(base));
    free(base);
    expect(
      leakedShapes(() => {
        const { pattern } = unwrap(unfold(part));
        expect(pattern.loftedDevelopments).toHaveLength(1);
        freePattern(pattern);
      })
    ).toBe(0);
    free(part);
  });

  it('unfoldSolid', () => {
    const part = corner();
    const { pattern: authored } = unwrap(unfold(part));
    const area = authored.developedArea;
    freePattern(authored);
    const unfoldOnce = () => {
      const { pattern } = unwrap(unfoldSolid(solidOf(part), { kFactor: rule.kFactor }));
      expect(pattern.developedArea).toBeCloseTo(area, 6);
      freePattern(pattern);
    };
    // The first unfold fills the topology cache of the solid, which lives as long as the solid.
    unfoldOnce();
    expect(leakedShapes(unfoldOnce)).toBe(0);
    free(part);
  });

  it('partToFlatInput, report, validate and the DXF shortcuts, which return plain data', () => {
    const part = corner();
    validate(part);
    expect(leakedShapes(() => unwrap(partToFlatInput(part)))).toBe(0);
    expect(leakedShapes(() => unwrap(report(part)))).toBe(0);
    expect(leakedShapes(() => validate(part))).toBe(0);
    expect(leakedShapes(() => expect(fromPart(part).dxf()).toContain('LWPOLYLINE'))).toBe(0);
    const foreign = fromSolid(solidOf(part));
    foreign.dxf();
    expect(leakedShapes(() => expect(foreign.dxf()).toContain('LWPOLYLINE'))).toBe(0);
    free(part);
  });
});

const failures: Record<string, [() => SheetMetalPart, string, Operation]> = {
  'miter with no plane normal': [
    bracket,
    'INVALID_PLANE',
    (part) => miter(part, { origin: [0, 0, 0], normal: [0, 0, 0] }),
  ],
  'bendRelief that cuts the part in two': [
    centredFlange,
    'RELIEF_SEVERED_SOLID',
    (part) => bendRelief(part, 'east', { shape: 'rectangular', width: 100, depth: 5 }),
  ],
  'autoReliefs that stops at the second flange': [
    () =>
      partWith([
        flange('east', { offset: 10, width: 20 }),
        flange('north', { side: 'ymax', offset: 5, width: 45, rule: { ...rule, allowance: 90 } }),
      ]),
    'RELIEF_SEVERED_SOLID',
    (part) => autoReliefs(part),
  ],
  'addSlot that cuts the part in two': [
    flat,
    'CUTOUT_SEVERED_SOLID',
    (part) => addSlot(part, 'base', { x: 30, y: 20, length: 40, width: 2, angleDeg: 90 }),
  ],
  'tabAndSlot with the slot off the region': [
    bracket,
    'CUTOUT_OUT_OF_BOUNDS',
    (part) =>
      tabAndSlot(
        part,
        { region: 'east', side: 'ymax', offset: 10, width: 8, length: 5 },
        { region: 'base', x: 1, y: 1 }
      ),
  ],
  'contourFlange with a bad last segment': [
    flat,
    'INVALID_SEGMENT_LENGTH',
    (part) =>
      contourFlange(part, {
        id: 'bad',
        side: 'xmax',
        profile: [
          { kind: 'arc', radius: 2, angleDeg: 90, direction: 'up' },
          { kind: 'line', length: 0 },
        ],
      }),
  ],
};

describeWithArena('an operation that fails keeps nothing', () => {
  it.each(Object.entries(failures))('%s', (_name, [makePart, code, operation]) => {
    const part = makePart();
    const volumeBefore = volume(part);
    let failure: string | undefined;
    const leaked = leakedShapes(() => {
      const result = operation(part);
      failure = result.ok ? undefined : result.error.code;
    });
    expect(failure).toBe(code);
    expect(leaked).toBe(0);
    expect(volume(part)).toBe(volumeBefore);
    free(part);
  });

  it('author', () => {
    const bad: Record<string, Partial<AuthorSpec>> = {
      INVALID_FLANGE_LENGTH: {
        flanges: [flange('east'), flange('west', { side: 'xmin', length: 0 })],
      },
      UNKNOWN_SEAM_FLAT: {
        flanges: [flange('east')],
        seams: [{ parent: 'east', child: 'ghost', angleDeg: 90, rule }],
      },
    };
    for (const [code, spec] of Object.entries(bad)) {
      const leaked = leakedShapes(() => {
        const result = author({
          thickness: 1,
          base: { length: 60, width: 40 },
          flanges: [],
          ...spec,
        });
        expect(result.ok ? undefined : result.error.code).toBe(code);
      });
      expect([code, leaked]).toEqual([code, 0]);
    }
  });

  it('fold that stops at a bad tab', () => {
    const leaked = leakedShapes(() => {
      const result = fold({
        thickness: 1,
        baseLength: 60,
        width: 40,
        regions: [],
        baseCutouts: [{ kind: 'hole', region: 'base', x: 10, y: 10, diameter: 4 }],
        baseTabs: [{ region: 'base', side: 'ymin', offset: 58, width: 5, length: 5 }],
      });
      expect(result.ok ? undefined : result.error.code).toBe('TAB_OUT_OF_BOUNDS');
    });
    expect(leaked).toBe(0);
  });

  it('unfold that stops at a broken cutout loop', () => {
    const part = featuredPart();
    const [cutout] = part.cutouts ?? [];
    if (cutout === undefined) throw new Error('the part has no cutout');
    const broken = { ...part, cutouts: [cutout, { ...cutout, loop: [] }] };
    const leaked = leakedShapes(() => {
      const result = unfold(broken);
      expect(result.ok ? undefined : result.error.code).toBe('CUTOUT_LOOP_TOO_SMALL');
    });
    expect(leaked).toBe(0);
    free(part);
  });
});
