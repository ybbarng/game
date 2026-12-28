import { describe, expect, it } from "vitest";

import { isWellFormed } from "./host-message-shape";

const lobby = {
  game: "mighty",
  ruleCode: "10110",
  started: false,
  seats: [
    { seat: 0, name: "방장", kind: "host", connected: true },
    { seat: 1, name: "철수", kind: "guest", connected: true, peerId: "p1" },
  ],
};
const LONG = "가".repeat(201);
const line = { id: "c1", seat: 0, name: "방장", text: "안녕하세요" };
const report = { t: "auditReport", seat: 1, name: "철수", ok: true };

describe("받은 메시지의 모양", () => {
  it.each([
    ["환영", { t: "welcome", seat: 1, token: "test-seat" }],
    ["대기실", { t: "lobby", lobby }],
    [
      "암호화방 대기실",
      {
        t: "lobby",
        lobby: {
          ...lobby,
          fair: { group: "r255" },
          botLevel: 1,
          botPlan: 3,
          roomPlan: 2,
        },
      },
    ],
    [
      "끝내기 투표 중인 대기실",
      { t: "lobby", lobby: { ...lobby, endVote: { votes: [{ seat: 1 }] } } },
    ],
    ["시작", { t: "started", commitments: [{ seat: 0, hash: "ab" }] }],
    ["화면", { t: "snapshot", view: { phase: "play" }, events: [] }],
    ["거절", { t: "rejected", error: "차례가 아니에요." }],
    ["채팅", { t: "chat", message: line }],
    ["한 판 더", { t: "rematch", gameNo: 2 }],
    ["검증 결과", report],
    [
      "누군지 모르는 부정 알림",
      {
        t: "incident",
        reporter: 1,
        seat: null,
        reason: "섞기 증명이 틀렸어요.",
      },
    ],
    ["꽉 찬 방", { t: "full" }],
  ])("%s 메시지를 받는다", (_name, message) => {
    expect(isWellFormed(message)).toBe(true);
  });

  it.each([
    ["빈 대기실", { t: "lobby", lobby: null }],
    [
      "자리가 빈 대기실",
      { t: "lobby", lobby: { ...lobby, seats: [null, lobby.seats[1]] } },
    ],
    [
      "이름이 글이 아닌 대기실",
      {
        t: "lobby",
        lobby: { ...lobby, seats: [{ seat: 0, name: {}, kind: "host" }] },
      },
    ],
    ["약속이 없는 시작", { t: "started" }],
    ["빈 화면", { t: "snapshot", view: null, events: [] }],
    ["사건이 없는 화면", { t: "snapshot", view: { phase: "play" } }],
    ["글이 아닌 거절", { t: "rejected", error: { toString: 1 } }],
    ["글이 아닌 채팅", { t: "chat", message: { ...line, text: {} } }],
    ["번호가 없는 한 판 더", { t: "rematch", gameNo: null }],
    ["까닭이 글이 아닌 검증 결과", { ...report, ok: false, reason: [] }],
    ["항목이 빈 지난 메시지", { t: "fpRelay", items: [null] }],
  ])("%s 메시지는 받지 않는다", (_name, message) => {
    expect(isWellFormed(message)).toBe(false);
  });

  const [seat] = lobby.seats;
  it.each<[string, object]>([
    ["규칙 글이 긴", { ruleCode: LONG }],
    ["컴퓨터 단계가 긴", { botLevel: LONG }],
    ["계획 번호가 긴", { botPlan: LONG }],
    ["약속 번호가 긴", { roomPlan: LONG }],
    ["방 종류가 긴", { fair: { group: LONG } }],
    ["이름이 긴", { seats: [{ ...seat, name: LONG }] }],
    ["자리 종류가 긴", { seats: [{ ...seat, kind: LONG }] }],
    ["연결 이름이 긴", { seats: [{ ...seat, peerId: LONG }] }],
    ["지문이 긴", { seats: [{ ...seat, print: LONG }] }],
    ["지문이 다른 꼴인", { seats: [{ ...seat, print: "sha-256 AB:CD" }] }],
    ["자리가 스물이 넘는", { seats: Array(21).fill(seat) }],
    ["자리 번호가 스물이 넘는", { seats: [{ ...seat, seat: 20 }] }],
  ])("%s 대기실 메시지는 받지 않는다", (_name, part) => {
    const message = { t: "lobby", lobby: { ...lobby, ...part } };
    expect(isWellFormed(message)).toBe(false);
  });

  it.each<[string, { t: string } & Record<string, unknown>]>([
    [
      "약속이 긴 시작",
      { t: "started", commitments: [{ seat: 0, hash: LONG }] },
    ],
    [
      "약속이 스물이 넘는 시작",
      { t: "started", commitments: Array(21).fill({ seat: 0, hash: "ab" }) },
    ],
    ["토큰이 긴 환영", { t: "welcome", seat: 1, token: LONG }],
    ["까닭이 긴 거절", { t: "rejected", error: "안 돼요.", why: LONG }],
  ])("%s 메시지는 받지 않는다", (_name, message) => {
    expect(isWellFormed(message)).toBe(false);
  });

  it.each(["seed", "audit"])(
    "%s는 모양이 틀려도 버리지 않는다(읽지 못한 것을 실패로 알린다)",
    (t) => {
      expect(isWellFormed({ t })).toBe(true);
    },
  );
});
