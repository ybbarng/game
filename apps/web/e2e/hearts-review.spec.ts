import { heartsNormalBot } from "@game/hearts-ai";
import {
  type Action,
  createMatch,
  pendingSeats,
  step,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";

import { HEARTS_LESSONS } from "../src/hearts/tutorial";
import { expect, test } from "./test";
import { brokenWords, tableSpills } from "./word-wrap";

/** 중수 넷이 `seed` 판을 끝까지 두되 `at`걸음에는 `card`를 낸 복기 기록 파일 */
function archive(seed: number, at: number, card: string) {
  let state = createMatch({ rules: WINDOWS_RULES, seed }).state;
  const log: { seat: number; action: Action }[] = [];
  while (state.round.roundPoints === null) {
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
    over: false,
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
  "하트 지난 게임에서 「복기 배우기」로 가서 단원을 가장 좁은 휴대폰에서 마치고 지난 게임으로 돌아온다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    const lesson = HEARTS_LESSONS.find((l) => l.id === "hearts-review");
    if (!lesson) throw new Error("없는 단원: hearts-review");
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/review");
    await page
      .getByLabel("복기 기록 파일")
      .setInputFiles(archive(175, 8, "S2"));
    await page.getByRole("button", { name: /하트 · 혼자/ }).click();
    await page.getByRole("link", { name: "복기 배우기" }).click();

    const bar = page.getByRole("progressbar", { name: "단원 쪽" });
    await expect(page).toHaveURL(/\/hearts\/?(#.*)?$/);
    for (const [i, step] of lesson.steps.entries()) {
      const what = `${i + 1}쪽`;
      await expect(bar).toHaveAttribute("aria-valuenow", String(i + 1));
      const text = await brokenWords(page.locator("main p"));
      expect(text.checked, what).toBeGreaterThan(0);
      expect(text.broken, what).toEqual([]);
      for (const table of await page.locator("main table").all())
        expect(await tableSpills(table), what).toEqual([]);
      if (step.kind === "quiz") {
        const option = page
          .locator("main button")
          .filter({ hasText: step.options[step.answer] as string });
        await option.first().click();
        await expect(page.getByText("정답이에요!")).toBeVisible();
      }
      await page.screenshot({
        path: info.outputPath(`lesson-${String(i + 1).padStart(2, "0")}.png`),
        fullPage: true,
      });
      await page.getByRole("button", { name: "다음", exact: true }).click();
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.screenshot({ path: info.outputPath("lesson-done.png") });
    await page.getByRole("link", { name: "지난 게임 복기" }).click();
    await expect(page).toHaveURL(/\/review\/?$/);
  },
);
