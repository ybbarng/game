import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 「나누기와 뒤집기의 여러 경우」(minhwatu/learn/turn-lessons.ts)와 「약 알아보기」(yakname-lessons.ts).
 * 정답·숫자·개념·지름길은 단위 시험(turn-lessons.test.ts·yakname-lessons.test.ts)이 본다.
 * 여기서는 뒤집기 문제 그림이 바닥·낼 카드·뒤집을 카드 줄, 다시 섞기 그림이 처음 깐 바닥 한 줄, 약 알아보기 그림이 내 먹은 패의
 * 종류마다 한 줄이고 그림 위에 인원(과 「기본 규칙」)을 보이는지, 설명·물음·풀이 글이 화면을 넘치지 않고 낱말 경계에서 줄이
 * 바뀌는지, 문제를 끝까지 풀어 단원을 마치는지 세 화면 크기로 본다.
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

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();
const caption = (page: Page) => page.locator("[data-picture-caption]");

async function open(page: Page, summary: RegExp) {
  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page.getByRole("button", { name: summary }).click();
}

/** 정답을 골라 맞았는지 보고, 풀이 글을 본 뒤 넘어간다 */
async function solve(page: Page, option: string, what: string) {
  await page.getByRole("button", { name: option, exact: true }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
  await noOverflow(page);
  await allBreakAtSpaces(page, what);
  await next(page);
}

const FLIP_ROWS = ["바닥", "낼 카드", "뒤집을 카드"];

/** 문제 차례대로: 정답 보기, 그림 줄 이름(그림이 없으면 null), 그림 위 글 */
const TURN: readonly [string, string[] | null, string | null][] = [
  ["2장", FLIP_ROWS, "셋이서"],
  ["20장", null, null],
  ["4장", FLIP_ROWS, "셋이서"],
  ["지우", null, null],
  ["2장", FLIP_ROWS, "셋이서"],
  ["다시 섞어 나눠요", ["처음 깐 바닥"], "셋이서"],
  ["8장", FLIP_ROWS, "넷이서"],
  ["10장", null, null],
  ["6장", FLIP_ROWS, "둘이서"],
  ["하준", null, null],
  ["5장", null, null],
  ["다시 섞어 나눠요", ["처음 깐 바닥"], "둘이서"],
  ["나", null, null],
  ["8장", null, null],
];

test("민화투 나누기와 뒤집기: 설명 둘, 뒤집기 그림은 세 줄, 다시 섞기는 처음 깐 바닥 한 줄, 열네 문제를 풀어 단원을 마친다", async ({
  page,
}, info) => {
  await open(page, /뒤집은 카드가 같은 달일 때/);
  await expect(
    page.getByRole("heading", { name: "나누기와 선" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "나누기와 선 설명");
  await noOverflow(page);
  await next(page);
  await expect(
    page.getByRole("heading", { name: "뒤집은 카드가 같은 달일 때" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "뒤집기 설명");
  await noOverflow(page);
  await next(page);

  for (const [k, [answer, rows, top]] of TURN.entries()) {
    if (rows) {
      expect(await rowLabels(page), `${k + 1}번 문제 그림`).toEqual(rows);
      await expect(caption(page)).toHaveText(top as string);
    } else await expect(picture(page)).toHaveCount(0);
    if (k === 0) {
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath("turn-flip-question.png"),
        fullPage: true,
      });
    }
    await solve(page, answer, `${k + 1}번 문제 풀이`);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

const YAK_ANSWERS = [
  "풍약",
  "홍단",
  "40점",
  "초단",
  "약 없음",
  "비약",
  "90점",
  "청단",
] as const;

test("민화투 약 알아보기: 내 먹은 패를 종류마다 한 줄로, 그림 위에 인원과 「기본 규칙」, 여덟 문제를 풀어 단원을 마친다", async ({
  page,
}, info) => {
  await open(page, /먹은 패에서 약을 찾고/);
  await expect(
    page.getByRole("heading", { name: "약 알아보기" }),
  ).toBeVisible();
  await allBreakAtSpaces(page, "약 알아보기 설명");
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("yakname-explain.png"),
    fullPage: true,
  });
  await next(page);

  for (const [k, answer] of YAK_ANSWERS.entries()) {
    if (answer.endsWith("점")) await expect(picture(page)).toHaveCount(0);
    else {
      const labels = await rowLabels(page);
      expect(labels.every((l) => ["광", "열끗", "띠", "피"].includes(l))).toBe(
        true,
      );
      await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
    }
    if (k === 0) {
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath("yakname-question.png"),
        fullPage: true,
      });
    }
    await solve(page, answer, `${k + 1}번 문제 풀이`);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
