// @vitest-environment node
import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS } from "@game/chess-engine";
import { STANDARD_RULES as GALAXY } from "@game/galaxy-engine";
import { MATGO_RULES as GOSTOP } from "@game/gostop-engine";
import { WINDOWS_RULES as HEARTS } from "@game/hearts-engine";
import { STANDARD_RULES as JANGGI } from "@game/janggi-engine";
import { createRng, presetRules } from "@game/mighty-engine";
import { STANDARD_RULES as MINHWATU } from "@game/minhwatu-engine";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { STANDARD_ONECARD_RULES as ONECARD } from "@game/onecard-engine";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { badukKit } from "@/baduk/kit";
import { baseballKit } from "@/baseball/kit";
import { chessKit } from "@/chess/kit";
import { galaxyKit } from "@/galaxy/kit";
import { gostopKit } from "@/gostop/kit";
import { heartsKit } from "@/hearts/kit";
import { janggiKit } from "@/janggi/kit";
import { minhwatuKit } from "@/minhwatu/kit";
import { nyrongppongKit } from "@/nyrongppong/kit";
import { omokKit } from "@/omok/kit";
import { onecardKit } from "@/onecard/kit";
import { yutKit } from "@/yut/kit";

import type { GameKit } from "./kit";
import { mightyKit } from "./mighty-kit";
import { stoppedView } from "./stopped-view";

type AnyView = Record<string, unknown>;
type AnyKit = GameKit<unknown, unknown, never, unknown, unknown, unknown>;
const GAMES: [string, unknown, unknown][] = [
  ["오목", omokKit, OMOK],
  ["장기", janggiKit, JANGGI],
  ["체스", chessKit, CHESS],
  ["바둑", badukKit, BADUK],
  ["숫자야구", baseballKit, BASEBALL],
  ["윷놀이", yutKit, YUT],
  ["은하", galaxyKit, GALAXY],
  ["고스톱", gostopKit, GOSTOP],
  ["민화투", minhwatuKit, MINHWATU],
  ["나이롱뽕", nyrongppongKit, NYRONGPPONG],
  ["하트", heartsKit, HEARTS],
  ["마이티", mightyKit, presetRules("standard5")],
  ["원카드", onecardKit, ONECARD],
];
/**
 * 엔진이 끝내며 바꾸지만 참가자 화면은 그대로 두는 칸. 원카드 순위와 마이티 프렌드·버린 카드는 남의 손패를 알아야
 * 안다
 */
const ENGINE_ONLY: Record<string, string[]> = {
  하트: ["turn"],
  마이티: ["turn", "discarded", "history", "friend"],
  원카드: ["result", "turnNo", "version"],
};

/** 늘 있지는 않은, 끝나면 비는 칸이 찬 장면. 두는 동안 꼭 한 번은 만나야 한다 */
const MEETS: Record<string, (view: AnyView) => boolean> = {
  오목: (view) => (view.forbidden as unknown[]).length > 0,
  체스: (view) => view.check !== null,
  민화투: (view) => view.pending !== null,
  나이롱뽕: (view) => view.call !== null,
};

/** 컴퓨터끼리 두며 지나는 상태. 꼭 만나야 하는 장면이 있으면 그 장면까지, 없으면 스무 걸음 */
function* scenes(kit: AnyKit, rules: unknown, met?: (v: AnyView) => boolean) {
  const bot = kit.botFor?.(0);
  const rng = createRng(3);
  let { state } = kit.createMatch(rules, 3);
  for (let i = 0; met || i < 20; i++) {
    yield state;
    if (met?.(kit.viewOf(state, 0) as AnyView)) return;
    const seat = [0, 1, 2, 3, 4].find((s) => {
      const view = kit.viewOf(state, s) as AnyView | undefined;
      return view?.decision != null;
    });
    if (seat === undefined || !bot) return;
    const next = kit.step(
      state,
      seat,
      bot.decide(kit.viewOf(state, seat), rng),
    );
    if (!next.ok) throw new Error(next.error);
    if (kit.isOver(kit.viewOf(next.state, seat))) {
      if (met) throw new Error("보려던 장면을 만나지 못했다");
      return;
    }
    state = next.state;
  }
}

describe("도중에 끝난 게임의 화면", () => {
  it.each(GAMES)("%s: 엔진이 중간에 끝낸 화면과 같다", (name, k, rules) => {
    const kit = k as AnyKit;
    const engineOnly = Object.fromEntries(
      (ENGINE_ONLY[name] ?? []).map((key) => [key, "엔진만 안다"]),
    );
    const seen = (view: unknown) => ({
      retired: true,
      ...(view as AnyView),
      ...engineOnly,
    });
    for (const state of scenes(kit, rules, MEETS[name])) {
      const ended = kit.step(state, 0, kit.quitAction ?? kit.retireAction);
      if (!ended.ok) throw new Error(ended.error);
      for (const seat of [0, 1])
        expect(
          seen(stoppedView(kit, kit.viewOf(state, seat) as never)),
        ).toEqual(seen(kit.viewOf(ended.state, seat)));
    }
  });
});
