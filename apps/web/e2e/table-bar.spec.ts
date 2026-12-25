import { prepareFast, TEST_SPEED } from "./fast";
import { startSolo } from "./start";
import {
  expect,
  fastForwardUntil,
  type Locator,
  type Page,
  test,
} from "./test";
import { brokenWords, lineSlack, widenText } from "./word-wrap";

/*
 * 카드 판 위 상태 막대(`components/TableBar`)와 내 이름표(`components/SeatPlate`의 `mine`)의 글이 가장 좁은 휴대폰에서도
 * 제 상자 안에 다 들어간다. 마이티는 「나가기」가 다음 줄로 넘어가 주공·프렌드 줄이 막대 밖으로 밀렸고, 하트·원카드는 판 정보가
 * 「1판 · …」로 잘렸다. 내 이름표는 점수 카드를 따거나 「프렌드」·「선」이 붙으면 글이 밖으로 나갔다.
 * 남의 이름표는 표시와 장수를 한 줄에 두어 「13장」·「주공 선 10장」이 밖으로 나갔다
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
    won.innerText = "−6400";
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

/** 공약에서 ◆를 고르고 가장 높은 수까지 올린다 */
async function raiseDiamonds(page: Page) {
  await page.locator("button[title='다이아몬드']").click();
  const up = page.getByRole("button", { name: "올리기" });
  for (let i = 0; i < 15 && (await up.isEnabled()); i++) await up.click();
}

/** 칸 밖으로 나간 단추의 글. 가운데 맞춤이라 왼쪽으로 넘친 것은 `scrollWidth`에 잡히지 않아 자리를 직접 잰다 */
const buttonsOutside = (row: Locator) =>
  row.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [...el.querySelectorAll("button")]
      .filter((b) => {
        const { left, right } = b.getBoundingClientRect();
        return left < box.left - 0.5 || right > box.right + 0.5;
      })
      .map((b) => b.textContent);
  });

