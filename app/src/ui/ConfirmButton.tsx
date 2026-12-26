import { useEffect, useState } from 'react';

/**
 * A button for something that cannot be undone. The first tap asks, the
 * second does it. Left alone, or on leaving it, it goes back to how it was.
 */
export function ConfirmButton({
  children,
  confirm,
  label,
  className,
  onConfirm,
}: {
  children: string;
  /** What the button says once it is asking, such as "Yes, remove". */
  confirm: string;
  /** A fuller name for screen readers, saying what it acts on. */
  label?: string;
  className: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 5000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <button
      type="button"
      className={asking ? `${className} asking` : className}
      aria-label={asking ? undefined : label}
      onBlur={() => setAsking(false)}
      onClick={() => {
        if (asking) onConfirm();
        setAsking(!asking);
      }}
    >
      {asking ? confirm : children}
    </button>
  );
}
