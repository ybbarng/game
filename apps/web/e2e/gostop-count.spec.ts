import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 「남은 패 세기·확률」 두 단원(gostop/learn/count-lessons.ts). 정답·숫자·개념은 단위 시험(count-lessons.test.ts)이 본다.
 * 여기서는 그림이 내 자리에서 보이는 곳마다 한 줄로 나뉘는지(흔든 장면은 흔들어 보인 카드 줄까지), 그림 위에 「맞고」가 있는지,
 * 먹은 패가 많은 줄과 물음·풀이 글(분수를 곱하는 긴 풀이 포함)이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지,
 * 두 단원을 끝까지 풀 수 있는지 세 화면 크기로 본다.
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
  for (const [i, p] of (await page.locator("main p").all()).entries())
    await breaksAtSpaces(p, `${what} ${i + 1}째 문단`);
}

async function answer(page: Page, option: string) {
  await page.getByRole("button", { name: option, exact: true }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
}

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();
const caption = (page: Page) => page.locator("[data-picture-caption]");

const ROWS = ["내 손패", "바닥", "내 먹은 패", "상대 먹은 패"];
const SHAKEN_ROWS = [...ROWS, "흔들어 보인 카드"];

async function open(page: Page, summary: string) {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await page.getByRole("button", { name: new RegExp(summary) }).click();
}

test("고스톱 못 본 카드 세기: 보이는 곳마다 한 줄, 흔든 장면은 흔들어 보인 카드 줄, 문제 열을 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "달마다 아직 못 본 카드가 몇 장인지 센다");
  await expect(
    page.getByRole("heading", { name: "보이는 카드와 못 본 카드" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "보이는 카드 설명");
  await noOverflow(page);
  await next(page);
  await allBreakAtSpaces(page, "흔들어 보인 카드 설명");
  await next(page);

  // 흔들기가 없는 장면: 네 줄
  expect(await rowLabels(page)).toEqual(ROWS);
  await expect(caption(page)).toHaveText("맞고");
  await noOverflow(page);
  await answer(page, "1장");
  await allBreakAtSpaces(page, "손패 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("count-left-hand-answer.png"),
    fullPage: true,
  });
  await next(page);

  // 흔든 장면: 흔들어 보인 카드 줄이 더 있다
  expect(await rowLabels(page)).toEqual(SHAKEN_ROWS);
  await answer(page, "3장");
  await next(page);
  await answer(page, "0장");
  await next(page);
  expect(await rowLabels(page)).toEqual(SHAKEN_ROWS);
  await answer(page, "1장");
  await allBreakAtSpaces(page, "흔들어 보인 카드 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("count-left-revealed-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["3장", "2장", "1장", "0장", "2장", "1장"]) {
    await answer(page, option);
    await noOverflow(page);
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

test("고스톱 확률: 설명 셋, 분수를 곱하는 긴 풀이도 넘치지 않고 낱말 경계에서 바뀌며 문제 열넷을 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "다음 뒤집을 카드와 상대가 쥔 카드의 확률");
  await expect(
    page.getByRole("heading", { name: "못 본 카드는 어디에" }),
  ).toBeVisible();
  for (const what of [
    "못 본 카드는 어디에",
    "다음에 뒤집을 카드",
    "상대가 쥐었을 확률",
  ]) {
    await allBreakAtSpaces(page, `${what} 설명`);
    await noOverflow(page);
    await next(page);
  }

  expect(await rowLabels(page)).toEqual(ROWS);
  await answer(page, "18장");
  await next(page);
  await answer(page, "11%");
  await allBreakAtSpaces(page, "뒤집을 카드 문제");
  await page.screenshot({
    path: info.outputPath("count-odds-flip-answer.png"),
    fullPage: true,
  });
  await next(page);
  await answer(page, "15%");
  await next(page);
  // 하나도 쥐지 않았을 확률: 분수 넷을 곱하는 풀이
  await answer(page, "46%");
  await allBreakAtSpaces(page, "하나도 쥐지 않았을 확률 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("count-odds-none-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["54%", "20%", "13장", "67%", "38%"]) {
    await answer(page, option);
    await noOverflow(page);
    await next(page);
  }
  // 손패 일곱 장 장면: 분수 일곱을 곱하는 가장 긴 풀이
  await answer(page, "73%");
  await allBreakAtSpaces(page, "분수 일곱 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("count-odds-long-chain-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["23%", "57%", "23%", "58%"]) {
    await answer(page, option);
    await noOverflow(page);
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
