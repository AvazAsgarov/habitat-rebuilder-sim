import { describe, expect, test } from 'vitest';
import { keySet, PAGE_KEYS } from '../control';
import { DEFAULT_SETTINGS, loadSettings } from '../progress';
import {
  actions,
  choose,
  held,
  key,
  lastOf,
  press,
  startMatch,
  startTwo,
  STATUS,
  ui,
  update,
  view,
  worker,
} from './testing';

test('the key for five seconds back never leads to the page before', () => {
  const stays = (): boolean => !key('keydown', PAGE_KEYS.back);
  expect(stays()).toBe(true);
  startMatch();
  expect(stays()).toBe(true);
});

test('Tab stays in a running match, and leads through the pages as always', () => {
  const stays = (): boolean => !key('keydown', 'Tab');
  expect(stays()).toBe(false);
  startMatch();
  expect(stays()).toBe(true);
  press(PAGE_KEYS.pause);
  expect(stays()).toBe(false);
});

test('the keys of the page do what the key help says', () => {
  startMatch();
  press(PAGE_KEYS.camera);
  expect(loadSettings().camera).not.toBe(DEFAULT_SETTINGS.camera);
  press(PAGE_KEYS.rescue);
  expect(worker.sent.at(-1)).toEqual({ type: 'rescue' });
  press(PAGE_KEYS.pause);
  expect(ui.showPause).toHaveBeenCalledOnce();
});

describe('while two people drive', () => {
  test('a key like Ctrl or Alt that one holds by mistake stops nobody', () => {
    startTwo();
    expect(key('keydown', 'AltRight', { key: 'Alt', altKey: true, ctrlKey: true })).toBe(false);
    expect(key('keydown', 'KeyQ', { altKey: true, ctrlKey: true })).toBe(false);
    expect(key('keydown', 'ArrowUp', { altKey: true, ctrlKey: true })).toBe(false);
    expect(held()).toEqual([['arm-down'], ['forward']]);
    expect(key('keyup', 'AltRight', { key: 'Alt' })).toBe(false);
    actions.quit();
    // Alone, a shortcut of the browser stays one.
    startMatch();
    expect(key('keydown', 'KeyD', { ctrlKey: true })).toBe(true);
    expect(key('keydown', 'AltLeft', { key: 'Alt', altKey: true })).toBe(true);
  });

  test('Ctrl or Alt that one of them holds takes no key of the page from the other one', () => {
    startTwo();
    update();
    const { left, right } = keySet('arrows').page;
    const withCtrl = (code: string): boolean => key('keydown', code, { ctrlKey: true });
    // Nor does the browser do anything of its own.
    expect(withCtrl(right.rescue)).toBe(false);
    expect(key('keydown', left.rescue, { altKey: true })).toBe(false);
    expect(held()).toEqual([['rescue'], ['rescue']]);
    expect(withCtrl(keySet('arrows').both.penalties)).toBe(false);
    expect(ui.toggleLog).toHaveBeenCalledTimes(1);
    expect(withCtrl(right.camera)).toBe(false);
    expect(view.letGo).toHaveBeenLastCalledWith('red');
    expect(withCtrl(PAGE_KEYS.help)).toBe(false);
    expect(key('keydown', PAGE_KEYS.help, { ctrlKey: true, repeat: true })).toBe(false);
    expect(ui.showKeys).toHaveBeenCalledTimes(2);
    expect(withCtrl(PAGE_KEYS.pause)).toBe(false);
    expect(worker.sent.at(-1)).toEqual({ type: 'pause', paused: true });
    // In the pause nobody drives, and these are shortcuts again.
    expect(withCtrl(PAGE_KEYS.pause)).toBe(true);
    expect(withCtrl('KeyR')).toBe(true);
    expect(ui.hidePause).not.toHaveBeenCalled();
    actions.resume();
    expect(withCtrl('F5'), 'a key that nobody uses').toBe(true);
    expect(withCtrl(PAGE_KEYS.replay)).toBe(false);
    expect(lastOf('review')).toBeDefined();
  });

  test('the list of penalties has the key of the chosen set, and alone the usual one', () => {
    choose({ keySet: 'letters' });
    startTwo();
    key('keydown', PAGE_KEYS.penalties);
    expect(ui.toggleLog).not.toHaveBeenCalled();
    expect(held()).toEqual([[], ['right']]);
    key('keydown', keySet('letters').both.penalties);
    key('keydown', keySet('letters').both.penalties, { repeat: true });
    expect(ui.toggleLog).toHaveBeenCalledTimes(1);
    actions.quit();
    startMatch();
    key('keydown', PAGE_KEYS.penalties);
    expect(ui.toggleLog).toHaveBeenCalledTimes(2);
    expect(key('keydown', PAGE_KEYS.penalties, { ctrlKey: true })).toBe(true);
    expect(ui.toggleLog).toHaveBeenCalledTimes(2);
  });

  test('the sound has a key of its own, because one of them holds the usual one', () => {
    const { sound: forTwo } = keySet('arrows').both;
    const { volume } = DEFAULT_SETTINGS;
    startTwo();
    key('keydown', PAGE_KEYS.sound);
    expect(held()).toEqual([[], ['rescue']]);
    expect(loadSettings().volume).toBe(volume);
    key('keyup', PAGE_KEYS.sound);
    key('keydown', forTwo, { ctrlKey: true });
    expect(loadSettings().volume).toBe(0);
    // Nobody drives in the pause and on the home screen, so there the usual one works again.
    actions.pause();
    key('keydown', forTwo);
    key('keydown', PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(0);
    actions.quit();
    key('keydown', forTwo);
    expect(loadSettings().volume).toBe(0);
    key('keydown', PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(volume);
  });

  test('with the letters nobody holds the usual key of the sound, but a finger lies beside it', () => {
    choose({ keySet: 'letters' });
    startTwo();
    key('keydown', PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(DEFAULT_SETTINGS.volume);
    key('keydown', keySet('letters').both.sound);
    expect(loadSettings().volume).toBe(0);
  });

  test('a crew goes back in time from the pause, and not by a slip beside the cone', () => {
    startTwo('solo-match', true);
    update({ status: { ...STATUS, canRewind: true } });
    key('keydown', PAGE_KEYS.back);
    expect(lastOf('rewind')).toBeUndefined();
    key('keydown', PAGE_KEYS.pause);
    key('keydown', PAGE_KEYS.back);
    expect(lastOf('rewind')).toBeDefined();
  });
});
