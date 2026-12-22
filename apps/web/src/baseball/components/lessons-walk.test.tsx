// @vitest-environment jsdom
// 숫자야구 배우기 다섯 단원을 화면 그대로(LessonPlayer) 첫 쪽부터 끝까지 넘긴다. 쪽마다 제목이 차례대로 나오고, 여기
// 손으로 적은 정답 보기를 누르면 「정답이에요!」가 뜬다(답이 맞는지는 tutorial-*.test.ts가 엔진으로 따로 센다).
// 미션 판은 화면 시험(e2e/baseball.spec.ts)이 두고, 여기서는 미션 쪽이 제자리에 있는지만 보고 다음 쪽부터 다시 연다
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { LessonPlayer } from "@/components/tutorial/LessonPlayer";

import { useBaseballTutorialProgress } from "../progress";
import { BASEBALL_LESSONS } from "../tutorial";
import { baseballTutorial } from "./baseball-tutorial";

type Page =
  | { explain: string }
  /** 정답 보기 글 */
  | { quiz: string }
  | { mission: string };

const quizzes = (...answers: string[]): Page[] =>
  answers.map((quiz) => ({ quiz }));

/** 단원마다 화면에 나오는 쪽 */
const PAGES: Record<string, Page[]> = {
  goal: [
    { explain: "숨긴 수를 맞혀요" },
    { explain: "답은 스트라이크와 볼" },
    { quiz: "1S 2B" },
    { mission: "하나 남은 수" },
  ],
  out: [
    { explain: "아웃은 좋은 단서" },
    { quiz: "1·5·9" },
    { mission: "자리 찾기" },
    { explain: "답은 아홉 가지" },
    ...quizzes("768", "591", "362", "312", "156", "135", "132", "124", "123"),
    { explain: "0을 쓰는 판과 네 자리" },
    ...quizzes("720개", "72개", "3,024개", "336개", "3S 1B"),
  ],
  narrow: [
    { explain: "남은 후보 세기" },
    { quiz: "2개" },
    { mission: "둘 중 하나" },
    { explain: "답 두 개 겹쳐 읽기" },
    ...quizzes("2개", "2개", "3개", "9개", "6개", "9개"),
    ...quizzes("1개", "7개", "1개", "4개", "10개", "6개"),
    { explain: "첫 질문은 무엇이든 같다" },
    ...quizzes("252개", "480개"),
    { explain: "좋은 질문은 고르게 나눈다" },
    ...quizzes("915", "236", "132", "695", "867", "842", "218", "468"),
    ...quizzes("584", "945", "317", "185", "461", "985", "352"),
  ],
  fair: [
    { explain: "서로 맞히기" },
    { explain: "방장도 내 수를 몰라요" },
    ...quizzes("판이 끝나 내가 공개할 때", "비긴다"),
    { explain: "맞힐 확률 키우기" },
    ...quizzes("138", "213", "375", "465", "846", "981", "549", "534"),
  ],
  real: [
    { explain: "맞히는 순서" },
    { mission: "열 번 안에" },
    { explain: "후보 밖의 수 묻기" },
    ...quizzes("741", "721", "517", "946", "486"),
    ...quizzes("857", "162", "254", "621", "285"),
    { explain: "평균과 최악" },
    ...quizzes("452", "548", "342", "943", "528", "273"),
    { explain: "남은 후보 화면 쓰기" },
    { mission: "6번 안에" },
    { mission: "고수와 한 판" },
  ],
};

const open = (lessonId: string) =>
  render(
    <LessonPlayer
      tutorial={baseballTutorial}
      lessonId={lessonId}
      onExit={() => {}}
    />,
  );

/** 쪽 제목(그림이 있는 쪽은 「물음 → 답」 제목이 뒤에 하나 더 있다) */
const heading = () => screen.getAllByRole("heading")[0]?.textContent;
const next = () => fireEvent.click(screen.getByText("다음"));

afterEach(() => {
  cleanup();
  useBaseballTutorialProgress.getState().reset();
  localStorage.clear();
});

it("쪽 목록은 단원 다섯을 모두 담는다", () => {
  expect(Object.keys(PAGES)).toEqual(BASEBALL_LESSONS.map((l) => l.id));
});

it.each(Object.entries(PAGES))(
  "%s 단원을 처음부터 끝까지 넘긴다",
  (id, pages) => {
    open(id);
    const progress = () => useBaseballTutorialProgress.getState();
    for (const [i, page] of pages.entries()) {
      const bar = screen.getByRole("progressbar");
      expect(bar.getAttribute("aria-valuenow")).toBe(String(i + 1));
      expect(bar.getAttribute("aria-valuemax")).toBe(String(pages.length));
      if ("explain" in page) {
        expect(heading()).toBe(page.explain);
        next();
      } else if ("quiz" in page) {
        // 보기 글은 줄바꿈 묶음(span)으로 나뉘어 있을 수 있어 단추 전체 글로 찾는다
        const option = [...document.querySelectorAll("main button")].find(
          (b) => b.textContent === page.quiz,
        );
        if (!option)
          throw new Error(`${i + 1}쪽에 보기 「${page.quiz}」가 없다`);
        fireEvent.click(option);
        expect(
          screen.queryByText("정답이에요!"),
          `${i + 1}쪽 ${page.quiz}`,
        ).not.toBeNull();
        next();
      } else {
        expect(heading()).toBe(`미션: ${page.mission}`);
        expect(screen.queryByText("미션 시작")).not.toBeNull();
        // 미션으로 끝나는 단원(goal·real)의 「단원 완료!」는 화면 시험이 본다
        if (i === pages.length - 1) return;
        cleanup();
        progress().saveStep(id, i + 1);
        open(id);
      }
    }
    expect(heading()).toContain("단원 완료!");
    expect(progress().completed).toEqual([id]);
  },
);
