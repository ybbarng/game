import { prepareFast, TEST_SPEED } from "./fast";
import { expect, type Locator, type Page, test } from "./test";
import { lineSlack } from "./word-wrap";

/*
 * 카드 판 위 상태 막대(`components/TableBar`)와 내 이름표(`components/SeatPlate`의 `mine`)의 글이 가장 좁은 휴대폰에서도
 * 제 상자 안에 다 들어간다. 마이티는 「나가기」가 다음 줄로 넘어가 주공·프렌드 줄이 막대 밖으로 밀렸고, 하트·원카드는 판 정보가
 * 「1판 · …」로 잘렸다. 내 이름표는 점수 카드를 따거나 「프렌드」·「선」이 붙으면 글이 밖으로 나갔다
 */

const barOf = (page: Page): Locator => page.locator("[data-table-bar]");

/**
 * 막대 밖으로 나간 글, 첫 줄에서 벗어난 단추, 잘린 칸을 모은다. `chat`이면 온라인 대전처럼 「채팅」 단추를 하나 더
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
    for (const s of el.querySelectorAll<HTMLElement>(
      ".truncate, [data-table-bar-info]",
    ))
      if (
        s.scrollWidth > s.clientWidth + 1 ||
        s.scrollHeight > s.clientHeight + 1
      )
        out.push(`잘림: ${s.innerText}`);
    if (chat) copy?.remove();
    return out;
  }, chat);
}

async function open(
  page: Page,
  path: string,
  start: RegExp,
  storage: Record<string, unknown> = {},
) {
  await page.setViewportSize({ width: 320, height: 640 });
  await prepareFast(page, storage);
  await page.goto(`${path}?seed=7`);
  await page.getByRole("button", { name: start }).click();
}

/** 선거는 한 바퀴 넘게 돌 수 있어 물을 때마다 포기하고, 내가 낼 차례까지 간다 */
async function toMyTurn(page: Page): Promise<Locator> {
  const turn = page.getByText(/낼 카드를 고르세요/);
  const pass = page.getByRole("button", { name: "포기", exact: true });
  await expect(async () => {
    await expect(turn.or(pass)).toBeVisible({ timeout: 15_000 });
    if (await pass.isVisible()) await pass.click();
    await expect(turn).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 60_000, intervals: [50] });
  return turn;
}

const myPlateOf = (page: Page): Locator =>
  page
    .getByText("나", { exact: true })
    .locator("xpath=ancestor::div[contains(@class,'absolute')][1]");

/**
 * 내 이름표에 표시 `tags`를 붙이고 점수 20장과 가장 긴 돈(모두의 돈을 합쳐도 네 자리)을 넣었을 때 이름표 밖으로 나간 글.
 * 그 상태가 될 때까지 판을 두지 않고 칸 글만 바꿔 잰다. 표시는 화면에 있는 「주공」 표시를 복사한다
 */
function plateSpills(plate: Locator, tags: string[]): Promise<string[]> {
  return plate.evaluate((mine, tags) => {
    // 화면이 다시 그려질 때 어긋나지 않게 이름표를 복사해 같은 자리에 두고 잰다
    const el = mine.cloneNode(true) as HTMLElement;
    mine.after(el);
    const [names, money] = [...el.children] as [HTMLElement, HTMLElement];
    const sample = [...document.querySelectorAll("button")].find(
      (b) => b.innerText === "주공" && b.className.includes("text-[10px]"),
    );
    if (!sample) throw new Error("복사할 「주공」 표시가 없다");
    for (const old of names.querySelectorAll("button")) old.remove();
    for (const tag of tags) {
      const copy = sample.cloneNode(true) as HTMLElement;
      copy.innerText = tag;
      names.append(copy);
    }
    const [points, won] = [...money.children] as [HTMLElement, HTMLElement];
    points.innerText = "점수 20장";
    won.innerText = "-6400";
    const box = el.getBoundingClientRect();
    const out: string[] = [];
    let last = -1;
    for (const cell of [...names.children, points, won]) {
      const r = cell.getBoundingClientRect();
      const inside =
        r.left >= box.left &&
        r.right <= box.right &&
        r.top >= box.top - 0.5 &&
        r.bottom <= box.bottom + 0.5;
      if (!inside) out.push(`밖: ${(cell as HTMLElement).innerText}`);
      if (cell === won && r.left < last) out.push("점수 장수와 돈이 겹친다");
      last = r.right;
    }
    el.remove();
    return out;
  }, tags);
}

