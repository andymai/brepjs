import { useEffect, useMemo, useRef } from 'react';

// R3F reports the pointer over each object that it crosses, so a face and its edge can hold the
// cursor of the page at the same time.
const holders = new Set<object>();

/** Shows the hand cursor while the pointer is over a pickable object. `onEnd` runs when it leaves. */
export function useHoverCursor(pickable: boolean, onEnd: () => void) {
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  const hover = useMemo(() => {
    const holder = {};
    return {
      start: () => {
        holders.add(holder);
        document.body.style.cursor = 'pointer';
      },
      end: () => {
        if (!holders.delete(holder)) return;
        if (holders.size === 0) document.body.style.cursor = '';
        onEndRef.current();
      },
    };
  }, []);

  // R3F doesn't synthesize pointerOut for an object that is unmounted or loses its handlers
  // mid-hover (e.g. a new model replaces this one).
  useEffect(() => {
    if (!pickable) return;
    return hover.end;
  }, [pickable, hover]);

  return hover;
}
