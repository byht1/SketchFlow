import { describe, expect, it } from 'vitest';
import { emptySelection } from '../../src/model/selection';
import {
  endSession,
  openSession,
  presetColor,
  previewPatch,
  sessionColor,
  updateDraft,
} from '../../src/ui/colorSession';
import {
  addMyColor,
  MAX_MY_COLORS,
  parseMyColors,
  removeMyColor,
  serializeMyColors,
} from '../../src/ui/myColors';
import { placeBelow, placePopover } from '../../src/ui/popoverPlacement';

const ids = { ...emptySelection, nodeIds: ['a'] };

describe('colour picker session', () => {
  it('previews nothing and commits nothing until the user changes the colour', () => {
    const s = openSession('fill', ids, '#ffffff');
    expect(sessionColor(s)).toBe('#ffffff');
    expect(previewPatch(s)).toBeNull();
    expect(endSession(s, 'commit')).toBeNull();
  });

  it('previews the draft and commits it once on close', () => {
    const s = updateDraft(openSession('fill', ids, '#ffffff'), '#d0ebff80');
    expect(sessionColor(s)).toBe('#d0ebff80');
    expect(previewPatch(s)).toEqual({ fill: '#d0ebff80' });
    expect(endSession(s, 'commit')).toBe('#d0ebff80');
  });

  it('reverts on cancel (Escape)', () => {
    const s = updateDraft(openSession('stroke', ids, '#000000'), '#e03131');
    expect(endSession(s, 'cancel')).toBeNull();
  });

  it('keeps the same object for an unchanged draft', () => {
    const s = updateDraft(openSession('text', ids, '#000000'), '#e03131');
    expect(updateDraft(s, '#e03131')).toBe(s);
    expect(previewPatch(null)).toBeNull();
  });
});

describe('presetColor', () => {
  it('sets opaque presets for lines and text', () => {
    expect(presetColor('stroke', '#e03131', '#1c7ed680')).toBe('#e03131');
    expect(presetColor('text', '#e03131', 'auto')).toBe('#e03131');
  });
  it('keeps the alpha of a semi-transparent fill', () => {
    expect(presetColor('fill', '#ffe3e3', '#d0ebff80')).toBe('#ffe3e380');
    expect(presetColor('fill', '#ffe3e3', '#d0ebff')).toBe('#ffe3e3');
    expect(presetColor('fill', '#ffe3e3', 'auto')).toBe('#ffe3e3');
    expect(presetColor('fill', '#ffe3e3', 'mixed')).toBe('#ffe3e3');
  });
});

describe('my colors', () => {
  it('adds the newest first, without duplicates', () => {
    let list = addMyColor([], '#1C7ED6');
    list = addMyColor(list, '#e0313180');
    list = addMyColor(list, '#1c7ed6');
    expect(list).toEqual(['#1c7ed6', '#e0313180']);
  });
  it('returns the same list when nothing changes', () => {
    const list = ['#1c7ed6'];
    expect(addMyColor(list, '#1c7ed6')).toBe(list);
    expect(addMyColor(list, 'nope')).toBe(list);
    expect(removeMyColor(list, '#000000')).toBe(list);
  });
  it(`keeps at most ${MAX_MY_COLORS}`, () => {
    let list: readonly string[] = [];
    for (let i = 0; i < 20; i++) list = addMyColor(list, `#0000${i.toString(16).padStart(2, '0')}`);
    expect(list).toHaveLength(MAX_MY_COLORS);
    expect(list[0]).toBe('#000013');
    expect(list.at(-1)).toBe('#000004');
  });
  it('removes a colour', () => {
    expect(removeMyColor(['#111111', '#222222'], '#111111')).toEqual(['#222222']);
  });
  it('round-trips through storage text and drops invalid entries', () => {
    const list = ['#1c7ed6', '#e0313180'];
    expect(parseMyColors(serializeMyColors(list))).toEqual(list);
    expect(parseMyColors('["#ABCDEF","url(#x)",3,"#abcdef","#112233"]')).toEqual([
      '#abcdef',
      '#112233',
    ]);
    expect(parseMyColors('{oops')).toEqual([]);
    expect(parseMyColors('{"a":1}')).toEqual([]);
    expect(parseMyColors(null)).toEqual([]);
  });
});

describe('placeBelow (settings)', () => {
  const view = { width: 1280, height: 800 };
  const size = { width: 320, height: 300 };
  const gear = { x: 900, y: 20, width: 30, height: 28 };
  it('drops down from the button, right edges level', () => {
    expect(placeBelow(gear, size, view)).toEqual({ mode: 'popover', left: 610, top: 56 });
  });
  it('starts at the button when right-aligning would leave the screen', () => {
    expect(placeBelow({ ...gear, x: 40 }, size, view)).toMatchObject({ left: 40 });
  });
  it('goes above when there is no room below, and is a sheet on a phone', () => {
    expect(placeBelow({ ...gear, y: 700 }, size, view)).toMatchObject({ top: 392 });
    expect(placeBelow(gear, size, { width: 390, height: 844 })).toEqual({ mode: 'sheet' });
  });
});

describe('placePopover', () => {
  const view = { width: 1280, height: 800 };
  const size = { width: 260, height: 400 };
  const panel = { x: 1000, y: 70, width: 268, height: 150 };
  const trigger = { x: 1230, y: 100, width: 22, height: 22 };

  it('is a bottom sheet on a narrow screen', () => {
    expect(placePopover(trigger, panel, size, { width: 390, height: 844 })).toEqual({
      mode: 'sheet',
    });
  });
  it('sits left of the panel, level with the trigger', () => {
    expect(placePopover(trigger, panel, size, view)).toEqual({
      mode: 'popover',
      left: 1000 - 8 - 260,
      top: 83,
    });
  });
  it('stays inside the viewport', () => {
    const low = { ...trigger, y: 780 };
    const p = placePopover(low, panel, size, view);
    expect(p).toEqual({ mode: 'popover', left: 732, top: 800 - 8 - 400 });
    const high = placePopover({ ...trigger, y: -50 }, panel, size, view);
    expect(high).toMatchObject({ top: 8 });
  });
  it('goes right of the panel, then below the trigger when the left has no room', () => {
    const leftPanel = { x: 12, y: 70, width: 200, height: 150 };
    expect(placePopover(trigger, leftPanel, size, view)).toMatchObject({ left: 220 });
    const wide = { x: 8, y: 70, width: 1000, height: 150 };
    const p = placePopover({ x: 500, y: 100, width: 22, height: 22 }, wide, size, {
      width: 1100,
      height: 800,
    });
    expect(p).toEqual({ mode: 'popover', left: 522 - 260, top: 130 });
  });
});