// 씨앗은 내 첫 차례에 딜미스를 부를 수 있는 패라 단추가 셋이다. 둘이 하는 판은 늘 안 보이는 카드를 고른다
for (const { players, seed, style, bid: goal, bar: shown } of [
  {
    players: 2,
    seed: 157,
    style: "outline",
    bid: "◆\u00a013턴 (풀다리)",
    bar: "◆\u00a013턴",
  },
  {
    players: 2,
    seed: 157,
    style: "name",
    bid: "다이아몬드\u00a013턴 (풀다리)",
    bar: "다이아몬드\u00a013턴",
  },
  {
    players: 5,
    seed: 6,
    style: "name",
    bid: "다이아몬드 20 (풀다리)",
    bar: "다이아몬드 20",
  },
])
  test(
    `마이티 ${players}명(무늬 표기 ${style}): 가장 긴 공약을 고르고 딜미스까지 있어도 좁은 휴대폰에 단추가 다 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await prepareFast(page, {
        "mighty-settings": {
          state: { speed: TEST_SPEED, sound: false, suitStyle: style },
          version: 1,
        },
      });
      await page.goto(`/mighty?seed=${seed}`);
      await startSolo(page, `표준 ${players}마`);
      const bid = page.getByRole("button", { name: /^출마/ });
      const hidden = page.getByRole("button", { name: "안 보이는 카드" });
      await expect(async () => {
        if (await hidden.isVisible()) await hidden.click();
        await expect(bid).toBeVisible({ timeout: 100 });
      }).toPass({ timeout: 60_000, intervals: [50] });
      await page.screenshot({ path: info.outputPath("bid-low.png") });

      await raiseDiamonds(page);
      await page.screenshot({ path: info.outputPath("bid-high.png") });
      // 단추에 든 글(둘이 하면 화면에 안 보이는 「턴」까지)
      expect(await bid.textContent()).toBe(`출마 ${goal}`);
      // 글꼴이 15% 넓은 기기에서도 단추 셋이 칸 안에 들고, 「포 / 기」로 갈리지 않는다
      const row = bid.locator("xpath=..");
      const others = row.getByRole("button", { name: /^(포기|딜미스)$/ });
      await expect(others).toHaveCount(2);
      await widenText(row);
      expect(await brokenWords(others)).toEqual({ checked: 2, broken: [] });
      expect(await buttonsOutside(row)).toEqual([]);

      await bid.click();
      await expect(page.getByText("당선을 축하해요")).toBeVisible();
      const bar = barOf(page);
      await expect(bar.locator("button").first()).toHaveText(shown);
      expect(await barProblems(bar, true)).toEqual([]);
      await page.screenshot({ path: info.outputPath("won.png") });
    },
  );

/** 이름이 `name`인 남의 이름표 */
const plateOf = (page: Page, name: string): Locator =>
  page
    .getByText(name, { exact: true })
    .locator("xpath=ancestor::div[contains(@class,'absolute')][1]");

/**
 * 남의 이름표를 복사해 세 글자 이름·13장·점수 12장·가장 긴 돈(하트는 합 125·이번 판 26)으로 바꾸고 이름 줄에 `tag`를
 * 더했을 때, 이름표 밖으로 나가거나 서로 겹치거나 이름이 잘린 글. 「주공」이 있으면 더 긴 「프렌드」로 바꾼다.
 * 글꼴마다 글 상자 높이가 달라 위아래는 글자 크기만큼의 칸으로 잰다
 */
function seatSpills(plate: Locator, name: string, tag: string) {
  return plate.evaluate(
    (seat, { name, tag }) => {
      const el = seat.cloneNode(true) as HTMLElement;
      seat.after(el);
      // 말풍선과 「연결 끊김」은 이름표 밖에 뜨는 글이다
      for (const tag of el.querySelectorAll(":scope > .absolute")) tag.remove();
      const leaves = () =>
        [...el.querySelectorAll<HTMLElement>("span, button, div")].filter(
          (e) => e.children.length === 0 && e.innerText.trim() !== "",
        );
      const longest: [RegExp, string][] = [
        [/^\d+장$/, "13장"],
        [/^−?\d{3,}$/, "−6400"],
        [/^합 /, "합 125"],
        [/^이번 판 /, "이번 판 26"],
        [/^주공$/, "프렌드"],
      ];
      for (const leaf of leaves())
        for (const [from, to] of longest)
          if (from.test(leaf.innerText)) leaf.innerText = to;
      // 마이티만 돈이 있다. 마지막 줄이 점수 카드 자리다
      const last = el.lastElementChild;
      if (last && leaves().some((e) => e.innerText === "−6400")) {
        const points = document.createElement("span");
        points.innerText = "점수 12장";
        last.replaceChildren(points);
      }
      const title = leaves().find((e) => e.innerText === name) as HTMLElement;
      title.innerText = "하늘빛";
      if (!leaves().some((e) => e.innerText === tag)) {
        const mark = document.createElement("span");
        mark.className = "shrink-0 rounded px-1 text-[10px]";
        mark.innerText = tag;
        title.after(mark);
      }
      const out: string[] = [];
      if (title.scrollWidth > title.clientWidth) out.push("이름 잘림");
      const box = el.getBoundingClientRect();
      const cells = leaves().map((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        const half = Number.parseFloat(getComputedStyle(e).fontSize) / 2;
        const middle = (top + bottom) / 2;
        return {
          text: e.innerText,
          left,
          right,
          top: middle - half,
          bottom: middle + half,
        };
      });
      for (const [i, a] of cells.entries()) {
        if (
          a.left < box.left ||
          a.right > box.right ||
          a.top < box.top ||
          a.bottom > box.bottom
        )
          out.push(`밖: ${a.text}`);
        for (const b of cells.slice(i + 1))
          if (
            a.left < b.right &&
            b.left < a.right &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          )
            out.push(`겹침: ${a.text}·${b.text}`);
      }
      el.remove();
      return out;
    },
    { name, tag },
  );
}

/** 첫 화면에서 일곱 명 마이티를 시작하고, 물을 때마다 포기하며 남의 이름표에 「주공」이 붙을 때까지 간다 */
async function openSeven(page: Page, names: readonly string[]) {
  await page.setViewportSize({ width: 320, height: 640 });
  await prepareFast(page);
  await page.goto("/mighty?seed=7");
  await startSolo(page, "표준 7마");
  const waits = await watchWaits(page);
  const pass = page.getByRole("button", { name: "포기", exact: true });
  await expect(async () => {
    if (await pass.isVisible()) await pass.click();
    expect((await plateTexts(page, names)).join()).toContain("주공");
  }).toPass({ timeout: 60_000, intervals: [50] });
  const { seen, over } = await waits.evaluate((w) => w);
  expect(seen, "기다림 안내를 한 번은 봐야 한다").toBeGreaterThan(0);
  expect(over, "내 이름표와 겹친 기다림 안내").toEqual([]);
}

/** 지금부터 화면을 그릴 때마다 「○○ 공약 생각 중…」 같은 기다림 안내가 내 이름표와 겹치는지 적는다 */
const watchWaits = (page: Page) =>
  page.evaluateHandle(() => {
    const log = { seen: 0, over: [] as string[] };
    const look = () => {
      const wait = [...document.querySelectorAll("p")].find((p) =>
        / 중…$/.test(p.innerText),
      );
      const me = [...document.querySelectorAll("span")]
        .find((e) => e.innerText === "나")
        ?.closest("div.absolute");
      if (wait && me) {
        const range = document.createRange();
        range.selectNodeContents(wait);
        const a = range.getBoundingClientRect();
        const b = me.getBoundingClientRect();
        log.seen += 1;
        if (
          a.left < b.right &&
          b.left < a.right &&
          a.top < b.bottom &&
          b.top < a.bottom &&
          !log.over.includes(wait.innerText)
        )
          log.over.push(wait.innerText);
      }
      requestAnimationFrame(look);
    };
    look();
    return log;
  });

const plateTexts = (page: Page, names: readonly string[]) =>
  Promise.all(names.map((name) => plateOf(page, name).innerText()));

const THREE = ["민준", "서연", "지호"];
const FOUR = [...THREE, "하린"];
const SEVEN = [...FOUR, "도윤", "수아"];
const NARROW = [
  [320, 568],
  [320, 640],
] as const;
// 일곱 명은 이름표가 가장 낮아(46·56px) 네 줄을 가장 촘촘하게 그린다
for (const [game, start, tag, names, sizes] of [
  ["마이티", /나홀로 마이티/, "선", FOUR, [...NARROW, [740, 360]]],
  ["마이티 일곱 명", null, "선", SEVEN, NARROW],
  ["하트", /나홀로 하트/, "✓", THREE, [...NARROW, [740, 360]]],
  ["원카드", /나홀로 원카드/, "", THREE, [...NARROW, [740, 360]]],
] as const)
  test(
    `${game}: 좁은 휴대폰과 눕힌 휴대폰에서 남의 이름표 글이 이름표 밖으로 나가거나 겹치지 않는다`,
    {
      tag: "@only-phone-portrait",
    },
    async ({ page }, info) => {
      if (start === null) await openSeven(page, names);
      else {
        const path = { 마이티: "mighty", 하트: "hearts", 원카드: "onecard" };
        await open(page, `/${path[game]}`, start);
        if (game === "마이티") await toMyTurn(page);
      }
      // 마이티는 표시 줄까지 네 줄인 이름표를 하나는 재야 한다
      if (tag === "선")
        expect((await plateTexts(page, names)).join()).toContain("주공");
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        // 새 크기로 놓고, 놓는 동안 가린 판이 다시 다 보일 때까지 기다린다(`useRelayoutFade`)
        await expect
          .poll(() =>
            barOf(page).evaluate((el) => {
              let shown = 1;
              for (let e: Element | null = el; e; e = e.parentElement)
                shown = Math.min(shown, Number(getComputedStyle(e).opacity));
              return [el.getBoundingClientRect().width, shown];
            }),
          )
          .toEqual([width - 16, 1]);
        for (const name of names) {
          const plate = plateOf(page, name);
          await expect(plate).toContainText(/\d+장|탈락/);
          // 글꼴이 15% 넓은 기기에서도 들어간다
          await widenText(plate);
          expect(
            await seatSpills(plate, name, tag),
            `${width}×${height} ${name}`,
          ).toEqual([]);
        }
        await page.screenshot({
          path: info.outputPath(`plates-${width}x${height}.png`),
        });
      }
    },
  );

test(
  "원카드: 가장 좁은 휴대폰에서 기권을 묻는 단추 글이 끊기지 않고, 다섯 명 판 끝 상자가 굴리지 않아도 다 보인다",
  {
    tag: "@only-phone-portrait",
  },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await prepareFast(page);
    await page.goto("/onecard?seed=10");
    await page.getByRole("button", { name: "옵션" }).click();
    await page.getByRole("button", { name: "5명", exact: true }).click();
    await page.getByRole("button", { name: "처음으로" }).click();
    await page.getByRole("button", { name: /나홀로 원카드/ }).click();
    await expect(page.getByText(/낼 카드를 누르세요/)).toBeVisible();
    await page.getByRole("button", { name: "기권", exact: true }).click();
    for (const name of ["기권하기", "계속하기"])
      expect(
        await page.getByRole("button", { name }).evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return new Set([...range.getClientRects()].map((r) => r.top)).size;
        }),
        `「${name}」 글의 줄 수`,
      ).toBe(1);
    await page.screenshot({ path: info.outputPath("resign.png") });
    await page.getByRole("button", { name: "기권하기" }).click();
    const table = page.getByRole("table", { name: "순위표" });
    await fastForwardUntil(page, async () => (await table.count()) > 0);
    const panel = page.locator(".panel").filter({ has: table });
    await page.screenshot({ path: info.outputPath("onecard-end.png") });
    const again = panel.getByRole("button", { name: "다시 하기" });
    const buttons = again.locator("xpath=..");
    const result = panel.locator("[data-outcome]");
    for (const [what, text, box] of [
      ["단추 셋", buttons, buttons],
      ["결과 제목", result.getByRole("status"), result],
    ] as const)
      expect(await lineSlack(text, box), `${what} 줄의 여유`).toBeGreaterThan(
        0.15,
      );
    expect(
      await panel.evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBe(0);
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
