import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import {
  isOk,
  isErr,
  isSolid,
  isValid,
  getVertices,
  vertexPosition,
  measureArea,
  measureVolume,
  unwrap,
  intersect,
  makeExternalGear,
  makeInternalGear,
  makePlanetaryGear,
} from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('makeExternalGear', () => {
  it('builds a valid solid for a default 24-tooth gear', () => {
    const r = makeExternalGear({ teeth: 24, moduleSize: 2, thickness: 8 });
    expect(isOk(r)).toBe(true);
    const { solid, pitchDiameter } = unwrap(r);
    expect(isSolid(solid)).toBe(true);
    expect(pitchDiameter).toBeCloseTo(48); // z·m = 24·2
  });

  it('volume is roughly between root and tip cylinders', () => {
    const r = unwrap(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 10 }));
    const vol = unwrap(measureVolume(r.solid));
    const rRoot = (20 * 2 - 2 * 1.25 * 2) / 2;
    const rTip = (20 * 2 + 2 * 2) / 2;
    const lower = Math.PI * rRoot * rRoot * 10;
    const upper = Math.PI * rTip * rTip * 10;
    expect(vol).toBeGreaterThan(lower);
    expect(vol).toBeLessThan(upper);
  });

  it('surface area is bounded between root- and tip-cylinder envelopes', () => {
    // For an external spur gear: 2 caps + lateral flank surface. The lateral
    // area sits between the root cylinder (lower bound, smooth) and the tip
    // cylinder (upper bound, smooth) for the lateral component, plus 2 caps
    // contributing 2·π·(rTip² − bore²/4) per cap. Loose envelope: between two
    // cylinders' surface areas — confirms geometry-construction sanity.
    const r = unwrap(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 10 }));
    const area = unwrap(measureArea(r.solid));
    const rRoot = (20 * 2 - 2 * 1.25 * 2) / 2; // 17.5
    const rTip = (20 * 2 + 2 * 2) / 2; // 22
    const lower = 2 * Math.PI * rRoot * 10 + 2 * (Math.PI * rRoot * rRoot);
    const upper = 2 * Math.PI * rTip * 10 + 2 * (Math.PI * rTip * rTip) * 1.5; // tooth wiggle padding
    expect(area).toBeGreaterThan(lower);
    expect(area).toBeLessThan(upper);
  });

  it('bore reduces volume', () => {
    // Exact volume difference depends on kernel boolean precision; assert direction + lower bound.
    const noBore = unwrap(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 10 }));
    const withBore = unwrap(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 10, bore: 6 }));
    const vNo = unwrap(measureVolume(noBore.solid));
    const vWith = unwrap(measureVolume(withBore.solid));
    expect(vWith).toBeLessThan(vNo);
    expect(vWith).toBeGreaterThan(0);
    // At minimum, the bore cylinder's cross-section was removed
    expect(vNo - vWith).toBeGreaterThan(Math.PI * 9 * 10 * 0.9);
  });

  it('rejects thickness ≤ 0', () => {
    expect(isErr(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 0 }))).toBe(true);
  });

  it('profile shift increases tip diameter', () => {
    const noShift = unwrap(makeExternalGear({ teeth: 12, moduleSize: 2, thickness: 8 }));
    const shifted = unwrap(
      makeExternalGear({ teeth: 12, moduleSize: 2, thickness: 8, shift: 0.4 })
    );
    expect(shifted.tipDiameter).toBeGreaterThan(noShift.tipDiameter);
  });

  it('rejects bore ≥ root diameter (would erase teeth)', () => {
    // 20-tooth m=2 gear: rRoot = 17.5, root diameter = 35
    expect(isErr(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 10, bore: 100 }))).toBe(
      true
    );
    expect(isErr(makeExternalGear({ teeth: 20, moduleSize: 2, thickness: 10, bore: 35 }))).toBe(
      true
    );
  });

  it('emits UNDERCUT_RISK diagnostic for low-z gear without compensating shift', () => {
    // 12 teeth at α=20° with no shift: undercutMinimumShift ≈ 0.30, deficit > 0.
    const r = unwrap(makeExternalGear({ teeth: 12, moduleSize: 2, thickness: 8 }));
    const undercut = r.diagnostics.find((d) => d.code === 'UNDERCUT_RISK');
    expect(undercut).toBeDefined();
    expect(undercut?.severity).toBe('warning');
  });

  it('positive shift suppresses UNDERCUT_RISK on low-z gear', () => {
    const r = unwrap(makeExternalGear({ teeth: 12, moduleSize: 2, thickness: 8, shift: 0.5 }));
    expect(r.diagnostics.find((d) => d.code === 'UNDERCUT_RISK')).toBeUndefined();
  });

  it('high-z gear has no diagnostics by default', () => {
    const r = unwrap(makeExternalGear({ teeth: 30, moduleSize: 2, thickness: 8 }));
    expect(r.diagnostics).toEqual([]);
  });

  // At a 20 degree pressure angle the base circle is inside the root circle from 42 teeth,
  // and the θ0 angles of two adjacent flanks cross from 106 teeth.
  it.each([24, 41, 42, 53, 54, 60, 100, 105, 106, 120, 200])(
    'a %i-tooth gear passes isValid',
    (teeth) => {
      using solid = unwrap(makeExternalGear({ teeth, moduleSize: 1, thickness: 5 })).solid;
      expect(isValid(solid)).toBe(true);
    }
  );

  it('a 120-tooth gear has the volume of its pitch disc to 1%', () => {
    using solid = unwrap(makeExternalGear({ teeth: 120, moduleSize: 1, thickness: 5 })).solid;
    const pitchDisc = Math.PI * 60 * 60 * 5;
    expect(Math.abs(unwrap(measureVolume(solid)) / pitchDisc - 1)).toBeLessThan(0.01);
  });

  it('rejects a tooth whose flanks cross inside the tip circle', () => {
    const r = makeExternalGear({ teeth: 4, moduleSize: 1, thickness: 5, shift: 0.5 });
    expect(isErr(r)).toBe(true);
    if (isErr(r)) expect(r.error.code).toBe('GEAR_TOOTH_POINTED');
  });

  it.each([42, 60, 100])('no vertex of a %i-tooth gear is inside the root circle', (teeth) => {
    const gear = unwrap(makeExternalGear({ teeth, moduleSize: 1, thickness: 5 }));
    using solid = gear.solid;
    const radii = getVertices(solid).map((v) => {
      const [x, y] = vertexPosition(v);
      return Math.hypot(x, y);
    });
    expect(Math.min(...radii)).toBeCloseTo(gear.rootDiameter / 2, 6);
  });

  it('rejects samples that is zero, negative, or non-integer', () => {
    expect(isErr(makeExternalGear({ teeth: 24, moduleSize: 2, thickness: 8, samples: 0 }))).toBe(
      true
    );
    expect(isErr(makeExternalGear({ teeth: 24, moduleSize: 2, thickness: 8, samples: -3 }))).toBe(
      true
    );
    expect(isErr(makeExternalGear({ teeth: 24, moduleSize: 2, thickness: 8, samples: 4.5 }))).toBe(
      true
    );
  });

  it('samples override produces a valid solid; volume converges as samples grow', () => {
    // Coarse and fine samples should both build valid solids; the fine-sample
    // gear approximates the true involute more closely, so its volume sits
    // between coarse (under-sampled) and analytic (effectively unreachable).
    const coarse = unwrap(makeExternalGear({ teeth: 24, moduleSize: 2, thickness: 8, samples: 4 }));
    const fine = unwrap(makeExternalGear({ teeth: 24, moduleSize: 2, thickness: 8, samples: 32 }));
    expect(isSolid(coarse.solid)).toBe(true);
    expect(isSolid(fine.solid)).toBe(true);
    const vCoarse = unwrap(measureVolume(coarse.solid));
    const vFine = unwrap(measureVolume(fine.solid));
    // Within 5% — flank approximation noise; mostly to assert sane geometry both sides.
    expect(Math.abs(vCoarse - vFine) / vFine).toBeLessThan(0.05);
  });
});

