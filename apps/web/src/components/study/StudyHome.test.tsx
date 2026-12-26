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
