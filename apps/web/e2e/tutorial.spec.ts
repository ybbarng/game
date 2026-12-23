import { presetRules } from "@game/mighty-engine";

import { cardLabel } from "../src/game/terms";
import { heartsCountLesson } from "../src/hearts/count-lessons";
import { heartsEndgameLesson } from "../src/hearts/endgame-lessons";
import { heartsLeadLesson } from "../src/hearts/lead-lessons";
import { heartsMoonShootLesson } from "../src/hearts/moon-shoot-lessons";
import { heartsMoonStopLesson } from "../src/hearts/moon-stop-lessons";
import {
  ODDS_LESSON_ID as HEARTS_ODDS_LESSON_ID,
  heartsOddsLesson,
} from "../src/hearts/odds-lessons";
import { heartsShapeLesson } from "../src/hearts/shape-lessons";
import { heartsVoidLesson } from "../src/hearts/void-lessons";
import {
  answerLabel,
  BURY_PICKS,
  buryScene,
  FRIEND_MISSION_PICKS,
  FRIEND_QUIZ_PICKS,
} from "../src/tutorial/basics";
import { BURY_WRONG } from "../src/tutorial/basics-book";
import { BID_COUNT_LESSON_ID } from "../src/tutorial/bid-count-lessons";
import { BID_VALUE_LESSON_ID } from "../src/tutorial/bid-value-lessons";
import { countLesson } from "../src/tutorial/count-lessons";
import { endgameLesson } from "../src/tutorial/endgame-lessons";
import { friendWhoLesson } from "../src/tutorial/friend-lessons";
import { LEAD_LESSON_ID, leadLesson } from "../src/tutorial/lead-lessons";
import { LESSONS, type Lesson } from "../src/tutorial/lessons";
import { ODDS_LESSON_ID, oddsLesson } from "../src/tutorial/odds-lessons";
import { ruffLesson } from "../src/tutorial/ruff-lessons";
import { voidLesson } from "../src/tutorial/void-lessons";
import { expect, type Page, test } from "./test";
import {
  brokenWords,
  everyPixel,
  linesBreakAtSpaces,
  openBracketSplits,
  overflowingGlue,
  renderedLines,
  suitSplits,
  tableSpills,
} from "./word-wrap";

const RULES = presetRules("standard5");

/**
 * 단원 위쪽 막대가 「지금 몇 번째 쪽인지」만큼(전체 N쪽 가운데 pageNo/N) 찼는지 잰다. 폭 전환 연출이 있어
 * 기대 폭이 될 때까지 기다린다. hwatu-learn.spec.ts에도 같은 도우미가 있다(e2e/ 공용 파일로 두면 화면 시험 전부가 돈다)
 */
async function expectLessonPage(page: Page, pageNo: number) {
  const bar = page.getByRole("progressbar", { name: "단원 쪽" });
  await expect(bar).toHaveAttribute("aria-valuenow", String(pageNo));
  const total = Number(await bar.getAttribute("aria-valuemax"));
  const fill = bar.locator("[data-lesson-progress-fill]");
  await expect
    .poll(
      async () => {
        const [f, t] = await Promise.all([
          fill.boundingBox(),
          bar.boundingBox(),
        ]);
        return f && t ? f.width / t.width : -1;
      },
      { message: `${total}쪽 가운데 ${pageNo}번째 쪽 막대 폭` },
    )
    .toBeCloseTo(pageNo / total, 2);
  return total;
}

async function prepare(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    localStorage.setItem(
      "mighty-settings",
      JSON.stringify({ state: { speed: 1.6, sound: false }, version: 0 }),
    );
  });
}

async function next(page: Page, times = 1) {
  for (let i = 0; i < times; i++)
    await page.getByRole("button", { name: "다음", exact: true }).click();
}

