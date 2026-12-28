import { heartsNormalBot } from "@game/hearts-ai";
import {
  type Action,
  createMatch,
  pendingSeats,
  step,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";

import { suitText } from "../src/game/suit-style";
import { HEARTS_LESSONS } from "../src/hearts/tutorial";
import { BID_VALUE_LESSON_ID } from "../src/tutorial/bid-value-lessons";
import { LESSONS } from "../src/tutorial/lessons";
import { REVIEW_LESSON_ID } from "../src/tutorial/review-lessons";
import {
  expectEffectInside,
  expectHandsApart,
  expectQuitPanel,
} from "./open-hands";
import { expect, type Locator, type Page, test } from "./test";
import { brokenWords, tableSpills } from "./word-wrap";

/** 표의 줄마다 이웃한 두 칸의 글자 사이가 가장 좁은 곳(px) */
const narrowestGap = (table: Locator) =>
  table.evaluate((el) => {
    const gaps: number[] = [];
    for (const row of el.querySelectorAll("tr")) {
      const texts = [...row.cells]
        .filter((cell) => cell.innerText.trim())
        .map((cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          return range.getBoundingClientRect();
        });
      texts.slice(1).forEach((text, i) => {
        gaps.push(text.left - (texts[i]?.right ?? 0));
      });
    }
    return Math.min(...gaps);
  });

/** 표가 상자 안에 들고, 칸의 낱말과 수가 갈리지 않고, 이웃한 칸의 글자가 떨어져 보인다 */
async function expectRoomyTable(table: Locator, what: string) {
  expect(await tableSpills(table), what).toEqual([]);
  expect((await brokenWords(table.locator("th, td"))).broken, what).toEqual([]);
  expect(await narrowestGap(table), `${what} 칸 사이`).toBeGreaterThan(11);
}

/** 보기 글이 정확히 그것인 단추 */
const optionOf = (page: Page, option: string) =>
  page.locator("main button").filter({
    hasText: new RegExp(`^${option.replace(/[()+?.*]/g, "\\$&")}$`),
  });

/** 중수 넷이 `seed` 판을 끝까지 두되 `at`걸음에는 `card`를 낸 복기 기록 파일. `quitAt`걸음에는 내가 게임을 그만둔다 */
function archive(seed: number, at: number, card: string, quitAt?: number) {
  let state = createMatch({ rules: WINDOWS_RULES, seed }).state;
  const log: { seat: number; action: Action }[] = [];
  while (state.round.roundPoints === null && log.length !== quitAt) {
    const seat = pendingSeats(state)[0] as number;
    const action: Action =
      log.length === at
        ? ({ type: "play", card } as Action)
        : heartsNormalBot.decide(viewOf(state, seat), { seed: log.length });
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(result.error);
    log.push({ seat, action });
    state = result.state;
  }
  if (quitAt !== undefined) log.push({ seat: 0, action: { type: "retire" } });
  const game = {
    id: `solo:${seed}`,
    game: "hearts",
    mode: "solo",
    startedAt: 1794884400000,
    updatedAt: 1794885000000,
    rules: WINDOWS_RULES,
    seed,
    log,
    seat: 0,
    seatNames: null,
    rounds: 1,
    over: quitAt !== undefined,
  };
  return {
    name: "hearts.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, games: [game] })),
  };
}

/** 자리는 단위 시험 `hearts/commentary.test.ts`의 AIM·STOP과 같다 */
const SCENES = [
  {
    what: "문 슛을 노린 수",
    file: () => archive(175, 8, "S2"),
    at: 8,
    says: "문 슛을 노려 볼 만한 패예요.",
  },
  {
    what: "남의 문 슛을 막은 수",
    file: () => archive(735, 23, "SA"),
    at: 23,
    says: "문 슛을 노린다고 보고 셈했어요.",
  },
];

for (const { what, file, at, says } of SCENES)
  test(
    `하트 다시 보기: ${what}의 해설이 가장 좁은 휴대폰에서 낱말 중간에 갈리지 않는다`,
    { tag: "@only-desktop" },
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto("/review");
      await page.getByLabel("복기 기록 파일").setInputFiles(file());
      await page.getByRole("button", { name: /하트 · 혼자/ }).click();
      await page.getByRole("button", { name: "▶ 이 판 다시 보기" }).click();
      const forward = page.getByRole("button", { name: "한 걸음 앞으로" });
      for (let k = 0; k < at; k++) await forward.click();
      await page.getByRole("button", { name: "상황판" }).click();
      const board = page.getByRole("complementary", { name: "상황판" });
      // 좁은 화면은 근거를 접어 둔다
      await board.locator("summary").click({ timeout: 15_000 });
      await expect(board).toContainText(says);
      await page.screenshot({ path: info.outputPath("hearts-review-320.png") });
      const lines = await brokenWords(board.locator("p"));
      expect(lines.checked).toBeGreaterThan(3);
      expect(lines.broken).toEqual([]);
    },
  );

