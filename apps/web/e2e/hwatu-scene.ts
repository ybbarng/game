import { createRng, nextInt, type RngState } from "@game/core";
import * as gostop from "@game/gostop-engine";
import * as minhwatu from "@game/minhwatu-engine";
import * as nyrongppong from "@game/nyrongppong-engine";

import type { Page } from "./test";

/*
 * 화투 자리 판에 표시(3고·흔들·뻑·약)와 먹은 패가 많이 붙은 장면. 손으로 두어 만들기 어려워, 씨앗으로 정해진 막 두기를 되풀이한
 * 기록을 이어하기 저장본에 넣어 연다. 화면은 게임이 스스로 그린다
 */

export interface Scene {
  seed: number;
  /** 이만큼 둔 뒤의 장면 */
  moves: number;
  /** 고스톱: 폭탄을 할 수 있으면 흔들지 않고 폭탄을 둔다 */
  bomb?: boolean;
}

interface Move {
  seat: number;
  action: unknown;
}

const pick = <T>(rng: RngState, list: readonly T[]): T =>
  list[nextInt(rng, list.length)] as T;

/** 흔들 수 있으면 흔들고 언제나 「고」를 부르는 막 두기. 첫 판이 끝날 때까지의 걸음마다 `see`를 부른다 */
export function playGostop(
  seed: number,
  rules: gostop.GostopRules,
  see: (state: gostop.GostopState, log: readonly Move[]) => boolean,
  bomb = false,
): void {
  const rng = createRng(seed);
  let { state } = gostop.createMatch(rules, seed);
  const log: Move[] = [];
  while (state.phase === "play") {
    if (see(state, log)) return;
    const seat = state.turn;
    const d = gostop.decisionFor(state, seat);
    let action: gostop.Action;
    if (d?.kind === "goStop") action = { type: "go" };
    else if (d?.kind === "choose")
      action = { type: "choose", card: pick(rng, d.options) };
    else if (bomb && d?.kind === "play" && d.bombs[0] !== undefined)
      action = { type: "bomb", month: d.bombs[0] };
    else if (d?.kind === "play" && d.shakeable.length > 0)
      action = { type: "play", card: d.shakeable[0] as string, shake: true };
    else if (d?.kind === "play" && d.cards.length > 0)
      action = { type: "play", card: pick(rng, d.cards) };
    else action = { type: "flip" };
    const next = gostop.step(state, seat, action);
    if (!next.ok) throw new Error(next.error);
    log.push({ seat, action });
    state = next.state;
  }
}

/** 낼 카드를 막 고르는 두기 */
export function playMinhwatu(
  seed: number,
  rules: minhwatu.MinhwatuRules,
  see: (state: minhwatu.MinhwatuState, log: readonly Move[]) => boolean,
): void {
  const rng = createRng(seed);
  let { state } = minhwatu.createMatch(rules, seed);
  const log: Move[] = [];
  while (state.phase === "play" || state.phase === "pick") {
    if (see(state, log)) return;
    const seat = state.turn;
    const view = minhwatu.viewOf(state, seat);
    let action: minhwatu.Action;
    if (view.decision?.kind === "pick")
      action = { type: "pick", target: pick(rng, view.decision.options) };
    else {
      const card = pick(rng, view.hand);
      const same = minhwatu.floorMatches(view.floor, card);
      action = {
        type: "play",
        card,
        ...(same.length === 2 ? { target: pick(rng, same) } : {}),
      };
    }
    const next = minhwatu.step(state, seat, action);
    if (!next.ok) throw new Error(next.error);
    log.push({ seat, action });
    state = next.state;
  }
}

/** 뽕할 수 있으면 언제나 뽕하고, 스톱과 약 내기는 하지 않으며, 버릴 카드는 막 고르는 두기 */
export function playNyrongppong(
  seed: number,
  rules: nyrongppong.NyrongppongRules,
  see: (state: nyrongppong.NyrongppongState, log: readonly Move[]) => boolean,
): void {
  const rng = createRng(seed);
  let { state } = nyrongppong.createMatch(rules, seed);
  const log: Move[] = [];
  while (state.phase !== "roundEnd" && state.phase !== "gameOver") {
    if (see(state, log)) return;
    const seat = nyrongppong.pendingSeats(state)[0] as number;
    const action: nyrongppong.Action =
      state.phase === "call"
        ? { type: "call" }
        : state.phase === "draw"
          ? { type: "draw" }
          : { type: "discard", card: pick(rng, state.hands[seat] ?? []) };
    const next = nyrongppong.step(state, seat, action);
    if (!next.ok) throw new Error(next.error);
    log.push({ seat, action });
    state = next.state;
  }
}

const PLAY = {
  gostop: (
    { seed, bomb }: Scene,
    rules: unknown,
    see: (log: readonly Move[]) => boolean,
  ) =>
    playGostop(seed, rules as gostop.GostopRules, (_, log) => see(log), bomb),
  minhwatu: (
    { seed }: Scene,
    rules: unknown,
    see: (log: readonly Move[]) => boolean,
  ) =>
    playMinhwatu(seed, rules as minhwatu.MinhwatuRules, (_, log) => see(log)),
  nyrongppong: (
    { seed }: Scene,
    rules: unknown,
    see: (log: readonly Move[]) => boolean,
  ) =>
    playNyrongppong(seed, rules as nyrongppong.NyrongppongRules, (_, log) =>
      see(log),
    ),
};

/** 지금 저장된 대국을 `scene`까지 둔 것으로 바꾸고 이어서 연다 */
export async function openScene(
  page: Page,
  game: keyof typeof PLAY,
  scene: Scene,
): Promise<void> {
  const key = `${game}-save`;
  const saved = JSON.parse(
    (await page.evaluate((k) => localStorage.getItem(k), key)) as string,
  );
  let log: Move[] = [];
  PLAY[game](scene, saved.rules, (now) => {
    log = [...now];
    return now.length === scene.moves;
  });
  // 떠 있는 판이 컴퓨터 차례마다 저장하므로, 새로 뜨는 페이지가 읽기 직전에 한 번 넣는다
  await page.addInitScript(
    ([k, v]) => {
      if (sessionStorage.getItem("scene-set")) return;
      sessionStorage.setItem("scene-set", "1");
      localStorage.setItem(k, v);
    },
    [key, JSON.stringify({ ...saved, seed: scene.seed, log })] as const,
  );
  await page.reload();
  await page.getByRole("button", { name: /하던 게임 이어하기/ }).click();
}
