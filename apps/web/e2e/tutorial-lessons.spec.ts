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
import { BID_COUNT_LESSON_ID } from "../src/tutorial/bid-count-lessons";
import { BID_VALUE_LESSON_ID } from "../src/tutorial/bid-value-lessons";
import { countLesson } from "../src/tutorial/count-lessons";
import { endgameLesson } from "../src/tutorial/endgame-lessons";
import { friendWhoLesson } from "../src/tutorial/friend-lessons";
import {
  FRIEND_PLAY_LESSON_ID,
  friendPlayLesson,
} from "../src/tutorial/friend-play-lessons";
import {
  JOKER_PLAY_LESSON_ID,
  jokerPlayLesson,
} from "../src/tutorial/joker-play-lessons";
import { LEAD_LESSON_ID, leadLesson } from "../src/tutorial/lead-lessons";
import { LESSONS, type Lesson } from "../src/tutorial/lessons";
import {
  NO_TRUMP_LESSON_ID,
  noTrumpLesson,
} from "../src/tutorial/no-trump-lessons";
import { ODDS_LESSON_ID, oddsLesson } from "../src/tutorial/odds-lessons";
import { POWER_LESSON_ID, powerLesson } from "../src/tutorial/power-lessons";
import { ROOM_RULES_LESSON_ID } from "../src/tutorial/room-rules-lessons";
import { ruffLesson } from "../src/tutorial/ruff-lessons";
import { SEAT_LESSON_ID } from "../src/tutorial/seat-lessons";
import { TWO_LESSON_ID } from "../src/tutorial/two-lessons";
import { voidLesson } from "../src/tutorial/void-lessons";
import { atLeastOne } from "./at-least-one";
import {
  expect,
  type Locator,
  type Page,
  SAVE_SCREENSHOTS,
  test,
} from "./test";
import {
  everyPixel,
  overflowingGlue,
  renderedLines,
  renderedLinesAll,
  SIGN_WIDTHS,
  signSplits,
  suitSplits,
  tableSpills,
  widenText,
} from "./word-wrap";

/*
 * 마이티·하트 배우기 단원을 쪽마다 보며 끝까지 푼다. 배우기 화면의 진행(막대 폭, 틀린 뒤 다시 풀기, 미션)은
 * tutorial.spec.ts가 세 화면 크기로 본다.
 *
 * 단원 상자는 폭이 512px을 넘지 않아 PC와 휴대폰 가로의 배치가 같다. 그래서 크기마다 처음부터 다시 풀지 않고,
 * 한 번 풀면서 쪽마다 창 폭을 바꿔 두 배치를 모두 잰다(2026-12-24, docs/38 24절).
 */
const NARROW = { width: 320, height: 640 };
const WIDE = { width: 1280, height: 720 };

/** 지금 쪽을 넓은 창과 가장 좁은 휴대폰에서 본다. 창을 덜 바꾸려고 지금 창 크기부터 보고, 끝나면 다른 크기로 남는다 */
async function atBothWidths(
  page: Page,
  check: (size: "desktop" | "phone-portrait") => Promise<void>,
) {
  const sizes = [
    ["desktop", WIDE],
    ["phone-portrait", NARROW],
  ] as const;
  const wide = page.viewportSize()?.width === WIDE.width;
  for (const [size, viewport] of wide ? sizes : sizes.toReversed()) {
    if (page.viewportSize()?.width !== viewport.width)
      await page.setViewportSize(viewport);
    await check(size);
  }
}

/** 보기를 누른다. 앞서 잰 차례와 상관없이 늘 좁은 휴대폰 폭에서 누른다 */
async function press(page: Page, option: string) {
  if (page.viewportSize()?.width !== NARROW.width)
    await page.setViewportSize(NARROW);
  await optionButton(page, option).click();
}

