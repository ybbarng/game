// @vitest-environment jsdom
import type { CheckItem, WalkedLedger } from "@game/stardraw-core";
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

async function screenOf(
  stopped: boolean,
  items: CheckItem[] = [],
): Promise<string> {
  const walked: WalkedLedger = {
    stopped: false,
    mode: "trial",
    head: "00".repeat(32),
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
  };
  const result: LedgerCheckResult = {
    source: "server",
    rounds: 1,
    tickets: 0,
    registrations: 0,
    powChecked: 0,
    items,
    problems: [],
    skipped: [],
    latestDrand: null,
    chi2: null,
    ...(stopped
      ? {
          stopped: true,
          mode: null,
          head: null,
          directors: null,
          operations: null,
          qualification: null,
        }
      : walked),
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
  expect(stopped).toContain("서버 장부 · 닫힌 회차 1개");
  expect(stopped).not.toMatch(/내력|없습니다|장부 끝 해시/);
});

it("큰 글은 건너뛴 항목이 있을 때만 그 수를 적고, 실패나 주의가 있으면 그대로다", async () => {
  const headline = async (...states: CheckItem["status"][]) => {
    const text = await screenOf(
      false,
      states.map((status, i) => ({ id: `${i}`, label: "항목", status })),
    );
    return /규칙에 어긋나는 곳이 있습니다|모든 확인을 통과했습니다|확인한 항목은.*건너뜀 \d+/
      .exec(text)?.[0]
      .replaceAll("\u00a0", " ");
  };
  expect(await headline("pass", "pass")).toBe("모든 확인을 통과했습니다");
  expect(await headline("pass", "skip", "skip")).toBe(
    "확인한 항목은 모두 통과했습니다 · 건너뜀 2",
  );
  expect(await headline("warn", "skip")).toBe("모든 확인을 통과했습니다");
  expect(await headline("fail", "skip")).toBe("규칙에 어긋나는 곳이 있습니다");
});

it("주의의 덧말은 위 상자에만 적고 항목 목록에서 되풀이하지 않는다", async () => {
  const text = await screenOf(false, [
    { id: "anchor", label: "앵커의 기록 해시", status: "warn", detail: "덧말" },
    { id: "chain", label: "기록 사슬", status: "pass", detail: "본 것" },
  ]);
  expect(text.split("덧말")).toHaveLength(2);
  expect(text).toContain("주의: 앵커의 기록 해시 — 덧말");
  expect(text).toContain("본 것");
});
