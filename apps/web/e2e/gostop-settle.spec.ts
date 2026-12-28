import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 「정산」 세 단원(gostop/learn/settle-lessons.ts). 정답·숫자·개념은 단위 시험(settle-lessons.test.ts)이 본다.
 * 여기서는 판 끝 그림이 사람마다 종류별 줄을 나누고 진 사람의 빈 줄을 「없음」으로 보이는지, 그림 위에 인원·국진 설정을 보이는지,
 * 셋이서 하는 문제처럼 줄이 많아도 화면을 넘치지 않고 물음·풀이 글이 낱말 경계에서 줄이 바뀌는지 세 화면 크기로 본다.
 */

const next = (page: Page) =>
  page.getByRole("button", { name: "다음", exact: true }).click();

const lessonButton = (page: Page, summary: string) =>
  page.getByRole("button", { name: new RegExp(summary) });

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

/** 보기를 골라 정답인지 보고 넘어간다 */
async function answer(page: Page, option: string) {
  await page.getByRole("button", { name: option, exact: true }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
}

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();
const caption = (page: Page) => page.locator("[data-picture-caption]");

const OPEN = async (page: Page, summary: string) => {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await lessonButton(page, summary).click();
};

test("고스톱 정산 박: 사람마다 먹은 패 줄, 진 사람 빈 줄은 「없음」, 국진 문제는 그림 위에 설정을 보인다", async ({
  page,
}, info) => {
  await OPEN(page, "진 사람마다 박을 보고 센다");
  await expect(page.getByRole("heading", { name: "정산과 박" })).toBeVisible();
  await allBreakAtSpaces(page, "정산과 박 설명");
  await noOverflow(page);
  for (let i = 0; i < 3; i++) await next(page);

  // 첫 문제(피박): 나는 먹은 패가 있는 종류만, 상대는 네 종류 모두
  expect(await rowLabels(page)).toEqual([
    "내 열끗",
    "내 띠",
    "내 피",
    "상대 광",
    "상대 열끗",
    "상대 띠",
    "상대 피",
  ]);
  await expect(caption(page)).toHaveText("맞고");
  await answer(page, "20점");
  await allBreakAtSpaces(page, "피박 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("bak-pibak-answer.png"),
    fullPage: true,
  });
  await next(page);

  // 진 사람 쌍피: 피 줄에 「쌍」 도장 카드가 보이고, 피박이 아니다
  await expect(
    picture(page).locator('[data-picture-card="12d"]'),
  ).toBeVisible();
  await answer(page, "10점");
  await allBreakAtSpaces(page, "진 사람 쌍피 문제");
  await page.screenshot({
    path: info.outputPath("bak-ssang-answer.png"),
    fullPage: true,
  });
  await next(page);

  // 광박: 상대 광 줄은 카드 없이 「없음」
  const gwangRow = picture(page)
    .locator("div", { has: page.getByText("상대 광", { exact: true }) })
    .last();
  await expect(gwangRow.locator("[data-picture-empty]")).toHaveText("없음");
  await expect(gwangRow.locator("[data-picture-card]")).toHaveCount(0);
  await answer(page, "14점");
  await page.screenshot({
    path: info.outputPath("bak-gwangbak-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["7점", "18점"]) {
    await answer(page, option);
    await next(page);
  }

  // 진 사람 국진: 그림 위에 인원과 국진 설정
  await expect(caption(page)).toHaveText("맞고 · 국진은 유리하게");
  await answer(page, "10점");
  await allBreakAtSpaces(page, "국진 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("bak-gukjin-answer.png"),
    fullPage: true,
  });
});

test("고스톱 정산 셋이서: 세 사람 줄이 넘치지 않고, 독박 풀이는 몫마다 셈한다", async ({
  page,
}, info) => {
  await OPEN(page, "독박이면 누가 얼마를 내는지 센다");
  await allBreakAtSpaces(page, "셋이서 설명");
  await noOverflow(page);
  await next(page);

  expect(await rowLabels(page)).toEqual([
    "내 열끗",
    "내 띠",
    "지우 광",
    "지우 열끗",
    "지우 띠",
    "지우 피",
    "하준 광",
    "하준 열끗",
    "하준 띠",
    "하준 피",
  ]);
  await expect(caption(page)).toHaveText("셋이서");
  await noOverflow(page);
  await answer(page, "24점");
  await allBreakAtSpaces(page, "독박 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("three-dokbak-answer.png"),
    fullPage: true,
  });
  await next(page);
  await answer(page, "0점");
  await next(page);

  // 둘 다 고를 불렀을 때: 나중에 부른 하준이 독박
  await expect(caption(page)).toHaveText("셋이서");
  await answer(page, "32점");
  await allBreakAtSpaces(page, "나중에 부른 사람 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("three-dokbak-last-answer.png"),
    fullPage: true,
  });
});

test("고스톱 정산 고·흔들기·나가리: 총통 문제는 처음 받은 내 손패를 보인다", async ({
  page,
}, info) => {
  await OPEN(page, "점수에 붙는 덤과 배수를 센다");
  await allBreakAtSpaces(page, "정산과 고 덤 설명");
  await noOverflow(page);
  for (let i = 0; i < 3; i++) await next(page);
  for (const option of [
    "9점",
    "14점",
    "28점",
    "9점",
    "14점",
    "16점",
    "12점",
    "36점",
  ]) {
    await answer(page, option);
    await next(page);
  }
  expect(await rowLabels(page)).toEqual(["내 손패"]);
  await expect(picture(page).locator("[data-picture-card]")).toHaveCount(10);
  await answer(page, "20점");
  await allBreakAtSpaces(page, "총통 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("double-chongtong-answer.png"),
    fullPage: true,
  });
});
