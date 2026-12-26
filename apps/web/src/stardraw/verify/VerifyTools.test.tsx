// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { LedgerCheckResult } from "./check";
import { LedgerCheck } from "./VerifyTools";

const check = vi.hoisted(() => ({ result: null as unknown }));
vi.mock("./check", () => ({
  SERVER_API: "/stardraw-api",
  checkServerLedger: async () => check.result,
}));

afterEach(() => {
  document.body.innerHTML = "";
});

async function screenOf(stopped: boolean): Promise<string> {
  const result: LedgerCheckResult = {
    source: "server",
    mode: "trial",
    rounds: 1,
    tickets: 0,
    registrations: 0,
    powChecked: 0,
    head: "00".repeat(32),
    items: [],
    stopped,
    problems: [],
    skipped: [],
    directors: [],
    operations: {
      sealKey: null,
      seals: [],
      next: {
        round: 2,
        after: "00".repeat(32),
        earliestEffectiveRound: 5,
        earliestEffectiveAt: 1793340000,
      },
      directors: [],
      operations: [],
      affiliations: [],
      periods: [],
      schedulePending: false,
    },
    qualification: [],
    latestDrand: null,
    chi2: null,
  };
  check.result = result;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<LedgerCheck />));
  await act(async () => host.querySelector("button")?.click());
  const text = host.textContent ?? "";
  await act(async () => root.unmount());
  return text;
}

it("장부를 따라가지 않은 검사는 내력이 없다고도, 끝 해시가 0이라고도 적지 않는다", async () => {
  expect(await screenOf(false)).toMatch(
    /국장 패스키 지정 기록이 없습니다.*관인 기록이 아직 없습니다.*장부 끝 해시 00/,
  );
  const stopped = await screenOf(true);
  expect(stopped).toContain("닫힌 회차 1개");
  expect(stopped).not.toMatch(/내력|없습니다|장부 끝 해시/);
});
