import { beforeEach, describe, expect, test, vi } from 'vitest';
import { KEYS, PAGE_KEYS } from '../control';
import { BUILDING_PLANS } from '../control/bot';
import {
  actions,
  answerReady,
  choose,
  compare,
  FIRST,
  LAB_REVIEW,
  openPage,
  press,
  second,
  shownRobots,
  startMatch,
  ui,
  view,
  worker,
} from './testing';

describe('a match begins together with its first picture', () => {
  let finish: () => void;
  let fail: (error: Error) => void;
  const drawPage = (): void =>
    void (vi.mocked(requestAnimationFrame).mock.lastCall![0] as (at: number) => void)(0);
  const inputs = (): object[] => worker.sent.filter(({ type }) => type === 'input');
  const up = (code: string): boolean =>
    window.dispatchEvent(Object.assign(new Event('keyup'), { code }));
  beforeEach(() => {
    view.firstPicture!.mockImplementation(
      () => new Promise<void>((good, bad) => ([finish, fail] = [good, bad])),
    );
    view.render!.mockClear();
    startMatch();
  });

  test('until then neither the display is there nor does the clock run', async () => {
    expect(view.push).toHaveBeenCalledWith(FIRST.scene, FIRST.status, expect.anything());
    drawPage();
    expect(ui.showMatch).not.toHaveBeenCalled();
    expect(view.render).not.toHaveBeenCalled();
    expect(inputs()).toEqual([]);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).toHaveBeenCalledOnce();
    drawPage();
    expect(view.render).toHaveBeenCalledOnce();
    expect(inputs()).toHaveLength(1);
  });

  test('the countdown is there with the display, and not one picture later', async () => {
    expect(ui.updateMatch).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.updateMatch).toHaveBeenCalledExactlyOnceWith(FIRST.status, undefined, false);
    const [shown] = ui.showMatch!.mock.invocationCallOrder;
    expect(ui.updateMatch!.mock.invocationCallOrder[0]).toBeGreaterThan(shown!);
    expect(view.render).not.toHaveBeenCalled();
  });

  test('a key that is held then drives from the first step, and a tap before is over', async () => {
    for (const code of ['KeyW', 'Digit1', 'KeyD']) press(code);
    for (const code of ['Digit1', 'KeyD']) up(code);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    drawPage();
    expect(inputs()).toEqual([{ type: 'input', hands: [{ held: [KEYS['KeyW']], pressed: [] }] }]);
  });

  test('Escape before that is not lost: the match opens and stands still', async () => {
    press(PAGE_KEYS.pause);
    press(PAGE_KEYS.pause);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).toHaveBeenCalledOnce();
    expect(ui.showPause).toHaveBeenCalledOnce();
    drawPage();
    expect(inputs()).toEqual([]);
    // The next match knows nothing of it.
    startMatch();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showPause).toHaveBeenCalledOnce();
  });

  test('of two starts only the last one begins', async () => {
    const endFirst = finish;
    actions.quit();
    startMatch();
    endFirst();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).toHaveBeenCalledOnce();
  });

  test('when the picture fails the page says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    fail(new Error('the card is gone'));
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showError).toHaveBeenCalledWith('view');
    expect(ui.showMatch).not.toHaveBeenCalled();
    said.mockRestore();
  });
});

describe('the menu does not wait for the picture', () => {
  let arrive: (picture: typeof view) => void;
  let fail: (error: Error) => void;
  beforeEach(async () => {
    await openPage(() => new Promise((good, bad) => ([arrive, fail] = [good, bad])));
  });

  test('it is there and takes what is chosen, and the picture shows that', async () => {
    expect(ui.showHome).toHaveBeenCalled();
    choose({ robotId: second });
    vi.advanceTimersByTime(1000);
    expect(view.showIdle).not.toHaveBeenCalled();
    ui.showHome!.mockClear();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(shownRobots()).toEqual([second]);
    // Somebody may be reading a list of it.
    expect(ui.showHome).not.toHaveBeenCalled();
    expect(view.firstPicture).toHaveBeenCalledOnce();
  });

  test('a match that is ready first waits for it', async () => {
    startMatch();
    expect(ui.showLoading).toHaveBeenCalled();
    expect(ui.showMatch).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.load).toHaveBeenCalledOnce();
    expect(ui.showMatch).toHaveBeenCalledOnce();
    // The robot of the menu would only flash up.
    expect(view.showIdle).not.toHaveBeenCalled();
  });

  test('a match to judge waits for it as well, and opens with the whole field', async () => {
    actions.start('judging');
    answerReady();
    expect(ui.showLoading).toHaveBeenCalled();
    expect(ui.openJudge).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.push).toHaveBeenCalledWith(FIRST.scene, FIRST.status, expect.anything());
    expect(view.lookOver).toHaveBeenCalledWith('field');
    expect(ui.openJudge).toHaveBeenCalledOnce();
    expect(ui.showMatch).not.toHaveBeenCalled();
  });

  test('so does one that the computer has already played ahead behind the menu', async () => {
    choose({ modeId: 'judging' });
    answerReady();
    actions.start('judging');
    expect(ui.openJudge).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.load).toHaveBeenCalledOnce();
    expect(ui.openJudge).toHaveBeenCalledOnce();
  });

  test('the strategy lab compares without it, and only a match to watch waits', async () => {
    compare();
    expect(ui.showLab!.mock.lastCall![0]).toMatchObject({ watchable: BUILDING_PLANS });
    actions.lab.watch('blocks-first', 90);
    worker.onmessage({ data: LAB_REVIEW });
    expect(ui.showLoading).toHaveBeenCalled();
    expect(ui.openReplay).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.lookFrom).toHaveBeenCalledWith('top');
    expect(ui.openReplay).toHaveBeenCalledOnce();
  });

  test('it knows both players of a match that began while it was being built', async () => {
    actions.start('friend-match');
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.setOptions!.mock.lastCall![0]).toHaveProperty('friend');
  });

  test('without it the page says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    fail(new Error('no WebGL'));
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showError).toHaveBeenCalledWith('view');
    said.mockRestore();
  });
});