/** 파일로 남기는 그림 이름. 화면마다 따로 남긴다 */
const shotPath = (lessonId: string, pageNo: number, size: string, tail = "") =>
  `test-results/${lessonId}-${String(pageNo).padStart(2, "0")}${tail}-${size}.png`;

async function openLesson(
  page: Page,
  entry: { path: string; learn: RegExp; lesson: { title: string } },
) {
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
  });
  await page.setViewportSize(NARROW);
  await page.goto(entry.path);
  await page.getByRole("button", { name: entry.learn }).click();
  // 단추에는 「4. 조커콜 조커콜로 …」처럼 제목과 요약이 함께 든다. 제목 글자로 고른다
  await page
    .getByRole("button")
    .filter({ has: page.getByText(entry.lesson.title, { exact: true }) })
    .click();
}

/** 지금 몇 번째 쪽인지. 막대가 그만큼 찼는지는 tutorial.spec.ts가 본다(폭 전환 0.5초를 쪽마다 기다리지 않는다) */
const expectPage = (page: Page, pageNo: number) =>
  expect(page.getByRole("progressbar", { name: "단원 쪽" })).toHaveAttribute(
    "aria-valuenow",
    String(pageNo),
  );

const next = (page: Page) =>
  page.getByRole("button", { name: "다음", exact: true }).click();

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
  "조커콜이 하는 일 두 가지": "선이 조커콜 카드를 내며",
  "조커콜 카드를 쥘 수 있는 사람 찾기": "아직 나오지 않았다면",
  "간을 맞지 않을 카드 고르기": "이 판의 기루다는",
  "남에게 없는 무늬": "지호만 더 가지고",
  "마지막까지 남길 낮은 카드": "이 판은 내가 선이고",
  "낮은 카드로 선 넘기기": "뒤 두 턴에는",
  "마이티를 프렌드로 불렀을 때": "이 판의 프렌드 카드는",
  "먼저 지고 선 되찾기": "이 판은 노기루다이고, 나는 주공이에요.",
  "다른 카드로 이기기": "이 판의 기루다는",
  "♠Q를 낼 수밖에 없을 때": "낼 수밖에 없게 만드는 것을",
  "♠Q가 버려지지 않을 카드 고르기": "이 판에서 못 본",
  "문 슛을 노릴 패": "평소처럼 높은 카드를 넘겼거나",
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
  "정리: 무엇을 부를까",
  "정리: 어떻게 둘까",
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

/** 설명 쪽의 모든 문단이 낱말 경계에서만 줄이 바뀐다 */
async function breaksAtWords(page: Page, what: string) {
  const split = (text: string) => pieces(text.split(/\s+/));
  for (const { lines, text } of await renderedLinesAll(page.locator("main p")))
    expect(lines.flatMap(split), what).toEqual(split(text));
}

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
  { path: "/mighty", learn: /마이티 배우기/, lesson: powerLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: countLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: voidLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: oddsLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: friendWhoLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: endgameLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: jokerPlayLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: noTrumpLesson() },
  { path: "/mighty", learn: /마이티 배우기/, lesson: friendPlayLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsLeadLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsShapeLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsCountLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsVoidLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsOddsLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsEndgameLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsMoonShootLesson() },
  { path: "/hearts", learn: /하트 배우기/, lesson: heartsMoonStopLesson() },
];

for (const entry of RECORD_LESSONS)
  test(`${entry.path} 「${entry.lesson.title}」: 지난 턴 기록 표가 좁은 휴대폰에서도 칸 안에 들고, 문제를 모두 풀어 단원을 마친다`, async ({
    page,
  }) => {
    await finishRecordLesson(page, entry);
  });

