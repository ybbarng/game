// @vitest-environment jsdom
import { pointAt, SIZE } from "@game/omok-engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useOmokStudyProgress } from "../progress";
import {
  choicesOf,
  reviveHint,
  revivePrompt,
  reviveSolved,
  reviveWrong,
} from "../revive";
import { REVIVE_LINE, REVIVE_PUZZLES } from "../revive-puzzles";
import { OmokReviveScreen } from "./OmokReviveScreen";

vi.mock("@/game/ui-sound", () => ({ playUiCue: () => {} }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = (id: string) =>
  render(<OmokReviveScreen id={id} onExit={() => {}} onOpen={() => {}} />);
const board = () => screen.getByRole("img", { name: /^오목 판/ });
const key = (name: string) => fireEvent.keyDown(board(), { key: name });
const record = (id: string) => useOmokStudyProgress.getState().records[id];
/** 화살표로 겨눈다(첫 화살표는 한가운데를 겨눈다) */
const aim = (name: string) => {
  const at = pointAt(name);
  const [dx, dy] = [(at % SIZE) - 7, Math.floor(at / SIZE) - 7];
  if (!board().dataset.aim) key("ArrowLeft");
  for (let i = 0; i < Math.abs(dx); i++)
    key(dx < 0 ? "ArrowLeft" : "ArrowRight");
  for (let i = 0; i < Math.abs(dy); i++) key(dy < 0 ? "ArrowUp" : "ArrowDown");
};
const play = (name: string) => {
  aim(name);
  key("Enter");
};
const status = () => screen.getByRole("status").textContent;
const marks = (kind: "main" | "other") =>
  [...document.querySelectorAll(`[data-mark="${kind}"]`)].map((e) =>
    e.getAttribute("data-mark-at"),
  );
const bans = () =>
  [...document.querySelectorAll("title")].map((t) => t.textContent);

describe("되살아나는 셋 문제 화면", () => {
  it.each(REVIVE_PUZZLES.map((p) => [p.id, p] as const))(
    "%s: 고를 자리에 고리를 두르고, 오답은 까닭을 말하고, 정답이면 풀린다",
    (_id, p) => {
      open(p.id);
      expect(status()).toBe(revivePrompt(p));
      const other = choicesOf(p).filter(
        (c) => p.ask === "blocked" || c !== p.target,
      );
      expect(marks("other").sort()).toEqual([...other].sort());
      expect(marks("main")).toEqual(p.ask === "blocked" ? [] : [p.target]);

      const wrong = choicesOf(p).find((c) => c !== p.answer) as string;
      aim(wrong);
      // 겨눈 자리에 비치는 돌은 내가 둘 색이다(「백이 막은 뒤」는 흰 돌). 금지 자리에는 비치지 않는다
      const ghost = document.querySelector('circle[opacity="0.55"]');
      if (p.ask === "block")
        expect(ghost?.getAttribute("fill")).toContain("-white");
      else if (ghost) expect(ghost.getAttribute("fill")).toContain("-black");
      expect(
        screen.getByRole("button", {
          name: p.ask === "blocked" ? "여기 고르기" : "여기 두기",
        }),
      ).toBeTruthy();
      expect(record(p.id)?.solvedAt).toBeFalsy();
      key("Enter");
      expect(status()).toContain(reviveWrong(p, wrong));
      expect(document.body.textContent).toContain(reviveHint(p));
      expect(record(p.id)?.misses).toBe(1);
      fireEvent.click(screen.getByRole("button", { name: "다시 하기" }));

      const ban = `${p.target} ${p.reason} 금지`;
      expect(bans()).toContain(ban);
      play(p.answer);
      expect(status()).toContain(reviveSolved(p));
      expect(record(p.id)?.solvedAt).toBeTruthy();
      expect(marks("main")).toEqual([p.target]);
      expect(marks("other")).toEqual([]);
      // 풀고 난 판: 막힌 셋은 그대로 금지, 나머지는 ×가 사라진다
      expect(bans().includes(ban)).toBe(p.ask === "blocked");
    },
  );

  it("고리 밖을 누르면 고르라고만 알리고 틀린 것으로 치지 않는다", () => {
    const miss = vi.spyOn(useOmokStudyProgress.getState(), "miss");
    open("revive-3");
    play("H8");
    expect(status()).toBe("고를 수 있는 자리는 F1·I8·L8·M7이에요.");
    expect(screen.queryByRole("button", { name: "다시 하기" })).toBeNull();
    expect(miss).not.toHaveBeenCalled();
  });

  it("「힌트」는 정답 자리를 짚지 않고 무엇을 셀지 말한다", () => {
    open("revive-3");
    const puzzle = REVIVE_PUZZLES[2] as (typeof REVIVE_PUZZLES)[number];
    // 나중에 나오는 글이라 처음부터 있는 상자에 들어간다
    const box = document.querySelector("[data-live-box]:not(.sr-only)");
    expect(box?.textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "힌트" }));
    expect(box?.textContent).toBe(reviveHint(puzzle));
    expect(status()).toBe(revivePrompt(puzzle));
    expect(board().dataset.aim).toBeUndefined();
    expect(screen.queryByRole("button", { name: "힌트" })).toBeNull();
    expect(screen.queryByRole("button", { name: "여기 두기" })).toBeNull();
    // 정답 보기는 그대로 자리를 짚는다
    fireEvent.click(screen.getByRole("button", { name: "정답 보기" }));
    expect(board().dataset.aim).toBe(String(pointAt("L8")));
  });

  it("정답을 본 뒤에는 그 자리만 둘 수 있다", () => {
    open("revive-3");
    fireEvent.click(screen.getByRole("button", { name: "정답 보기" }));
    key("ArrowLeft");
    expect(board().dataset.aim).toBe(String(pointAt("L8")));
    fireEvent.click(screen.getByRole("button", { name: "여기 두기" }));
    expect(status()).toContain("이제 흑이 K6에 둘 수 있어요!");
  });

  it("따라 두는 장면: 백이 저절로 막고, 막혀 있던 자리에 둔 뒤 다섯으로 끝난다", () => {
    open(REVIVE_LINE.id);
    expect(bans()).toContain("G5 3·3 금지");
    const wait = () => act(() => vi.advanceTimersByTime(600));
    play("F9");
    wait();
    expect(bans().some((b) => b?.startsWith("G5"))).toBe(false);
    play("G5");
    wait();
    // 백은 두 끝 가운데 하나만 막는다. 힌트가 남은 끝을 겨눈다
    fireEvent.click(screen.getByRole("button", { name: "힌트" }));
    key("Enter");
    expect(status()).toBe("수순을 끝까지 두었어요!");
    expect(record(REVIVE_LINE.id)?.solvedAt).toBeTruthy();
  });
});