/** 내 차례가 오면 그 카드를 낸다. 겹친 카드는 왼쪽 위 모서리를 누른다 */
async function playCard(page: Page, label: string) {
  await expect(page.getByText("낼 카드를 고르세요")).toBeVisible({
    timeout: 20_000,
  });
  await page
    .getByRole("button", { name: label, exact: true })
    .click({ position: { x: 8, y: 8 } });
}

test("튜토리얼: 설명·퀴즈·미션을 거쳐 단원을 끝낸다", async ({
  page,
}, info) => {
  await prepare(page);
  // 시간은 그대로 흐르되, "머무는지"를 볼 때 실제로 기다리지 않고 시계를 건너뛴다
  await page.clock.install();
  await page.goto("/mighty");
  await page.getByRole("button", { name: /마이티 배우기/ }).click();
  await expect(page.getByText(`0/${LESSONS.length}`)).toBeVisible();

  // 1단원: 설명 세 쪽과 퀴즈 두 개. 위쪽 막대는 다섯 쪽 가운데 지금 쪽만큼 찬다
  await page.getByRole("button", { name: /마이티는 어떤 게임/ }).click();
  for (let p = 1; p <= 3; p++) {
    expect(await expectLessonPage(page, p)).toBe(5);
    await next(page);
  }
  await expectLessonPage(page, 4);
  await page.getByRole("button", { name: "♥9" }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
  await next(page);
  await expectLessonPage(page, 5);
  await page.getByRole("button", { name: "야당" }).click();
  await next(page);
  await expect(page.getByText("단원 완료!")).toBeVisible();
  await expectLessonPage(page, 5);
  await page.getByRole("button", { name: "단원 목록으로" }).click();
  await expect(page.getByText(`1/${LESSONS.length}`)).toBeVisible();

  // 2단원: 틀리면 다시 풀고, 미션은 실패하면 다시 한다.
  await page.getByRole("button", { name: /턴 이기기/ }).click();
  await next(page, 2);
  await page.getByRole("button", { name: "♠A" }).click();
  await expect(page.getByText("아쉬워요")).toBeVisible();
  await page.getByRole("button", { name: "다시 풀기" }).click();
  await page.getByRole("button", { name: "♥K" }).click();
  await next(page);
  await page.getByRole("button", { name: "미션 시작" }).click();

  await expect(page.getByText("이 턴을 이기세요")).toBeVisible();
  // 게임 중에도 용어 사전을 열 수 있다.
  await page.getByRole("button", { name: "설정" }).click();
  await page.getByRole("button", { name: /용어 사전/ }).click();
  await expect(
    page
      .getByRole("dialog", { name: "용어 사전" })
      .getByText("기루다", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "닫기" }).click();
  await playCard(page, "♥5");
  await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
    timeout: 10_000,
  });
  await page.getByRole("button", { name: "다시 하기" }).click();

  await playCard(page, "♥A");
  await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
    timeout: 10_000,
  });
  // 안내 상자는 사라지지 않고 머문다(1.5초를 실제로 기다리지 않고 시계를 건너뛴다).
  await page.clock.fastForward(1500);
  await expect(
    page.getByRole("button", { name: "다음", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/tutorial-${info.project.name}.png`,
  });
  await next(page);
  await expect(page.getByText("단원 완료!")).toBeVisible();
  await page.getByRole("button", { name: "단원 목록으로" }).click();
  await expect(page.getByText(`2/${LESSONS.length}`)).toBeVisible();
});

test("용어 사전: 가장 좁은 휴대폰에서도 뜻풀이가 낱말 중간이나 여는 괄호 앞에서 갈리지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await prepare(page);
  await page.goto("/mighty");
  await page.getByRole("button", { name: /마이티 배우기/ }).click();
  await page.getByRole("button", { name: "용어 사전" }).click();
  const dialog = page.getByRole("dialog", { name: "용어 사전" });
  await expect(dialog).toBeVisible();
  const { checked, broken } = await brokenWords(dialog.locator("dt, dd"));
  expect(checked).toBeGreaterThan(30);
  expect(broken).toEqual([]);
  // 「다른 말」 줄(「프(마프는 …」, 「둘노(노기루다 …」)도 앞 낱말과 괄호를 묶는다
  const aside = dialog.getByText(/^다른 말:.*\(/).first();
  const splits = await openBracketSplits(aside, everyPixel(180, 270));
  expect(splits.checked).toBeGreaterThan(0);
  expect(splits.split).toEqual([]);
});

/** 판 기록 표: 모든 카드가 제 칸 안에 있고, 화면이 옆으로 넘치지 않는다 */
async function recordFits(page: Page, what: string) {
  await expect(page.locator("[data-trick-record]")).not.toHaveCount(0);
  const spilled = await page.evaluate(() => {
    const out: string[] = [];
    // 고른 보기의 이어지는 판까지 표가 둘일 수 있다
    for (const cell of document.querySelectorAll(
      "[data-trick-record] :is(td, th)",
    )) {
      const c = cell.getBoundingClientRect();
      // 글자마다 상자를 잰다. 화면 읽기용 글(sr-only)은 자리를 차지하지 않아 뺀다
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest(".sr-only")) continue;
        const text = document.createRange();
        text.selectNodeContents(node);
        const t = text.getBoundingClientRect();
        if (t.left < c.left - 0.5 || t.right > c.right + 0.5)
          out.push(node.textContent ?? "");
      }
    }
    // 「조커」 칩과 무늬가 든 칩의 높이가 다르면 한 사람의 손만 줄이 어긋난다
    const heights = [
      ...document.querySelectorAll("[data-trick-record] [data-card-chip]"),
    ].map((chip) => Math.round(chip.getBoundingClientRect().height));
    if (new Set(heights).size > 1)
      out.push(`카드 높이 ${[...new Set(heights)].join("·")}px`);
    // 표 위 글에서 줄 첫머리에 온 항목의 「·」(앞 12px)는 상자 왼쪽 밖이라 보이지 않는다
    for (const list of document.querySelectorAll("[data-record-facts]")) {
      const edge = list.parentElement?.getBoundingClientRect().left ?? 0;
      let top = Number.NEGATIVE_INFINITY;
      for (const item of list.children) {
        const box = item.getBoundingClientRect();
        if (box.top > top + 1 && Math.abs(box.left + 12 - edge) > 0.5)
          out.push(`줄 첫머리 「·」: ${item.textContent}`);
        top = box.top;
      }
    }
    if (document.documentElement.scrollWidth > window.innerWidth)
      out.push("화면 가로 넘침");
    return out;
  });
  expect(spilled, what).toEqual([]);
}

/** 무늬 뒤 줄바꿈을 잴 문단: 쪽 제목과 그 문단에만 있는 글(단원마다 하나씩) */
const SUIT_LINES: Record<string, string> = {
  "마이티·조커·조커콜 카드": "예요. 조커콜 카드는",
  "마이티가 없는 사람": "이 판을 볼게요.",
  "내가 넘긴 카드": "이 판을 볼게요.",
  "따라 내지 않으면 없는 무늬": "지호에게 없는 것은",
  "야당의 기루다부터 빼기": "앞에서 본 판의",
  "같은 편이 이기면 점수 싣기": "앞에서 본 판이에요.",
  "지는 턴에 버릴 카드": "이 판의 기루다는",
  "간을 맞지 않을 카드 고르기": "이 판의 기루다는",
  "남에게 없는 무늬": "지호만 더 가지고",
  "마지막까지 남길 낮은 카드": "이 판은 내가 선이고",
  "낮은 카드로 선 넘기기": "뒤 두 턴에는",
  "마이티를 프렌드로 불렀을 때": "이 판의 프렌드 카드는",
  "♠Q를 낼 수밖에 없을 때": "낼 수밖에 없게 만드는 것을",
  "♠Q가 버려지지 않을 카드 고르기": "이 판에서 못 본",
  "문 슛을 노릴 패": "이 패는",
  "내가 먹어서 막기": "앞에서 본 판이에요. 지호가",
};

/** 줄바꿈을 잴 짧은 셈식: 쪽 제목과 그 쪽의 한 문단에만 있는 식 */
const FORMULA_LINES: Record<string, string> = {
  "남은 사람을 칸으로 셈하기": "8 ÷ 15,",
  "넘긴 카드가 차지한 칸": "2 ÷ 10,",
  "시작할 무늬가 없는 사람이 있을 때": "9 ÷ 19,",
};

/** 표 없이 글로만 된 설명 쪽. 여기 없는 쪽에서 표가 빠지면 실패한다 */
const NO_TABLE = [
  "한눈에 정리",
  "프렌드 카드가 있을 수 있는 사람",
  "확실한 것과 짐작",
  "실패해도 노리는 까닭",
  "그만둘 때",
];

/**
 * 줄바꿈을 견줄 조각. 무늬는 그림이고 글자는 너비 없이 숨어 있어(SuitIcon) 앞줄 끝에 붙은 것으로 잰다. 무늬 글자는 빼고
 * 견준다. 「·」 뒤는 줄이 바뀌어도 되는 자리다
 */
const pieces = (words: string[]) =>
  words
    .flatMap((w) => w.split(/(?<=·)/))
    .map((w) => w.replace(/[♠◆♥♣]/g, ""))
    .filter(Boolean);

/** 보기 단추. 무늬 기호는 그림으로 그려져 읽는 이름에서 「·」 뒤에 빈칸이 붙는다 */
const optionButton = (page: Page, option: string) =>
  page.getByRole("button", {
    name: new RegExp(
      `^${option.replace(/[()]/g, "\\$&").replaceAll("·", "· ?")}$`,
    ),
  });

/** 판 기록 표로 푸는 단원과 그 게임의 주소·배우기 단추 */
const RECORD_LESSONS = [
  { path: "/mighty", learn: /마이티 배우기/, lesson: leadLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: ruffLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: countLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: voidLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: oddsLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: friendWhoLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: endgameLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsLeadLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsShapeLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsCountLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsVoidLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsOddsLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsEndgameLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsMoonShootLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsMoonStopLesson() },
];

/** 지난 턴 기록 표로 푸는 단원을 쪽마다 보며 끝까지 푼다. 휴대폰은 가장 좁은 폭(320px)으로 본다 */
async function finishRecordLesson(
  page: Page,
  project: string,
  { path, learn, lesson }: (typeof RECORD_LESSONS)[number],
) {
  await prepare(page);
  if (project === "phone-portrait")
    await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(path);
  await page.getByRole("button", { name: learn }).click();
  await page.getByRole("button", { name: new RegExp(lesson.title) }).click();
  let suitsChecked = 0;
  let wrongTried = false;
  for (const [i, step] of lesson.steps.entries()) {
    const what = `${i + 1}쪽`;
    await expectLessonPage(page, i + 1);
    // 점수로 따지는 설명과 문제는 턴 기록 대신 점수판을 보인다
    const board = step.kind !== "mission" && step.scene !== undefined;
    if (board) await expect(page.locator("[data-scene]")).toBeVisible();
    // 글로만 된 설명 쪽(NO_TABLE), 점수판을 보이는 쪽, 확률 단원에서 두던 판이 아닌 것(나눠 받은 패, 셈하는 법, 딜미스)과 마이티 첫 턴을
    // 다루는 쪽만 표가 없다. 다른 쪽에서 표가 빠지면 실패한다
    const table = !(
      board ||
      (step.kind === "explain" && NO_TABLE.includes(step.title)) ||
      ([ODDS_LESSON_ID, HEARTS_ODDS_LESSON_ID, LEAD_LESSON_ID].includes(
        lesson.id,
      ) &&
        !("record" in step))
    );
    if (!table)
      await expect(page.locator("[data-trick-record]")).toHaveCount(0);
    else await recordFits(page, what);
    if (step.kind === "explain") {
      await expect(
        page.getByRole("heading", { name: step.title }),
      ).toBeVisible();
      for (const p of await page.locator("main p").all()) {
        const { words, lineWords } = await linesBreakAtSpaces(p);
        expect(pieces(lineWords), what).toEqual(pieces(words));
        // 셈식을 묶은 자리는 더 좁은 칸에서도 넘치지 않는다
        if (/\d [÷×+−=] \d/.test(words.join(" "))) {
          const glue = await overflowingGlue(p, [160, 200, 240]);
          expect(glue.checked, what).toBeGreaterThan(0);
          expect(glue.over, what).toEqual([]);
        }
      }
      // 무늬 그림과 뒤 끗수·조사가 갈리는지는 무늬가 많은 문단에서 폭을 1px씩 바꿔 잰다(「◆ / A예요」)
      const suitText = SUIT_LINES[step.title];
      if (suitText) {
        const line = page.locator("main p", { hasText: suitText });
        const suits = await suitSplits(line, everyPixel(120, 320));
        suitsChecked += suits.checked;
        expect(suits.split).toEqual([]);
      }
      // 짧은 셈식은 「8 / ÷ 15」로 갈리지 않는다. 갈리는 폭은 30px쯤 이어지므로 8px씩 바꿔 잰다
      const formula = FORMULA_LINES[step.title];
      if (formula) {
        const line = page.locator("main p", { hasText: formula });
        for (let width = 120; width <= 320; width += 8) {
          await line.evaluate((el, px) => {
            el.style.maxWidth = `${px}px`;
          }, width);
          const lines = await renderedLines(line);
          expect(lines.join("|"), `${width}px`).toContain(formula);
        }
        await line.evaluate((el) => {
          el.style.maxWidth = "";
        });
      }
    }
    await page.screenshot({
      path: `test-results/${lesson.id}-${String(i + 1).padStart(2, "0")}-${project}.png`,
      fullPage: true,
    });
    if (step.kind === "quiz") {
      // 「몇 %일까요?」가 「% / 일까요?」로도 「몇 / %일까요?」로도 갈리지 않는다
      if (step.question.includes("몇 %")) {
        const lines = await renderedLines(page.locator("main h2"));
        expect(lines.join("|"), what).toContain("몇 %일까요?");
      }
      const tables = page.locator("[data-trick-record]");
      if (step.outcomes && !wrongTried) {
        // 틀린 카드를 고르면 그 카드 뒤로 판이 어떻게 무너지는지 표로 보이고, 다시 풀 수 있다
        wrongTried = true;
        const wrong = step.answer === 0 ? 1 : 0;
        await optionButton(page, step.options[wrong] as string).click();
        await expect(page.getByText("아쉬워요")).toBeVisible();
        await expect(tables).toHaveCount(2);
        await expect(tables.last()).toContainText(
          step.outcomes[wrong]?.record.facts[0] as string,
        );
        await recordFits(page, `${what} 틀린 풀이`);
        await page.screenshot({
          path: `test-results/${lesson.id}-${String(i + 1).padStart(2, "0")}-wrong-${project}.png`,
          fullPage: true,
        });
        await page.getByRole("button", { name: "다시 풀기" }).click();
        await expect(tables).toHaveCount(1);
      }
      await optionButton(page, step.options[step.answer] as string).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await expect(tables).toHaveCount(!table ? 0 : step.outcomes ? 2 : 1);
      if (table) await recordFits(page, `${what} 풀이`);
      await page.screenshot({
        path: `test-results/${lesson.id}-${String(i + 1).padStart(2, "0")}-solved-${project}.png`,
        fullPage: true,
      });
    }
    await next(page);
  }
  expect(suitsChecked, "무늬 줄바꿈을 잰 자리").toBeGreaterThan(0);
  await expect(page.getByText("단원 완료!")).toBeVisible();
}

for (const entry of RECORD_LESSONS)
  test(`${entry.path} 「${entry.lesson.title}」: 지난 턴 기록 표가 좁은 휴대폰에서도 칸 안에 들고, 문제를 모두 풀어 단원을 마친다`, async ({
    page,
  }, info) => {
    await finishRecordLesson(page, info.project.name, entry);
  });

/** 글과 카드로만 푸는 단원. 미션이 있으면 미션 쪽까지 간다(미션은 다른 시험과 단위 시험이 본다) */
const TEXT_LESSONS = LESSONS.filter((l) =>
  [
    "mighty",
    "jokerCall",
    "election",
    "declarer",
    "score",
    BID_COUNT_LESSON_ID,
    BID_VALUE_LESSON_ID,
  ].includes(l.id),
);

for (const lesson of TEXT_LESSONS)
  test(`「${lesson.title}」: 문제를 모두 풀고, 글은 좁은 휴대폰에서도 낱말 경계에서만 줄이 바뀐다`, async ({
    page,
  }, info) => {
    await finishTextLesson(page, info.project.name, lesson);
  });

async function finishTextLesson(page: Page, project: string, lesson: Lesson) {
  await prepare(page);
  if (project === "phone-portrait")
    await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/mighty");
  await page.getByRole("button", { name: /마이티 배우기/ }).click();
  // 단추에는 「4. 조커콜 조커콜로 …」처럼 제목과 요약이 함께 든다. 제목 글자로 고른다
  await page
    .getByRole("button")
    .filter({ has: page.getByText(lesson.title, { exact: true }) })
    .click();
  for (const [i, step] of lesson.steps.entries()) {
    const shot = (solved = "") =>
      page.screenshot({
        path: `test-results/${lesson.id}-${String(i + 1).padStart(2, "0")}${solved}-${project}.png`,
        fullPage: true,
      });
    await expectLessonPage(page, i + 1);
    if (step.kind === "mission") {
      await expect(
        page.getByRole("button", { name: "미션 시작" }),
      ).toBeVisible();
      return;
    }
    const table = page.locator("[data-number-table] table");
    await expect(table).toHaveCount(step.table ? 1 : 0);
    if (step.table)
      expect(await tableSpills(table), `${i + 1}쪽 표`).toEqual([]);
    if (step.kind === "explain") {
      await expect(
        page.getByRole("heading", { name: step.title }),
      ).toBeVisible();
      for (const p of await page.locator("main p").all()) {
        const { words, lineWords } = await linesBreakAtSpaces(p);
        expect(pieces(lineWords), `${i + 1}쪽`).toEqual(pieces(words));
        const { over } = await overflowingGlue(p, [160, 200, 240]);
        expect(over, `${i + 1}쪽`).toEqual([]);
      }
      await shot();
    } else {
      await shot();
      await optionButton(page, step.options[step.answer] as string).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await shot("-solved");
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
}

/** 묻기 차례: 고른 카드 3장을 누르고 확정한다 */
async function bury(page: Page, cards: readonly string[]) {
  await expect(page.getByText(/버릴 카드/).first()).toBeVisible({
    timeout: 20_000,
  });
  for (const label of cards)
    await page
      .getByRole("button", { name: label, exact: true })
      .click({ position: { x: 8, y: 8 } });
  await expect(page.getByText("(3/3)")).toBeVisible();
  await page.getByRole("button", { name: /로 확정$/ }).click();
}

/** 프렌드 차례: 빠른 단추 하나를 누르고 확정한다 */
async function callFriend(page: Page, quick: string | RegExp) {
  await expect(
    page.getByRole("heading", { name: /프렌드를 정하세요/ }),
  ).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: quick, exact: true }).click();
  await page.getByRole("button", { name: "확정", exact: true }).click();
}

async function missionSucceeds(page: Page) {
  await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
    timeout: 10_000,
  });
}

test("초급 정석: 7단원 묻기 미션 셋과 8단원 프렌드 퀴즈 셋·미션 하나를 정석대로 풀어 단원을 끝낸다", async ({
  page,
}, info) => {
  await prepare(page);
  await page.goto("/mighty");
  await page.getByRole("button", { name: /마이티 배우기/ }).click();

  // 7단원: 설명 둘, 퀴즈 둘, 3장 버리기 미션, 정석 설명, 정석 묻기 미션 셋
  await page.getByRole("button", { name: /바닥 카드 받기와 3장 묻기/ }).click();
  await next(page, 2);
  await page.getByRole("button", { name: "17", exact: true }).click();
  await next(page);
  await optionButton(page, "외칠 수 있지만 조커가 나오지 않아요").click();
  await next(page);
  await page.getByRole("button", { name: "미션 시작" }).click();
  await bury(page, ["♣4", "♥3", "♣8"]);
  await missionSucceeds(page);
  await next(page);
  await expect(page.getByText("묻기의 정석: 간 칠 자리 만들기")).toBeVisible();
  await page.screenshot({
    path: `test-results/basics-bury-explain-${info.project.name}.png`,
  });
  await next(page);
  for (const [i, p] of BURY_PICKS.entries()) {
    await page.getByRole("button", { name: "미션 시작" }).click();
    if (i === 0) {
      // 「숫자만 보기」로 묻으면 실패 글이 뜨고, 다시 하기로 같은 장면을 다시 묻는다
      const wrong = BURY_WRONG["숫자만 보기"]?.(RULES, buryScene(p)) ?? [];
      await bury(page, wrong.map(cardLabel));
      await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible(
        { timeout: 10_000 },
      );
      await expect(
        page.getByText(/간 칠 자리가 생기지 않았거나/),
      ).toBeVisible();
      await page.screenshot({
        path: `test-results/basics-bury-fail-${info.project.name}.png`,
      });
      await page.getByRole("button", { name: "다시 하기" }).click();
      // 다시 하면 앞 시도에서 묻은 카드가 바닥 카드처럼 골라져 있지 않다
      await expect(page.getByText("(0/3)")).toBeVisible({ timeout: 20_000 });
    }
    await bury(page, p.discard.map(cardLabel));
    await missionSucceeds(page);
    if (i === 0)
      await page.screenshot({
        path: `test-results/basics-bury-success-${info.project.name}.png`,
      });
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
  await page.getByRole("button", { name: "단원 목록으로" }).click();

  // 8단원: 설명, 퀴즈, 정석 설명, 정석 퀴즈 셋, 정석 미션 하나
  await page.getByRole("button", { name: /같은 편을 카드로 고르기/ }).click();
  await next(page);
  await page.getByRole("button", { name: "없다", exact: true }).click();
  await next(page);
  await expect(page.getByText("프렌드의 정석: 센 카드 차례로")).toBeVisible();
  await page.screenshot({
    path: `test-results/basics-friend-explain-${info.project.name}.png`,
  });
  await next(page);
  for (const [i, p] of FRIEND_QUIZ_PICKS.entries()) {
    await page
      .getByRole("button", { name: answerLabel(p.friend), exact: true })
      .click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    if (i === 0)
      await page.screenshot({
        path: `test-results/basics-friend-quiz-${info.project.name}.png`,
      });
    await next(page);
  }
  // 미션 하나: ③ 기루다 A(은어 보기(기본 켜짐)면 「기아」)
  expect(FRIEND_MISSION_PICKS.map((p) => p.cell)).toEqual(["aceThird"]);
  await page.getByRole("button", { name: "미션 시작" }).click();
  await callFriend(page, /^(기루다 A|기아)$/);
  await missionSucceeds(page);
  await page.screenshot({
    path: `test-results/basics-friend-mission-${info.project.name}.png`,
  });
  await next(page);
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
