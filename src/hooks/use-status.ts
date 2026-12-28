import { useCallback, useEffect, useRef, useState } from "react";

export interface StatusController {
  message: string;
  /** Show a message for a while; the next one replaces it. */
  notify: (message: string, durationMs?: number) => void;
}

export function useStatus(): StatusController {
  const [message, setMessage] = useState("");
  const timer = useRef<number | undefined>(undefined);

  const notify = useCallback((next: string, durationMs = 5_000) => {
    window.clearTimeout(timer.current);
    setMessage(next);
    timer.current = window.setTimeout(() => setMessage(""), durationMs);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { message, notify };
}
