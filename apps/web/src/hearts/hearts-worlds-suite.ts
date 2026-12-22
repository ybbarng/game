/*
 * 시험 도우미: 내게 보이는 기록이 똑같은 다른 판들(중급 1·2 시험이 함께 쓴다). 내가 못 본 카드 두 장의 자리를 맞바꿔 가며 엔진으로
 * 처음부터 다시 두고, 규칙에 어긋나지 않고 내 화면이 같은 판만 남긴다. 「어디 있는지 안다」는 모든 판에서 같은지, 「모른다」는
 * 판마다 다른지로 확인한다.
 */
import {
  decisionFor,
  type MatchState,
  pendingSeats,
  step,
  viewOf,
} from "@game/hearts-engine";
import { type Card, createRng, nextInt } from "@game/mighty-engine";

import { cardsOf, type HeartsGame, ME, replayGame } from "./hearts-record";

function swapped(game: HeartsGame, a: Card, b: Card): HeartsGame {
  const swap = (text: string) =>
    cardsOf(text)
      .map((c) => (c === a ? b : c === b ? a : c))
      .join(" ");
  return {
    ...game,
    hands: game.hands.map(swap),
    ...(game.passes ? { passes: game.passes.map(swap) } : {}),
  };
}

const shown = (state: MatchState) => JSON.stringify(viewOf(state, ME));

/** 기록이 똑같은 판들의 지금 상태(실제 판 포함). `tries`번 맞바꿔 본다. 씨앗이 고정이라 늘 같은 판들이다 */
export function sameRecordWorlds(game: HeartsGame, tries: number) {
  const real = replayGame(game);
  const mine = new Set<Card>([
    ...(real.round.hands[ME] ?? []),
    ...(real.round.passes[ME] ?? []),
  ]);
  const unseen = real.round.hands.flat().filter((c) => !mine.has(c));
  const rng = createRng(1);
  const worlds = [real];
  let now = game;
  for (let i = 0; i < tries; i++) {
    const a = unseen[nextInt(rng, unseen.length)] as Card;
    const b = unseen[nextInt(rng, unseen.length)] as Card;
    if (a === b) continue;
    const next = swapped(now, a, b);
    try {
      const state = replayGame(next);
      if (shown(state) !== shown(real)) continue;
      worlds.push(state);
      now = next;
    } catch {
      // 규칙에 어긋난 판(없는 무늬를 가졌거나 하트를 못 내는 때에 낸 판)
    }
  }
  return worlds;
}

/** 내가 선으로 그 카드를 냈을 때 나올 수 있는 결과: 내가 먹는지(참·거짓)의 모음 */
export function takingOutcomes(state: MatchState, card: Card): Set<boolean> {
  const out = new Set<boolean>();
  const go = (s: MatchState, seat: number, c: Card) => {
    const result = step(s, seat, { type: "play", card: c });
    if (!result.ok) throw new Error(result.error);
    const won = result.events.find((e) => e.type === "trickWon");
    if (won?.type === "trickWon") {
      out.add(won.seat === ME);
      return;
    }
    const next = pendingSeats(result.state)[0] as number;
    const decision = decisionFor(result.state, next);
    if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
    for (const p of decision.cards) go(result.state, next, p);
  };
  go(state, ME, card);
  return out;
}