test(
  "하트 다시 보기: 넷의 패를 모두 펼쳐도 좁은 휴대폰부터 PC까지 이름·패·낸 카드가 서로 가리지 않는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/review");
    await page
      .getByLabel("복기 기록 파일")
      .setInputFiles(archive(175, 8, "S2"));
    await page.getByRole("button", { name: /하트 · 혼자/ }).click();
    await page.getByRole("button", { name: "▶ 이 판 다시 보기" }).click();
    await page.getByRole("switch", { name: "모든 패 보기" }).click();
    const forward = page.getByRole("button", { name: "한 걸음 앞으로" });
    // 내가 먼저 넘길 카드 석 장을 골랐다
    await forward.click();
    await expect(page.getByText("넘김")).toHaveCount(3);
    await expectHandsApart(page, 39, info, "pass");

    // 넷이 모두 넘겨 카드를 받았다
    for (let k = 1; k < 3; k++) await forward.click();
    await expectEffectInside(page, /에게서 3장을 받았어요/);

    // 첫 턴에 나와 두 사람이 한 장씩 냈다. 다른 셋의 39장에서 두 장이 준다
    for (let k = 4; k < 7; k++) await forward.click();
    await expectHandsApart(page, 37, info, "hearts");
  },
);

test(
  "하트 다시 보기: 도중에 그만둔 게임도 패를 펼친 채 끝까지 가면 결과 상자가 다 보인다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    await page.goto("/review");
    await page
      .getByLabel("복기 기록 파일")
      .setInputFiles(archive(175, 8, "S2", 10));
    await page.getByRole("button", { name: /하트 · 혼자/ }).click();
    await page.getByRole("button", { name: "▶ 이 판 다시 보기" }).click();
    await page.getByRole("switch", { name: "모든 패 보기" }).click();
    const forward = page.getByRole("button", { name: "한 걸음 앞으로" });
    for (let k = 0; k < 11; k++) await forward.click();
    await expectQuitPanel(page, info);
  },
);

const HEARTS_REVIEW = HEARTS_LESSONS.find((l) => l.id === "hearts-review");
const MIGHTY_REVIEW = LESSONS.find((l) => l.id === REVIEW_LESSON_ID);

