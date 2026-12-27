import { useEffect, useMemo, useRef } from 'react';

// R3F reports the pointer over each object that it crosses, so a face and its edge can hold the
// cursor of the page at the same time. It also reports each segment of an edge object on its own,
// and the next segment can start before the last one ends, so each holder has a count.
const holders = new Map<object, number>();

/** Shows the hand cursor while the pointer is over a pickable object. `onEnd` runs when it leaves. */
export function useHoverCursor(pickable: boolean, onEnd: () => void) {
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  const hover = useMemo(() => {
    const holder = {};
    const release = () => {
      holders.delete(holder);
      if (holders.size === 0) document.body.style.cursor = '';
      onEndRef.current();
    };
    return {
      start: () => {
        holders.set(holder, (holders.get(holder) ?? 0) + 1);
        document.body.style.cursor = 'pointer';
      },
      end: () => {
        const left = (holders.get(holder) ?? 1) - 1;
        if (left > 0) holders.set(holder, left);
        else release();
      },
      cancel: () => {
        if (holders.has(holder)) release();
      },
    };
  }, []);

  // R3F doesn't synthesize pointerOut for an object that is unmounted or loses its handlers
  // mid-hover (e.g. a new model replaces this one).
  useEffect(() => {
    if (!pickable) return;
    return hover.cancel;
  }, [pickable, hover]);

  return hover;
}
