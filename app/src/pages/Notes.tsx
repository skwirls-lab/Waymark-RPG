import { useEffect, useRef, useState } from 'react';

const WAIT_MS = 800;

/**
 * A character's notes. What is typed shows at once and is saved after a
 * short pause, on leaving the box, and on leaving the screen, so a long note
 * is a handful of saves and not one for every letter.
 */
export function Notes({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const [draft, setDraft] = useState<string>();
  const waiting = useRef<{ text: string; timer: ReturnType<typeof setTimeout> }>(undefined);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });
  const flush = () => {
    if (!waiting.current) return;
    clearTimeout(waiting.current.timer);
    save.current(waiting.current.text);
    waiting.current = undefined;
  };
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  return (
    <textarea
      id="notes"
      rows={4}
      value={draft ?? notes}
      maxLength={4000}
      placeholder="Promises, debts, clues, things to remember"
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        if (waiting.current) clearTimeout(waiting.current.timer);
        waiting.current = { text, timer: setTimeout(flush, WAIT_MS) };
      }}
      onBlur={() => {
        flush();
        // From here the saved copy is shown, so a change made elsewhere appears.
        setDraft(undefined);
      }}
    />
  );
}
