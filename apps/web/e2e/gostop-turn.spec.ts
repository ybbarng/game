import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 「한 차례」 세 단원(gostop/learn/turn-lessons.ts). 정답·숫자·개념은 단위 시험(turn-lessons.test.ts)이 보고,
 * 미션의 정답·실수는 tutorial.test.ts가 엔진으로 둔다.
 * 여기서는 그림이 바닥·낼 카드·뒤집을 카드 줄로 나뉘는지, 피를 묻는 문제에 상대마다 피 줄(없으면 「없음」)이 있는지,
 * 그림 위에 인원을 보이는지, 긴 보기 단추와 물음·풀이 글이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지,
 * 고르기 미션을 실제 판에서 끝까지 할 수 있는지 세 화면 크기로 본다.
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

test("고스톱 한 차례 피 받기: 바닥·낼 카드·뒤집을 카드 줄과 상대마다 피 줄, 피가 없으면 「없음」", async ({
  page,
}, info) => {
  await OPEN(page, "상대에게서 피를 몇 장 받는지 센다");
  await expect(page.getByRole("heading", { name: "피 받기" })).toBeVisible();
  await allBreakAtSpaces(page, "피 받기 설명");
  await noOverflow(page);
  for (let i = 0; i < 3; i++) await next(page);

  // 뻑: 먹는 카드 수를 묻는 문제는 피 줄이 없다
  expect(await rowLabels(page)).toEqual(["바닥", "낼 카드", "뒤집을 카드"]);
  await expect(caption(page)).toHaveText("맞고");
  await answer(page, "0장");
  await allBreakAtSpaces(page, "뻑 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("special-ppeok-answer.png"),
    fullPage: true,
  });
  await next(page);

  // 쪽: 받는 피를 묻는 문제는 상대 피 줄이 있다
  expect(await rowLabels(page)).toEqual([
    "바닥",
    "낼 카드",
    "뒤집을 카드",
    "상대 피",
  ]);
  await answer(page, "1장");
  await allBreakAtSpaces(page, "쪽 문제");
  await page.screenshot({
    path: info.outputPath("special-jjok-answer.png"),
    fullPage: true,
  });
  await next(page);
  for (const option of ["1장", "1장", "2장", "1장", "0장", "2장", "1장"]) {
    await answer(page, option);
    await next(page);
  }

  // 상대에게 피가 없다: 상대 피 줄은 카드 없이 「없음」
  const piRow = picture(page)
    .locator("div", { has: page.getByText("상대 피", { exact: true }) })
    .last();
  await expect(piRow.locator("[data-picture-empty]")).toHaveText("없음");
  await expect(piRow.locator("[data-picture-card]")).toHaveCount(0);
  await answer(page, "0장");
  await allBreakAtSpaces(page, "피가 없는 상대 문제");
  await page.screenshot({
    path: info.outputPath("special-no-pi-answer.png"),
    fullPage: true,
  });
  await next(page);

  // 셋이서: 두 상대의 피 줄
  expect(await rowLabels(page)).toEqual([
    "바닥",
    "낼 카드",
    "뒤집을 카드",
    "지우 피",
    "하준 피",
  ]);
  await expect(caption(page)).toHaveText("셋이서");
  await answer(page, "2장");
  await allBreakAtSpaces(page, "두 상대 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("special-three-answer.png"),
    fullPage: true,
  });
});

test("고스톱 한 차례 고·스톱을 묻는 때: 긴 보기 단추가 넘치지 않고, 마지막 차례 물음·풀이가 낱말 경계에서 바뀐다", async ({
  page,
}, info) => {
  await OPEN(page, "점수가 나면 언제 묻는지");
  await allBreakAtSpaces(page, "고·스톱을 묻는 때 설명");
  await noOverflow(page);
  for (let i = 0; i < 2; i++) await next(page);

  expect(await rowLabels(page)).toEqual(["바닥", "낼 카드", "뒤집을 카드"]);
  for (const option of [
    "고·스톱을 물어요",
    "묻지 않고 스톱해 이겨요",
    "다음 사람 차례예요",
    "나가리로 끝나요",
  ])
    await expect(
      page.getByRole("button", { name: option, exact: true }),
    ).toBeVisible();
  await noOverflow(page);
  await answer(page, "묻지 않고 스톱해 이겨요");
  await allBreakAtSpaces(page, "마지막 차례 문제");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("gostop-last-turn-answer.png"),
    fullPage: true,
  });
  await next(page);
  await answer(page, "다음 사람 차례예요");
  await next(page);
  await expect(caption(page)).toHaveText("셋이서");
  await answer(page, "고·스톱을 물어요");
  await next(page);
  await answer(page, "나가리로 끝나요");
  await allBreakAtSpaces(page, "나가리 문제");
  await page.screenshot({
    path: info.outputPath("gostop-nagari-answer.png"),
    fullPage: true,
  });
});

test("고스톱 한 차례 짝이 둘·셋일 때: 설명 셋, 문제 일곱 뒤 고르기 미션에서 광을 골라 성공한다", async ({
  page,
}, info) => {
  await OPEN(page, "바닥에 같은 달이 둘·셋일 때");
  await allBreakAtSpaces(page, "판 나누기와 선 설명");
  await noOverflow(page);
  for (let i = 0; i < 3; i++) await next(page);
  for (const option of [
    "4장",
    "0장",
    "고르지 않고 먹어요",
    "바닥 카드를 골라요",
    "6장",
    "0장",
    "고르지 않고 먹어요",
  ]) {
    await answer(page, option);
    await noOverflow(page);
    await next(page);
  }
  await page.getByRole("button", { name: "미션 시작" }).click();
  const card = page.locator('section[aria-label="내 손패"] [data-card="08q"]');
  await card.click();
  await card.click();
  const prompt = page.getByRole("dialog", { name: "먹을 카드 고르기" });
  await expect(prompt).toBeVisible({ timeout: 10_000 });
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("cases-choose-mission.png"),
    fullPage: true,
  });
  await prompt.locator('[data-card="08g"]').click();
  await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
    timeout: 10_000,
  });
});
