import {
  type BadukRules,
  BOARD_SIZES,
  decodeBadukRules,
  encodeBadukRules,
  KOMIS,
} from "@game/baduk-engine";
import {
  type BaseballRules,
  decodeBaseballRules,
  encodeBaseballRules,
} from "@game/baseball-engine";
import {
  type ChessRules,
  decodeChessRules,
  encodeChessRules,
} from "@game/chess-engine";
import {
  decodeGalaxyRules,
  encodeGalaxyRules,
  GALAXY_EDITION,
  type GalaxyRules,
  OPEN_SKIES,
} from "@game/galaxy-engine";
import {
  decodeGostopRules,
  encodeGostopRules,
  type GostopRules,
  MAX_ROUNDS,
} from "@game/gostop-engine";
import {
  decodeHeartsRules,
  encodeHeartsRules,
  type HeartsRules,
} from "@game/hearts-engine";
import {
  decodeJanggiRules,
  encodeJanggiRules,
  type JanggiRules,
} from "@game/janggi-engine";
import {
  decodeRuleString,
  encodeRuleString,
  presetRules,
} from "@game/mighty-engine";
import {
  decodeMinhwatuRules,
  encodeMinhwatuRules,
  type MinhwatuRules,
} from "@game/minhwatu-engine";
import {
  decodeNyrongppongRules,
  encodeNyrongppongRules,
  type NyrongppongRules,
} from "@game/nyrongppong-engine";
import {
  decodeOmokRules,
  encodeOmokRules,
  type OmokRules,
} from "@game/omok-engine";
import {
  decodeOnecardRules,
  encodeOnecardRules,
  type OnecardRules,
} from "@game/onecard-engine";
import {
  decodeYutRules,
  encodeYutRules,
  type YutRules,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { isWellFormed } from "./host-message-shape";

/** 규칙 칸마다 고를 수 있는 값. 규칙에 칸이 늘면 타입 검사가 여기도 채우게 한다 */
type Choices<Rules> = {
  [Field in keyof Rules]-?: readonly Rules[Field][];
};

/** 칸마다 글이 가장 길어지는 값을 고른 규칙 글. 다른 칸의 값에 따라 쓰이지 않는 칸이 있어 두 번 고른다 */
function longest<Rules>(
  encode: (rules: Rules) => string,
  choices: Choices<Rules>,
): string {
  const fields = Object.keys(choices) as (keyof Rules)[];
  let best = Object.fromEntries(
    fields.map((field) => [field, choices[field][0]]),
  ) as Rules;
  for (const field of [...fields, ...fields])
    for (const value of choices[field]) {
      const next = { ...best, [field]: value };
      if (encode(next).length > encode(best).length) best = next;
    }
  return encode(best);
}

const BOTH = [false, true] as const;
const TIMES = ["none", "fast", "normal"] as const;

interface Decoded {
  ok: boolean;
}

/** 게임(`src/<게임>/kit.ts`)마다 가장 긴 규칙 글과 그것을 읽는 함수 */
const LONGEST: Record<string, [string, (text: string) => Decoded]> = {
  // 마이티는 어떤 규칙이든 글자 수가 같다
  game: [encodeRuleString(presetRules("standard5")), decodeRuleString],
  hearts: [
    longest<HeartsRules>(encodeHeartsRules, {
      passing: ["cycle", "left", "none"],
      passCount: [1, 4],
      moon: ["others", "self", "off"],
      heartsBreak: BOTH,
      queenBreaksHearts: BOTH,
      firstTrickPoints: BOTH,
      jackOfDiamonds: BOTH,
      endScore: [10, 9999],
    }),
    decodeHeartsRules,
  ],
  gostop: [
    longest<GostopRules>(encodeGostopRules, {
      players: [2, 3],
      rounds: [1, MAX_ROUNDS],
      gukjin: ["best", "animal"],
    }),
    decodeGostopRules,
  ],
  minhwatu: [
    longest<MinhwatuRules>(encodeMinhwatuRules, {
      players: [2, 3, 4],
      rounds: [1, 9],
      yakScore: [10, 20],
      chodan: BOTH,
      saodong: BOTH,
    }),
    decodeMinhwatuRules,
  ],
  nyrongppong: [
    longest<NyrongppongRules>(encodeNyrongppongRules, {
      players: [2, 5],
      rounds: [1, 10],
      stopLimit: [0, 5, 10],
      bagaji: [20, 30],
      callSeconds: [3, 5, 8],
      everyDiscard: BOTH,
    }),
    decodeNyrongppongRules,
  ],
  onecard: [
    longest<OnecardRules>(encodeOnecardRules, {
      players: [2, 5],
      handSize: [5, 7],
      attack: [1, 15].map((n) => ({
        two: n,
        ace: n,
        spadeAce: n,
        blackJoker: n,
        colorJoker: n,
      })),
      jokerColor: BOTH,
      finish: ["none", "attack", "special"],
      bankruptAt: [0, 15, 20, 24],
      endOnFirst: BOTH,
      catchPenalty: [1, 2],
      falseShoutPenalty: [0, 1, 2],
      selfWindowMs: [0, 1000, 2000],
      catchWindowMs: [2000, 3000, 5000],
      shoutReward: BOTH,
      shoutBoth: BOTH,
      race: BOTH,
      bankruptBack: [undefined, true],
    }),
    decodeOnecardRules,
  ],
  omok: [
    longest<OmokRules>(encodeOmokRules, {
      variant: ["standard", "free", "renju"],
      winsToFinish: [1, 5],
      time: TIMES,
    }),
    decodeOmokRules,
  ],
  janggi: [
    longest<JanggiRules>(encodeJanggiRules, {
      bikjang: ["score", "forbidden"],
      winsToFinish: [1, 5],
      time: TIMES,
    }),
    decodeJanggiRules,
  ],
  chess: [
    longest<ChessRules>(encodeChessRules, {
      winsToFinish: [1, 5],
      time: TIMES,
    }),
    decodeChessRules,
  ],
  baduk: [
    longest<BadukRules>(encodeBadukRules, {
      size: BOARD_SIZES,
      komi: KOMIS,
      winsToFinish: [1, 5],
      time: TIMES,
    }),
    decodeBadukRules,
  ],
  baseball: [
    longest<BaseballRules>(encodeBaseballRules, {
      digits: [3, 4],
      zero: BOTH,
      mode: ["duel", "puzzle"],
      fair: BOTH,
      winsToFinish: [1, 5],
      time: TIMES,
    }),
    decodeBaseballRules,
  ],
  yut: [
    longest<YutRules>(encodeYutRules, {
      players: [4, 2, 3],
      mode: ["solo", "team"],
      pieces: [2, 5],
      backDo: BOTH,
      flatPercent: [50, 60],
      landOnHome: BOTH,
      time: TIMES,
      version: [2],
      nak: BOTH,
    }),
    decodeYutRules,
  ],
  galaxy: [
    longest<GalaxyRules>(encodeGalaxyRules, {
      edition: [GALAXY_EDITION],
      players: [2, 3, 4],
      length: ["short", "standard", "long"],
      takeover: BOTH,
      seasonal: BOTH,
      meteor: BOTH,
      moon: BOTH,
      requests: BOTH,
      sky: OPEN_SKIES,
      time: TIMES,
    }),
    decodeGalaxyRules,
  ],
};

describe("규칙 글의 크기", () => {
  it("온라인 방이 있는 게임을 모두 본다", () => {
    const games = Object.keys(import.meta.glob("../*/kit.ts")).map(
      (path) => path.split("/")[1],
    );
    expect(Object.keys(LONGEST).sort()).toEqual(games.sort());
  });

  it.each(Object.entries(LONGEST))(
    "%s: 가장 긴 규칙 글이 든 대기실 소식도 참가자가 받는다",
    (_game, [ruleCode, decode]) => {
      expect(decode(ruleCode)).toMatchObject({ ok: true });
      const seats = [{ seat: 0, name: "방장", kind: "host", connected: true }];
      const lobby = { ruleCode, started: false, seats };
      expect(isWellFormed({ t: "lobby", lobby } as { t: string })).toBe(true);
    },
  );
});
