import { prepareFast } from "./fast";
import { expect, type Locator, test } from "./test";

/*
 * 화투 셋(고스톱·민화투·나이롱뽕)의 위 막대(`HwatuHud`). 가장 좁은 휴대폰에서 판 정보가 잘리지 않는지 가장 긴 글로 바꿔 넣고
 * 잰다. 자리 판은 `hwatu-plate.spec.ts`가 본다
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

// 혼자 하기는 컴퓨터 단계가 붙고, 온라인은 채팅 단추가 붙는다. 「나가리 ×16」은 네 판을 내리 비긴 것
const GAMES = [
  {
    game: "gostop",
    name: "고스톱",
    start: /나홀로 고스톱/,
    solo: "3명 · 20/20판 · 3점부터 고 · 나가리 ×16 · 입문",
    online: "3명 · 20/20판 · 3점부터 고 · 나가리 ×16",
  },
  {
    game: "minhwatu",
    name: "민화투",
    start: /나홀로 민화투/,
    solo: "컴퓨터(입문) · 9/9판",
    online: "친구와 · 9/9판",
  },
  {
    game: "nyrongppong",
    name: "나이롱뽕",
    start: /나홀로 나이롱뽕/,
    solo: "10/10판 · 컴퓨터(입문) · 뽕 8초",
    online: "10/10판 · 뽕 8초",
  },
] as const;

for (const { game, name, start, solo, online } of GAMES)
  test(
    `${name}: 가장 좁은 휴대폰에서 위 막대의 판 정보가 잘리지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await prepareFast(page, {
        [`${game}-settings`]: { state: { players: 3 }, version: 0 },
      });
      await page.goto(`/${game}?seed=7`);
      await page.getByRole("button", { name: start }).click();
      const bar = page.locator("main header");
      await expect(bar).toContainText("판");
      for (const [info, chat] of [
        [solo, false],
        [online, true],
      ] as const) {
        const m = await measureBar(bar, info, chat);
        // CI 글꼴이 더 넓어 15% 넘게 남아야 한다
        expect(m.slack, `판 정보 여유 「${info}」`).toBeGreaterThan(0.15);
        expect(m.gap, "누르는 자리 사이").toBeGreaterThanOrEqual(0);
        expect(m.inside).toBe(true);
        expect(m.height).toBe(36);
        testInfo.annotations.push({
          type: "여유",
          description: `${info} ${(m.slack * 100).toFixed(0)}%`,
        });
      }
      await page.screenshot({ path: testInfo.outputPath(`${game}-320.png`) });
    },
  );
