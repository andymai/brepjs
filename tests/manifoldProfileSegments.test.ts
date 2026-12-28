/**
 * Segment counts of the sampled circles on the manifold kernel.
 */
import { describe, it, expect } from 'vitest';
import { makeProfileBuilders } from '@/kernel/manifold/profileOps.js';
import { asManifoldShape } from '@/kernel/manifold/meshHandle.js';

const buildersWith = (segments: number) =>
  makeProfileBuilders({ getCircularSegments: () => segments });

function circleSegments(builders: ReturnType<typeof makeProfileBuilders>): number {
  const node = asManifoldShape(builders.makeCircleEdge([0, 0, 0], [0, 0, 1], 5))?.node as
    { params?: { pts?: unknown[] } } | undefined;
  return (node?.params?.pts?.length ?? 0) - 1;
}

describe('manifold profile segments', () => {
  it('follows the setting of its own module', () => {
    const fine = buildersWith(96);
    const coarse = buildersWith(48);
    expect(circleSegments(fine)).toBe(96);
    expect(circleSegments(coarse)).toBe(48);
  });

  it('keeps 24 segments for a full circle at a coarser setting', () => {
    expect(circleSegments(buildersWith(12))).toBe(24);
  });
});
