import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 「점수 세기」 세 단원(gostop/learn/score-lessons.ts). 정답·숫자·개념은 단위 시험(score-lessons.test.ts)이 본다.
 * 여기서는 먹은 패 그림이 갈래마다 줄을 나누고 장수를 적지 않는지, 국진이 든 문제는 그림 위에 설정 이름을 보이는지,
 * 피가 많은 문제도 화면을 넘치지 않고 풀이 글이 낱말 경계에서 줄이 바뀌는지 세 화면 크기로 본다.
 */

const next = (page: Page) =>
  page.getByRole("button", { name: "다음", exact: true }).click();

const lessonButton = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(title) });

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

/** 보기를 골라 정답인지 보고 넘어간다 */
async function answer(page: Page, option: string) {
  await page.getByRole("button", { name: option, exact: true }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
}

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();

test("고스톱 점수 세기: 먹은 패 그림은 갈래마다 줄을 나누고, 국진 문제는 그림 위에 설정 이름을 보인다", async ({
  page,
}, info) => {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await lessonButton(page, "약·국진까지 모두 더해 센다").click();
  // 고도리 · 홍단·청단·초단 · 약 카드도 함께 세기 · 국진
  // 고도리 쪽: 고도리 줄과 새가 그려진 다른 카드 줄
  expect(await rowLabels(page)).toEqual(["고도리", "다른 새"]);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-godori-explain.png"),
    fullPage: true,
  });
  await next(page);
  expect(await rowLabels(page)).toEqual(["홍단", "청단", "초단", "비띠"]);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-dan-explain.png"),
    fullPage: true,
  });
  for (let i = 0; i < 2; i++) await next(page);
  await expect(page.getByRole("heading", { name: "국진" })).toBeVisible();
  await expect(page.locator("[data-picture-caption]")).toHaveText(
    "국진은 유리하게",
  );
  for (const [i, p] of (await atLeastOne(page.locator("main p"))).entries())
    await breaksAtSpaces(p, `국진 설명 ${i + 1}째 문단`);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-gukjin-explain.png"),
    fullPage: true,
  });
  await next(page);

  // 첫 문제(고도리): 열끗 줄과 피 줄, 장수는 적지 않는다
  expect(await rowLabels(page)).toEqual(["열끗", "피"]);
  await expect(page.locator("[data-picture-caption]")).toHaveCount(0);
  await answer(page, "5점");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-godori-answer.png"),
    fullPage: true,
  });
  await next(page);
  // 고도리 새가 아닌 새 · 홍단 · 비띠 · 약 카드도 장수에 · 청단
  for (const option of ["0점", "3점", "0점", "6점", "3점"]) {
    await answer(page, option);
    await next(page);
  }

  // 국진 문제: 그림 위에 설정 이름
  await expect(page.locator("[data-picture-caption]")).toHaveText(
    "국진은 유리하게",
  );
  await answer(page, "1점");
  for (const [i, p] of (await atLeastOne(page.locator("main p"))).entries())
    await breaksAtSpaces(p, `국진 문제 ${i + 1}째 문단`);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-gukjin-answer.png"),
    fullPage: true,
  });
});

test("고스톱 점수 세기: 피가 많은 문제도 넘치지 않고, 광 단원은 광 줄을 먼저 보인다", async ({
  page,
}, info) => {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await expect(lessonButton(page, "먹은 패의 광 점수를 센다")).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("list.png"),
    fullPage: true,
  });

  await lessonButton(page, "먹은 패의 광 점수를 센다").click();
  await next(page);
  await next(page);
  expect(await rowLabels(page)).toEqual(["광", "열끗", "피"]);
  await answer(page, "0점");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("gwang-first-answer.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "단원 나가기" }).click();

  // 열끗·띠·피: 피 열한 장과 띠 여섯 장이 함께 있는 문제까지
  await lessonButton(page, "카드 수로 나는 점수를 센다").click();
  await next(page);
  await next(page);
  for (const option of [
    "0점",
    "0점",
    "1점",
    "1점",
    "0점",
    "1점",
    "2점",
    "1점",
    "4점",
    "2점",
    "3점",
  ]) {
    await answer(page, option);
    await next(page);
  }
  expect(await rowLabels(page)).toEqual(["열끗", "띠", "피"]);
  await expect(picture(page).locator("[data-picture-card]")).toHaveCount(22);
  await noOverflow(page);
  await answer(page, "5점");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("sets-many-answer.png"),
    fullPage: true,
  });
});
