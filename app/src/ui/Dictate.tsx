import { useEffect, useRef, useState } from 'react';

/** The part of the browser's speech recognition that is used here. Not every browser has it. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
}
type Maker = new () => Recognition;
const maker = (): Maker | undefined => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/**
 * Speak instead of typing. What was heard goes into the box, to be read over
 * before it is sent. Shown only where the browser can listen; everywhere
 * else the microphone on the device's own keyboard does the same.
 */
export function Dictate({ onHeard }: { onHeard: (words: string) => void }) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string>();
  const current = useRef<Recognition>(undefined);
  useEffect(() => () => current.current?.stop(), []);
  const Listener = maker();
  if (!Listener) return null;

  const toggle = () => {
    if (listening) {
      current.current?.stop();
      return;
    }
    setProblem(undefined);
    const ear = new Listener();
    ear.lang = navigator.language;
    ear.interimResults = false;
    ear.onresult = (event) => {
      const words = Array.from(event.results, (r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (words) onHeard(words);
    };
    ear.onend = () => setListening(false);
    ear.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed')
        setProblem('The browser would not let Waymark listen. You can allow it in its settings.');
    };
    current.current = ear;
    ear.start();
    setListening(true);
  };

  return (
    <>
      <button type="button" className="button" aria-pressed={listening} onClick={toggle}>
        {listening ? 'Listening… tap to stop' : 'Speak'}
      </button>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
