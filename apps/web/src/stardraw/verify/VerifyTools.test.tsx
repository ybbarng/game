// @vitest-environment jsdom
import type { CheckItem, WalkedLedger } from "@game/stardraw-core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { LedgerCheckResult } from "./check";
import { LedgerCheck } from "./VerifyTools";

type OnRound = (done: number, total: number) => void;
const check = vi.hoisted(() => ({
  result: null as unknown,
  /** 있으면 바로 끝내지 않고 이것이 끝날 때까지 기다린다 */
  run: null as ((onRound: OnRound) => Promise<unknown>) | null,
}));
vi.mock("./check", () => ({
  SERVER_API: "/stardraw-api",
  checkServerLedger: async ({ onRound }: { onRound: OnRound }) =>
    check.run ? check.run(onRound) : check.result,
}));

afterEach(() => {
  document.body.innerHTML = "";
  check.run = null;
});

async function open() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(<LedgerCheck />));
  const live = host.querySelector("[data-live-box]") as HTMLElement;
  return {
    host,
    live,
    button: host.querySelector("button") as HTMLButtonElement,
    progress: () => host.querySelector("[data-check-progress]"),
    press: () => act(async () => host.querySelector("button")?.click()),
    leave: () => act(async () => root.unmount()),
  };
}

function resultOf(
  stopped: boolean,
  items: CheckItem[] = [],
): LedgerCheckResult {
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
  return {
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
}

async function screenOf(
  stopped: boolean,
  items: CheckItem[] = [],
): Promise<string> {
  check.result = resultOf(stopped, items);
  const screen = await open();
  await screen.press();
  const text = screen.host.textContent ?? "";
  await screen.leave();
  return text;
}

/** 손으로 진행시키고 끝내는 검사 */
function heldCheck() {
  let step: OnRound = () => {};
  let resolve: (result: LedgerCheckResult) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<LedgerCheckResult>((done, failed) => {
    resolve = done;
    reject = failed;
  });
  let started = 0;
  check.run = (onRound) => {
    started++;
    step = onRound;
    return promise;
  };
  return {
    started: () => started,
    step: (done: number, total: number) => act(async () => step(done, total)),
    finish: (result: LedgerCheckResult) => act(async () => resolve(result)),
    fail: (message: string) => act(async () => reject(new Error(message))),
  };
}

it("검사하는 동안 몇 회차까지 봤는지 보이고, 그 숫자는 알리는 상자에 넣지 않는다", async () => {
  const held = heldCheck();
  const screen = await open();
  await screen.press();
  expect(screen.button.disabled).toBe(true);
  expect(screen.progress()).toBeNull();
  await held.step(1234, 4135);
  expect(screen.progress()?.textContent).toBe("1,234 / 4,135회차");
  expect(screen.progress()?.closest("[aria-live]")).toBeNull();
  expect(screen.live.textContent).toBe("");
  await held.finish(resultOf(false));
  expect(screen.progress()).toBeNull();
  expect(screen.button.disabled).toBe(false);
  expect(screen.live.textContent).toBe("모든 확인을 통과했습니다");
  await screen.leave();
});

it("단추를 잇달아 두 번 눌러도 검사는 한 번만 돈다", async () => {
  const held = heldCheck();
  const screen = await open();
  await act(async () => {
    screen.button.click();
    screen.button.click();
  });
  expect(held.started()).toBe(1);
  await held.finish(resultOf(false));
  await screen.leave();
});

it("다른 화면에 다녀와도 하던 검사가 이어지고, 떠난 사이에 끝난 결과도 보인다", async () => {
  const held = heldCheck();
  const before = await open();
  await before.press();
  await held.step(1, 3);
  await before.leave();
  await held.step(2, 3);

  const back = await open();
  expect(back.progress()?.textContent).toBe("2 / 3회차");
  expect(back.button.disabled).toBe(true);
  await back.leave();
  await held.finish(resultOf(false));

  const last = await open();
  expect(last.host.querySelector("[data-check-result]")).not.toBeNull();
  expect(last.button.disabled).toBe(false);
  expect(held.started()).toBe(1);
  await last.leave();
});

it("도중에 실패하면 까닭을 알리고, 앞에 했던 검사의 결과를 남겨 두지 않는다", async () => {
  check.result = resultOf(false);
  const screen = await open();
  await screen.press();
  expect(screen.host.querySelector("[data-check-result]")).not.toBeNull();

  const held = heldCheck();
  await screen.press();
  await held.step(2, 3);
  expect(screen.host.querySelector("[data-check-result]")).toBeNull();
  await held.fail("회차 파일을 받지 못했습니다");
  expect(screen.live.textContent).toBe("회차 파일을 받지 못했습니다");
  expect(screen.progress()).toBeNull();
  expect(screen.host.querySelector("[data-check-result]")).toBeNull();
  expect(screen.button.disabled).toBe(false);
  await screen.leave();
});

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
    return /규칙에 어긋나는 곳이 있습니다|모든 확인을 통과했습니다|확인한 항목은.*?건너뜀 \d+/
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