/** 수를 견주는 표가 있는 쪽이면 두 폭에서, 그리고 글꼴이 넓은 기기(CI)처럼 넓혀서도 표가 상자 안에 든다(2026-12-25) */
async function numberTableFits(page: Page, has: boolean, what: string) {
  const table = page.locator("[data-number-table] table");
  await expect(table).toHaveCount(has ? 1 : 0);
  if (!has) return;
  await atBothWidths(page, async (size) => {
    expect(await tableSpills(table), `${what} 표 ${size}`).toEqual([]);
  });
  // 앞서 창을 몇 번 바꿨는지와 상관없이, 더 빠듯한 좁은 폭에서 본다
  if (page.viewportSize()?.width !== NARROW.width)
    await page.setViewportSize(NARROW);
  await widenText(table);
  expect(await tableSpills(table), `${what} 표, 넓은 글꼴`).toEqual([]);
  // 표가 있는 쪽이 이어지면 같은 요소를 다시 써서, 키운 글자가 다음 쪽에 남는다
  await table.evaluate((el) => {
    for (const e of [el, ...el.querySelectorAll<HTMLElement>("*")])
      (e as HTMLElement).style.fontSize = "";
  });
}

/** 지난 턴 기록 표로 푸는 단원을 쪽마다 보며 끝까지 푼다 */
async function finishRecordLesson(
  page: Page,
  entry: (typeof RECORD_LESSONS)[number],
) {
  const { lesson } = entry;
  await openLesson(page, entry);
  let suitsChecked = 0;
  let wrongTried = false;
  for (const [i, step] of lesson.steps.entries()) {
    const what = `${i + 1}쪽`;
    const tables = page.locator("[data-trick-record]");
    await expectPage(page, i + 1);
    // 점수로 따지는 설명과 문제는 턴 기록 대신 점수판을 보인다
    const board = step.kind !== "mission" && step.scene !== undefined;
    if (board) await expect(page.locator("[data-scene]")).toBeVisible();
    // 글로만 된 설명 쪽(NO_TABLE), 점수판을 보이는 쪽, 확률 단원에서 두던 판이 아닌 것(나눠 받은 패, 셈하는 법, 딜미스)과 마이티 첫
    // 턴이나 센 카드의 규칙을 다루는 쪽만 표가 없다. 다른 쪽에서 표가 빠지면 실패한다
    const table = !(
      board ||
      (step.kind === "explain" && NO_TABLE.includes(step.title)) ||
      ([
        ODDS_LESSON_ID,
        HEARTS_ODDS_LESSON_ID,
        LEAD_LESSON_ID,
        POWER_LESSON_ID,
        JOKER_PLAY_LESSON_ID,
        NO_TRUMP_LESSON_ID,
        FRIEND_PLAY_LESSON_ID,
      ].includes(lesson.id) &&
        !("record" in step))
    );
    if (!table) await expect(tables).toHaveCount(0);
    if (step.kind === "explain")
      await expect(
        page.getByRole("heading", { name: step.title }),
      ).toBeVisible();
    await atBothWidths(page, async (size) => {
      if (table) await recordFits(page, `${what} ${size}`);
      if (step.kind === "explain") await breaksAtWords(page, `${what} ${size}`);
      // 「몇 %일까요?」가 「% / 일까요?」로도 「몇 / %일까요?」로도 갈리지 않는다
      if (step.kind === "quiz" && step.question.includes("몇 %")) {
        const lines = await renderedLines(page.locator("main h2"));
        expect(lines.join("|"), `${what} ${size}`).toContain("몇 %일까요?");
      }
      await page.screenshot({
        path: shotPath(lesson.id, i + 1, size),
        fullPage: true,
      });
    });
    if (step.kind !== "mission")
      await numberTableFits(page, step.table !== undefined, what);
    if (step.kind === "explain")
      suitsChecked += await gluedAtAnyWidth(page, step.title, what);
    if (step.kind === "quiz") {
      if (step.outcomes && !wrongTried) {
        // 틀린 카드를 고르면 그 카드 뒤로 판이 어떻게 무너지는지 표로 보이고, 다시 풀 수 있다
        wrongTried = true;
        const wrong = step.answer === 0 ? 1 : 0;
        await press(page, step.options[wrong] as string);
        await expect(page.getByText("아쉬워요")).toBeVisible();
        await expect(tables).toHaveCount(2);
        await expect(tables.last()).toContainText(
          step.outcomes[wrong]?.record.facts[0] as string,
        );
        await atBothWidths(page, async (size) => {
          await recordFits(page, `${what} 틀린 풀이 ${size}`);
          await page.screenshot({
            path: shotPath(lesson.id, i + 1, size, "-wrong"),
            fullPage: true,
          });
        });
        await page.getByRole("button", { name: "다시 풀기" }).click();
        await expect(tables).toHaveCount(1);
      }
      await press(page, step.options[step.answer] as string);
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await expect(tables).toHaveCount(!table ? 0 : step.outcomes ? 2 : 1);
      await solutionFits(page, what);
      await atBothWidths(page, async (size) => {
        if (table) await recordFits(page, `${what} 풀이 ${size}`);
        await page.screenshot({
          path: shotPath(lesson.id, i + 1, size, "-solved"),
          fullPage: true,
        });
      });
    }
    await next(page);
  }
  expect(suitsChecked, "무늬 줄바꿈을 잰 자리").toBeGreaterThan(0);
  await expect(page.getByText("단원 완료!")).toBeVisible();
}