describe('makeInternalGear (ring)', () => {
  it('builds a valid annular solid for a 39-tooth ring', () => {
    const r = makeInternalGear({ teeth: 39, moduleSize: 2, thickness: 8 });
    expect(isOk(r)).toBe(true);
    const { solid, pitchDiameter } = unwrap(r);
    expect(isSolid(solid)).toBe(true);
    expect(pitchDiameter).toBeCloseTo(78); // 39·2
  });

  // The base circle is outside the tip circle up to 33 teeth, and inside it from 34.
  it.each([12, 20, 24, 30, 33, 34, 40, 60, 100, 120, 200])(
    'a %i-tooth ring passes isValid',
    (teeth) => {
      using solid = unwrap(makeInternalGear({ teeth, moduleSize: 1, thickness: 5 })).solid;
      expect(isValid(solid)).toBe(true);
    }
  );

  it.each([20, 30, 60, 120])(
    'the tooth space of a %i-tooth ring is between its tip and root circles',
    (teeth) => {
      const wall = 2;
      const ring = unwrap(
        makeInternalGear({ teeth, moduleSize: 1, thickness: 5, ringWallThickness: wall })
      );
      using solid = ring.solid;
      const rOuter = ring.pitchDiameter / 2 + wall;
      const radii = getVertices(solid)
        .map((v) => {
          const [x, y] = vertexPosition(v);
          return Math.hypot(x, y);
        })
        .filter((r) => r < rOuter - 1e-6);
      expect(Math.min(...radii)).toBeCloseTo(ring.tipDiameter / 2, 6);
      expect(Math.max(...radii)).toBeCloseTo(ring.rootDiameter / 2, 6);

      // The hole is the outline of the mating gear: its area is the pitch disc to 1%.
      const holeVolume = Math.PI * rOuter * rOuter * 5 - unwrap(measureVolume(solid));
      const pitchDisc = Math.PI * (ring.pitchDiameter / 2) ** 2 * 5;
      expect(Math.abs(holeVolume / pitchDisc - 1)).toBeLessThan(0.01);
    }
  );

  it('rejects a tooth space whose flanks cross inside the root circle', () => {
    const r = makeInternalGear({ teeth: 5, moduleSize: 1, thickness: 5 });
    expect(isErr(r)).toBe(true);
    if (isErr(r)) expect(r.error.code).toBe('GEAR_TOOTH_POINTED');
  });

  it('outer diameter = pitch diameter + 2·ringWallThickness', () => {
    const r = unwrap(
      makeInternalGear({ teeth: 30, moduleSize: 2, thickness: 8, ringWallThickness: 5 })
    );
    // Material lies between innerToothed (≈ pitch − m) and pitch + 5; volume sanity:
    const vol = unwrap(measureVolume(r.solid));
    const rOuter = 30 + 5;
    const rInnerApprox = 30 - 2; // pitch - m (rough)
    const upper = Math.PI * (rOuter * rOuter - rInnerApprox * rInnerApprox) * 8;
    const lower = Math.PI * (rOuter * rOuter - (rOuter - 1) * (rOuter - 1)) * 8;
    expect(vol).toBeGreaterThan(lower);
    expect(vol).toBeLessThan(upper);
  });

  it('rejects non-positive ring wall thickness', () => {
    expect(
      isErr(makeInternalGear({ teeth: 30, moduleSize: 2, thickness: 8, ringWallThickness: 0 }))
    ).toBe(true);
  });

  it('does not emit UNDERCUT_RISK (rack-cut formula does not apply to ring gears)', () => {
    // Low-z ring with no shift — the external-gear rack-cut undercut formula
    // would mistakenly flag this; internal-gear undercut geometry is different
    // and we don't have a ring-specific check yet, so diagnostics stay empty.
    const r = unwrap(makeInternalGear({ teeth: 16, moduleSize: 2, thickness: 8 }));
    expect(r.diagnostics).toEqual([]);
  });
});

