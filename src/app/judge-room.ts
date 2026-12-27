/** A match to judge: two bots play it, and the student stops it and says who broke which rule. */
import { JUDGE_KEYS, PAGE_KEYS, RULE_KEYS } from '../control';
import type { Clip, Span } from '../modes/clips';
import {
  CallBook,
  doBothPay,
  END_RULES,
  isDecided,
  isWrong,
  judgedOptions,
  markOf,
  MATCHES,
  PLAY_RULES,
  sceneOf,
  type Violation,
} from '../modes/judging';
import { nextToJudge } from '../progress';
import type { GameView, Overview } from '../render/types';
import { clamp } from '../shared/math';
import type { SoundView } from '../sound/types';
import { TEAMS, type Team } from '../spec/field';
import { MATCH_SECONDS, type EndPenaltyId, type PlayPenaltyId } from '../spec/rules';
import type { EndPicture, GameUi, JudgeActions, JudgeStage, Ruling } from '../ui/types';
import type { Logbook } from './logbook';
import { Playback } from './playback';
import { hasSpot, Projector, type Seen } from './projector';
import type { FromWorker, ToWorker } from './protocol';
import { SpotWalker } from './spot-walk';

type Ready = Extract<FromWorker, { type: 'ready' }>;
type Review = Extract<FromWorker, { type: 'review' }>;
type Truth = Extract<FromWorker, { type: 'truth' }>;

/** How much faster a quiet part goes by, when the computer has enough seconds in hand for that. */
const FASTER = 4;
/** For each of these seconds in hand the match may go as fast as it is played once more. */
const HAND = 2;
/** Milliseconds. After a longer break the match does not try to catch up. */
const BREAK = 100;
/** Seconds: the picture stays so far behind the computer that every call can be judged at once. */
const BEHIND = 1;
/**
 * The picture that has caught up with the computer waits until it is so far behind again. Each time it
 * waits for twice as much: one long break is better than many short ones. But nobody waits for ever.
 */
const HEAD_START = 6;
const LONGEST_START = 24;
const NOTHING: Truth = { type: 'truth', log: [], free: [], known: 0, end: null };

const LOOKS: readonly Overview[] = [
  'field',
  ...TEAMS.map((team) => ({ team, part: 'robot' }) as const),
];

export class JudgeRoom implements JudgeActions {
  private stage: JudgeStage | null = null;
  /** The match that the computer plays or has played, and its field as soon as it is there. */
  private number: number | null = null;
  private ready: Ready | null = null;
  private book = new CallBook();
  private time = 0;
  private truth = NOTHING;
  private headStart = HEAD_START;
  private isFaster = false;
  private isPaused = false;
  /** The picture has caught up with the computer. */
  private isWaiting = true;
  private team: Team | null = null;
  private rule: PlayPenaltyId | null = null;
  private ruling: Ruling | null = null;
  /** Where it goes on after a scene. */
  private back: JudgeStage = 'watch';
  /** Runs the scene of a ruling. */
  private playback: Playback | null = null;
  private look: Overview = 'field';
  private picture: EndPicture | null = null;
  private readonly projector: Projector;
  private readonly walker = new SpotWalker((walk) => this.view().walk(walk));
  private lastMs = NaN;

  constructor(
    private readonly ui: GameUi,
    private readonly view: () => GameView,
    private readonly send: (message: ToWorker) => void,
    private readonly sound: Pick<SoundView, 'show' | 'pause'>,
    private readonly logbook: Logbook,
  ) {
    this.projector = new Projector(view, sound, send, () => undefined);
  }

  /**
   * Lets the computer play this match, counted from 1, so that nobody has to wait for it later. What it
   * has played already it does not play again. Null: none.
   */
  prepare(number: number | null): void {
    if (number === this.number) return;
    this.forget();
    this.number = number;
    if (number === null) this.send({ type: 'stop' });
    else this.send({ type: 'start', options: judgedOptions(number) });
  }

  /** The worker has something else to do now. */
  forget(): void {
    this.close();
    this.number = this.ready = null;
    this.truth = NOTHING;
  }

  /**
   * The field is there, and the robots start. An answer can still be on its way when the student has
   * already chosen another match, so only the field that was asked for counts.
   */
  meet(ready: Ready): void {
    if (this.number === null) return;
    const wanted = JSON.stringify(judgedOptions(this.number));
    if (JSON.stringify(ready.options) === wanted) this.ready = ready;
  }

  /** The number of the match, from 1. */
  get current(): number {
    return this.number ?? 1;
  }

  /** Null as long as there is nothing to see. */
  get field(): Ready | null {
    return this.ready;
  }

  /** The prepared match begins. */
  open(): void {
    this.book = new CallBook();
    this.book.learn(this.truth.log, this.truth.free);
    this.time = 0;
    this.headStart = HEAD_START;
    this.team = this.rule = this.ruling = this.playback = this.picture = null;
    this.isFaster = this.isPaused = false;
    this.isWaiting = true;
    this.lastMs = NaN;
    this.projector.reset();
    this.stage = 'watch';
    this.lookOver('field');
    this.ui.openJudge({ number: this.number!, of: MATCHES.length, seconds: MATCH_SECONDS });
  }

