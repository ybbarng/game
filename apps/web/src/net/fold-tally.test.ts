import { expect, it } from "vitest";

import {
  type FoldSeen,
  type FoldWitness,
  foldSeen,
  foldTally,
} from "./fold-tally";

const left = (name: string): FoldSeen => ({ gone: { name } });
const me: FoldSeen = { gone: { me: true } };

it.each<[string, FoldSeen[], string | null]>([
  ["한 번은 보이지 않는다", [left("민준")], null],
  [
    "누가 빠졌는지 모르면 횟수만 보인다",
    [{}, {}],
    "이 게임 전에 2번 시작하지 못했어요.",
  ],
  [
    "빠진 사람마다 센다",
    [left("방장"), left("민준"), {}, left("민준")],
    "이 게임 전에 4번 시작하지 못했어요. 방장이 1번, 민준이 2번 빠졌어요.",
  ],
  [
    "내가 빠진 것도 센다",
    [me, left("지호"), me],
    "이 게임 전에 3번 시작하지 못했어요. 내가 2번, 지호가 1번 빠졌어요.",
  ],
])("%s", (_, folds, text) => {
  expect(foldTally(folds)).toBe(text);
});

const HOST = 0;
const ME = 1;
const FRIEND = 2;

/** 방장·나·친구가 앉아 시작했고, 친구와 끊겼다 */
const saw = (friend: string, seen: Partial<FoldWitness> = {}): FoldWitness => ({
  seats: [
    { seat: HOST, name: "서연", kind: "host" },
    { seat: ME, name: "지호", kind: "guest" },
    { seat: FRIEND, name: friend, kind: "guest" },
    { seat: 3, name: "하준", kind: "bot" },
  ],
  mySeat: ME,
  dropped: new Set([FRIEND]),
  cutOff: false,
  ...seen,
});

it.each<[string, number | null, FoldWitness, FoldSeen]>([
  ["끊긴 것을 본 사람은 이름으로 센다", FRIEND, saw("민준"), left("민준")],
  [
    "끊긴 것을 보지 못한 사람은 이름 없이 센다",
    FRIEND,
    saw("민준", { dropped: new Set() }),
    {},
  ],
  ["나와 이름이 같은 사람은 이름 없이 센다", FRIEND, saw("지호"), {}],
  ["방장과 이름이 같은 사람은 이름 없이 센다", FRIEND, saw("서연"), {}],
  ["이름을 「방장」으로 지은 참가자는 이름 없이 센다", FRIEND, saw("방장"), {}],
  ["이름이 「나」인 친구는 이름 없이 센다", FRIEND, saw("나"), {}],
  ["이름이 「내」인 친구는 이름 없이 센다", FRIEND, saw("내"), {}],
  ["이름을 비운 친구는 이름 없이 센다", FRIEND, saw("손님"), {}],
  ["컴퓨터와 이름이 같은 것은 상관없다", FRIEND, saw("하준"), left("하준")],
  [
    "모두와 끊긴 적이 있으면 이름 없이 센다",
    FRIEND,
    saw("민준", { dropped: new Set([HOST, FRIEND]), cutOff: true }),
    {},
  ],
  [
    "방장이 새로고침했다고 알렸으면 모두와 끊겼어도 방장으로 센다",
    HOST,
    saw("민준", { dropped: new Set([HOST]), cutOff: true }),
    left("방장"),
  ],
  [
    "내가 모두와 끊겼으면 나를 센다",
    ME,
    saw("민준", { dropped: new Set([HOST, FRIEND]), cutOff: true }),
    me,
  ],
  [
    "내가 방장과만 끊겼으면 이름 없이 센다",
    ME,
    saw("민준", { dropped: new Set([HOST]) }),
    {},
  ],
  [
    "둘뿐인 방에서 끊긴 것은 누구 쪽인지 몰라 이름 없이 센다",
    ME,
    {
      seats: [
        { seat: HOST, name: "서연", kind: "host" },
        { seat: ME, name: "지호", kind: "guest" },
        { seat: FRIEND, name: "하준", kind: "bot" },
      ],
      mySeat: ME,
      dropped: new Set([HOST]),
      cutOff: true,
    },
    {},
  ],
  ["내가 끊긴 것을 모르면 이름 없이 센다", ME, saw("민준"), {}],
  ["누군지 듣지 못했으면 이름 없이 센다", null, saw("민준"), {}],
])("%s", (_, seat, witness, seen) => {
  expect(foldSeen(seat, witness)).toEqual(seen);
});