/**
 * 문단 폭을 바꿔 재기 전에, 그 문단이 `width`까지 정말 넓어지는지 본다. 도우미는 최대 폭만 정해서, 창이 좁으면 문단이 더 넓어지지
 * 않은 채 같은 폭만 되풀이해 재고도 통과한다
 */
async function reaches(p: Locator, width: number, what: string) {
  const actual = await p.evaluate((el, px) => {
    const box = el as HTMLElement;
    box.style.maxWidth = `${px}px`;
    const { width } = box.getBoundingClientRect();
    box.style.maxWidth = "";
    return width;
  }, width);
  expect(actual, `${what} 문단 폭`).toBe(width);
}

/** 문단을 이 폭들로 바꿔 가며, 묶어 둔 자리가 넘치지 않는지 잰다. 넓은 창에서 부른다. 잰 묶음 수를 돌려준다 */
async function glueFits(p: Locator, what: string): Promise<number> {
  const widths = [160, 200, 240];
  await reaches(p, Math.max(...widths), what);
  const glue = await overflowingGlue(p, widths);
  expect(glue.over, what).toEqual([]);
  const signs = await signSplits(p, SIGN_WIDTHS);
  expect(signs.split, `${what} 줄 끝에 남은 셈 기호`).toEqual([]);
  return glue.checked;
}

/** 정답을 고른 뒤의 풀이 상자도 같은 폭들로 잰다. 상자 안쪽이라 휴대폰에서는 문단보다 24px 좁다 */
async function solutionFits(page: Page, what: string) {
  if (page.viewportSize()?.width !== WIDE.width)
    await page.setViewportSize(WIDE);
  const box = page
    .locator("main [data-live-box]")
    .filter({ hasText: "정답이에요!" });
  await glueFits(box, `${what} 풀이`);
}

/**
 * 문단 폭을 직접 바꿔 가며, 묶어 둔 자리(셈식, 무늬와 뒤 글)가 갈리거나 넘치지 않는지 잰다. 320px 창에서는 문단이 246px쯤에서 더
 * 넓어지지 않아, 문단이 320px까지 넓어지는 넓은 창에서 잰다. 잰 무늬 자리 수를 돌려준다
 */
