import { useEffect, useState } from 'react';
import { hasStarted } from './time';

/** setTimeout cannot wait longer than this; longer waits re-arm. */
const MAX_TIMEOUT = 2_147_483_647;

/** True once the event has started, flipping on time even if the page stays open. */
export function useHasStarted(startsAt: string): boolean {
  const [started, setStarted] = useState(() => hasStarted(startsAt));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (hasStarted(startsAt)) {
        setStarted(true);
        return;
      }
      setStarted(false);
      timer = setTimeout(check, Math.min(Date.parse(startsAt) - Date.now(), MAX_TIMEOUT));
    };
    check();
    return () => clearTimeout(timer);
  }, [startsAt]);

  return started;
}
