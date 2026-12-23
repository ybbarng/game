import { presetRules, type RulePresetId } from "@game/mighty-engine";

import { mightyKit } from "../src/game/mighty-kit";
import { heartsKit } from "../src/hearts/kit";
import { nyrongppongKit } from "../src/nyrongppong/kit";
import { prepareFast } from "./fast";
import { type AnyKit, playUntil, resumeWith } from "./kit-scene";
import { resizeTable } from "./resize";
import { quitFromSettings } from "./solo-quit";
import { expect, type Locator, type Page, test } from "./test";

/*
 * 판이 끝난 화면이 휴대폰에서 다 보이는지: 펴 보인 상대 손패(나이롱뽕)와 점수표·순위표(하트·마이티·원카드)
 */

const settings = (game: string, players: number) => ({
  [`${game}-settings`]: { state: { players }, version: 0 },
});

for (const players of [2, 3, 4, 5])
  test(
    `나이롱뽕 ${players}명: 판 끝에 펴 보인 상대 손패와 뽕이 자리 판 밖으로 나가지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await prepareFast(page, settings("nyrongppong", players));
      await page.goto("/nyrongppong?seed=7");
      await page.getByRole("button", { name: /나홀로 나이롱뽕/ }).click();
      await expect(
        page.getByRole("button", { name: "설정", exact: true }),
      ).toBeVisible();
      // 상대 가운데 하나가 뽕을 하고 손패도 남긴 판
      await resumeWith(page, "nyrongppong", (rules) =>
        playUntil(nyrongppongKit as unknown as AnyKit, rules, (view) => {
          const v = view as ReturnType<typeof nyrongppongKit.viewOf>;
          return (
            v.phase === "roundEnd" &&
            v.melds.some(
              (m, seat) =>
                seat > 0 &&
                m.length > 0 &&
                (v.result?.hands[seat]?.length ?? 0) > 0,
            )
          );
        }),
      );
      const cards = page.locator(
        "[data-revealed] [data-card], [data-meld] [data-card]",
      );
      await expect(cards.first()).toBeVisible();
      const count = await cards.count();
      for (const [width, height] of [
        [320, 568],
        [360, 740],
        [390, 844],
        [412, 839],
        [740, 360],
      ] as const) {
        await resizeTable(page, width, height);
        const outside = await cards.evaluateAll((all) =>
          all.flatMap((card) => {
            const plate = card.closest('[role="region"]') as Element;
            const p = plate.getBoundingClientRect();
            const c = card.getBoundingClientRect();
            return c.right > p.right || c.left < p.left
              ? [`${plate.getAttribute("aria-label")} ${c.right}`]
              : [];
          }),
        );
        expect(outside, `${width}×${height}`).toEqual([]);
        await expect(cards, `${width}×${height} 카드 수`).toHaveCount(count);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`nyrongppong-${players}-${width}.png`),
        });
      }
    },
  );

/** 패널을 굴려야 보이는 줄: 표의 줄과 표 위 글. 낮은 패널에서 감춘 글은 뺀다 */
const hiddenLines = (table: Locator) =>
  table.evaluate((el) => {
    const lines = [
      ...el.querySelectorAll("tbody tr"),
      ...(el.parentElement?.querySelectorAll("h2, p") ?? []),
    ];
    return lines.flatMap((line) => {
      const r = line.getBoundingClientRect();
      if (r.height === 0) return [];
      const seen = [r.top + 2, r.bottom - 2].every((y) => {
        const hit = document.elementFromPoint(r.x + r.width / 2, y);
        return hit !== null && line.contains(hit);
      });
      return seen ? [] : [(line as HTMLElement).innerText];
    });
  });

/** 눕힌 휴대폰과, 패널 자리가 촘촘한 모양의 경계(300px)를 조금 넘는 크기 */
const LOW = [
  [740, 360],
  [667, 375],
  [844, 390],
  [932, 430],
] as const;
/** 이름 있는 자리가 많아 패널 자리가 낮은 가장 작은 세로 휴대폰까지 */
const LOW_AND_SMALL = [...LOW, [320, 568], [360, 640]] as const;

/** 크기마다 표의 줄 수가 그대로이고 굴리지 않아도 다 보인다 */
async function expectAllLines(
  page: Page,
  table: Locator,
  rows: number,
  sizes: readonly (readonly [number, number])[],
  shot: (size: string) => string,
) {
  await expect(table).toBeVisible();
  for (const [width, height] of sizes) {
    await resizeTable(page, width, height);
    await expect(table.locator("tbody tr")).toHaveCount(rows);
    expect(await hiddenLines(table), `${width}×${height}`).toEqual([]);
    await page.screenshot({
      animations: "disabled",
      path: shot(`${width}`),
    });
  }
}

/** 마이티의 「이번 판 분석」 표는 접혀 있어 패널 바로 아래 표만 본다 */
const scoreTable = (page: Page) => page.locator(".panel > table");

const openHearts = async (page: Page) => {
  await prepareFast(page);
  await page.goto("/hearts?seed=7");
  await page.getByRole("button", { name: /나홀로 하트/ }).click();
};

test(
  "하트: 눕힌 휴대폰에서 판 결과 점수표가 굴리지 않고 다 보인다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    await openHearts(page);
    await resumeWith(page, "hearts", (rules) =>
      playUntil(
        heartsKit as unknown as AnyKit,
        rules,
        (view) => (view as { phase: string }).phase === "roundEnd",
      ),
    );
    await expectAllLines(page, scoreTable(page), 4, LOW, (size) =>
      info.outputPath(`hearts-${size}.png`),
    );
  },
);

test(
  "하트: 손패가 남은 채 그만두면 눕힌 휴대폰에서도 점수표가 다 보이고, 낮은 PC 창에서는 손패도 남는다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    await openHearts(page);
    await quitFromSettings(page);
    const shot = (size: string) => info.outputPath(`hearts-left-${size}.png`);
    await expectAllLines(page, scoreTable(page), 4, LOW, shot);
    await expectAllLines(page, scoreTable(page), 4, [[1024, 600]], shot);
    await expect(page.locator("[data-card]")).toHaveCount(13);
  },
);

for (const players of [2, 3, 4, 5, 6, 7]) {
  const openMighty = async (page: Page, phase: "roundEnd" | "gameOver") => {
    await prepareFast(page);
    await page.goto("/mighty?seed=7");
    await page.getByRole("button", { name: /나홀로 마이티/ }).click();
    await expect(
      page.getByRole("button", { name: "설정", exact: true }),
    ).toBeVisible();
    const rules = presetRules(`standard${players}` as RulePresetId);
    await resumeWith(page, "mighty", () => ({
      rules,
      ...playUntil(
        mightyKit as unknown as AnyKit,
        rules,
        (view) => (view as { phase: string }).phase === phase,
      ),
    }));
  };

  test(
    `마이티 ${players}명: 작은 휴대폰에서 판 결과와 그만둔 뒤 결과가 굴리지 않고 다 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await openMighty(page, "roundEnd");
      const table = scoreTable(page);
      await expectAllLines(page, table, players, LOW_AND_SMALL, (size) =>
        info.outputPath(`mighty-${players}-round-${size}.png`),
      );
      await quitFromSettings(page);
      await expect(page.locator(".panel h2")).toHaveText(
        new RegExp(`^게임을 중간에 끝냈어요 · ${players}명 중 \\d등$`),
      );
      await expectAllLines(page, table, players, LOW_AND_SMALL, (size) =>
        info.outputPath(`mighty-${players}-quit-${size}.png`),
      );
    },
  );

  test(
    `마이티 ${players}명: 돈이 0이 된 사람이 생겨 끝난 결과도 작은 휴대폰에서 다 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await openMighty(page, "gameOver");
      const table = scoreTable(page);
      await expect(table.getByText("(파산)").first()).toBeVisible();
      await expectAllLines(page, table, players, LOW_AND_SMALL, (size) =>
        info.outputPath(`mighty-${players}-bankrupt-${size}.png`),
      );
    },
  );
}

for (const players of [2, 5])
  test(
    `원카드 ${players}명: 눕힌 휴대폰과 낮은 PC 창에서 순위표가 굴리지 않고 다 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await prepareFast(page, settings("onecard", players));
      await page.goto("/onecard?seed=7");
      await page.getByRole("button", { name: /나홀로 원카드/ }).click();
      await expect(page.locator("[data-seat]").first()).toBeVisible();
      // 기권하면 바로 끝나고 모두의 순위가 나온다. 결과 띠가 사라진 뒤 순위표가 뜬다
      await resumeWith(page, "onecard", () => ({
        log: [{ seat: 0, action: { type: "resign" } }],
      }));
      await expectAllLines(
        page,
        page.getByRole("table", { name: "순위표" }),
        players,
        [...LOW, [1024, 600]],
        (size) => info.outputPath(`onecard-${players}-${size}.png`),
      );
    },
  );
