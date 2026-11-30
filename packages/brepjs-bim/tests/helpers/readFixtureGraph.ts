import { readLengthScale } from '../../src/import/placement.js';
import { readSourceGraph } from '../../src/import/sourceGraph.js';
import type { SpfReader } from '../../src/import/spfReader.js';

export function readFixtureGraph(reader: SpfReader) {
  return readSourceGraph(reader, [], readLengthScale(reader));
}
