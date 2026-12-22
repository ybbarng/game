// 시험 도우미(시험에서만 불러 쓴다): 풀이 글이 「누가 무엇으로 시작한다」고 한 말을 그 풀이의 수순과 견준다. 판 끝을 다루는
// 단원들의 풀이는 뒤 턴의 선을 자주 말하는데, 수순을 바꾸면 글이 조용히 틀린다.
import { suitOf } from "@game/mighty-engine";

import { playedOut } from "./endgame-lessons";
import type { EndScene } from "./endgame-scenes";
import { SEAT_NAMES } from "./tutorial-tricks";

const SUITS: Record<string, string> = {
  "♠": "S",
  "◆": "D",
  "♥": "H",
  "♣": "C",
};
const X = "[♠◆♥♣](?:10|[2-9JQKA])?";
const N = "(?:민준|서연|지호)";
const LEADS = new RegExp(
  `(뒤 두 턴은 )?(?:(${N})[이가] (?:${X}(?:으로|로) 먹고 )?(?:다음 턴을 |마지막 턴을 )?)?(${X}(?:[와과] ${X})*)(?:으로|로) 시작(?!할 일이 없)`,
  "g",
);
const TAKES_LEAD = new RegExp(`선이 되는 (${N}(?:[과와] ${N})*)`, "g");

/** 글이 말한 선 가운데 수순과 다른 것. `said`는 견준 말의 수다 */
export function startClaims(
  scene: EndScene,
  first: string,
  text: string,
): { said: number; wrong: string[] } {
  const { round } = playedOut(scene.game, scene.lines[first] as string);
  const turns = round.tricks.slice(
    -(scene.lines[first] as string).split(" / ").length,
  );
  const wrong: string[] = [];
  let said = 0;
  const led = (
    turn: (typeof turns)[number] | undefined,
    x: string,
    who = "",
  ) => {
    const lead = turn?.plays[0];
    const suit = SUITS[x[0] as string];
    return (
      lead !== undefined &&
      (x.length > 1
        ? lead.card === suit + x.slice(1)
        : suitOf(lead.card) === suit) &&
      (who === "" || SEAT_NAMES[lead.seat] === who)
    );
  };
  for (const [all, lastTwo, who, cards = ""] of text.matchAll(LEADS)) {
    said += 1;
    const xs = cards.split(/[와과] /);
    const from = lastTwo ? [turns.length - 2] : turns.map((_, i) => i);
    // 「뒤 두 턴은 …」이면 하나만 말해도 두 턴 모두 그렇게 시작해야 한다
    const want = lastTwo && xs.length === 1 ? [...xs, ...xs] : xs;
    if (!from.some((i) => want.every((x, k) => led(turns[i + k], x, who))))
      wrong.push(`${first}: ${all}`);
  }
  for (const [all, names = ""] of text.matchAll(TAKES_LEAD)) {
    said += 1;
    for (const name of names.split(/[과와] /))
      if (
        !turns.slice(1).some((t) => SEAT_NAMES[t.plays[0]?.seat ?? -1] === name)
      )
        wrong.push(`${first}: ${all}`);
  }
  return { said, wrong };
}
