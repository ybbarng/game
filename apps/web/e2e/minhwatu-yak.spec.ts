import RECORD from "../src/minhwatu/learn/yak-bench.json" with { type: "json" };
import { QUIZ_SLOT_SEED } from "../src/minhwatu/learn/yak-quiz";
import { answerSlots } from "../src/tutorial/answer-slots";
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 「약 막기와 죽은 약」(minhwatu/learn/yak-lessons.ts). 정답·숫자·개념·장면 고르기 기준은 단위 시험
 * (yak-lessons.test.ts)이 본다. 여기서는 퀴즈 그림이 사람마다 먹은 패 한 줄씩, 문제 그림이 내 손패·바닥·사람마다 먹은 패 다섯 줄로
 * 나뉘고 보기 카드에만 가·나·다가 붙는지, 물음·풀이 글이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지, 퀴즈와 문제를 끝까지
 * 풀어 미션에 닿는지 세 화면 크기로 본다. 정답 화면 자리는 공용 셈이 정한다: 퀴즈는 단원의 `statusSlots`, 문제는 장면 고르기가
 * 기록(yak-bench.json)에 남긴 `at`.
 */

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

const PILES = ["내 먹은 패", "지우 먹은 패", "하준 먹은 패"];
const TAGS = ["가", "나", "다"];
const QUIZZES = 5;

test("민화투 약 막기와 죽은 약: 설명 둘, 퀴즈 다섯(먹은 패 세 줄), 문제(다섯 줄과 가·나·다)를 끝까지 풀어 미션에 닿는다", async ({
  page,
}, info) => {
  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page.getByRole("button", { name: /죽은 약은 쫓지 않는다/ }).click();

  await expect(
    page.getByRole("heading", { name: "살아 있는 약, 죽은 약" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "죽은 약 설명");
  await noOverflow(page);
  await next(page);

  // 퀴즈: 약이 살았나(보기 셋, 정답 자리는 단원이 공용 셈으로 정한 자리. 단원 `statusSlots`와 같은 셈)
  const statusAt = answerSlots(
    QUIZ_SLOT_SEED,
    RECORD.quizzes.map(() => 3),
  );
  for (let k = 0; k < QUIZZES; k++) {
    expect(await rowLabels(page)).toEqual(PILES);
    await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
    const options = page.getByRole("button", { name: /이룰 수/ });
    await expect(options).toHaveCount(3);
    await options.nth(statusAt[k] as number).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "첫 퀴즈 풀이");
      await page.screenshot({
        path: info.outputPath("yak-status-answer.png"),
        fullPage: true,
      });
    }
    await next(page);
  }

  await expect(
    page.getByRole("heading", { name: "막을까, 점수를 챙길까" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "막기 설명");
  await noOverflow(page);
  await next(page);

  // 문제: 어느 카드를 낼까(보기 둘이나 셋)
  let solved = 0;
  for (let k = 0; ; k++) {
    if (await page.getByRole("heading", { name: "홍단 막기" }).isVisible())
      break;
    expect(await rowLabels(page)).toEqual(["내 손패", "바닥", ...PILES]);
    await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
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
    const answer = TAGS[RECORD.problems[k]?.at ?? -1] as string;
    expect(shown).toContain(answer);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "첫 문제 풀이");
      await page.screenshot({
        path: info.outputPath("yak-problem-answer.png"),
        fullPage: true,
      });
    }
    solved++;
    await next(page);
  }
  expect(solved).toBe(15);
  await noOverflow(page);
});
