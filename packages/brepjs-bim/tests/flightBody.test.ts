import { authoring } from '../src/model/authoring.js';
import { box, clone, unwrap } from 'brepjs';
import { expect, it } from 'vitest';
import { BimDocument } from '../src/model/bimDocument.js';
import { toIfc } from '../src/serialize/toIfc.js';
import { bodyRecordContract } from './helpers/bodyRecordContract.js';
import { addDeliveryStorey } from './helpers/deliveryStorey.js';
import { currentKernel } from '../../../tests/setup.js';
import { nativeShapeCount } from './helpers/nativeArena.js';
import { setBodyTestHooksForTesting } from '../src/bodyTestHooks.js';
const meta = { applicationName: 'Flight test', applicationVersion: '1' };
const frame = { origin: [0, 0, 0], axisX: [1, 0, 0], axisZ: [0, 0, 1] } as const;
for (const category of ['STAIR', 'RAMP'] as const) {
  bodyRecordContract(category);
  function addTwo(model: BimDocument, stableKey?: string) {
    const flight = {
      width: 100,
      numberOfRisers: 2,
      riserHeight: 10,
      treadLength: 20,
      length: 100,
      slope: 0.1,
      thickness: 10,
      materialName: 'Test',
      origin: [100, 0, 0] as [number, number, number],
      axisX: [1, 0, 0] as [number, number, number],
      axisZ: [0, 0, 1] as [number, number, number],
    };
    const spec = {
      materialName: 'Test',
      flights: [flight, { ...flight, origin: [140, 0, 20] as [number, number, number] }],
    };
    return category === 'STAIR'
      ? authoring(model).addStair(spec, { stableKey })
      : authoring(model).addRamp(spec, { stableKey });
  }
  it('scopes flight identities to the durable ' + category + ' occurrence', async () => {
    const exported = async (projectId: string, extra: boolean) => {
      using doc = new BimDocument();
      unwrap(doc.init({ name: 'Flights', projectId }));
      if (extra) unwrap(authoring(doc).addStorey({ name: 'L', elevation: 0 }));
      addDeliveryStorey(doc, unwrap(addTwo(doc, 'circulation')));
      const step = new TextDecoder().decode(unwrap(await toIfc(doc, meta)));
      return [...step.matchAll(new RegExp('IFC' + category + "FLIGHT\\('([^']+)'", 'g'))]
        .map((m) => m[1])
        .sort();
    };
    const a = await exported('A', false);
    expect(a).toHaveLength(2);
    expect(await exported('A', true)).toEqual(a);
    expect(await exported('B', false)).not.toEqual(a);
  });
  it('styles every retained ' + category + ' flight Body item exactly once', async () => {
    using model = new BimDocument();
    unwrap(model.init({ name: 'Styled flights' }));
    const ref = unwrap(addTwo(model));
    addDeliveryStorey(model, ref);
    unwrap(model.setSurfaceStyle(ref, { name: 'Green', r: 0, g: 1, b: 0 }));
    const step = new TextDecoder().decode(unwrap(await toIfc(model, meta)));
    const items = [...step.matchAll(/#(\d+)=IFCTRIANGULATEDFACESET\(/g)].map((m) => m[1]).sort();
    const styled = [...step.matchAll(/=IFCSTYLEDITEM\(#(\d+),/g)].map((m) => m[1]).sort();
    expect(items).toHaveLength(2);
    expect(styled).toEqual(items);
  });
  it.each(['direct', 'coincident', 'changed count'])(
    'explicitly rejects %s ' + category + ' export without bound flight descriptions',
    async (mode) => {
      using model = new BimDocument();
      unwrap(model.init({ name: 'Flights' }));
      if (mode === 'direct')
        addDeliveryStorey(
          model,
          unwrap(
            model.addAuthoredBody({
              category,
              placement: { kind: 'LOCAL_FRAME', frame },
              solids: [box(1, 1, 1)],
            })
          )
        );
      else {
        const id = unwrap(addTwo(model));
        addDeliveryStorey(model, id);
        const before = model.getElement(id);
        if (before?.representation !== 'BODY') throw new Error('Missing flights');
        expect(before.geometry.solids).toHaveLength(2);
        const generated = new TextDecoder().decode(unwrap(await toIfc(model, meta)));
        expect(generated.match(new RegExp('IFC' + category + 'FLIGHT\\(', 'g'))).toHaveLength(2);
        const solids = before.geometry.solids.map((item) => unwrap(clone(item)));
        if (mode === 'changed count') solids.push(box(1, 1, 1));
        const [first, ...rest] = solids;
        if (!first) throw new Error('Missing replacement');
        unwrap(
          model.replaceBody({
            localId: id,
            body: { kind: 'AUTHORITATIVE', solids: [first, ...rest] },
          })
        );
      }
      expect(await toIfc(model, meta)).toMatchObject({
        ok: false,
        error: { code: 'FLIGHT_ASSOCIATION_REQUIRED' },
      });
    }
  );
  it('rolls back a later ' + category + ' flight failure', () => {
    using model = new BimDocument();
    const baseline = currentKernel === 'occt-wasm' ? nativeShapeCount() : null;
    let transforms = 0;
    setBodyTestHooksForTesting({
      before({ step }) {
        if (step === 'transform' && ++transforms === 2) throw new Error('later flight failed');
      },
    });
    try {
      expect(addTwo(model).ok).toBe(false);
    } finally {
      setBodyTestHooksForTesting(null);
    }
    expect(model.getAllElements()).toHaveLength(0);
    if (baseline !== null) expect(nativeShapeCount()).toBe(baseline);
  });
}
