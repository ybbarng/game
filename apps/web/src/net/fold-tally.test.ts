import { expect, it } from "vitest";

import { type FoldSeen, foldTally } from "./fold-tally";

const host: FoldSeen = { gone: { seat: 0, name: "방장" } };
const guest = (seat: number, name = "민준"): FoldSeen => ({
  gone: { seat, name },
});

it.each<[string, FoldSeen[], string | null]>([
  ["한 번은 보이지 않는다", [guest(1)], null],
  [
    "누가 빠졌는지 모르면 횟수만 보인다",
    [{}, {}],
    "이 게임 전에 2번 시작하지 못했어요.",
  ],
  [
    "다른 자리에 다시 앉은 사람도 한 사람으로 센다",
    [guest(1), {}, guest(2)],
    "이 게임 전에 3번 시작하지 못했어요. 빠진 사람은 민준님 2번이에요.",
  ],
  [
    "이름을 「방장」으로 지은 참가자는 방장과 따로 센다",
    [host, guest(1, "방장")],
    "이 게임 전에 2번 시작하지 못했어요. 빠진 사람은 방장 1번, 방장님 1번이에요.",
  ],
])("%s", (_, folds, text) => {
  expect(foldTally(folds)).toBe(text);
});
