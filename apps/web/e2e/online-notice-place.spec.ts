import { step } from "./fair-step";
import { prepareFast } from "./fast";
import {
  expect,
  type Locator,
  type Page,
  speedUpAnimations,
  test,
} from "./test";
import { widenText } from "./word-wrap";

/*
 * 온라인 카드 판에서 끊긴 사람을 기다리는 알림이 손패와 바닥, 낸 카드를 가리지 않는지 자리로 잰다(docs/05 3.1절). 가장 긴
 * 이름 여럿이 함께 끊기고 끝내기 투표까지 떠, 알림이 가장 클 때를 본다. 자리 판에 단 표가 막대나 다른 표에 걸치지 않는지와,
 * 채팅 창을 열었을 때 끊긴 사람 줄과 대화, 입력 칸이 화면에 남는지도 본다.
 */
test.use({ serviceWorkers: "block" });

const SIZES = [
  [390, 844],
  // 주소 막대가 보이는 휴대폰
  [390, 664],
  [360, 640],
  [320, 568],
  [844, 390],
  [667, 375],
  [568, 320],
] as const;

/**
 * 알림이 다 나타났는지와, 손패·바닥 카드마다 알림이 덮은 몫(%). 알림이 없을 때 보이는 점만 센다. 장수만 볼 때는
 * `measure`를 꺼 몫을 세지 않는다(카드마다 점 백 개를 짚어 느리다)
 */
const coveredCards = (page: Page, measure = true) =>
  page.evaluate((measure) => {
    const notices = [...document.querySelectorAll("[data-fair-notice]")];
    const inNotice = (el: Element) => notices.some((n) => n.contains(el));
    const share = (card: Element) => {
      if (!measure) return null;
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
    // 마이티·하트는 손패와 낸 카드를 한 무대에 그리고, 낸 카드를 손패 위(z 100부터)에 둔다
    const stage = [
      ...document.querySelectorAll<HTMLButtonElement>("button[data-card]"),
    ];
    const isPlayed = (card: HTMLElement) => Number(card.style.zIndex) >= 100;
    const hand = cards("내 손패");
    // 판은 창 크기가 크게 바뀌면 잠깐 투명해졌다가 나타난다(`useRelayoutFade`)
    let shown = notices.length > 0;
    for (let el = notices[0] ?? null; el; el = el.parentElement)
      if (getComputedStyle(el).opacity !== "1") shown = false;
    return {
      shown,
      /** 마이티·하트에서 내가 낼 차례다 */
      myPlay: stage.some(
        (c) =>
          !isPlayed(c) && !c.disabled && !c.className.includes("brightness"),
      ),
      hand: (hand.length > 0 ? hand : stage.filter((c) => !isPlayed(c))).map(
        share,
      ),
      // 원카드는 버린 더미의 맨 위 카드, 나이롱뽕은 버린 패 자리
      floor: [
        ...cards("바닥"),
        ...document.querySelectorAll(
          "[data-pile] [data-card][aria-label='맨 위 카드'], [data-discard]",
        ),
        ...(hand.length > 0 ? [] : stage.filter(isPlayed)),
      ].map(share),
    };
  }, measure);

/** 위쪽 막대나 다른 표에 걸친 자리 판의 표(「연결 끊김」 등). 화투는 자리 판에 표가 없다 */
const crowdedTags = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector("[data-table-bar]");
    const bottom = bar?.getBoundingClientRect().bottom ?? 0;
    const tags = [...document.querySelectorAll("[data-plate-tag]")];
    const boxes = tags.map((tag) => tag.getBoundingClientRect());
    return tags
      .filter((_, i) => {
        const a = boxes[i] as DOMRect;
        return (
          a.top < bottom - 0.5 ||
          boxes.some(
            (b, j) =>
              i !== j &&
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom,
          )
        );
      })
      .map((tag) => tag.textContent);
  });

/**
 * 마이티·하트: 맞은편 사람이 낸 카드가 놓이고 내가 낼 차례가 될 때까지 둔다. 내가 내지 않으면 그 카드들이 그대로 남는다.
 * 맞은편부터 내 앞자리까지 냈으면 낸 카드가 `players - 2`장 이상이다. 친구들이 방장 바로 다음 두 자리라, 둘 가운데 하나가
 * 턴을 먼저 내면 그렇게 된다. 마이티는 첫째 친구가 주공이 되어 첫 턴을 먼저 내고, 하트는 친구들이 턴을 가져가고 방장이 피한다
 */
async function playUntilAcross(host: Page, friends: Page[], players: number) {
  await expect(async () => {
    const { myPlay, floor } = await coveredCards(host, false);
    if (myPlay && floor.length >= players - 2 && floor.length < players) return;
    // 방장은 방금 본 바닥에서만 카드를 낸다. 그사이 친구 카드가 닿아 기다리던 때가 되면 지나치지 않는다
    await step(host, false, { tricks: "avoid", play: myPlay });
    for (const [i, page] of friends.entries())
      await step(page, i === 0, { tricks: "take" });
    throw new Error(`낸 카드 ${floor.length}장`);
  }).toPass({ timeout: 60_000, intervals: [50] });
}

