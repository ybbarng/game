import { prepareFast } from "./fast";
import { expect, type Locator, test } from "./test";

/*
 * 화투 셋(고스톱·민화투·나이롱뽕)의 위 막대(`HwatuHud`)와 자리 판(`HwatuPlateHead`). 가장 좁은 휴대폰에서 막대는 판 정보를
 * 「3점부터 …」로 잘랐고, 「선」이 붙은 자리 판은 이름을 한 글자도 다 보이지 못했다. 가장 긴 글로 바꿔 넣고 잰다
 */

/**
 * 막대를 복사해 판 정보를 `text`로 바꾸고, `chat`이면 「설정」을 복사해 온라인의 「채팅」 단추를 넣는다. 판 정보 자리에 남는
 * 폭의 비율과, 누르는 자리(44px 칸 포함)가 다른 단추와 겹치는 길이를 돌려준다
 */
function measureBar(bar: Locator, text: string, chat: boolean) {
  return bar.evaluate(
    (el, { text, chat }) => {
      const c = el.cloneNode(true) as HTMLElement;
      el.after(c);
      const buttons = [...c.querySelectorAll("button")];
      const setting = buttons.at(-1) as HTMLElement;
      if (chat) {
        const copy = setting.cloneNode(true) as HTMLElement;
        copy.innerText = "채팅";
        setting.before(copy);
      }
      const info = [...c.querySelectorAll("span")].find((e) =>
        e.innerText.includes("판"),
      ) as HTMLElement;
      info.innerText = text;
      const range = document.createRange();
      range.selectNodeContents(info);
      const used = range.getBoundingClientRect();
      const first = c.querySelector("button") as HTMLElement;
      const next = c.querySelectorAll("button")[1] as HTMLElement;
      // 판 정보가 쓸 수 있는 자리: 제 줄의 왼쪽 끝부터 다음 단추 앞 사이(8px)까지
      const back = first.getBoundingClientRect();
      const left = used.top >= back.bottom - 4 ? back.left : back.right + 8;
      const right = next.getBoundingClientRect().left - 8;
      const hit = (b: HTMLElement) => {
        const r = b.getBoundingClientRect();
        const w = Math.max(44, r.width);
        const x = (r.left + r.right) / 2;
        return { l: x - w / 2, r: x + w / 2 };
      };
      const box = c.getBoundingClientRect();
      const out = {
        slack: (right - left - used.width) / (right - left),
        gap: hit(next).l - hit(first).r,
        inside: used.top >= box.top && used.bottom <= box.bottom,
        height: box.height,
      };
      c.remove();
      return out;
    },
    { text, chat },
  );
}

/**
 * 자리 판을 복사해 이름을 「하늘빛」, 장수를 10장, 점수를 `score`(고스톱 합계는 -999)로 바꾸고 「선」을 붙였을 때, 판 밖으로 나가거나 서로 겹치거나
 * 잘린 글
 */
function plateSpills(plate: Locator, score: string) {
  return plate.evaluate((seat, score) => {
    const el = seat.cloneNode(true) as HTMLElement;
    seat.after(el);
    const leaves = () =>
      [...el.querySelectorAll<HTMLElement>("span, b")].filter(
        (e) => e.children.length === 0 && e.innerText.trim() !== "",
      );
    const name = leaves()[0] as HTMLElement;
    name.innerText = "하늘빛";
    if (!leaves().some((e) => e.innerText === "선")) {
      const lead = [...document.querySelectorAll("span")].find(
        (e) => e.innerText === "선",
      );
      if (!lead) throw new Error("복사할 「선」 표시가 없다");
      name.after(lead.cloneNode(true));
    }
    for (const leaf of leaves()) {
      if (leaf.innerText.endsWith("장")) leaf.innerText = "10장";
      else if (/^\d+점$/.test(leaf.innerText)) leaf.innerText = score;
      else if (leaf.innerText.startsWith("합")) leaf.innerText = "합 -999";
    }
    const box = el.getBoundingClientRect();
    const cells = leaves().map((e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      const half = Number.parseFloat(getComputedStyle(e).fontSize) / 2;
      const middle = (top + bottom) / 2;
      return {
        text: e.innerText,
        cut: e.clientWidth > 0 && e.scrollWidth > e.clientWidth,
        left,
        right,
        top: middle - half,
        bottom: middle + half,
      };
    });
    const out: string[] = [];
    for (const [i, a] of cells.entries()) {
      if (a.cut) out.push(`잘림: ${a.text}`);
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
  }, score);
}

const GAMES = [
  {
    game: "gostop",
    name: "고스톱",
    start: /나홀로 고스톱/,
    players: 3,
    // 「나가리 ×8」은 세 판을 내리 비긴 것
    info: "3명 · 20/20판 · 3점부터 고 · 나가리 ×8",
    score: "30점",
  },
  {
    game: "minhwatu",
    name: "민화투",
    start: /나홀로 민화투/,
    players: 4,
    info: "친구와 · 9/9판",
    score: "240점",
  },
  {
    game: "nyrongppong",
    name: "나이롱뽕",
    start: /나홀로 나이롱뽕/,
    players: 4,
    info: "10/10판 · 뽕 8초",
    score: "900점",
  },
] as const;

for (const { game, name, start, players, info, score } of GAMES)
  test(
    `${name}: 가장 좁은 휴대폰에서 위 막대의 판 정보와 「선」이 붙은 자리 판의 이름이 잘리지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await prepareFast(page, {
        [`${game}-settings`]: { state: { players }, version: 0 },
      });
      await page.goto(`/${game}?seed=7`);
      await page.getByRole("button", { name: start }).click();
      const bar = page.locator("main header");
      await expect(bar).toContainText("판");
      const plates = page.getByRole("region", { name: /자리$/ });
      await expect(plates.first()).toBeVisible();
      await expect(plates.first().locator("[data-hand-count]")).toBeVisible();
      for (const chat of [false, true]) {
        const m = await measureBar(bar, info, chat);
        // CI 글꼴이 더 넓어 15% 넘게 남아야 한다
        expect(m.slack, `판 정보 여유(채팅 ${chat})`).toBeGreaterThan(0.15);
        expect(m.gap, "누르는 자리 사이").toBeGreaterThanOrEqual(0);
        expect(m.inside).toBe(true);
        expect(m.height).toBe(36);
      }
      for (const height of [568, 640]) {
        await page.setViewportSize({ width: 320, height });
        for (const plate of await plates.all())
          expect(
            await plateSpills(plate, score),
            `320×${height} ${await plate.getAttribute("aria-label")}`,
          ).toEqual([]);
      }
      await page.screenshot({ path: testInfo.outputPath(`${game}-320.png`) });
    },
  );
