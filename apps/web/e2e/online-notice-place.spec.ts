import { prepareFast } from "./fast";
import { expect, type Page, test } from "./test";

/*
 * 온라인 카드 판에서 끊긴 사람을 기다리는 알림이 손패와 바닥을 가리지 않는지 자리로 잰다(docs/05 3.1절). 가장 긴 이름
 * 여럿이 함께 끊기고 끝내기 투표까지 떠, 알림이 가장 클 때를 본다.
 */
test.use({ serviceWorkers: "block" });

const SIZES = [
  [390, 844],
  [320, 568],
  [844, 390],
  [568, 320],
] as const;

/** 알림이 다 나타났는지와, 손패·바닥 카드마다 알림이 덮은 몫(%). 알림이 없을 때 보이는 점만 센다 */
const coveredCards = (page: Page) =>
  page.evaluate(() => {
    const notices = [...document.querySelectorAll("[data-fair-notice]")];
    const inNotice = (el: Element) => notices.some((n) => n.contains(el));
    const share = (card: Element) => {
      const r = card.getBoundingClientRect();
      let seen = 0;
      let hidden = 0;
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 10; j++) {
          const x = r.left + ((i + 0.5) * r.width) / 10;
          const y = r.top + ((j + 0.5) * r.height) / 10;
          const under = document
            .elementsFromPoint(x, y)
            .find((el) => !inNotice(el));
          if (!under || !card.contains(under)) continue;
          seen++;
          // 알림의 글자리는 눌리지 않고 지나가므로 자리로 본다
          if (
            notices.some((n) => {
              const b = n.getBoundingClientRect();
              return b.left < x && x < b.right && b.top < y && y < b.bottom;
            })
          )
            hidden++;
        }
      return seen === 0 ? null : Math.round((100 * hidden) / seen);
    };
    const cards = (region: string) => [
      ...document.querySelectorAll(`[aria-label="${region}"] [data-card]`),
    ];
    const hand = cards("내 손패");
    // 판은 창 크기가 크게 바뀌면 잠깐 투명해졌다가 나타난다(`useRelayoutFade`)
    let shown = notices.length > 0;
    for (let el = notices[0] ?? null; el; el = el.parentElement)
      if (getComputedStyle(el).opacity !== "1") shown = false;
    return {
      shown,
      // 마이티·하트의 내 카드는 단추다
      hand: (hand.length > 0
        ? hand
        : [...document.querySelectorAll("button[data-card]")]
      ).map(share),
      // 원카드는 버린 더미의 맨 위 카드, 나이롱뽕은 버린 패 자리
      floor: [
        ...cards("바닥"),
        ...document.querySelectorAll(
          "[data-pile] [data-card][aria-label='맨 위 카드'], [data-discard]",
        ),
      ].map(share),
    };
  });

// 고스톱은 총통이면 나누자마자 판이 끝나 두지 않는다. 알림과 바닥 자리는 민화투와 같은 부품이 정한다
// 첫 판을 나눈 뒤 바로 재므로 하트·마이티는 아직 낸 카드가 없다. 나이롱뽕은 먼저 두는 사람이 한 장 더 든다
for (const { path, title, hand, floor } of [
  { path: "/hearts", title: "하트", hand: 13, floor: 0 },
  { path: "/mighty", title: "마이티", hand: 10, floor: 0 },
  { path: "/minhwatu", title: "민화투", hand: 7, floor: 6 },
  { path: "/nyrongppong", title: "나이롱뽕", hand: 5, floor: 1 },
  { path: "/onecard", title: "원카드", hand: 7, floor: 1 },
])
  test(`${title}: 끊긴 사람을 기다리는 알림이 떠도 손패와 바닥이 가려지지 않는다`, {
    tag: "@only-desktop",
  }, async ({ context }) => {
    const host = await context.newPage();
    await prepareFast(host);
    await host.goto(`${path}?net=local&voteDelay=1`);
    await host
      .getByRole("button", { name: new RegExp(`다함께 ${title}`) })
      .click();
    await host.getByPlaceholder(/에게 보일 이름/).fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    const names = ["1가나다라마바사아자차카", "2가나다라마바사아자차카"];
    const friends: Page[] = [];
    for (const name of names) {
      const page = await context.newPage();
      await prepareFast(page);
      await page.goto(link);
      await page.getByPlaceholder(/에게 보일 이름/).fill(name);
      await page.getByRole("button", { name: "들어가기" }).click();
      await expect(host.getByText(name).first()).toBeVisible();
      friends.push(page);
    }
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(async () => {
      const dealt = await coveredCards(host);
      expect(dealt.hand.length).toBeGreaterThanOrEqual(hand);
      expect(dealt.floor).toHaveLength(floor);
    }).toPass({ timeout: 60_000 });

    for (const page of friends) await page.close();
    const notice = host.locator("[data-fair-notice='offline']");
    await expect(notice).toContainText(`${names.join(", ")}님 연결이`, {
      timeout: 30_000,
    });
    await expect(
      notice.getByRole("button", { name: "더 기다리기" }),
    ).toBeVisible();

    for (const [width, height] of SIZES) {
      await host.setViewportSize({ width, height });
      await expect(notice).toBeInViewport({ ratio: 1 });
      // 창 크기를 바꾼 뒤 카드가 새 자리로 옮겨 갈 때까지 되풀이해 잰다
      await expect(async () => {
        const covered = await coveredCards(host);
        expect(covered.hand.length).toBeGreaterThanOrEqual(hand);
        expect(covered).toEqual({
          shown: true,
          hand: covered.hand.map(() => 0),
          floor: Array(floor).fill(0),
        });
      }).toPass({ timeout: 10_000 });
      await host.screenshot({
        path: test.info().outputPath(`notice-${width}.png`),
      });
    }
  });
