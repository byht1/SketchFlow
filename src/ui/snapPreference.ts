import { useCallback, useState } from 'react';
import { browserStorage, readPreference, writePreference } from '../storage/index.ts';

/** localStorage key of "Snap to alignment guides" (separate from the diagram autosave). */
export const SNAP_KEY = 'sketchflow:snap';

/** The stored choice; on unless it was turned off (corrupted values count as on). */
export const parseSnap = (value: string | null | undefined): boolean => value !== 'off';

export const formatSnap = (on: boolean): string => (on ? 'on' : 'off');

/** The "Snap to alignment guides" preference and a toggle that stores it. */
export function useSnapPreference(): [boolean, () => void] {
  const [storage] = useState(browserStorage);
  const [on, setOn] = useState(() => parseSnap(readPreference(storage, SNAP_KEY)));
  const toggle = useCallback(() => {
    setOn((was) => {
      writePreference(storage, SNAP_KEY, formatSnap(!was));
      return !was;
    });
  }, [storage]);
  return [on, toggle];
}
