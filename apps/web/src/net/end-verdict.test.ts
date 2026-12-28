import { describe, expect, it } from "vitest";

import { judgeUnopened, type UnopenedRound } from "./end-verdict";

const FINISHED = "2판은 끝났는데 카드가 다 열리지 않아 다시 계산하지 못했어요.";
const PASS = { ok: true };
const HOST = {
  ok: false,
  seat: 0,
  reason: "방장 기기가 카드를 열어 주지 않았어요.",
};
const OMITTED = {
  ok: false,
  seat: 0,
  reason: "방장 기기가 2판의 카드를 다시 보내 주지 않았어요.",
};
const NOBODY = { ok: false, seat: null, reason: FINISHED };
const unchecked = (text: string) => ({ ok: true, unchecked: text });

/** 2판이 열리지 않아 다시 계산이 거기서 멈춘 게임 */
const judge = (more: Partial<UnopenedRound>) =>
  judgeUnopened({
    round: 2,
    gave: [],
    finished: null,
    owing: [],
    shuffling: null,
    away: [],
    stopped: [],
    oneRound: false,
    nameOf: (seat) => ["민준", "서연", "지호", "하은"][seat] ?? "",
    ...more,
  });

describe("열리지 않은 판이 있는 게임의 결과", () => {
  it.each<[string, Partial<UnopenedRound>, object]>([
    ["끝까지 치지 않은 판", { gave: [1], owing: [0, 2] }, PASS],
    ["내가 다 냈고 방장 열쇠가 없다", { gave: [2], owing: [0, 2] }, HOST],
    [
      "뒤 판에서 다 냈고 이 판의 방장 열쇠가 없다",
      { gave: [3], owing: [0] },
      HOST,
    ],
    ["끝난 판이고 방장 열쇠가 없다", { finished: FINISHED, owing: [0] }, HOST],
    [
      "새로고침한 뒤 이어 갈 수 없어 멈춘 방장의 열쇠가 없다",
      { gave: [2], owing: [0, 2], stopped: [0], away: [2] },
      unchecked("방장 기기가 판을 멈춰 2판을 확인하지 못했어요."),
    ],
    [
      "참가자 열쇠만 없다",
      { gave: [2], finished: FINISHED, owing: [3, 2] },
      unchecked(
        "지호·하은님 기기가 카드를 열어 주지 않아 2판을 확인하지 못했어요.",
      ),
    ],
    [
      "끊긴 참가자의 열쇠만 없다",
      { gave: [2], owing: [2], away: [2] },
      unchecked("지호님 연결이 끊겨 2판을 확인하지 못했어요."),
    ],
    [
      "끊긴 참가자와 이어진 참가자의 열쇠가 없다",
      { gave: [2], owing: [2, 3], away: [2] },
      unchecked(
        "지호님 연결이 끊기고 하은님 기기가 카드를 열어 주지 않아 2판을 확인하지 못했어요.",
      ),
    ],
    [
      "판을 멈춘 참가자의 열쇠만 없다",
      { gave: [2], owing: [2], stopped: [2] },
      unchecked("카드가 다 열리지 않아 2판을 확인하지 못했어요."),
    ],
    [
      "판을 멈춘 참가자와 다른 참가자의 열쇠가 없다",
      { gave: [2], owing: [2, 3], stopped: [2] },
      unchecked("하은님 기기가 카드를 열어 주지 않아 2판을 확인하지 못했어요."),
    ],
    [
      "끝까지 친 판의 내 섞은 덱이 없다",
      { finished: FINISHED, shuffling: { device: 1, atQuit: false } },
      OMITTED,
    ],
    [
      "뒤 판에서 다 냈고 이 판에서 끊긴 참가자의 섞은 덱이 없다",
      { gave: [3], shuffling: { device: 2, atQuit: false }, away: [2] },
      OMITTED,
    ],
    [
      "참가자 차례에서 다시 섞다 그만뒀다",
      { gave: [2], shuffling: { device: 1, atQuit: true } },
      unchecked(
        "서연님 기기가 카드 섞기를 마치지 못해 2판을 확인하지 못했어요.",
      ),
    ],
    [
      "끊긴 참가자 차례에서 다시 섞다 그만뒀다",
      { gave: [2], shuffling: { device: 1, atQuit: true }, away: [1] },
      unchecked("서연님 연결이 끊겨 2판을 확인하지 못했어요."),
    ],
    [
      "방장 차례에서 다시 섞다 그만뒀다",
      { gave: [2], shuffling: { device: 0, atQuit: true } },
      unchecked(
        "민준님 기기가 카드 섞기를 마치지 못해 2판을 확인하지 못했어요.",
      ),
    ],
    [
      "다시 섞다 그만뒀고 앞 조각의 방장 열쇠가 없다",
      { gave: [2], shuffling: { device: 1, atQuit: true }, owing: [0] },
      HOST,
    ],
    [
      "끝까지 친 뒤에 다시 섞다 그만둔 것처럼 꾸몄다",
      {
        gave: [2],
        finished: FINISHED,
        shuffling: { device: 1, atQuit: true },
      },
      OMITTED,
    ],
    [
      "열쇠가 다 있는데 끝난 판이 열리지 않는다",
      { finished: FINISHED },
      NOBODY,
    ],
    [
      "그만둔 게임에서 마지막으로 다시 섞은 카드만 덜 열렸다",
      { gave: [2] },
      unchecked("카드가 다 열리지 않아 2판을 확인하지 못했어요."),
    ],
  ])("%s", (_name, more, expected) => {
    expect(judge(more)).toEqual(expected);
  });

  it("한 게임이 한 판이면 판 번호를 말하지 않는다", () => {
    expect(judge({ round: 1, oneRound: true, gave: [3], owing: [1] })).toEqual(
      unchecked(
        "서연님 기기가 카드를 열어 주지 않아 이 판을 확인하지 못했어요.",
      ),
    );
  });
});
