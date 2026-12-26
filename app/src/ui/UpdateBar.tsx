import { useEffect, useState } from 'react';

/** The event `main.tsx` sends when a new version of the app is ready to use. */
export const UPDATE_READY = 'waymark:update-ready';

let apply: (() => void) | undefined;
/** Remembers how to switch to the new version, and tells the screen it is there. */
export function offerUpdate(how: () => void): void {
  apply = how;
  window.dispatchEvent(new Event(UPDATE_READY));
}

/**
 * A new version waits until the person says so. Switching to it reloads the
 * page, which in the middle of a game would throw away what they were typing.
 */
export function UpdateBar() {
  const [ready, setReady] = useState(apply !== undefined);
  useEffect(() => {
    const show = () => setReady(true);
    window.addEventListener(UPDATE_READY, show);
    return () => window.removeEventListener(UPDATE_READY, show);
  }, []);
  if (!ready) return null;
  return (
    <div className="update-bar" role="status">
      <span>A new version of Waymark is ready.</span>
      <button type="button" className="button small" onClick={() => apply?.()}>
        Update now
      </button>
      <button type="button" className="button small" onClick={() => setReady(false)}>
        Later
      </button>
    </div>
  );
}
