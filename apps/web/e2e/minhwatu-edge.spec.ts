import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 「나누기와 뒤집기의 여러 경우」(minhwatu/learn/turn-lessons.ts)와 「약 알아보기」(yakname-lessons.ts).
 * 정답·숫자·개념·지름길은 단위 시험(turn-lessons.test.ts·yakname-lessons.test.ts)이 본다.
 * 여기서는 뒤집기 문제 그림이 바닥·낼 카드·뒤집을 카드 줄, 다시 섞기와 여러 먹은 패 고르기 그림이 가·나·다 줄, 약 알아보기
 * 그림이 내 먹은 패의 종류마다 한 줄이고 그림 위에 인원(과 「기본 규칙」)을 보이는지, 설명·물음·풀이 글이 화면을 넘치지 않고
 * 낱말 경계에서 줄이 바뀌는지, 문제를 끝까지 풀어 단원을 마치는지 세 화면 크기로 본다.
 * 문제 차례·정답은 기록(minhwatu/learn/edge-problems.json)을 따른다. 기록을 다시 고르면 아래 목록도 고친다.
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

const FLIP = ["바닥", "낼 카드", "뒤집을 카드"];
const TAGS2 = ["가", "나"];
const TAGS3 = ["가", "나", "다"];

/** 문제 차례대로: 정답 보기, 그림 줄 이름(그림이 없으면 null), 그림 위 글 */
const TURN: readonly [string, string[] | null, string | null][] = [
  ["하준", null, null],
  ["가", TAGS3, "둘이서"],
  ["2장", FLIP, "셋이서"],
  ["2장", FLIP, "둘이서"],
  ["20장", null, null],
  ["2장", FLIP, "둘이서"],
  ["나", TAGS2, "둘이서"],
  ["하준", null, null],
  ["6장", FLIP, "셋이서"],
  ["4장", FLIP, "넷이서"],
  ["10장", null, null],
  ["6장", FLIP, "넷이서"],
  ["5장", null, null],
  ["나", TAGS2, "넷이서"],
  ["2장", FLIP, "셋이서"],
  ["서연", null, null],
  ["2장", FLIP, "둘이서"],
  ["2장", FLIP, "넷이서"],
  ["8장", null, null],
  ["0장", FLIP, "넷이서"],
  ["지우", null, null],
  ["4장", FLIP, "둘이서"],
  ["가", TAGS2, "둘이서"],
  ["4장", FLIP, "넷이서"],
  ["지우", null, null],
  ["하준", null, null],
  ["서연", null, null],
  ["나", null, null],
];

test("민화투 나누기와 뒤집기: 설명 둘, 뒤집기 그림은 세 줄, 다시 섞기는 가·나·다 바닥, 스물여덟 문제를 풀어 단원을 마친다", async ({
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
    // 뒤집기(첫 문제)·선·다시 섞기 문제를 한 장씩 찍는다
    if (k === 0 || k === 2 || k === 5) {
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath(`turn-question-${k + 1}.png`),
        fullPage: true,
      });
    }
    await solve(page, answer, `${k + 1}번 문제 풀이`);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

const KIND_ROWS = ["광", "열끗", "띠", "피"];
const NONE = "약을 이룬 패가 없어요";
const BASIC = "셋이서 · 기본 규칙";

/** 문제 차례대로: 정답 보기, 그림 줄 이름(「종류」면 광·열끗·띠·피 가운데 있는 것, 그림이 없으면 null) */
const YAK: readonly [string, string[] | "종류" | null][] = [
  ["가", TAGS3],
  ["초단", "종류"],
  ["20점", "종류"],
  ["60점", null],
  ["약 없음", "종류"],
  ["다", TAGS3],
  ["60점", null],
  ["가", TAGS3],
  ["홍단", "종류"],
  ["초약", "종류"],
  ["90점", null],
  [NONE, TAGS2],
  ["40점", null],
  ["30점", "종류"],
  ["30점", "종류"],
  ["나", TAGS2],
  ["30점", "종류"],
  ["가", TAGS3],
  ["나", TAGS2],
  ["초단", "종류"],
];

test("민화투 약 알아보기: 내 먹은 패는 종류마다 한 줄, 여러 먹은 패는 가·나·다 줄, 그림 위에 인원과 「기본 규칙」, 스무 문제를 풀어 단원을 마친다", async ({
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

  for (const [k, [answer, rows]] of YAK.entries()) {
    if (rows === null) await expect(picture(page)).toHaveCount(0);
    else {
      const labels = await rowLabels(page);
      if (rows === "종류")
        expect(labels, `${k + 1}번 문제 그림`).toEqual(
          KIND_ROWS.filter((l) => labels.includes(l)),
        );
      else expect(labels, `${k + 1}번 문제 그림`).toEqual(rows);
      await expect(caption(page)).toHaveText(BASIC);
    }
    // 여러 먹은 패 고르기·약 이름 문제를 한 장씩 찍는다
    if (k === 1 || k === 3) {
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath(`yakname-question-${k + 1}.png`),
        fullPage: true,
      });
    }
    await solve(page, answer, `${k + 1}번 문제 풀이`);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
