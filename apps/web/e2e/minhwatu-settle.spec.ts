import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 「판 점수」 세 단원(minhwatu/learn/settle-lessons.ts). 정답·숫자·개념은 단위 시험(settle-lessons.test.ts)이 본다.
 * 여기서는 판 끝 그림이 사람마다 광·열끗·띠·피 네 줄로 48장을 모두 보이는지(넷이서면 열여섯 줄), 빈 줄은 「없음」인지,
 * 그림 위에 인원과 「기본 규칙」을 보이는지, 줄이 많아도 화면을 넘치지 않고 설명·물음·풀이 글이 낱말 경계에서 줄이 바뀌는지 세 화면 크기로 본다.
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
const cards = (page: Page) => picture(page).locator("[data-picture-card]");

const rowsOf = (...names: string[]) =>
  names.flatMap((n) => ["광", "열끗", "띠", "피"].map((k) => `${n} ${k}`));

async function open(page: Page, summary: string) {
  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await lessonButton(page, summary).click();
}

test("민화투 판 점수 카드와 본: 세 사람 열두 줄에 48장(빈 줄은 「없음」), 넷이서는 열여섯 줄도 넘치지 않고 끝까지 풀면 단원을 마친다", async ({
  page,
}, info) => {
  await open(page, "카드 점수에서 본을 뺀다");
  await expect(
    page.getByRole("heading", { name: "판 점수와 본" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "판 점수와 본 설명");
  await noOverflow(page);
  await next(page);

  expect(await rowLabels(page)).toEqual(rowsOf("내", "지우", "하준"));
  await expect(cards(page)).toHaveCount(48);
  await expect(caption(page)).toHaveText("셋이서");
  // 내 먹은 패에 광이 없다: 내 광 줄은 카드 없이 「없음」
  const myGwang = picture(page)
    .locator("div", { has: page.getByText("내 광", { exact: true }) })
    .last();
  await expect(myGwang.locator("[data-picture-empty]")).toHaveText("없음");
  await expect(myGwang.locator("[data-picture-card]")).toHaveCount(0);
  await noOverflow(page);
  await answer(page, "+20점");
  await allBreakAtSpaces(page, "본 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("base-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["+40점", "−10점"]) {
    await answer(page, option);
    await next(page);
  }

  // 넷이서: 네 사람 열여섯 줄
  expect(await rowLabels(page)).toEqual(rowsOf("내", "지우", "하준", "서연"));
  await expect(cards(page)).toHaveCount(48);
  await expect(caption(page)).toHaveText("넷이서");
  await noOverflow(page);
  await answer(page, "+5점");
  await allBreakAtSpaces(page, "넷이서 본 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("base-four-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["−30점", "+15점"]) {
    await answer(page, option);
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

test("민화투 판 점수 약 주고받기: 그림 위에 인원과 「기본 규칙」, 약 설명과 풀이는 낱말 경계에서 줄이 바뀐다", async ({
  page,
}, info) => {
  await open(page, "한 사람이 약을 이룬 판");
  await allBreakAtSpaces(page, "약 단원 첫 설명");
  await next(page);
  await expect(
    page.getByRole("heading", { name: "약 주고받기" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "약 주고받기 설명");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-rules.png"),
    fullPage: true,
  });
  await next(page);

  await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
  await answer(page, "+40점");
  await allBreakAtSpaces(page, "약 받기 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yak-receive-answer.png"),
    fullPage: true,
  });
  await next(page);
  await answer(page, "−35점");
  await allBreakAtSpaces(page, "약 내기 문제");
  await page.screenshot({
    path: info.outputPath("yak-pay-answer.png"),
    fullPage: true,
  });
});

test("민화투 판 점수 약이 여럿: 약 둘을 받는 풀이와 사오동 문제 풀이가 넘치지 않는다", async ({
  page,
}, info) => {
  await open(page, "여러 약을 함께 센다");
  await next(page);
  await expect(
    page.getByRole("heading", { name: "약이 여럿이면" }),
  ).toBeVisible();
  await next(page);
  await answer(page, "+125점");
  await allBreakAtSpaces(page, "약 둘 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yaks-multi-answer.png"),
    fullPage: true,
  });
  await next(page);
  await answer(page, "+150점");
  await next(page);
  await answer(page, "+30점");
  await allBreakAtSpaces(page, "사오동 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yaks-saodong-answer.png"),
    fullPage: true,
  });
});