describe('makePlanetaryGear', () => {
  it('builds with all defaults given only thickness', () => {
    const r = makePlanetaryGear({ thickness: 10 });
    expect(isOk(r)).toBe(true);
    const a = unwrap(r);
    expect(isSolid(a.sun)).toBe(true);
    expect(isSolid(a.ring)).toBe(true);
    expect(a.planets).toHaveLength(3);
    for (const p of a.planets) expect(isSolid(p)).toBe(true);
    expect(a.ringTeeth).toBe(15 + 2 * 12);
  });

  it('center distance = (zs + zp)·m / 2 with zero shifts', () => {
    const a = unwrap(
      makePlanetaryGear({ thickness: 10, sunTeeth: 20, planetTeeth: 16, numPlanets: 4 })
    );
    expect(a.centerDistance).toBeCloseTo(((20 + 16) * 3) / 2, 6);
  });

  // The ring phase follows the planet parity and the planet phase follows the sun mesh, so
  // each parity pair of (zr, zp) is a separate case: odd/even, even/even, even/odd, odd/odd.
  it.each([
    { sunTeeth: 15, planetTeeth: 12, numPlanets: 3 },
    { sunTeeth: 20, planetTeeth: 16, numPlanets: 4 },
    { sunTeeth: 12, planetTeeth: 9, numPlanets: 3 },
    { sunTeeth: 15, planetTeeth: 15, numPlanets: 3 },
  ])(
    'no planet cuts into the ring or the sun (zs=$sunTeeth, zp=$planetTeeth)',
    (cfg) => {
      const a = unwrap(makePlanetaryGear({ thickness: 2, ...cfg }));
      using sun = a.sun;
      using ring = a.ring;
      expect(isValid(ring)).toBe(true);
      for (const p of a.planets) {
        using planet = p;
        const planetVolume = unwrap(measureVolume(planet));
        for (const other of [ring, sun]) {
          using overlap = unwrap(intersect(planet, other));
          // A 9-tooth planet has tip interference of 0.05% of its volume in a 30-tooth ring.
          expect(unwrap(measureVolume(overlap)) / planetVolume).toBeLessThan(1e-3);
        }
      }
    },
    // brepkit runs the zs=20 case past 60 s on CI runners.
    180000
  );

  it('ring solid is intact after applyRingPhase rotation (even zp)', () => {
    // zp = 16 (even) → applyRingPhase rotates by π/zr and deletes
    // the original handle. Cover the rotate-and-delete branch with a real
    // assertion on the returned solid.
    const a = unwrap(
      makePlanetaryGear({ thickness: 10, sunTeeth: 20, planetTeeth: 16, numPlanets: 4 })
    );
    expect(a.ringTeeth).toBe(52);
    expect(isSolid(a.ring)).toBe(true);
    expect(unwrap(measureVolume(a.ring))).toBeGreaterThan(0);
  });

  it('rejects assembly violation (zs+zp not divisible by N appropriately)', () => {
    // (2·16 + 2·12)=56; 56 mod 3 = 2 → fail
    expect(
      isErr(makePlanetaryGear({ thickness: 10, sunTeeth: 16, planetTeeth: 12, numPlanets: 3 }))
    ).toBe(true);
  });

  it('rejects planet collision', () => {
    // 5 planets, sun=8, planet=12 → planets collide
    expect(
      isErr(makePlanetaryGear({ thickness: 10, sunTeeth: 8, planetTeeth: 12, numPlanets: 5 }))
    ).toBe(true);
  });

  it('contact ratios are within industry-acceptable range', () => {
    const a = unwrap(makePlanetaryGear({ thickness: 10 }));
    expect(a.contactRatio.sunPlanet).toBeGreaterThan(1.0);
    expect(a.contactRatio.planetRing).toBeGreaterThan(1.0);
  });

  it('Lewis stress only present when appliedTorque is supplied', () => {
    const noTorque = unwrap(makePlanetaryGear({ thickness: 10 }));
    expect(noTorque.lewisStress).toBeUndefined();
    const withTorque = unwrap(makePlanetaryGear({ thickness: 10, appliedTorque: 5 }));
    expect(withTorque.lewisStress).toBeDefined();
    if (!withTorque.lewisStress) throw new Error('expected lewisStress');
    expect(withTorque.lewisStress.sun).toBeGreaterThan(0);
  });

  it('Lewis stress force balance: tangential force is shared at each mesh', () => {
    // W_t = 2·T_sun / (z_sun·m). Stress σ = W_t / (F·m·Y(z)). For two gears at the
    // same mesh, σ_a / σ_b = Y(z_b) / Y(z_a). So sun:planet stress ratio depends
    // only on Y, not on the tooth-count ratio. The fillet K_f compounds the
    // same direction (more teeth → lower K_f), so the ordering still holds
    // after stress concentration is applied.
    const a = unwrap(makePlanetaryGear({ thickness: 10, appliedTorque: 10 }));
    if (!a.lewisStress) throw new Error('expected lewisStress');
    // 15-tooth sun, 12-tooth planet, Y is monotonically increasing in z, so sun has
    // higher Y → lower stress than planet.
    expect(a.lewisStress.sun).toBeLessThan(a.lewisStress.planet);
    // Ring (39 teeth) has the highest Y → lowest stress at the planet-ring mesh.
    expect(a.lewisStress.ring).toBeLessThan(a.lewisStress.planet);
  });

  it('stressConcentrationFactor is exposed; ring uses internal-gear correction', () => {
    const a = unwrap(makePlanetaryGear({ thickness: 10, appliedTorque: 10 }));
    if (!a.lewisStress || !a.stressConcentrationFactor) {
      throw new Error('expected lewisStress and stressConcentrationFactor');
    }
    // Sun (z=15) has fewer teeth than ring (z=39), and ring also gets the
    // Niemann 0.85× concave-fillet reduction — both effects make sun > ring.
    expect(a.stressConcentrationFactor.sun).toBeGreaterThan(a.stressConcentrationFactor.ring);
    // For the default 20° pressure angle, K_f at z=15 is ~1.83.
    expect(a.stressConcentrationFactor.sun).toBeGreaterThan(1.5);
    expect(a.stressConcentrationFactor.sun).toBeLessThan(2.5);
    // Ring K_f should be 0.85× the equivalent external value at z=39.
    const externalAtZr = (1.4 + 6.5 / 39) * 1; // α=20° so the (20/20)^0.15 factor is 1
    expect(a.stressConcentrationFactor.ring).toBeCloseTo(externalAtZr * 0.85, 4);
  });

  it('stressConcentrationFactor absent when appliedTorque omitted', () => {
    const noTorque = unwrap(makePlanetaryGear({ thickness: 10 }));
    expect(noTorque.stressConcentrationFactor).toBeUndefined();
  });

  it('emits undercut diagnostic for low-tooth-count sun without compensating shift', () => {
    // Need a config that passes assembly + collision but undercuts the sun
    // sun=10, planet=14, N=4 → 2·10 + 2·14 = 48; 48 mod 4 = 0 ✓
    // (10+14)·sin(π/4) = 24·0.707 = 16.97; planet tip = 14+2 = 16 → ok
    const r = makePlanetaryGear({
      thickness: 10,
      sunTeeth: 10,
      planetTeeth: 14,
      numPlanets: 4,
    });
    expect(isOk(r)).toBe(true);
    if (isOk(r)) {
      const sunDiag = r.value.diagnostics.find((d) => d.code === 'UNDERCUT_RISK_SUN');
      expect(sunDiag).toBeDefined();
    }
  });

  it('positive sun shift suppresses undercut warning for the sun', () => {
    const r = unwrap(
      makePlanetaryGear({
        thickness: 10,
        sunTeeth: 10,
        planetTeeth: 14,
        numPlanets: 4,
        sunShift: 0.5,
      })
    );
    expect(r.diagnostics.find((d) => d.code === 'UNDERCUT_RISK_SUN')).toBeUndefined();
  });

  it('LEWIS_Y_SHIFT_UNCORRECTED only fires once cumulative shift > 0.05', () => {
    // Tiny shifts under the 0.05 cumulative threshold should not emit the
    // Lewis-Y caveat — at this magnitude the Y(z)-approximation error is well
    // below engineering noise.
    const small = unwrap(
      makePlanetaryGear({ thickness: 10, appliedTorque: 5, sunShift: 0.02, planetShift: 0.01 })
    );
    expect(small.diagnostics.find((d) => d.code === 'LEWIS_Y_SHIFT_UNCORRECTED')).toBeUndefined();

    // Cumulative |shift| above the threshold should still fire.
    const big = unwrap(
      makePlanetaryGear({ thickness: 10, appliedTorque: 5, sunShift: 0.2, planetShift: 0.1 })
    );
    expect(big.diagnostics.find((d) => d.code === 'LEWIS_Y_SHIFT_UNCORRECTED')).toBeDefined();
  });

  it('planet bores reduce planet volume', () => {
    const noBore = unwrap(makePlanetaryGear({ thickness: 10 }));
    const withBore = unwrap(makePlanetaryGear({ thickness: 10, planetBore: 4 }));
    const noPlanet = noBore.planets[0];
    const withPlanet = withBore.planets[0];
    if (!noPlanet || !withPlanet) throw new Error('expected planets');
    const vNo = unwrap(measureVolume(noPlanet));
    const vWith = unwrap(measureVolume(withPlanet));
    expect(vNo).toBeGreaterThan(vWith);
  });
});
