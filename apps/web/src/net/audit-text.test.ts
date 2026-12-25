import { describe, expect, it } from "vitest";

import { auditCaveat, auditChatText, auditNotice } from "./audit-text";

const UNCHECKED =
  "손님1님 기기가 카드를 열어 주지 않아 1판을 확인하지 못했어요.";
const FAILED = "방장이 내 비밀 값을 바꿨어요.";

describe("판 끝 검증 결과 띠의 글", () => {
  it.each([
    ["문제없음", { ok: true }, null],
    ["실패", { ok: false, reason: FAILED }, null],
    ["확인하지 못함", { ok: true, unchecked: UNCHECKED }, UNCHECKED],
    [
      "도중에 끝남",
      { ok: true, midway: true as const },
      "게임이 도중에 끝났어요. 여기까지의 기록에는 문제가 없어요.",
    ],
    [
      "도중에 끝났고 확인하지 못한 것도 있음",
      { ok: true, midway: true as const, unchecked: UNCHECKED },
      `게임이 도중에 끝났어요. ${UNCHECKED}`,
    ],
  ])("%s", (_name, result, text) => {
    expect(auditCaveat(result)).toBe(text);
  });
});

describe("게임 끝에 잠깐 띄우는 알림", () => {
  const notice = (result: Parameters<typeof auditNotice>[0]) =>
    auditNotice(result, "공정성 확인", "섞기와 진행에 문제가 없어요.");

  it("문제가 없으면 그렇게 알린다", () => {
    expect(notice({ ok: true })).toBe(
      "공정성 확인: 섞기와 진행에 문제가 없어요.",
    );
  });

  it("띠가 알리는 결과는 또 띄우지 않는다", () => {
    expect([
      notice({ ok: true, unchecked: UNCHECKED }),
      notice({ ok: true, midway: true }),
      notice({ ok: false, reason: FAILED }),
    ]).toEqual([null, null, null]);
  });
});

describe("판 끝 검증 채팅 글", () => {
  it("끝까지 확인하지 못했으면 문제없음이라고 하지 않고 까닭을 적는다", () => {
    expect(auditChatText("나", true, { ok: true, unchecked: UNCHECKED })).toBe(
      `나 — 확인하지 못함: ${UNCHECKED}`,
    );
  });

  it("도중에 끝난 게임은 도중에 끝났다고 적는다", () => {
    expect(auditChatText("민준", false, { ok: true, midway: true })).toBe(
      "민준 — 게임이 도중에 끝났어요. 여기까지의 기록에는 문제가 없어요.",
    );
  });

  it("내 기기의 실패는 실패로 적는다", () => {
    expect(auditChatText("나", true, { ok: false, reason: FAILED })).toBe(
      `나 — 실패 ⚠ ${FAILED}`,
    );
  });

  it("시작하지 못한 횟수는 내 결과에만 덧붙인다", () => {
    const result = { ok: true, folds: "이 게임 전에 2번 시작하지 못했어요." };
    expect([
      auditChatText("나", true, result),
      auditChatText("민준", false, result),
    ]).toEqual([
      "나 — 문제없음\u00a0✓ 이 게임 전에 2번 시작하지 못했어요.",
      "민준 — 문제없음\u00a0✓",
    ]);
  });

  it("이름이 「나」인 다른 사람의 실패 알림도 그 사람의 주장으로 적는다", () => {
    expect(
      auditChatText("나", false, { ok: false, reason: "지어낸 사유예요." }),
    ).toBe("나의 주장 — 실패 ⚠ 「지어낸 사유예요.」 (내 검증과 따로 봐요)");
  });

  it("다른 사람이 알린 까닭은 그 사람의 말로 읽히게 낫표로 묶는다", () => {
    const unchecked = "나를 기다리던 중에 게임이 끝나 내가 진 것으로 됐어요.";
    expect([
      auditChatText("철수", false, { ok: true, unchecked }),
      auditChatText("철수", false, { ok: true, midway: true, unchecked }),
    ]).toEqual([
      "철수 — 확인하지 못함: 「나를 기다리던 중에 게임이 끝나 내가 진 것으로 됐어요.」",
      "철수 — 게임이 도중에 끝났어요. 「나를 기다리던 중에 게임이 끝나 내가 진 것으로 됐어요.」",
    ]);
  });
});
