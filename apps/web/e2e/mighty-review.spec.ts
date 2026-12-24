import { readFileSync } from "node:fs";

import {
  expectEffectInside,
  expectHandsApart,
  expectLongestFits,
  expectNamesStill,
  expectQuitPanel,
} from "./open-hands";
import { NO_PHONE_LANDSCAPE } from "./projects";
import { resizeTable } from "./resize";
import { expect, type Page, SAVE_SCREENSHOTS, test } from "./test";
import { brokenWords, cutTexts } from "./word-wrap";

/*
 * 마이티 복기의 조커콜 효과. 기록은 단위 시험(review/joker-call-mark.test.ts)이 지키는 기록 파일을 「가져오기」로 넣는다:
 * 혼자 하기 씨앗 137, 1판 첫 턴 조커콜은 같은 편 조커라 효과 없음, 2판 셋째 턴 조커콜은 상대 조커를 끌어내 먹어 효과 있음.
 */

const ARCHIVE = new URL("./mighty-review-archive.json", import.meta.url)
  .pathname;

/** 같은 기록에서 사람 이름만 온라인 방이 받는 가장 긴 길이(12자)로 */
function withLongNames() {
  const file = JSON.parse(readFileSync(ARCHIVE, "utf8"));
  file.games[0].seatNames = [
    "나",
    "하늘을 나는 고래 친구",
    "바다를 걷는 여우 친구",
    "구름을 타는 토끼 친구",
    "숲속에 사는 다람쥐 형",
  ];
  return file;
}

const roundCard = (page: Page, n: number) =>
  page.locator("section").filter({
    has: page.getByRole("heading", { name: `${n}판`, exact: true }),
  });

test(
  "마이티 복기: 판마다 조커콜 수와 효과 수, 턴 표의 조커콜 카드에 효과 여부가 보인다",
  { tag: NO_PHONE_LANDSCAPE },
  async ({ page }, info) => {
    await page.goto("/review");
    await page.getByLabel("복기 기록 파일").setInputFiles(ARCHIVE);
    await expect(page.getByText("1게임을 가져왔어요.")).toBeVisible();
    await page.getByRole("button", { name: /마이티 · 혼자/ }).click();

    const first = roundCard(page, 1);
    await expect(first).toContainText("1번 · 효과 0번");
    await expect(first.getByText("조커콜 효과 없음")).toHaveCount(1);
    await expect(first.getByText("조커콜 효과 있음")).toHaveCount(0);

    const second = roundCard(page, 2);
    await expect(second).toContainText("1번 · 효과 1번");
    await expect(second.getByText("조커콜 효과 있음")).toHaveCount(1);
    await expect(second.getByText("조커콜 효과 없음")).toHaveCount(0);

    if (SAVE_SCREENSHOTS)
      await second.screenshot({
        path: info.outputPath("review-joker-call.png"),
      });
    await page.screenshot({
      path: info.outputPath("review-joker-call-page.png"),
      fullPage: true,
    });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  },
);

test(
  "마이티 복기: 가장 좁은 휴대폰에서도 사람 이름이 잘리지 않고, 상황판은 무엇이 아직 없는지 말한다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/review");
    await page.getByLabel("복기 기록 파일").setInputFiles({
      name: "long-names.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(withLongNames())),
    });
    await page.getByRole("button", { name: /마이티 · 혼자/ }).click();
    const first = roundCard(page, 1);
    await first.getByText("처음 패").click();
    if (SAVE_SCREENSHOTS)
      await first.screenshot({ path: info.outputPath("review-320.png") });
    const main = page.locator("main");
    expect(await cutTexts(main)).toEqual([]);
    // 닫힌 판의 「처음 패」는 그리지 않아 잴 수 없다
    const words = await brokenWords(
      main.locator("*:not(:has(*), svg, svg *):visible"),
    );
    expect(words.checked).toBeGreaterThan(50);
    expect(words.broken).toEqual([]);

    await first.getByRole("button", { name: "▶ 이 판 다시 보기" }).click();
    await page.getByRole("button", { name: "상황판" }).click();
    const board = page.getByRole("complementary", { name: "상황판" });
    await expect(board.getByText("이 판에 나온 카드: 아직 없음")).toBeVisible();
    await page.screenshot({ path: info.outputPath("review-board-320.png") });
  },
);

