import { useCallback, useEffect, useState } from 'react';
import { browserStorage, readPreference, writePreference } from '../storage/index.ts';
import {
  addMyColor,
  MY_COLORS_KEY,
  parseMyColors,
  removeMyColor,
  serializeMyColors,
} from './myColors.ts';

export interface MyColorsState {
  colors: readonly string[];
  add: (color: string) => void;
  remove: (color: string) => void;
}

/** "My colors" from localStorage; changes are stored at once and follow other tabs. */
export function useMyColors(): MyColorsState {
  const [storage] = useState(browserStorage);
  const [colors, setColors] = useState(() => parseMyColors(readPreference(storage, MY_COLORS_KEY)));

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === MY_COLORS_KEY) setColors(parseMyColors(e.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const change = useCallback(
    (op: (list: readonly string[]) => readonly string[]) => {
      setColors((list) => {
        const next = op(list);
        if (next !== list) writePreference(storage, MY_COLORS_KEY, serializeMyColors(next));
        return next;
      });
    },
    [storage],
  );
  const add = useCallback((c: string) => change((l) => addMyColor(l, c)), [change]);
  const remove = useCallback((c: string) => change((l) => removeMyColor(l, c)), [change]);
  return { colors, add, remove };
}