for (const { game, lesson, file, home } of [
  {
    game: "하트",
    lesson: HEARTS_REVIEW,
    file: () => archive(175, 8, "S2"),
    home: /\/hearts\/?(#.*)?$/,
  },
  {
    game: "마이티",
    lesson: MIGHTY_REVIEW,
    file: () =>
      new URL("./mighty-review-archive.json", import.meta.url).pathname,
    home: /\/mighty\/?(#.*)?$/,
  },
])
  test(
    `${game} 지난 게임에서 「복기 배우기」로 가서 단원을 가장 좁은 휴대폰에서 마치고 지난 게임으로 돌아온다`,
    { tag: "@only-desktop" },
    async ({ page }, info) => {
      if (!lesson) throw new Error(`없는 단원: ${game} 복기`);
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto("/review");
      await page.getByLabel("복기 기록 파일").setInputFiles(file());
      await page
        .getByRole("button", { name: new RegExp(`${game} · 혼자`) })
        .click();
      await page.getByRole("link", { name: "복기 배우기" }).click();

      const bar = page.getByRole("progressbar", { name: "단원 쪽" });
      await expect(page).toHaveURL(home);
      let tables = 0;
      for (const [i, step] of lesson.steps.entries()) {
        const what = `${i + 1}쪽`;
        await expect(bar).toHaveAttribute("aria-valuenow", String(i + 1));
        const text = await brokenWords(page.locator("main p"));
        expect(text.checked, what).toBeGreaterThan(0);
        expect(text.broken, what).toEqual([]);
        for (const table of await page.locator("main table").all()) {
          await expectRoomyTable(table, what);
          tables++;
        }
        if (step.kind === "quiz") {
          await optionOf(page, step.options[step.answer] as string).click();
          await expect(page.getByText("정답이에요!")).toBeVisible();
        }
        await page.screenshot({
          path: info.outputPath(`lesson-${String(i + 1).padStart(2, "0")}.png`),
          fullPage: true,
        });
        await page.getByRole("button", { name: "다음", exact: true }).click();
      }
      await expect(page.getByText("단원 완료!")).toBeVisible();
      expect(tables, "단원에서 잰 표").toBeGreaterThan(0);
      await page.screenshot({ path: info.outputPath("lesson-done.png") });
      await page.getByRole("link", { name: "지난 게임 복기" }).click();
      await expect(page).toHaveURL(/\/review\/?$/);
    },
  );

/** 카드 이름이 든 표(`NumberTable`)로 가르치는 단원 */
const TABLE_LESSONS = [
  { path: "/hearts", learn: /하트 배우기/, lesson: HEARTS_REVIEW },
  { path: "/mighty", learn: /마이티 배우기/, lesson: MIGHTY_REVIEW },
  {
    path: "/mighty",
    learn: /마이티 배우기/,
    lesson: LESSONS.find((l) => l.id === BID_VALUE_LESSON_ID),
  },
];

for (const { path, learn, lesson } of TABLE_LESSONS)
  test(
    `${path} 「${lesson?.title}」: 무늬를 이름으로 적어도 표가 휴대폰 상자 안에 들고 칸이 붙지 않는다`,
    { tag: "@only-desktop" },
    async ({ page }, info) => {
      if (!lesson) throw new Error(`없는 단원: ${path}`);
      await page.addInitScript(() => {
        sessionStorage.setItem("mighty-splash-seen", "1");
        localStorage.setItem(
          "mighty-settings",
          JSON.stringify({
            state: { sound: false, suitStyle: "name" },
            version: 1,
          }),
        );
      });
      await page.goto(path);
      await page.getByRole("button", { name: learn }).click();
      await page
        .getByRole("button")
        .filter({ has: page.getByText(lesson.title, { exact: true }) })
        .click();
      const bar = page.getByRole("progressbar", { name: "단원 쪽" });
      const table = page.locator("[data-number-table] table");
      for (const [i, step] of lesson.steps.entries()) {
        await expect(bar).toHaveAttribute("aria-valuenow", String(i + 1));
        if (step.kind !== "mission" && step.table)
          for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 640 });
            await expectRoomyTable(table, `${i + 1}쪽 폭 ${width}px`);
            await table.screenshot({
              path: info.outputPath(`table-${i + 1}-${width}.png`),
            });
          }
        if (step.kind === "quiz")
          await optionOf(
            page,
            suitText(step.options[step.answer] as string, "name"),
          ).click();
        await page.getByRole("button", { name: "다음", exact: true }).click();
      }
      await expect(page.getByText("단원 완료!")).toBeVisible();
    },
  );
