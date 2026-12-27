import { GOSTOP_LESSONS } from "../src/gostop/tutorial";
import { PICK_FOR_FLIPPED, PICK_FOR_HAND } from "../src/minhwatu/status-text";
import { minhwatuLessons } from "../src/minhwatu/tutorial";
import { drawStatus, yakStatus } from "../src/nyrongppong/penalty-text";
import { NYRONGPPONG_LESSONS } from "../src/nyrongppong/tutorial";
import { prepareFast } from "./fast";
import { actionProblems, pileProblems } from "./hwatu-boxes";
import { openScene } from "./hwatu-scene";
import { resizeTable } from "./resize";
import { expect, type Locator, type Page, test } from "./test";

/*
 * 낮거나 좁은 휴대폰의 화투 판: 단추 셋이 함께 뜬 내 단추 칸과, 미션 띠가 자리를 쓰는 배우기 판에서 카드·글·단추가 서로 겹치거나
 * 밖으로 나가지 않는지 화면 크기마다 상자로 잰다
 */

const SIZES = [
  [667, 375],
  [740, 360],
  [640, 360],
  [568, 320],
  [320, 568],
] as const;

for (const players of [2, 3])
  test(
    `고스톱 ${players}명: 폭탄 뒤 「내기」·「뒤집기만」·「무르기」가 함께 떠도 단추 칸 안에 든다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await prepareFast(page, {
        "gostop-settings": { state: { players }, version: 0 },
      });
      await page.goto("/gostop?seed=7");
      await page.getByRole("button", { name: /나홀로 고스톱/ }).click();
      await openScene(page, "gostop", { seed: 15, moves: 3, bomb: true });
      const actions = page.locator("[data-actions]");
      await expect(actions).toContainText("뒤집기만");
      await page
        .locator('section[aria-label="내 손패"] [data-card]')
        .first()
        .click();
      await expect(actions.getByRole("button")).toHaveText([
        "내기",
        "뒤집기만",
        "무르기",
      ]);
      for (const [width, height] of SIZES) {
        await resizeTable(page, width, height);
        await expect(actions.getByRole("button")).toHaveCount(3);
        await expect
          .poll(() => actionProblems(actions), `${width}×${height}`)
          .toEqual([]);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`three-${players}-${width}.png`),
        });
      }
    },
  );

/** 나이롱뽕에서 단추 셋이 뜨는 내 차례. 약은 이름이 가장 긴 「네 장 또이」이고 손에 이름이 가장 긴 카드가 있다 */
const NYRONGPPONG = [
  {
    what: "「스톱」·「한 장 가져오기」·「무르기」",
    buttons: ["스톱", "한 장 가져오기", "무르기"],
    scenes: {
      2: { seed: 14, moves: 27 },
      3: { seed: 2, moves: 27 },
      4: { seed: 9, moves: 35 },
      5: { seed: 15, moves: 17 },
    },
  },
  {
    what: "「약 내기」·「버리기」·「무르기」",
    buttons: [/^약 내기: 네 장 또이\(.+점\)$/, /버리기$/, "무르기"],
    pick: /홍싸리 멧돼지|흑싸리 두견새/,
    scenes: {
      2: { seed: 137804, moves: 0 },
      3: { seed: 454102, moves: 0 },
      4: { seed: 279670, moves: 0 },
      5: { seed: 568767, moves: 0 },
    },
  },
];

/** 나이롱뽕을 재는 화면: 눕힌 휴대폰과 세운 작은 휴대폰 */
const NYRONGPPONG_SIZES = [
  ...SIZES,
  [600, 320],
  [844, 390],
  [360, 640],
  [390, 664],
] as const;

for (const { what, buttons, pick, scenes } of NYRONGPPONG)
  for (const players of [2, 3, 4, 5] as const)
    test(
      `나이롱뽕 ${players}명: ${what}가 함께 떠도 단추 칸 안에 들고 가운데 판의 카드와 글이 겹치지 않는다`,
      { tag: "@only-phone-portrait" },
      async ({ page }, info) => {
        await prepareFast(page, {
          "nyrongppong-settings": { state: { players }, version: 0 },
        });
        await page.goto("/nyrongppong?seed=7");
        await page.getByRole("button", { name: /나홀로 나이롱뽕/ }).click();
        await openScene(page, "nyrongppong", scenes[players]);
        const actions = page.locator("[data-actions]");
        const board = page.getByRole("region", { name: "가운데" });
        if (pick)
          await page
            .locator('[data-flip-zone="hand"]')
            .getByRole("button", { name: pick })
            .first()
            .tap();
        await expect(actions.getByRole("button")).toHaveText(buttons);
        for (const [width, height] of NYRONGPPONG_SIZES) {
          const at = `${width}×${height}`;
          await resizeTable(page, width, height);
          await expect(actions.getByRole("button")).toHaveCount(3);
          await expect.poll(() => actionProblems(actions), at).toEqual([]);
          await expect.poll(() => pileProblems(board), at).toEqual([]);
          await page.screenshot({
            animations: "disabled",
            path: info.outputPath(
              `nyrong-${pick ? "yak" : "stop"}-${players}-${width}x${height}.png`,
            ),
          });
        }
      },
    );

/** 배우기 단원 하나에서 보는 것만(게임마다 화면·장면 꼴이 달라 공통 부분만 쓴다) */
interface LessonLike {
  title: string;
  steps: readonly (
    | { kind: "explain" }
    | { kind: "quiz"; options: string[]; answer: number }
    | { kind: "mission"; objective: string; hint: string }
  )[];
}

const plain = (text: string) => text.replaceAll("**", "");

/** 단원을 열어 설명과 퀴즈를 지나 첫 미션을 시작한다 */
async function startMission(page: Page, lesson: LessonLike) {
  await page.getByRole("button", { name: lesson.title }).click();
  for (const step of lesson.steps) {
    if (step.kind === "mission") {
      await page.getByRole("button", { name: "미션 시작" }).click();
      return;
    }
    if (step.kind === "quiz")
      await page
        .getByRole("button", {
          name: plain(step.options[step.answer] as string),
          exact: true,
        })
        .click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
  }
  throw new Error(`미션이 없는 단원: ${lesson.title}`);
}

/** 미션 띠에 글을 넣어 보고, 띠를 담은 막대 밖으로 나가는 것을 찾는다. 글꼴이 넓은 기기에서도 들게 폭의 15%를 남긴다 */
const longTexts = (page: Page, texts: readonly string[]) =>
  page.locator("[data-mission-strip] p").evaluate((el, texts) => {
    const p = el as HTMLElement;
    const bar = (p.closest("header") as Element).getBoundingClientRect();
    const shown = p.innerHTML;
    p.style.maxWidth = `${p.getBoundingClientRect().width * 0.85}px`;
    const out: string[] = [];
    for (const text of texts) {
      p.innerHTML = text.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      const r = p.getBoundingClientRect();
      if (r.top < bar.top || r.bottom > bar.bottom) out.push(text);
    }
    p.innerHTML = shown;
    p.style.maxWidth = "";
    return out;
  }, texts);

/**
 * 가운데 판의 상태 줄에 긴 글을 넣어 보고 겹치는 것을 찾는다. 글자 사이를 0.1em 벌려 글꼴이 넓은 기기를 흉내 낸다
 * (같은 글이 어떤 기기에서는 한 줄, 어떤 기기에서는 두 줄이다)
 */
async function longStatus(board: Locator, texts: readonly string[]) {
  const status = board.getByRole("status");
  const out: string[] = [];
  for (const text of texts) {
    // 잠깐 바꿔 놓았다가 같은 요소를 되돌린다(React가 잡고 있는 요소라 안을 바꾸지 않는다)
    const shown = await status.evaluateHandle((el, text) => {
      const probe = el.cloneNode() as HTMLElement;
      probe.style.letterSpacing = "0.1em";
      probe.textContent = text;
      el.replaceWith(probe);
      return el;
    }, text);
    out.push(...(await pileProblems(board)));
    await status.evaluate((probe, el) => probe.replaceWith(el), shown);
  }
  return out;
}

/** 낼 수 없을 때 상태 줄에 뜨는 가장 긴 알림(`RemoteMatch.submit`) */
const NOTICE = "지금은 할 수 없어요(섞고 나누는 중).";

const last = <T>(list: readonly T[], find: (x: T) => boolean) =>
  list.filter(find).at(-1) as T;

const MISSIONS: {
  game: string;
  path: string;
  /** 처음 나눈 판에서 내가 선인 씨앗 */
  seed: number;
  lessons: readonly LessonLike[];
  /** 판을 재는 단원 */
  open: readonly LessonLike[];
  /** 상태 줄에 뜨는 긴 글 */
  statuses: readonly string[];
}[] = [
  {
    game: "고스톱",
    path: "/gostop",
    seed: 2,
    lessons: GOSTOP_LESSONS,
    // 처음 나눈 판: 둘이서(바닥 여덟 장)와 셋이서
    open: [
      last(GOSTOP_LESSONS, (l) => l.id === "real"),
      last(GOSTOP_LESSONS, (l) => l.id === "judge-three"),
    ],
    statuses: ["내 차례 — 낼 카드를 고르세요.", NOTICE],
  },
  {
    game: "민화투",
    path: "/minhwatu",
    seed: 2,
    lessons: minhwatuLessons(),
    open: [last(minhwatuLessons(), (l) => l.id === "real")],
    statuses: [PICK_FOR_HAND, PICK_FOR_FLIPPED, NOTICE],
  },
  {
    game: "나이롱뽕",
    path: "/nyrongppong",
    seed: 9,
    lessons: NYRONGPPONG_LESSONS,
    // 「약 내기」 단추가 뜨는 판과 처음 나눈 판
    open: [
      last(NYRONGPPONG_LESSONS, (l) => l.id === "yak"),
      last(NYRONGPPONG_LESSONS, (l) => l.id === "play"),
    ],
    statuses: [
      drawStatus(true, 10),
      drawStatus(false, 60),
      yakStatus("fourPair"),
      NOTICE,
    ],
  },
];

test(
  "배우기 미션 중에 화면을 돌려도 펼친 힌트와 접은 결과 창이 그대로이고, 결과 창은 화면 전체를 덮는다",
  {
    tag: "@only-phone-portrait",
  },
  async ({ page }, info) => {
    await prepareFast(page);
    await page.goto("/nyrongppong?seed=9");
    await page.getByRole("button", { name: /나이롱뽕 배우기/ }).click();
    await startMission(
      page,
      last(NYRONGPPONG_LESSONS, (l) => l.id === "yak"),
    );
    const strip = page.locator("[data-mission-strip]");
    await strip.getByRole("button", { name: "힌트" }).click();
    await expect(strip).toContainText("단추를 누르세요");
    await resizeTable(page, 740, 360);
    await expect(page.locator("header [data-mission-strip]")).toContainText(
      "단추를 누르세요",
    );

    await page.getByRole("button", { name: /^약 내기/ }).click();
    const result = page.getByRole("dialog", { name: "미션 성공" });
    await expect(result).toBeVisible();
    // 뒤를 가린 막이 화면 전체이고, 판의 것이 그 위로 올라오지 않는다
    const veil = await result.locator("..").boundingBox();
    expect(veil).toEqual({ x: 0, y: 0, width: 740, height: 360 });
    expect(
      await result.locator("..").evaluate((el) =>
        [
          [4, 4],
          [736, 4],
          [4, 356],
          [736, 356],
          [370, 356],
        ].map(([x, y]) =>
          el.contains(document.elementFromPoint(x as number, y as number)),
        ),
      ),
    ).toEqual([true, true, true, true, true]);
    const box = await result.boundingBox();
    expect(box?.y).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(360);
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath("mission-result-740.png"),
    });

    await result.getByRole("button", { name: "판 보기" }).click();
    const back = page.getByRole("button", { name: "미션 결과로 돌아가기" });
    await expect(back).toBeVisible();
    await resizeTable(page, 360, 640);
    await expect(back).toBeVisible();
    await expect(result).toBeHidden();
  },
);

for (const { game, path, seed, lessons, open, statuses } of MISSIONS)
  for (const lesson of open)
    test(
      `${game} 배우기 미션 「${lesson.title}」: 낮은 화면에서도 띠·카드·글·단추가 서로 겹치지 않는다`,
      { tag: "@only-phone-portrait" },
      async ({ page }, info) => {
        await prepareFast(page);
        await page.goto(`${path}?seed=${seed}`);
        await page
          .getByRole("button", { name: new RegExp(`${game} 배우기`) })
          .click();
        await startMission(page, lesson);
        const board = page.getByRole("region", {
          name: /^(판|가운데)$/,
        });
        // 낼 수 있을 때만 단추다
        const cards = page.locator('[data-flip-zone="hand"] button[data-card]');
        const actions = page.locator("[data-actions]");
        // 확정 단추까지 띄운다(손가락은 겨누기만 하고, 마우스는 바로 낸다)
        await cards.first().tap();
        await expect(actions.getByRole("button").first()).toBeVisible();
        const texts = lessons.flatMap((l) =>
          l.steps.flatMap((s) =>
            s.kind === "mission" ? [s.objective, s.hint] : [],
          ),
        );
        for (const [width, height] of SIZES) {
          const at = `${width}×${height}`;
          await resizeTable(page, width, height);
          await expect.poll(() => pileProblems(board), at).toEqual([]);
          await expect.poll(() => actionProblems(actions), at).toEqual([]);
          expect.soft(await longStatus(board, statuses), at).toEqual([]);
          if (width > height)
            expect(await longTexts(page, texts), at).toEqual([]);
          await page.screenshot({
            animations: "disabled",
            path: info.outputPath(
              `mission-${path.slice(1)}-${open.indexOf(lesson)}-${width}.png`,
            ),
          });
        }
      },
    );