  close(): void {
    this.stage = null;
    this.walker.letGo();
  }

  /** The computer has played on. */
  learn(truth: Truth): void {
    // What comes before the field still belongs to the match before.
    if (!this.ready) return;
    this.truth = truth;
    this.book.learn(truth.log, truth.free);
  }

  whistle(): void {
    if (this.stage !== 'watch' || this.isPaused) return;
    this.stage = 'call';
    this.isFaster = false;
    this.team = this.rule = this.ruling = null;
  }

  chooseTeam(team: Team): void {
    if (this.stage !== 'call') return;
    this.team = team;
    this.callWhenReady();
  }

  chooseRule(rule: PlayPenaltyId): void {
    if (this.stage !== 'call') return;
    this.rule = rule;
    this.callWhenReady();
  }

  goOn(): void {
    const { stage } = this;
    if (stage === 'end-picture') return this.picture!.answers ? this.nextSide() : this.check();
    if (stage === 'call') this.stage = 'watch';
    else if (stage === 'ruled') this.stage = this.back;
    else return;
    this.closeScene();
  }

  again(): void {
    if (this.playback) return this.playback.again();
    const last = this.book.judgement.missed.at(-1);
    if (this.stage === 'watch' && last) this.watch(last);
  }

  watch(violation: Violation): void {
    if (this.stage !== 'watch' && this.stage !== 'over') return;
    this.back = this.stage;
    this.stage = 'ruled';
    this.showAgain(violation);
  }

  /** Marks what is wrong in the picture of the end, or shows it once it was judged. */
  mark(rule: EndPenaltyId): void {
    const { picture } = this;
    if (this.stage !== 'end-picture' || !picture) return;
    const broken = picture.answers?.find((one) => one.rule === rule)?.violation;
    if (broken && isDecided(broken)) return this.showAgain(broken);
    if (picture.answers) return;
    const marked = new Set(picture.marked);
    if (!marked.delete(rule)) marked.add(rule);
    this.picture = { ...picture, marked };
  }

  setFaster(isFaster: boolean): void {
    this.isFaster = isFaster && this.stage === 'watch';
  }

  setPaused(isPaused: boolean): void {
    if (!this.stage || this.stage === 'over') return;
    this.isPaused = isPaused;
    this.letGo();
  }

  togglePause(): void {
    this.setPaused(!this.isPaused);
  }

