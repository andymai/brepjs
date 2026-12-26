import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EdgeRenderer from '@/EdgeRenderer.js';
import { Renderer } from '@/Renderer.js';
import type { MeshData } from '@/types.js';

vi.mock('@react-three/fiber', () => ({ useThree: () => 1000 }));

const plain: MeshData = {
  position: new Float32Array(9),
  normal: new Float32Array(9),
  index: new Uint32Array([0, 1, 2]),
  edges: new Float32Array(6),
};
const faceGroups = [{ start: 0, count: 3, faceId: 1 }];
const faceInfos = [
  { faceId: 1, surfaceType: 'PLANE', area: 1, normal: [0, 0, 1] as [number, number, number] },
];
const edgeGroups = [{ start: 0, count: 2, edgeId: 1 }];
const edgeInfos = [{ edgeId: 1, curveType: 'LINE', length: 1 }];
const onHover = vi.fn();

let container: HTMLDivElement;
let root: Root;

function render(element: ReactElement): void {
  act(() => {
    root.render(element);
  });
}

function hoverModel(): void {
  act(() => {
    container.firstElementChild?.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
  });
}

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  // react-dom reports the three.js elements as unknown tags.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  document.body.style.cursor = '';
  vi.restoreAllMocks();
});

describe('hover cursor', () => {
  it('resets when the faces under the pointer stop being pickable', () => {
    render(<Renderer data={{ ...plain, faceGroups, faceInfos }} onFaceHover={onHover} />);
    hoverModel();
    expect(document.body.style.cursor).toBe('pointer');

    render(<Renderer data={plain} onFaceHover={onHover} />);
    expect(document.body.style.cursor).toBe('');
  });

  it('resets when the edges under the pointer stop being pickable', () => {
    const { edges } = plain;
    render(
      <EdgeRenderer
        edges={edges}
        edgeGroups={edgeGroups}
        edgeInfos={edgeInfos}
        onEdgeHover={onHover}
      />
    );
    hoverModel();
    expect(document.body.style.cursor).toBe('pointer');

    render(<EdgeRenderer edges={edges} onEdgeHover={onHover} />);
    expect(document.body.style.cursor).toBe('');
  });
});
