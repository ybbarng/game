import { mightyKit } from "../src/game/mighty-kit";
import { heartsKit } from "../src/hearts/kit";
import { nyrongppongKit } from "../src/nyrongppong/kit";
import { prepareFast } from "./fast";
import { type AnyKit, playUntil, resumeWith } from "./kit-scene";
import { quitFromSettings } from "./solo-quit";
import { expect, type Locator, type Page, test } from "./test";

/*
 * 판이 끝난 화면이 휴대폰에서 다 보이는지: 펴 보인 상대 손패(나이롱뽕)와 점수표·순위표(하트·원카드)
 */

const settings = (game: string, players: number) => ({
  [`${game}-settings`]: { state: { players }, version: 0 },
});

/** 크기를 바꾸고, 판을 잠깐 가렸다 다시 보일 때까지(`useRelayoutFade`) 기다린다 */
async function resize(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++)
      await new Promise((done) => requestAnimationFrame(done));
  });
  await expect(page.locator(".relayout")).toHaveCount(0);
}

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
      await expect(page.locator("[data-revealed]").first()).toBeVisible();
      for (const [width, height] of [
        [320, 568],
        [360, 740],
        [390, 844],
        [412, 839],
        [740, 360],
      ] as const) {
        await resize(page, width, height);
        await expect
          .poll(
            () =>
              page
                .locator("[data-revealed] [data-card], [data-meld] [data-card]")
                .evaluateAll((cards) =>
                  cards.flatMap((card) => {
                    const plate = card.closest('[role="region"]') as Element;
                    const p = plate.getBoundingClientRect();
                    const c = card.getBoundingClientRect();
                    return c.right > p.right || c.left < p.left
                      ? [`${plate.getAttribute("aria-label")} ${c.right}`]
                      : [];
                  }),
                ),
            `${width}×${height}`,
          )
          .toEqual([]);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`nyrongppong-${players}-${width}.png`),
        });
      }
    },
  );

/** 표에서 패널을 굴려야 보이는 줄 */
const hiddenRows = (table: Locator) =>
  table.evaluate((el) =>
    [...el.querySelectorAll("tbody tr")].flatMap((row) => {
      const r = row.getBoundingClientRect();
      const seen = [r.top + 2, r.bottom - 2].every((y) => {
        const hit = document.elementFromPoint(r.x + r.width / 2, y);
        return hit !== null && row.contains(hit);
      });
      return seen ? [] : [(row as HTMLElement).innerText];
    }),
  );

/** 눕힌 휴대폰 */
const LANDSCAPE = [
  [740, 360],
  [667, 375],
  [844, 390],
] as const;

for (const { game, path, name, kit } of [
  { game: "hearts", path: "/hearts?seed=7", name: "하트", kit: heartsKit },
  { game: "mighty", path: "/mighty?seed=7", name: "마이티", kit: mightyKit },
])
  test(
    `${name}: 눕힌 휴대폰에서 판 결과 점수표가 굴리지 않고 다 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await prepareFast(page);
      await page.goto(path);
      await page
        .getByRole("button", { name: new RegExp(`나홀로 ${name}`) })
        .click();
      await expect(
        page.getByRole("button", { name: "설정", exact: true }),
      ).toBeVisible();
      await resumeWith(page, game, (rules) =>
        playUntil(
          kit as unknown as AnyKit,
          rules,
          (view) => (view as { phase: string }).phase === "roundEnd",
        ),
      );
      await expect(page.getByRole("button", { name: "다음 판" })).toBeVisible();
      // 마이티의 「이번 판 분석」 표는 접혀 있다
      const table = page.locator(".panel > table");
      await expect(table).toBeVisible();
      for (const [width, height] of LANDSCAPE) {
        await resize(page, width, height);
        await expect
          .poll(() => hiddenRows(table), `${width}×${height}`)
          .toEqual([]);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`${game}-${width}.png`),
        });
      }
    },
  );

test(
  "하트: 손패가 남은 채 그만둬도 눕힌 휴대폰에서 점수표가 굴리지 않고 다 보인다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    await prepareFast(page);
    await page.goto("/hearts?seed=7");
    await page.getByRole("button", { name: /나홀로 하트/ }).click();
    await quitFromSettings(page);
    const table = page.locator(".panel > table");
    await expect(table).toBeVisible();
    for (const [width, height] of LANDSCAPE) {
      await resize(page, width, height);
      await expect
        .poll(() => hiddenRows(table), `${width}×${height}`)
        .toEqual([]);
      await page.screenshot({
        animations: "disabled",
        path: info.outputPath(`hearts-left-${width}.png`),
      });
    }
  },
);

for (const players of [2, 5])
  test(
    `원카드 ${players}명: 눕힌 휴대폰에서 순위표가 굴리지 않고 다 보인다`,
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
      const table = page.getByRole("table", { name: "순위표" });
      await expect(table.locator("tbody tr")).toHaveCount(players);
      for (const [width, height] of LANDSCAPE) {
        await resize(page, width, height);
        await expect
          .poll(() => hiddenRows(table), `${width}×${height}`)
          .toEqual([]);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`onecard-${players}-${width}.png`),
        });
      }
    },
  );
