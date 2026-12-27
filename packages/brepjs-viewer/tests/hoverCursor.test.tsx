import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EdgeRenderer from '@/EdgeRenderer.js';
import { Renderer } from '@/Renderer.js';
import type { MeshData } from '@/types.js';

vi.mock('@react-three/fiber', () => ({ useThree: () => 1000 }));

const plainEdges = new Float32Array(6);
const plain: MeshData = {
  position: new Float32Array(9),
  normal: new Float32Array(9),
  index: new Uint32Array([0, 1, 2]),
  edges: plainEdges,
};
const faceGroups = [{ start: 0, count: 3, faceId: 1 }];
const faceInfos = [
  { faceId: 1, surfaceType: 'PLANE', area: 1, normal: [0, 0, 1] as [number, number, number] },
];
const edgeGroups = [{ start: 0, count: 2, edgeId: 1 }];
const edgeInfos = [{ edgeId: 1, curveType: 'LINE', length: 1 }];
const pickableFaces: MeshData = { ...plain, faceGroups, faceInfos };
const pickableEdges = { edges: plainEdges, edgeGroups, edgeInfos };
const onHover = vi.fn();

let container: HTMLDivElement;
let root: Root;

function render(element: ReactElement): void {
  act(() => {
    root.render(element);
  });
}

function sendPointer(type: 'pointerover' | 'pointerout', tag: string): void {
  act(() => {
    container.querySelector(tag)?.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  });
}

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
  onHover.mockClear();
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
    render(<Renderer data={pickableFaces} onFaceHover={onHover} />);
    sendPointer('pointerover', 'mesh');
    expect(document.body.style.cursor).toBe('pointer');

    render(<Renderer data={plain} onFaceHover={onHover} />);
    expect(document.body.style.cursor).toBe('');
    expect(onHover.mock.calls).toEqual([[null]]);
  });

  it('resets when the edges under the pointer stop being pickable', () => {
    render(<EdgeRenderer {...pickableEdges} onEdgeHover={onHover} />);
    sendPointer('pointerover', 'linesegments');
    expect(document.body.style.cursor).toBe('pointer');

    render(<EdgeRenderer edges={plainEdges} onEdgeHover={onHover} />);
    expect(document.body.style.cursor).toBe('');
    expect(onHover.mock.calls).toEqual([[null]]);
  });

  it('stays on the hovered faces when another model stops being pickable', () => {
    const models = (secondIsPickable: boolean) => (
      <>
        <Renderer data={pickableFaces} onFaceHover={onHover} />
        <Renderer data={secondIsPickable ? pickableFaces : plain} onFaceHover={onHover} />
        <EdgeRenderer
          {...(secondIsPickable ? pickableEdges : { edges: plainEdges })}
          onEdgeHover={onHover}
        />
      </>
    );
    render(models(true));
    sendPointer('pointerover', 'mesh');

    render(models(false));
    expect(document.body.style.cursor).toBe('pointer');
    expect(onHover).not.toHaveBeenCalled();

    sendPointer('pointerout', 'mesh');
    expect(document.body.style.cursor).toBe('');
  });

  it('stays when the next segment of an edge starts before the last one ends', () => {
    render(<EdgeRenderer {...pickableEdges} onEdgeHover={onHover} />);
    sendPointer('pointerover', 'linesegments');
    sendPointer('pointerover', 'linesegments');
    sendPointer('pointerout', 'linesegments');
    expect(document.body.style.cursor).toBe('pointer');
    expect(onHover).not.toHaveBeenCalled();

    sendPointer('pointerout', 'linesegments');
    expect(document.body.style.cursor).toBe('');
    expect(onHover.mock.calls).toEqual([[null]]);
  });

  it('ends the hover when the pointer leaves faces that were not pickable for a moment', () => {
    render(<Renderer data={pickableFaces} onFaceHover={onHover} />);
    sendPointer('pointerover', 'mesh');
    render(<Renderer data={plain} onFaceHover={onHover} />);
    render(<Renderer data={pickableFaces} onFaceHover={onHover} />);
    onHover.mockClear();

    sendPointer('pointerout', 'mesh');
    expect(onHover.mock.calls).toEqual([[null]]);
  });

  it('stays on a face when the pointer leaves its edge', () => {
    render(
      <>
        <Renderer data={pickableFaces} onFaceHover={onHover} />
        <EdgeRenderer {...pickableEdges} onEdgeHover={onHover} />
      </>
    );
    sendPointer('pointerover', 'mesh');
    sendPointer('pointerover', 'linesegments');
    sendPointer('pointerout', 'linesegments');
    expect(document.body.style.cursor).toBe('pointer');
  });
});
