import { useEffect } from 'react';

/** Names the page, for browser tabs, history, and people who hear the screen read out. */
export function useTitle(title: string | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} · Waymark` : 'Waymark';
  }, [title]);
}