  nextCamera(): void {
    if (this.view().letGo()) return;
    const { stage, look } = this;
    if (stage === 'end-picture' && look !== 'field') {
      this.closeScene();
      return this.lookOver({ ...look, part: look.part === 'side' ? 'containers' : 'side' });
    }
    if (stage === 'watch' || stage === 'call') {
      this.lookOver(LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length]!);
    }
  }

  /** True when the key belongs to this screen. */
  press(code: string, isRepeat: boolean): boolean {
    const { stage } = this;
    if (!stage || this.isPaused || stage === 'over') return false;
    // It is the same key as the one for Red, and only a match that runs can run faster.
    if (code === JUDGE_KEYS.faster && stage === 'watch') this.setFaster(true);
    else if (isRepeat) return Object.values<string>(JUDGE_KEYS).includes(code);
    else if (code === JUDGE_KEYS.whistle && stage === 'watch') this.whistle();
    else if (code === JUDGE_KEYS.whistle || code === JUDGE_KEYS.done) this.goOn();
    else if (code === JUDGE_KEYS.blue) this.chooseTeam('blue');
    else if (code === JUDGE_KEYS.red) this.chooseTeam('red');
    else if (code === JUDGE_KEYS.again) this.again();
    else if (code === PAGE_KEYS.camera) this.nextCamera();
    else return this.pressRule(code) || this.walker.press(code);
    return true;
  }

  release(code: string): void {
    if (code === JUDGE_KEYS.faster) this.isFaster = false;
    this.walker.release(code);
  }

  /** Nobody can hold a key while the page has no focus. */
  letGo(): void {
    this.isFaster = false;
    this.walker.letGo();
  }

  /** Call it before every picture. */
  draw(nowMs: number): void {
    if (!this.stage) return;
    const passed = Number.isNaN(this.lastMs) ? 0 : Math.min(nowMs - this.lastMs, BREAK) / 1000;
    this.lastMs = nowMs;
    if (!this.isPaused) this.advance(passed);
    const { stage, playback, time, isWaiting, isFaster, isPaused, look } = this;
    const { team, rule, ruling, picture, book, truth } = this;
    const shown = playback?.time ?? time;
    this.projector.ask(shown);
    const isRunning = playback ? playback.isPlaying : stage === 'watch' && !isWaiting;
    this.sound.pause(isPaused || !isRunning);
    this.ui.drawJudge({
      ...{ stage, time, shown, isWaiting, isFaster, isPaused, look, team, rule, ruling, picture },
      ...{ judgement: book.judgement, calls: book.all, known: truth.known },
    });
  }

  receive(seen: Seen): void {
    // Nothing is shown in slow motion here. A quiet part that goes by faster sounds as it was.
    if (this.stage) this.projector.receive(seen, 1, () => this.playback?.clip ?? null);
  }

  /** The scenes have come, and the one of the ruling can be shown. */
  review({ clips, start, end }: Review): void {
    const violation = this.ruling?.violation;
    const clip = violation && sceneOf(violation, clips);
    if (clip && hasSpot(clip)) this.play(clip, { start, end });
  }

  private play(clip: Clip, recorded: Span): void {
    this.playback = new Playback(recorded);
    this.playback.show(clip);
    this.projector.open(clip);
  }

  private show(ruling: Ruling): void {
    const { violation } = ruling;
    this.ruling = violation
      ? { ...ruling, doBothPay: doBothPay(violation, this.truth.log) }
      : ruling;
    if (violation && isDecided(violation)) this.send({ type: 'review' });
  }

  /** Something that was judged already. */
  private showAgain(violation: Violation): void {
    const isMissed = this.book.judgement.missed.includes(violation);
    const kind = violation.isOpen ? 'open' : isMissed ? 'missed' : 'right';
    this.show({ kind, call: null, violation });
  }

  private closeScene(): void {
    const wasOpen = this.playback !== null;
    this.playback = this.ruling = null;
    if (!wasOpen) return;
    // The last picture of the match has the same time as a scene from it, but not its light.
    this.projector.forget();
    this.lookOver(this.look);
  }

  private pressRule(code: string): boolean {
    const at = (RULE_KEYS as readonly string[]).indexOf(code);
    if (at < 0) return false;
    if (this.stage === 'end-picture') {
      if (END_RULES[at]) this.mark(END_RULES[at]);
    } else this.chooseRule(PLAY_RULES[at]!);
    return true;
  }

  /** The less the computer has in hand, the slower: a match that runs on is better than one that stops. */
  private get speed(): number {
    if (!this.isFaster) return 1;
    const { end, known } = this.truth;
    if (end !== null) return FASTER;
    return clamp((known - BEHIND - this.time) / HAND, 1, FASTER);
  }

  private advance(seconds: number): void {
    if (this.playback) {
      if (!this.projector.isOpening) this.playback.advance(seconds);
      return;
    }
    if (this.stage !== 'watch') return;
    const { end, known } = this.truth;
    if (this.isWaiting) this.isWaiting = end === null && known < this.time + this.headStart;
    if (this.isWaiting) return;
    const last = end ?? Math.max(this.time, known - BEHIND);
    this.time = Math.min(last, this.time + seconds * this.speed);
    this.book.watchTo(this.time);
    if (this.time < last) return;
    if (end !== null) return this.openPicture('blue');
    this.isWaiting = true;
    this.headStart = Math.min(LONGEST_START, this.headStart * 2);
  }

  private callWhenReady(): void {
    const { team, rule, time } = this;
    if (!team || !rule) return;
    const call = { rule, team, time };
    const verdict = this.book.call(call);
    this.team = this.rule = null;
    // It is still there to be found. So the answer does not give it away, and the match stays.
    if (isWrong(verdict)) this.ruling = { kind: verdict.kind, call, violation: null };
    else if ('violation' in verdict) {
      this.back = 'watch';
      this.stage = 'ruled';
      this.show({ kind: verdict.kind, call, violation: verdict.violation });
    }
  }

  /** The match is over. One side after the other is judged from a still picture. */
  private openPicture(team: Team): void {
    this.closeScene();
    this.stage = 'end-picture';
    this.isFaster = false;
    this.picture = { team, marked: new Set(), answers: null };
    this.lookOver({ team, part: 'side' });
  }

  private check(): void {
    const { team, marked } = this.picture!;
    const answers = this.book.judgeSide(team, marked, this.time);
    this.picture = { team, marked, answers };
    // First what the student has not seen, then what was right, then what only we count.
    const broken = ['missed', 'right', 'open'].flatMap((kind) =>
      answers.filter((one) => one.kind === kind && one.violation && isDecided(one.violation)),
    );
    if (broken[0]) this.mark(broken[0].rule);
  }

  private nextSide(): void {
    const next = TEAMS[TEAMS.indexOf(this.picture!.team) + 1];
    if (next) return this.openPicture(next);
    this.closeScene();
    this.picture = null;
    this.stage = 'over';
    this.lookOver('field');
    this.finish();
  }

  private finish(): void {
    const { book, logbook } = this;
    const number = this.number!;
    const best = logbook.judged[number] ?? null;
    const saved = logbook.judge(number, markOf(book.judgement));
    const next = nextToJudge(logbook.judged, MATCHES.length);
    const { violations, judgement } = book;
    this.ui.showJudged({ violations, judgement, best, next, saved });
  }

  private lookOver(look: Overview): void {
    this.look = look;
    this.view().lookOver(look);
  }
}
