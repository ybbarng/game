import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS } from "@game/chess-engine";
import { STANDARD_RULES as GALAXY } from "@game/galaxy-engine";
import { MATGO_RULES } from "@game/gostop-engine";
import { STANDARD_RULES as JANGGI } from "@game/janggi-engine";
import { STANDARD_RULES as MINHWATU } from "@game/minhwatu-engine";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import {
  O1_ONECARD_RULES,
  STANDARD_ATTACK,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { badukOnline } from "@/baduk/online";
import { baseballOnline } from "@/baseball/online";
import { chessOnline } from "@/chess/online";
import { galaxyOnline } from "@/galaxy/online";
import { gostopRoom } from "@/gostop/online";
import { janggiOnline } from "@/janggi/online";
import { minhwatuRoom } from "@/minhwatu/online";
import { nyrongppongRoom } from "@/nyrongppong/online";
import { onlineRules } from "@/nyrongppong/settings";
import { omokOnline } from "@/omok/online";
import { onecardRoom } from "@/onecard/online";
import { yutOnline } from "@/yut/online";

import { type RuleTexts, ruleListOf } from "./rule-list";

/** 규칙 하나를 바꾼 방마다 참가자가 읽는 글(이름 줄과 목록) */
function texts<Rules>(
  game: RuleTexts<Rules>,
  base: Rules,
  changes: readonly Partial<Rules>[],
): { base: string; changed: { change: string; text: string }[] } {
  const read = (rules: Rules) => {
    const { title, diffs } = ruleListOf(game, rules);
    return [title, ...diffs.map((d) => `${d.label}: ${d.value}`)].join("\n");
  };
  return {
    base: read(base),
    changed: changes.map((change) => ({
      change: JSON.stringify(change),
      text: read({ ...base, ...change }),
    })),
  };
}

const wins = [{ winsToFinish: 2 }, { winsToFinish: 3 }];
const time = [{ time: "fast" as const }, { time: "normal" as const }];

describe("옵션을 바꾸면 참가자가 읽는 규칙 글도 바뀐다", () => {
  const games = {
    오목: texts(omokOnline, OMOK, [{ variant: "renju" }, ...wins, ...time]),
    장기: texts(janggiOnline, JANGGI, [
      { bikjang: "forbidden" },
      ...wins,
      ...time,
    ]),
    바둑: texts(badukOnline, BADUK, [{ size: 13 }, { komi: 6.5 }, ...wins]),
    체스: texts(chessOnline, CHESS, [...wins, ...time]),
    숫자야구: texts(baseballOnline, BASEBALL, [
      { digits: 4 },
      { zero: true },
      { fair: false },
      ...wins,
      ...time,
    ]),
    고스톱: texts(gostopRoom, MATGO_RULES, [
      { players: 3 },
      { rounds: 5 },
      { gukjin: "animal" },
    ]),
    민화투: texts(minhwatuRoom, MINHWATU, [
      { players: 2 },
      { rounds: 1 },
      { yakScore: 10 },
      { chodan: false },
      { saodong: true },
    ]),
    나이롱뽕: texts(nyrongppongRoom, onlineRules(NYRONGPPONG), [
      { players: 3 },
      { rounds: 3 },
      { stopLimit: 5 },
      { bagaji: 30 },
      { callSeconds: 8 },
      { everyDiscard: false },
    ]),
    윷놀이: texts(yutOnline, YUT, [
      { players: 3 },
      { players: 4, mode: "team" },
      { pieces: 2 },
      { backDo: false },
      { flatPercent: 50 },
      { landOnHome: true },
      { nak: false },
      ...time,
    ]),
    은하: texts(galaxyOnline, GALAXY, [
      { players: 2 },
      { length: "short" },
      { takeover: false },
      { seasonal: false },
      { meteor: true },
      { moon: false },
      { requests: false },
      ...time,
    ]),
    원카드: texts(onecardRoom, STANDARD_ONECARD_RULES, [
      { players: 3 },
      { handSize: 5 },
      { endOnFirst: true },
      ...(["two", "ace", "spadeAce", "blackJoker", "colorJoker"] as const).map(
        (key) => ({ attack: { ...STANDARD_ATTACK, [key]: 9 } }),
      ),
      { jokerColor: true },
      { finish: "none" },
      { finish: "special" },
      { bankruptAt: 0 },
      { catchPenalty: 2 },
      { falseShoutPenalty: 0 },
      { catchWindowMs: 5000 },
      { shoutReward: true },
    ]),
    "원카드 옛 규칙": texts(onecardRoom, O1_ONECARD_RULES, [
      { selfWindowMs: 0 },
      { catchWindowMs: 2000 },
      { shoutBoth: false },
      { race: true },
    ]),
  };

  it.each(Object.entries(games))("%s", (_, { base, changed }) => {
    // 바꾼 것마다 글이 기본과 다르고, 서로도 달라 무엇을 바꿨는지 가릴 수 있다
    expect(changed.filter((c) => c.text === base).map((c) => c.change)).toEqual(
      [],
    );
    expect(new Set(changed.map((c) => c.text)).size).toBe(changed.length);
  });

  it("원카드 기본 규칙은 요약 한 줄뿐이다", () => {
    expect(ruleListOf(onecardRoom, STANDARD_ONECARD_RULES)).toEqual({
      title: "4명 · 7장 · 한 사람 남을 때까지",
      base: "기본 원카드",
      diffs: [],
    });
  });

  it("판 게임은 시간 규칙과 판 수를 앞에 적는다", () => {
    expect(
      ruleListOf(badukOnline, { ...BADUK, winsToFinish: 2, time: "fast" })
        .title,
    ).toMatch(/^.+ · 3판 2승 · 9줄 · 덤 7\.5 · /);
  });
});
