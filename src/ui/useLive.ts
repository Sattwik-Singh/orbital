import { useEffect, useRef, useState } from 'react';

/**
 * Sample a value from the live simulation at a low rate (default 10 Hz).
 * This is how readouts stay current without the physics ever driving React.
 */
export function useLive<T>(read: () => T, hz = 10, deps: unknown[] = []): T {
  const fn = useRef(read);
  fn.current = read;
  const [value, setValue] = useState<T>(() => read());
  useEffect(() => {
    setValue(fn.current());
    const id = setInterval(() => setValue(fn.current()), 1000 / hz);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hz, ...deps]);
  return value;
}
