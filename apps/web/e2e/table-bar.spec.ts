import { prepareFast } from "./fast";
import { expect, type Locator, type Page, test } from "./test";

/*
 * 카드 판 위 상태 막대(`components/TableBar`)가 가장 좁은 휴대폰에서도 막대 안에 다 들어간다.
 * 마이티는 「나가기」가 다음 줄로 넘어가 주공·프렌드 줄이 막대 밖으로 밀렸고, 하트·원카드는 판 정보가 「1판 · …」로 잘렸다
 */

/** 「나가기」 단추가 든 막대 */
const barOf = (page: Page): Locator =>
  page
    .getByRole("button", { name: "나가기", exact: true })
    .locator("xpath=ancestor::div[contains(@class,'bg-black/35')][1]");

/**
 * 막대 밖으로 나간 글, 첫 줄에서 벗어난 단추, 줄임표로 잘린 칸을 모은다. `chat`이면 온라인 대전처럼 「채팅」 단추를 하나 더
 * 넣고 잰다(「설정」과 글자 수가 같아 그 단추를 복사한다)
 */
function barProblems(bar: Locator, chat: boolean): Promise<string[]> {
  return bar.evaluate((el, chat) => {
    const buttons = () =>
      [...el.querySelectorAll("button")].filter((b) =>
        ["채팅", "설정", "점수판", "기권", "나가기"].includes(b.innerText),
      );
    const setting = buttons().find((b) => b.innerText === "설정");
    const copy = setting?.cloneNode(true) as HTMLElement | undefined;
    if (chat && setting && copy) {
      copy.innerText = "채팅";
      setting.before(copy);
    }
    const out: string[] = [];
    const box = el.getBoundingClientRect();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width > 0 && (r.top < box.top || r.bottom > box.bottom))
        out.push(`막대 밖: ${n.textContent}`);
    }
    const all = buttons();
    const top = all[0]?.getBoundingClientRect().top ?? 0;
    for (const b of all) {
      const r = b.getBoundingClientRect();
      if (Math.abs(r.top - top) > 1) out.push(`다음 줄 단추: ${b.innerText}`);
      if (r.right > box.right) out.push(`오른쪽 밖 단추: ${b.innerText}`);
    }
    for (const s of el.querySelectorAll<HTMLElement>(".truncate"))
      if (s.scrollWidth > s.clientWidth + 1) out.push(`잘림: ${s.innerText}`);
    if (chat) copy?.remove();
    return out;
  }, chat);
}

async function open(page: Page, game: string, start: RegExp) {
  await page.setViewportSize({ width: 320, height: 640 });
  await prepareFast(page);
  await page.goto(`/${game}?seed=7`);
  await page.getByRole("button", { name: start }).click();
}

test(
  "마이티: 가장 좁은 휴대폰에서 위 막대는 두 줄 안에 들고, 내 차례 안내가 내 이름표를 가리지 않는다",
  {
    tag: "@only-phone-portrait",
  },
  async ({ page }, info) => {
    await open(page, "mighty", /나홀로 마이티/);
    await expect(page).toHaveURL(/\/mighty/);
    const turn = page.getByText(/낼 카드를 고르세요/);
    const pass = page.getByRole("button", { name: "포기", exact: true });
    // 선거는 한 바퀴 넘게 돌 수 있어 물을 때마다 포기한다
    await expect(async () => {
      await expect(turn.or(pass)).toBeVisible({ timeout: 15_000 });
      if (await pass.isVisible()) await pass.click();
      await expect(turn).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 60_000, intervals: [50] });
    await page.screenshot({ path: info.outputPath("mighty-bar.png") });
    const bar = barOf(page);
    await expect(bar).toContainText("주공");
    expect(await barProblems(bar, false)).toEqual([]);
    expect(await barProblems(bar, true)).toEqual([]);

    const plate = page
      .getByText("나", { exact: true })
      .locator("xpath=ancestor::div[contains(@class,'absolute')][1]");
    const [t, p] = [await turn.boundingBox(), await plate.boundingBox()];
    if (!t || !p) throw new Error("안내나 이름표가 없다");
    expect(t.x).toBeGreaterThanOrEqual(p.x + p.width);
    expect(t.x + t.width).toBeLessThanOrEqual(320);
    // 이름표 안의 돈 글자도 이름표 밖으로 나와 안내에 닿지 않는다
    const money = await plate.getByText("1000", { exact: true }).boundingBox();
    if (!money) throw new Error("돈 글자가 없다");
    expect(money.x + money.width).toBeLessThanOrEqual(p.x + p.width);
  },
);

for (const [game, name, start, text] of [
  ["hearts", "하트", /나홀로 하트/, /\d+판 · /],
  ["onecard", "원카드", /나홀로 원카드/, /\d명 · \d장 · 컴퓨터/],
] as const)
  test(
    `${name}: 가장 좁은 휴대폰에서 위 막대의 판 정보가 잘리지 않는다`,
    {
      tag: "@only-phone-portrait",
    },
    async ({ page }, info) => {
      await open(page, game, start);
      await expect(page).toHaveURL(new RegExp(`/${game}`));
      const bar = barOf(page);
      await expect(bar).toContainText(text);
      await expect(bar).not.toContainText("섞는 중");
      await page.screenshot({ path: info.outputPath(`${game}-bar.png`) });
      expect(await barProblems(bar, false)).toEqual([]);
      expect(await barProblems(bar, true)).toEqual([]);
    },
  );
