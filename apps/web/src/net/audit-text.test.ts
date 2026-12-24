import { describe, expect, it } from "vitest";

import { auditChatText, auditNotice } from "./audit-text";

const UNCHECKED =
  "손님1님 기기가 카드를 열어 주지 않아 1판을 확인하지 못했어요.";

it("끝까지 확인하지 못한 게임의 알림에는 문제가 없다는 말을 하지 않는다", () => {
  expect(
    auditNotice(
      { ok: true, unchecked: UNCHECKED },
      "공정성 확인",
      "섞기와 진행에 문제가 없어요.",
    ),
  ).toBe(`공정성 확인: ${UNCHECKED}`);
});

describe("판 끝 검증 채팅 글", () => {
  it("끝까지 확인하지 못했으면 문제없음이라고 하지 않고 까닭을 적는다", () => {
    expect(auditChatText("나", true, true, undefined, UNCHECKED)).toBe(
      `나 — 확인하지 못함: ${UNCHECKED}`,
    );
  });

  it("내 기기의 실패는 실패로 적는다", () => {
    expect(
      auditChatText("나", true, false, "방장이 내 비밀 값을 바꿨어요."),
    ).toBe("나 — 실패 ⚠ 방장이 내 비밀 값을 바꿨어요.");
  });

  it("이름이 「나」인 다른 사람의 실패 알림도 그 사람의 주장으로 적는다", () => {
    expect(auditChatText("나", false, false, "지어낸 사유예요.")).toBe(
      "나의 주장 — 실패 ⚠ 지어낸 사유예요. (내 검증과 따로 봐요)",
    );
  });
});