/** 화투: 알림이 떠 있어도 먹은 패를 알림 아래에 펼치고, 이름을 눌러 바꾸고, ✕로 접을 수 있다 */
async function capturedBesideNotice(host: Page, notice: Locator) {
  const panel = host.getByRole("region", { name: "펼친 먹은 패" });
  for (const [width, height] of SIZES) {
    await host.setViewportSize({ width, height });
    await host.getByRole("button", { name: "내 먹은 패 펼치기" }).click();
    await expect
      .poll(async () => {
        const above = await notice.boundingBox();
        const box = await panel.boundingBox();
        return above && box && box.y >= above.y + above.height;
      }, `${width}×${height}: 펼친 상자가 알림 아래에 있다`)
      .toBe(true);
    await host.screenshot({
      path: test.info().outputPath(`captured-${width}x${height}.png`),
    });
    await panel.getByRole("button", { name: /^1가나/ }).click();
    await panel.getByRole("button", { name: "먹은 패 접기" }).click();
    await expect(panel).toHaveCount(0);
  }
}

// 고스톱은 총통이면 나누자마자 판이 끝나 두지 않는다. 알림과 바닥 자리는 민화투와 같은 부품이 정한다.
// 첫 판을 나눈 뒤 바로 잰다. 나이롱뽕은 먼저 두는 사람이 한 장 더 든다. 하트·마이티는 맞은편 사람이 카드를 낸 뒤에 잰다
for (const { path, title, hand, floor, players } of [
  { path: "/hearts", title: "하트", hand: 1, floor: 2, players: 4 },
  { path: "/mighty", title: "마이티", hand: 1, floor: 3, players: 5 },
  { path: "/minhwatu", title: "민화투", hand: 7, floor: 6 },
  { path: "/nyrongppong", title: "나이롱뽕", hand: 5, floor: 1 },
  { path: "/onecard", title: "원카드", hand: 7, floor: 1 },
])
  test(`${title}: 끊긴 사람의 알림은 손패와 바닥을, 자리 표는 막대와 다른 표를 가리지 않고, 채팅 창에서도 끊긴 사람이 보인다`, {
    tag: "@only-desktop",
  }, async ({ context }) => {
    const host = await context.newPage();
    await prepareFast(host);
    // 창 크기를 바꿀 때마다 판이 흐려졌다 나타나는 연출을 실제 시간으로 기다리지 않는다
    await speedUpAnimations(host);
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
    if (players) await playUntilAcross(host, friends, players);
    await expect(async () => {
      const dealt = await coveredCards(host, false);
      expect(dealt.hand.length).toBeGreaterThanOrEqual(hand);
      expect(dealt.floor.length).toBeGreaterThanOrEqual(floor);
    }).toPass({ timeout: 60_000 });

    for (const page of friends) await page.close();
    const notice = host.locator("[data-fair-notice='offline']");
    await expect(notice).toContainText(`${names.join(", ")}님 연결이`, {
      timeout: 30_000,
    });
    await expect(
      notice.getByRole("button", { name: "바로 끝내기" }),
    ).toBeVisible();

    for (const [width, height] of SIZES) {
      await host.setViewportSize({ width, height });
      // 글꼴이 넓은 기기에서도 같은지 본다
      await widenText(notice);
      await expect(notice).toBeInViewport({ ratio: 1 });
      // 창 크기를 바꾼 뒤 카드가 새 자리로 옮겨 갈 때까지 되풀이해 잰다
      await expect(async () => {
        const covered = await coveredCards(host);
        expect(covered.hand.length).toBeGreaterThanOrEqual(hand);
        expect(covered.floor.length).toBeGreaterThanOrEqual(floor);
        expect(covered).toMatchObject({
          shown: true,
          hand: covered.hand.map(() => 0),
          floor: covered.floor.map(() => 0),
        });
        expect(await crowdedTags(host)).toEqual([]);
      }).toPass({ timeout: 10_000, intervals: [50] });
      await host.screenshot({
        path: test.info().outputPath(`notice-${width}x${height}.png`),
      });
    }

    if (path === "/minhwatu") await capturedBesideNotice(host, notice);

    // 채팅 창은 알림을 덮는다. 끊긴 사람을 창 안에 보이고, 대화와 입력 칸도 화면에 남긴다
    await host.getByRole("button", { name: /^채팅/ }).click();
    const away = host.locator("[data-chat-away]");
    await expect(away).toHaveText(`${names.join(", ")}님 연결이 끊겼어요.`);
    for (const [width, height] of SIZES) {
      await host.setViewportSize({ width, height });
      await widenText(away);
      await expect(away).toBeInViewport({ ratio: 1 });
      await expect(host.locator("[data-chat-list]")).toBeInViewport({
        ratio: 1,
      });
      await expect(host.getByPlaceholder("한마디")).toBeInViewport({
        ratio: 1,
      });
      expect(
        (await host.locator("[data-chat-list]").boundingBox())?.height,
      ).toBeGreaterThanOrEqual(75);
    }
  });