async function gluedAtAnyWidth(
  page: Page,
  title: string,
  what: string,
): Promise<number> {
  if (page.viewportSize()?.width !== WIDE.width)
    await page.setViewportSize(WIDE);
  // 셈식을 묶은 자리는 더 좁은 칸에서도 넘치지 않는다
  for (const p of await atLeastOne(page.locator("main p")))
    if (/\d [÷×+−=] \d/.test(await p.innerText()))
      expect(await glueFits(p, what), what).toBeGreaterThan(0);
  // 짧은 셈식은 「8 / ÷ 15」로 갈리지 않는다. 갈리는 폭은 30px쯤 이어지므로 8px씩 바꿔 잰다
  const formula = FORMULA_LINES[title];
  if (formula) {
    const line = page.locator("main p", { hasText: formula });
    await reaches(line, 320, what);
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
  // 무늬 그림과 뒤 끗수·조사가 갈리는지는 무늬가 많은 문단에서 폭을 1px씩 바꿔 잰다(「◆ / A예요」)
  const suitText = SUIT_LINES[title];
  if (!suitText) return 0;
  const line = page.locator("main p", { hasText: suitText });
  await reaches(line, 320, what);
  const suits = await suitSplits(line, everyPixel(120, 320));
  expect(suits.split).toEqual([]);
  // 여는 낫표 바로 뒤에 무늬가 오는 문단(「뒤의 「♥A의 무게」에서」)을 실제로 쟀는지
  if (title === "문 슛을 노릴 패") expect(suits.opened).toBeGreaterThan(0);
  return suits.checked;
}

/** 글과 카드로만 푸는 단원. 미션이 있으면 미션 쪽까지 간다(미션은 다른 시험과 단위 시험이 본다) */
const TEXT_LESSONS = LESSONS.filter((l) =>
  [
    "mighty",
    "jokerCall",
    "election",
    "declarer",
    "score",
    ROOM_RULES_LESSON_ID,
    SEAT_LESSON_ID,
    TWO_LESSON_ID,
    BID_COUNT_LESSON_ID,
    BID_VALUE_LESSON_ID,
  ].includes(l.id),
);

for (const lesson of TEXT_LESSONS)
  test(`「${lesson.title}」: 문제를 모두 풀고, 글은 좁은 휴대폰에서도 낱말 경계에서만 줄이 바뀐다`, async ({
    page,
  }) => {
    await finishTextLesson(page, lesson);
  });

async function finishTextLesson(page: Page, lesson: Lesson) {
  await openLesson(page, { path: "/mighty", learn: /마이티 배우기/, lesson });
  for (const [i, step] of lesson.steps.entries()) {
    const what = `${i + 1}쪽`;
    await expectPage(page, i + 1);
    if (step.kind === "mission") {
      await expect(
        page.getByRole("button", { name: "미션 시작" }),
      ).toBeVisible();
      return;
    }
    // 「방마다 다른 규칙」은 방 화면과 같은 규칙 목록을 보인다
    const rules = page.locator("[data-rule-list] dl > div");
    await expect(rules).toHaveCount(step.room?.diffs.length ?? 0);
    if (step.kind === "explain")
      await expect(
        page.getByRole("heading", { name: step.title }),
      ).toBeVisible();
    // 문제 쪽은 여기서 스크린샷만 남긴다. 찍지 않는 CI에서는 쪽마다 창을 두 번 바꾸지 않는다
    if (step.kind === "explain" || SAVE_SCREENSHOTS)
      await atBothWidths(page, async (size) => {
        if (step.kind === "explain")
          await breaksAtWords(page, `${what} ${size}`);
        await page.screenshot({
          path: shotPath(lesson.id, i + 1, size),
          fullPage: true,
        });
      });
    await numberTableFits(page, step.table !== undefined, what);
    if (step.kind === "explain") {
      if (page.viewportSize()?.width !== WIDE.width)
        await page.setViewportSize(WIDE);
      for (const p of await atLeastOne(page.locator("main p")))
        await glueFits(p, what);
    } else {
      await press(page, step.options[step.answer] as string);
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await solutionFits(page, what);
      if (SAVE_SCREENSHOTS)
        await atBothWidths(page, async (size) => {
          await page.screenshot({
            path: shotPath(lesson.id, i + 1, size, "-solved"),
            fullPage: true,
          });
        });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
}
