// @vitest-environment jsdom
// 바둑 문제 화면이 글 파일(`puzzle-words.ts`)의 맞는 글을 고르는지. 글이 참인지는 puzzle-words.test.ts가 본다
import { legalPoints, pointAt } from "@game/baduk-engine";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CAPTURE_TEXT,
  KO_FIGHT_TEXT,
  LIFE_WRONG,
  lifeHint,
  RACE_TEXT,
} from "../puzzle-words";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "../puzzles";
import { eyesQuestions } from "../race-eyes-quiz";
import { PUZZLE_SIZE, puzzleState, solutionOf } from "../study";
import { BadukPuzzleScreen } from "./BadukPuzzleScreen";

vi.mock("@/game/ui-sound", () => ({ playUiCue: () => {} }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const find = (id: string) => {
  for (const set of BADUK_PUZZLE_SETS) {
    const puzzle = set.puzzles.find((p) => p.id === id);
    if (puzzle) return { set, puzzle };
  }
  throw new Error(`${id}: 문제가 없다`);
};
const open = (id: string) =>
  render(
    <BadukPuzzleScreen puzzleId={id} onExit={() => {}} onOpen={() => {}} />,
  );

/** 화살표로 왼쪽 위 끝까지 간 뒤 `at`까지 옮겨 Enter로 둔다 */
function place(at: number) {
  const board = screen.getByRole("img", { name: "바둑판, 내 차례" });
  const press = (key: string, times: number) => {
    for (let i = 0; i < times; i++) fireEvent.keyDown(board, { key });
  };
  press("ArrowLeft", PUZZLE_SIZE);
  press("ArrowUp", PUZZLE_SIZE);
  press("ArrowRight", at % PUZZLE_SIZE);
  press("ArrowDown", Math.floor(at / PUZZLE_SIZE));
  press("Enter", 1);
}

describe("바둑 문제 화면", () => {
  const life = (id: string) =>
    lifeHint(find(id).puzzle as Extract<BadukPuzzle, { kind: "life" }>);
  it.each([
    ["shapes-1", LIFE_WRONG.live, life("shapes-1")],
    ["kill-1", LIFE_WRONG.kill, life("kill-1")],
    ["narrow-1", LIFE_WRONG.kill, life("narrow-1")],
    ["race-9", RACE_TEXT.wrong, RACE_TEXT.hint],
    ["ko-threat-1", KO_FIGHT_TEXT.threat.wrong, KO_FIGHT_TEXT.threat.hint],
    ["net-1", "그 수로는 세 번 안에 따낼 수 없어요.", CAPTURE_TEXT.net.hint],
  ])("%s: 첫 수를 틀리면 그 갈래의 글과 도움말을 보인다", (id, text, hint) => {
    const { puzzle } = find(id);
    open(id);
    const wrong = legalPoints(puzzleState(puzzle)).find(
      (at) => at !== solutionOf(puzzle),
    );
    place(wrong as number);
    // 줄바꿈 묶음(`KeepJosa`)이 글을 조각내 그리므로 화면 글 전체에서 찾는다
    expect(document.body.textContent).toContain(text);
    expect(document.body.textContent).toContain(hint);
  });

  const go = "계속 두어 △ 백 무리를 따내세요.";
  const pass = `백이 쉬었어요. ${go}`;
  const fill =
    "△ 백 무리의 공배를 하나씩 메워요. 메울 자리가 여럿이면, 자리마다 흑 돌을 놓았을 때 그 돌의 활로를 세어 봐요. 이어진 흑 돌의 활로도 함께 세고, 가장 많은 자리를 골라요. 내 눈은 메우지 않아요.";
  const take = "흑 무리가 단수예요. 흑 눈 안에 들어온 백 돌을 먼저 따내요.";
  it.each([
    // 백이 흑 눈을 메우다 흑이 먼저 단수에 몰린 판
    [
      "race-eyes-5",
      [
        ["J9", go],
        ["J8", go],
        ["J6", go],
      ],
      "J7",
      take,
    ],
    // J7에 두면 백이 J8에 두어 J9를 따낸다
    ["race-eyes-5", [["J9", go]], "J7", fill],
    // 백의 빈 세 칸 눈 가운데는 E9이다
    [
      "race-eyes-7",
      [
        ["E9", go],
        ["F9", go],
        ["E8", go],
      ],
      "F9",
      fill,
    ],
    // 백이 둘 곳이 없어 쉰다
    [
      "race-eyes-9",
      [
        ["E9", go],
        ["E8", pass],
      ],
      "C9",
      fill,
    ],
  ] as const)(
    "%s: 백이 받은 뒤의 안내와 틀린 수의 도움말은 그 판에 맞는 글이다(%j 뒤 %s)",
    async (id, moves, wrong, hint) => {
      vi.useFakeTimers();
      const { set, puzzle } = find(id);
      if (puzzle.kind !== "race" || !puzzle.eyes)
        throw new Error("큰 눈이 아니다");
      open(puzzle.id);
      for (const q of eyesQuestions(
        { ...puzzle, eyes: puzzle.eyes },
        set.puzzles,
      )) {
        const named = screen.getAllByRole("button", {
          name: q.options[q.answer] as string,
        });
        fireEvent.click(named[named.length - 1] as HTMLElement);
      }
      for (const [move, follow] of moves) {
        place(pointAt(move, PUZZLE_SIZE));
        await act(() => vi.runOnlyPendingTimersAsync());
        expect(screen.getByRole("status").textContent).toBe(follow);
      }
      place(pointAt(wrong, PUZZLE_SIZE));
      expect(document.body.textContent).toContain(
        "그 수로는 백이 먼저 흑 무리를 따내요.",
      );
      expect(document.body.textContent).toContain(hint);
    },
  );
});
