// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { useOmokStudyProgress } from "@/omok/progress";

import { StudyHome } from "./StudyHome";

afterEach(cleanup);

it("묶음 소개는 줄을 나눈 곳마다 문단이 된다", () => {
  const set = (id: string, summary: string) => ({
    id,
    title: id,
    summary,
    puzzleIds: [`${id}-1`],
  });
  render(
    <StudyHome
      title="수 배우기"
      background=""
      sets={[
        set("한 문단", "다섯을 만들어요."),
        set("두 문단", "내가 흑이에요.\n금지가 풀려요."),
      ]}
      progress={useOmokStudyProgress}
      onOpen={() => {}}
      onBack={() => {}}
    />,
  );
  const paragraphs = (name: string) =>
    [
      ...within(screen.getByRole("region", { name })).getAllByRole("paragraph"),
    ].map((p) => p.textContent);
  expect(paragraphs("한 문단")).toEqual(["다섯을 만들어요."]);
  expect(paragraphs("두 문단")).toEqual(["내가 흑이에요.", "금지가 풀려요."]);
});

// 2026-12-28 체스 전술 문제를 바꾸고 빼면서: 이 기기에 남은 옛 번호의 기록이 진도에 섞이지 않아야 한다
it("뺀 문제의 옛 기록은 푼 수에 들지 않고, 바꾼 문제는 안 푼 문제로 나오며, 지금 문제를 다 풀면 끝난다", () => {
  const solved = { solvedAt: 1, misses: 0 };
  const show = (ids: readonly string[]) => {
    cleanup();
    useOmokStudyProgress.setState({
      records: Object.fromEntries(ids.map((id) => [id, solved])),
    });
    render(
      <StudyHome
        title="수 배우기"
        background=""
        // 옛 묶음은 set-1~5였다. 3번은 빼고 4번은 새 문제 6번으로 바꿨다
        sets={[
          {
            id: "set",
            title: "묶음",
            summary: "소개예요.",
            puzzleIds: ["set-1", "set-2", "set-6", "set-5"],
          },
        ]}
        progress={useOmokStudyProgress}
        onOpen={() => {}}
        onBack={() => {}}
      />,
    );
    const card = within(screen.getByRole("region", { name: "묶음" }));
    return {
      count: card.getByText(/^\d+\/\d+$/).textContent,
      cells: card
        .getAllByRole("button", { name: /번/ })
        .map((b) => b.getAttribute("aria-label")),
    };
  };
  const old = ["set-1", "set-2", "set-3", "set-4", "set-5"];
  expect(show(old)).toEqual({
    count: "3/4",
    cells: ["묶음 1번 (풂)", "묶음 2번 (풂)", "묶음 3번", "묶음 4번 (풂)"],
  });
  expect(show([...old, "set-6"]).count).toBe("4/4");
  useOmokStudyProgress.setState({ records: {} });
});