test(
  "마이티: 가장 좁은 휴대폰에서 위 막대와 내 이름표의 글이 다 들어가고, 내 차례 안내가 내 이름표를 가리지 않는다",
  {
    tag: "@only-phone-portrait",
  },
  async ({ page }, info) => {
    await open(page, "/mighty", /나홀로 마이티/);
    const turn = await toMyTurn(page);
    await page.screenshot({ path: info.outputPath("mighty-bar.png") });
    const bar = barOf(page);
    await expect(bar).toContainText("주공");
    expect(await barProblems(bar, false)).toEqual([]);
    expect(await barProblems(bar, true)).toEqual([]);

    const plate = myPlateOf(page);
    // 640은 보통 두 줄, 568은 낮춘 두 줄
    for (const height of [640, 568]) {
      await page.setViewportSize({ width: 320, height });
      await expect(plate).toBeVisible();
      const [t, p] = [await turn.boundingBox(), await plate.boundingBox()];
      if (!t || !p) throw new Error("안내나 이름표가 없다");
      expect(t.x).toBeGreaterThanOrEqual(p.x + p.width);
      expect(t.x + t.width).toBeLessThanOrEqual(320);
      for (const tags of [[], ["선"], ["주공", "선"], ["프렌드", "선"]])
        expect(
          await plateSpills(plate, tags),
          `높이 ${height}, 표시 ${tags.join("·")}`,
        ).toEqual([]);
    }
  },
);

test(
  "마이티: 무늬를 이름으로 적어도 가장 긴 공약과 가장 긴 이름이 좁은 막대에 다 보인다",
  {
    tag: "@only-phone-portrait",
  },
  async ({ page }, info) => {
    await open(page, "/mighty", /나홀로 마이티/, {
      "mighty-settings": {
        state: { speed: TEST_SPEED, sound: false, suitStyle: "name" },
        version: 1,
      },
    });
    await toMyTurn(page);
    const bar = barOf(page);
    const title = bar.locator("button").first();
    const detail = bar.locator("[data-table-bar-info] > span").last();
    // 은어는 둘째 줄 맨 앞에 온다
    await expect(title).toHaveText(/^\D+ \d+$/);
    await expect(detail).toHaveText(/^\S+ · 주공 /);
    await title.evaluate((el) => {
      el.textContent = "다이아몬드 20";
    });
    await detail.evaluate((el) => {
      el.textContent =
        "풀다리 · 주공 가나다라마바사아자차카타 · 스페이드 A (마이티) 프렌드 → 하늘 보는 별지기 하나";
    });
    await page.screenshot({ path: info.outputPath("mighty-bar-long.png") });
    expect(await barProblems(bar, true)).toEqual([]);
    // 「채팅」이 있는 막대에서 제목 자리의 15% 넘게 남는다(CI 글꼴이 더 넓다)
    const chat = await bar
      .getByRole("button", { name: "설정", exact: true })
      .evaluate((el) => el.getBoundingClientRect().width + 6);
    const cell = title.locator("xpath=..");
    const room = await cell.evaluate((el) => el.clientWidth);
    const slack = await lineSlack(title, cell);
    const used = room * (1 - slack);
    expect(
      (room - chat - used) / (room - chat),
      `제목 ${used.toFixed(1)}px, 자리 ${(room - chat).toFixed(1)}px`,
    ).toBeGreaterThan(0.15);
  },
);

for (const [path, name, start, text] of [
  ["/hearts", "하트", /나홀로 하트/, /\d+판 · /],
  ["/onecard", "원카드", /나홀로 원카드/, /\d명 · \d장 · 컴퓨터/],
] as const)
  test(
    `${name}: 가장 좁은 휴대폰에서 위 막대의 판 정보가 잘리지 않는다`,
    {
      tag: "@only-phone-portrait",
    },
    async ({ page }, info) => {
      await open(page, path, start);
      const bar = barOf(page);
      await expect(bar).toContainText(text);
      await expect(bar).not.toContainText("섞는 중");
      await page.screenshot({ path: info.outputPath("bar.png") });
      expect(await barProblems(bar, false)).toEqual([]);
      expect(await barProblems(bar, true)).toEqual([]);
    },
  );
