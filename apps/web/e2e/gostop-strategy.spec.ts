import RECORD from "../src/gostop/learn/strategy-bench.json" with {
  type: "json",
};
import { LESSON_CONCEPTS } from "../src/gostop/learn/strategy-quiz";
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 「기본 전략」 세 단원(gostop/learn/strategy-lessons.ts). 정답·숫자·개념·장면 고르기 기준은 단위 시험
 * (strategy-lessons.test.ts)이 본다. 여기서는 그림이 내 자리에서 보이는 곳마다 한 줄로 나뉘고 보기 카드 셋에만 가·나·다가
 * 붙는지, 물음·풀이 글이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지, 세 단원을 끝까지 풀 수 있는지 세 화면 크기로 본다.
 * 정답 화면 자리는 장면 고르기가 공용 셈으로 정해 기록(strategy-bench.json)에 남긴 `at`이다.
 */

/** 단원 문제의 정답 글자(기록 차례) */
const answersOf = (lesson: string) =>
  RECORD.problems
    .filter((p) =>
      (LESSON_CONCEPTS[lesson] ?? []).includes(
        p.concept as (typeof LESSON_CONCEPTS)[string][number],
      ),
    )
    .map((p) => TAGS[p.at] as string);

const next = (page: Page) =>
  page.getByRole("button", { name: "다음", exact: true }).click();

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

/** 글이 낱말(띄어쓰기) 경계나 「·」 바로 뒤에서만 줄이 바뀌었는지 본다(고정 규칙 3절) */
async function breaksAtSpaces(locator: Locator, what: string) {
  const { lines, words, lineWords } = await linesBreakAtSpaces(locator);
  const pieces = (ws: string[]) => ws.flatMap((w) => w.split(/(?<=·)/));
  expect(
    pieces(lineWords),
    `${what} 줄 ${JSON.stringify(lines)}이 낱말 중간에서 끊겼다`,
  ).toEqual(pieces(words));
}

async function allBreakAtSpaces(page: Page, what: string) {
  for (const [i, p] of (await atLeastOne(page.locator("main p"))).entries())
    await breaksAtSpaces(p, `${what} ${i + 1}째 문단`);
}

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();
const caption = (page: Page) => page.locator("[data-picture-caption]");

const ROWS = ["내 손패", "바닥", "내 먹은 패", "상대 먹은 패"];
const TAGS = ["가", "나", "다"];

async function open(page: Page, summary: string) {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await page.getByRole("button", { name: new RegExp(summary) }).click();
}

/** 설명 쪽 셋을 넘긴다(넘치지 않고 낱말 경계에서 바뀌는지 보며) */
async function explains(page: Page, titles: string[]) {
  for (const title of titles) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    await next(page);
  }
}

/** 문제를 끝까지 푼다(`shot`은 단원 id). 첫 문제는 그림 줄·가·나·다·글 줄바꿈을 보고 스크린샷을 남긴다 */
async function solveAll(page: Page, shot: string, path: (n: string) => string) {
  const answers = answersOf(shot);
  for (let k = 0; ; k++) {
    if (await page.getByText("단원 완료!").isVisible()) return k;
    expect(await rowLabels(page)).toEqual(ROWS);
    await expect(caption(page)).toHaveText("맞고");
    // 보기 카드에만 가·나(·다)가 붙는다(손패 차례대로 놓여 글자 차례는 문제마다 다르다). 보기 수는 단추 수와 같다
    const tags = await picture(page)
      .locator("[data-tag]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-tag")));
    const shown = TAGS.slice(0, tags.length);
    expect([...tags].sort()).toEqual(shown);
    for (const t of shown)
      await expect(
        page.getByRole("button", { name: t, exact: true }),
      ).toBeVisible();
    if (k === 0) await noOverflow(page);
    const answer = answers[k] as string;
    expect(shown).toContain(answer);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, `${shot} 첫 문제 풀이`);
      await page.screenshot({
        path: path(`${shot}-answer.png`),
        fullPage: true,
      });
    }
    await next(page);
  }
}

const EXPLAINS = (middle: string) => [
  "판을 보는 법",
  middle,
  "정답을 정한 방법",
];

test("고스톱 무엇을 먹을까: 설명 셋, 그림 네 줄과 가·나·다, 문제를 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "약을 끝내거나 막는 카드를 챙긴다");
  await explains(page, EXPLAINS("약을 끝내고 막기"));
  const solved = await solveAll(page, "strategy-eat", (n) =>
    info.outputPath(n),
  );
  expect(solved).toBe(answersOf("strategy-eat").length);
});

test("고스톱 바닥에 둘 때: 설명 셋, 문제를 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "먹을 카드가 없을 때");
  await explains(page, EXPLAINS("내주지 않을 카드"));
  const solved = await solveAll(page, "strategy-floor", (n) =>
    info.outputPath(n),
  );
  expect(solved).toBe(answersOf("strategy-floor").length);
});

test("고스톱 박 피하기: 설명 셋, 박 비율까지 적은 풀이도 넘치지 않고 문제를 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "박을 쓸 형편이면");
  await explains(page, EXPLAINS("피박과 광박"));
  const solved = await solveAll(page, "strategy-bak", (n) =>
    info.outputPath(n),
  );
  // 박 단원은 피박 문제만(광박은 설명 글에만, 2026-12-10)
  expect(solved).toBe(answersOf("strategy-bak").length);
  expect(solved).toBe(6);
});
