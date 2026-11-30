import { box, unwrap } from 'brepjs';
import { expect, it } from 'vitest';
import { authoring } from '../src/model/authoring.js';
import { BimDocument } from '../src/model/bimDocument.js';
import { toIfc } from '../src/serialize/toIfc.js';
import { bodyRecordContract } from './helpers/bodyRecordContract.js';

bodyRecordContract('MEMBER');

it('exports a directly authored Member in IFC4', async () => {
  using model = new BimDocument();
  unwrap(model.init({ name: 'Standalone Member' }));
  const id = unwrap(
    model.addAuthoredBody({
      category: 'MEMBER',
      placement: {
        kind: 'LOCAL_FRAME',
        frame: { origin: [0, 0, 0], axisX: [1, 0, 0], axisZ: [0, 0, 1] },
      },
      solids: [box(1, 2, 3)],
    })
  );
  unwrap(model.placeIn(id, unwrap(authoring(model).addStorey({ name: 'Level', elevation: 0 }))));
  const bytes = unwrap(await toIfc(model, { applicationName: 'test', applicationVersion: '1' }));
  expect(new TextDecoder().decode(bytes)).toMatch(/=IFCMEMBER\(/);
});