test(
  "마이티 다시 보기: 다섯 명의 패를 모두 펼쳐도 좁은 휴대폰부터 PC까지 이름·패·낸 카드가 서로 가리지 않는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 카드 글자가 가장 긴 무늬 표기 「이름」으로 본다(기본 표기는 하트 다시 보기가 본다)
    await page.addInitScript(() =>
      localStorage.setItem(
        "mighty-settings",
        JSON.stringify({
          state: { sound: false, suitStyle: "name" },
          version: 1,
        }),
      ),
    );
    await page.goto("/review");
    await page.getByLabel("복기 기록 파일").setInputFiles(ARCHIVE);
    await page.getByRole("button", { name: /마이티 · 혼자/ }).click();
    await roundCard(page, 1)
      .getByRole("button", { name: "▶ 이 판 다시 보기" })
      .click();
    await page.getByRole("switch", { name: "모든 패 보기" }).click();
    const forward = page.getByRole("button", { name: "한 걸음 앞으로" });

    // 4걸음째: 나와 세 사람이 공약을 포기했다
    for (let k = 0; k < 4; k++) await forward.click();
    await expect(page.locator("[data-open-bid]")).toHaveCount(3);
    await expectHandsApart(page, 40, info, "bid");

    // 5걸음째: 당선된 사람이 바닥 카드까지 13장을 들었다
    await expectEffectInside(page, /당선/);
    await expectHandsApart(page, 43, info, "exchange");

    // 11걸음째: 첫 턴에 네 장이 놓였고 조커콜 표시가 떠 있다
    for (let k = 5; k < 11; k++) await forward.click();
    await expect(page.locator("[data-joker-tag]")).toBeVisible();
    await expectHandsApart(page, 37, info, "play");

    // 상황판은 뒤의 손패가 비치지 않는다
    await resizeTable(page, 320, 640);
    await page.getByRole("button", { name: "상황판" }).click();
    const board = page.getByRole("complementary", { name: "상황판" });
    expect(
      await board.evaluate((el) => {
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) throw new Error("그림판을 못 만들었다");
        ctx.fillStyle = getComputedStyle(el).backgroundColor;
        ctx.fillRect(0, 0, 1, 1);
        return ctx.getImageData(0, 0, 1, 1).data[3];
      }),
    ).toBe(255);
    await page.screenshot({ path: info.outputPath("open-board-320.png") });
  },
);

test(
  "마이티 다시 보기: 눕힌 휴대폰에서 「주공」이 붙고 첫 점수를 따도 이름과 장수가 제자리에 있고, 가장 긴 장수·돈·점수도 판 안에 든다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/review");
    await page.getByLabel("복기 기록 파일").setInputFiles(ARCHIVE);
    await page.getByRole("button", { name: /마이티 · 혼자/ }).click();
    await roundCard(page, 1)
      .getByRole("button", { name: "▶ 이 판 다시 보기" })
      .click();
    // 패를 덮은 넓은 판은 「주공」이 이름 옆에, 펼친 좁은 판은 셋째 줄에 붙는다
    const steps = 24;
    await expectNamesStill(page, "한 걸음 앞으로", steps, ["주공", "점수"]);
    await expectLongestFits(page);
    await page.screenshot({ path: info.outputPath("low-wide.png") });
    await page.getByRole("switch", { name: "모든 패 보기" }).click();
    await expectNamesStill(page, "한 걸음 뒤로", steps, ["주공", "점수"]);
    await expectLongestFits(page);
    await page.screenshot({ path: info.outputPath("low-narrow.png") });
  },
);

test(
  "마이티 다시 보기: 도중에 그만둔 게임도 패를 펼친 채 끝까지 가면 결과 상자가 다 보인다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    const file = JSON.parse(readFileSync(ARCHIVE, "utf8"));
    const game = file.games[0];
    game.log = [
      ...game.log.slice(0, 11),
      { seat: 0, action: { type: "retire" } },
    ];
    Object.assign(game, { rounds: 1, over: true });
    await page.goto("/review");
    await page.getByLabel("복기 기록 파일").setInputFiles({
      name: "quit.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(file)),
    });
    await page.getByRole("button", { name: /마이티 · 혼자/ }).click();
    await page.getByRole("button", { name: "▶ 이 판 다시 보기" }).click();
    await page.getByRole("switch", { name: "모든 패 보기" }).click();
    const forward = page.getByRole("button", { name: "한 걸음 앞으로" });
    for (let k = 0; k < 12; k++) await forward.click();
    await expectQuitPanel(page, info);
  },
);

test("복기: 게임을 보다 뒤로가기면 목록으로 돌아오고, 지우기는 한 번 더 묻는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.goto("/review");
  await page.getByLabel("복기 기록 파일").setInputFiles(ARCHIVE);
  const game = page.getByRole("button", { name: /마이티 · 혼자/ });
  await game.click();
  await expect(roundCard(page, 1)).toBeVisible();
  await expect(page).toHaveURL(/\/review\?id=/);

  await page.goBack();
  await expect(game).toBeVisible();
  await expect(page).toHaveURL(/\/review$/);

  await page.getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("정말 지울까요?")).toBeVisible();
  await page.getByRole("button", { name: "취소" }).click();
  await expect(game).toBeVisible();
  await page.getByRole("button", { name: "지우기" }).click();
  await page.getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("아직 남긴 게임이 없어요.")).toBeVisible();
});
