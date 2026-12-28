import sky from "../src/stardraw/sky-data.json" with { type: "json" };
import {
  animationsDone,
  expect,
  fastForwardUntil,
  fixStardrawClock,
  holdClock,
  type Locator,
  type Page,
  SAVE_SCREENSHOTS,
  speedUpAnimations,
  test,
} from "./test";

test.beforeEach(({ page }) => fixStardrawClock(page));

/**
 * 패스키는 Chrome 가상 인증기(CDP WebAuthn)로: 누르면 곧바로 지문이 확인된 것처럼 서명한다.
 * `verified: false`면 지문 확인이 안 되는 인증기라, 확인을 요구하는 만들기가 거절된다(취소와 같은 길)
 */
async function virtualAuthenticator(page: Page, verified = true) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: verified,
      automaticPresenceSimulation: true,
    },
  });
}

/** 사이의 장면을 보지 않고 연출의 끝까지 갈 때 한 번에 감는 시간(ms). 감을 때마다 하늘을 그려, 잘게 감으면 느리다 */
const TO_END = 1_000;

/**
 * 추첨 화면에서 결과까지 간다. 움직임 줄이기(화면 시험 기본)면 연출 없이 결과가 바로 나온다.
 * 연출을 켠 시험은 이 함수가 시계(fixStardrawClock으로 설치됨)를 연출 길이만큼 앞당긴다
 * (처음 보는 추첨은 건너뛸 수 없다)
 */
async function showDrawResult(page: Page, fastForward = false) {
  const result = page.locator("[data-draw-result]");
  // 연출은 시계 기준이라 결과가 보일 때까지 빨리 감는다(runFor로 60초를 돌리면 프레임마다 그려 1분 넘게 걸렸다).
  // 30초쯤 되는 연출의 끝만 보고, 장면은 지난 시각으로 정해지니 크게 감는다
  if (fastForward) {
    await speedUpAnimations(page);
    await fastForwardUntil(page, () => result.isVisible(), { step: TO_END });
  }
  await expect(result).toBeVisible({ timeout: 30_000 });
}

/** 연출을 켠 시험에서: 보일 때까지 연출을 빨리 감은 뒤 키보드로 낸다(새로 연 페이지도 CSS 연출을 빠르게) */
async function pressWhenShown(page: Page, target: Locator) {
  await speedUpAnimations(page);
  // 단추는 누를 때까지 그대로 있어 크게 감아도 지나치지 않는다
  await fastForwardUntil(page, () => target.isVisible(), { step: TO_END });
  await target.press("Enter");
}

/**
 * 연출을 켠 시험에서: 등록 신청서 아래 지문 단추로 서명하고(그 누름에 패스키 만들기), 도장·성명·주소가 채워져
 * 내기를 기다리면 밀어 올려 낸다(docs/36 11-65)
 */
async function signAndSubmitApply(page: Page) {
  await pressWhenShown(
    page,
    page.getByRole("button", { name: "본인 확인으로 신청서 서명" }),
  );
  await pressWhenShown(
    page,
    page.locator("[aria-label='신청서 제출'][aria-disabled='false']"),
  );
}

/** 연출을 켠 시험에서: 연출 오버레이가 모두 걷힐 때까지 빨리 감는다 */
async function untilStageGone(page: Page) {
  const stage = page.locator("[data-stage-overlay]");
  await fastForwardUntil(page, async () => (await stage.count()) === 0, {
    step: TO_END,
  });
}

/** 응모 단추(패스키로 서명, 확인 한 번) */
const ENTER = { name: "예측서 내기", exact: true } as const;
/** 우주인 등록 단추(패스키 만들기) */
const REGISTER = { name: "우주인 등록", exact: true } as const;
/** 아이폰 카카오톡 안 브라우저 */
const KAKAO_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.8.5";
/** 등록증에서 누를 자리(제목 부분. 가운데는 주소 단추라 피한다) */
const CARD_TAP = { x: 40, y: 30 } as const;
/** 첫 화면에서 별 고르기로 */
const TO_PICK = "별 6개 고르기";
/** 등록증을 받은 뒤 별 고르기로 */
const TO_PICK_ISSUED = "별을 고르러 가 볼까요?";

/** 응모 화면까지 간다. 등록증(패스키)이 없으면 먼저 "우주인 등록" 단계가 나온다 */
async function toEntry(page: Page) {
  // 처음 온 사람은 첫 화면이 입구(우주인 등록·신분증 제시)다
  await page.goto("/stardraw");
}

/**
 * 실제 패스키 호출(navigator.credentials의 만들기·단언)을 센다. 가상 인증기 위에서 원래 동작은 그대로 하고
 * 횟수만 남긴다(우주인 등록: 만들기 1·등록 증명 단언 1, 응모: 단언 1)
 */
async function countPasskeyCalls(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __passkey: { create: number; get: number };
    };
    w.__passkey = { create: 0, get: 0 };
    const c = navigator.credentials;
    const create = c.create.bind(c);
    const get = c.get.bind(c);
    Object.defineProperty(c, "create", {
      configurable: true,
      value: (o?: CredentialCreationOptions) => {
        w.__passkey.create++;
        return create(o);
      },
    });
    Object.defineProperty(c, "get", {
      configurable: true,
      value: (o?: CredentialRequestOptions) => {
        w.__passkey.get++;
        return get(o);
      },
    });
  });
}

const passkeyCalls = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __passkey: { create: number; get: number } })
        .__passkey,
  );

/** 데모 흉내 시트가 지금까지 뜬 횟수 */
const demoUnlocks = (page: Page) =>
  page.evaluate(() =>
    Number(document.documentElement.dataset.demoUnlocks ?? 0),
  );

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

/** 네모 하늘(캔버스)에서 n번 별을 누른다. 별 자리는 데이터 파일과 같다 */
async function tapStar(page: Page, canvas: string, n: number) {
  const star = sky.stars[n - 1];
  if (!star) throw new Error(`없는 별 ${n}`);
  // 하늘이 화면보다 길 수 있어(휴대폰 가로) 화면 밖 별도 누를 수 있게 캔버스에 click을 바로 보낸다
  await page.locator(canvas).evaluate((el, at) => {
    const rect = el.getBoundingClientRect();
    el.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        clientX: rect.left + at.x * rect.width,
        clientY: rect.top + at.y * rect.width,
      }),
    );
  }, star);
}

const isPhone = (name: string) => name.startsWith("phone");

/** 데모: 실제 패스키 창 대신 뜨는 흉내 시트에서 확인(또는 취소)한다 */
async function demoUnlock(
  page: Page,
  purpose: "create" | "sign" | "check",
  ok = true,
) {
  const sheet = page.locator(`[data-demo-unlock='${purpose}']`);
  await expect(sheet).toBeVisible({ timeout: 30_000 });
  await sheet.getByRole("button", { name: ok ? "확인" : "취소" }).click();
  await expect(sheet).toHaveCount(0);
}

/** 데모가 실제 패스키(navigator.credentials)를 부르면 표시를 남긴다 */
async function watchCredentials(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __credentialCalls: number };
    w.__credentialCalls = 0;
    for (const name of ["create", "get"] as const) {
      Object.defineProperty(navigator.credentials, name, {
        configurable: true,
        value: () => {
          w.__credentialCalls++;
          return Promise.reject(new DOMException("시험", "NotAllowedError"));
        },
      });
    }
  });
}

test("게임 목록에서 들어가 예측서를 내고, 관측을 보고, 내 예측에 남는다", async ({
  page,
}, info) => {
  // 데스크톱은 연출을 켜 관측 연출을 끝까지 지난다(시계를 앞당긴다). 나머지는 결과가 바로 나오는 길
  const motion = info.project.name === "desktop";
  if (motion) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await speedUpAnimations(page);
  }
  await virtualAuthenticator(page);
  await countPasskeyCalls(page);
  // 공유 시트 대신 보낸 내용을 남긴다
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        (window as unknown as { __shared: ShareData }).__shared = data;
      },
    });
  });
  await page.goto("/");
  await page.getByRole("link", { name: /하늘의 별 따기/ }).click();
  await expect(page).toHaveURL(/\/stardraw$/);
  await expect(
    page.getByText("다음에 빛날 별을 가장 잘 예측하는 우주인을 찾습니다."),
  ).toBeVisible();
  await noSideScroll(page);
  // 처음 온 사람: 첫 화면이 입구다. 우주국 인사, 정답 예시, 지금 회차 한 줄, 우주인 등록·신분증 제시
  await expect(page.locator("[data-greeting]")).toHaveCount(0);
  // 우주국 인사는 봉투로 와서, 열면 편지지(시험은 움직임 줄이기라 그 자리에서 펼친다)
  await expect(page.locator("[data-letter]")).toHaveCount(0);
  await page.locator("[data-letter-envelope]").click();
  // 연출이 있으면 봉투가 열리는 1.2초를 실제 시간으로 기다리지 않는다
  if (motion)
    await fastForwardUntil(page, () =>
      page.locator("[data-letter]").isVisible(),
    );
  await expect(page.locator("[data-letter]")).toContainText(
    "다음에 빛날 별을 가장 잘 예측하는 우주인을 찾고 있습니다.",
  );
  // 연출이 있으면 편지는 화면 전체 오버레이라 닫고 입구로 돌아온다
  if (motion) {
    await page.getByRole("button", { name: "닫기", exact: true }).click();
    await expect(page.locator("[data-letter]")).toHaveCount(0);
  }
  await expect(page.locator("[data-gate-round]")).toContainText(
    /예측을 (받고 있어요|마감했어요)|관측 중이에요/,
  );
  await expect(page.getByRole("button", { name: TO_PICK })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("home-first.png") });

  // 별을 고르기 전에 우주인 등록(= 패스키 만들기, 인증기 한 번)
  const setup = page.locator("[data-key-setup]");
  await expect(
    setup.getByRole("button", { name: "신분증 제시" }),
  ).toBeVisible();
  await expect(setup.locator("[data-passkey-line]")).toContainText(
    "이 기기의 패스키로 만들어집니다",
  );
  await expect(setup.getByRole("link", { name: "자세히" })).toHaveAttribute(
    "href",
    "/stardraw/about#passkey",
  );
  await noSideScroll(page);
  await page.screenshot({ path: info.outputPath("stardraw-key-setup.png") });
  await setup.getByRole("button", REGISTER).click();
  // 연출이 있으면 신청서가 올라와 기다린다: 아래 지문 단추를 누르면(키보드 Enter도 같다) 그 누름에 패스키 만들기,
  // 도장·성명·주소가 채워진 뒤 신청서를 낸다. 연출 길이는 실제 시간으로 기다리지 않는다(CSS 20배, 타이머는 시계로 빨리 감기)
  if (motion) await signAndSubmitApply(page);
  // 발급한 등록증이 뜬다(연출이 있으면 입구 위 화면 전체 오버레이로. 그 연출도 빨리 감는다)
  if (motion)
    await fastForwardUntil(page, () =>
      page.locator("[data-issued='new']").isVisible(),
    );
  await expect(page.locator("[data-issued='new']")).toBeVisible();
  // 패스키 만들기 창 하나만(장부 등록은 첫 응모 때 응모권과 함께)
  expect(await passkeyCalls(page)).toEqual({ create: 1, get: 0 });
  // 등록 직후 등록증을 발급해 보여 준다. 아직 응모 전이라 등록일은 비어 있다
  const welcome =
    /^.+에 거주하는 .+ 님,우주인으로 등록되었습니다\. 환영합니다!$/;
  if (motion)
    await fastForwardUntil(page, () =>
      page.locator("[data-issued='new']", { hasText: welcome }).isVisible(),
    );
  await expect(page.locator("[data-issued='new']")).toContainText(welcome);
  const card = page.locator("[data-idcard]");
  await expect(card).toBeVisible();
  const number = (await card.getAttribute("data-idcard")) as string;
  expect(number).toMatch(/^SD-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  // 발급일은 실제 신분증처럼 날짜 하나(장부 등록 전이면 이 기기에서 만든 날, 같은 날이다)
  await expect(card.locator("[data-issue-date]")).toHaveText(
    /^\d{4}\. \d{1,2}\. \d{1,2}\.$/,
  );
  // 앞면에는 공개 열쇠가 없다(뒷면에 가려 둔다)
  await expect(page.locator("[data-public-key]")).toHaveCount(0);
  await expect(card).not.toContainText(/04[0-9a-f]{20}/);
  // 등록증을 눌러 보는 것은 연출과 상관없어, 연출을 켜 느린 데스크톱에서는 되풀이하지 않는다
  if (!motion) {
    // 주소는 줄여 보이고, 누르면 전체(우리 우주부터)
    await card.getByRole("button", { name: /^주소:/ }).click();
    await expect(page.locator("[data-full-address]")).toContainText(
      /^우리 우주 › 라니아케아 초은하단 › 처녀자리 초은하단 › /,
    );
    // 주소 안내: 그 천체 설명이 위에, 바깥 단계는 접혀 있다가 누르면 펼친다
    const guide = page.locator("[data-address-guide]");
    await expect(guide.locator("[data-address-home] p")).not.toBeEmpty();
    const universe = guide.locator("details").filter({ hasText: "우리 우주" });
    await expect(universe.getByText(/138억 년/)).toBeHidden();
    await universe.locator("summary").click();
    await expect(universe.getByText(/138억 년/)).toBeVisible();
    // 패스키 마크를 누르면 짧은 설명
    await card.locator("[data-passkey-badge]").click();
    await expect(
      page.getByText("이 등록증은 이 기기의 패스키로 지켜집니다"),
    ).toBeVisible();
  }
  await noSideScroll(page);
  await page.screenshot({
    path: info.outputPath("stardraw-id-issued.png"),
    fullPage: true,
  });
  expect(await passkeyCalls(page)).toEqual({ create: 1, get: 0 });
  await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
  // 연출이 있으면 등록증이 내려가 사라진 뒤에 별 고르기 화면이 온다
  if (motion)
    await fastForwardUntil(page, () =>
      page.locator("canvas[data-sky='pick']").isVisible(),
    );
  // 하늘에서 별을 누르면 그 별 설명, 아래 고른 별 6칸이 채워진다(번호 용지는 응모할 때만 나온다)
  await expect(page.getByRole("group", { name: "예측서" })).toHaveCount(0);
  await tapStar(page, "canvas[data-sky='pick']", 7);
  await expect(page.locator("[data-star-info='7']")).toContainText(
    "오리온자리",
  );
  await tapStar(page, "canvas[data-sky='pick']", 1);
  // 별을 고르는 화면은 첫 화면 제목 없이 위쪽에 지금 회차, 아래 별 바구니(한 줄 6칸)
  await expect(
    page.getByRole("heading", { name: "하늘의 별 따기", level: 1 }),
  ).toHaveCount(0);
  await expect(page.locator("[data-enter-round]")).toHaveText("1회 예측");
  await expect(page.locator("[data-enter-guide]")).toHaveText(
    "아래 예측판에서 빛날 별 6개를 골라 주세요.",
  );
  const slip = page.getByRole("region", { name: "별 바구니" });
  await expect(slip).toHaveAttribute("data-entry-slip", "2");
  await expect(slip.locator("[data-slip-star='7']")).toHaveAccessibleName(
    "7 베텔게우스 빼기",
  );
  // 채운 칸을 누르면 그 별이 빠진다
  await slip.getByRole("button", { name: "1 시리우스 빼기" }).click();
  await expect(slip).toHaveAttribute("data-entry-slip", "1");
  await expect(slip.locator("[data-slip-star='1']")).toHaveCount(0);
  await expect(page.getByRole("button", ENTER)).toBeDisabled();
  await tapStar(page, "canvas[data-sky='pick']", 1);
  await page.getByRole("button", { name: "남은 칸 자동" }).click();
  await expect(slip).toHaveAttribute("data-entry-slip", "6");
  await expect(slip.getByText("6/6")).toBeVisible();
  // 6개를 다 고른 뒤 또 누르면 글 없이 응모권 칸이 흔들리고 그대로 6개다
  const chosen = await slip
    .locator("[data-slip-star]")
    .evaluateAll((els) =>
      els.map((e) => Number(e.getAttribute("data-slip-star"))),
    );
  const other = [...Array(45).keys()]
    .map((i) => i + 1)
    .find((n) => !chosen.includes(n)) as number;
  await tapStar(page, "canvas[data-sky='pick']", other);
  await expect(page.locator(".sd-shake[data-entry-slip='6']")).toHaveCount(1);
  await noSideScroll(page);
  await page.screenshot({
    path: info.outputPath("stardraw-enter.png"),
    fullPage: true,
  });
  // 응모하기는 서명만(인증기 한 번). 연출이 있으면 용지를 다 쓴 뒤 「제출」(밀어 올리기 대신 단추), 이어서
  // 「신분증 제출」을 눌러야 패스키를 연다(누름 직후에만 패스키 창을 여는 브라우저가 있다)
  await page.getByRole("button", ENTER).click();
  if (motion) {
    // 용지와 등록증은 은은하게 떠오르기를 되풀이해(멈추지 않아) 키보드로 낸다(Enter도 같은 제출)
    await pressWhenShown(
      page,
      page.locator("[aria-label='예측서 제출'][aria-disabled='false']"),
    );
    await pressWhenShown(
      page,
      page.locator("[aria-label='신분증 제출'][aria-disabled='false']"),
    );
  }
  const receipt = page.locator("[data-receipt]");
  if (motion) await untilStageGone(page);
  await expect(receipt).toBeVisible({ timeout: 30_000 });
  expect(await passkeyCalls(page)).toEqual({ create: 1, get: 1 });
  await expect(receipt).toContainText("베텔게우스");
  await expect(receipt).toContainText("시리우스");
  await expect(receipt.locator("[data-passkey-mark]")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("stardraw-receipt.png"),
    fullPage: true,
  });

  // 응모권 공유: 보낸 링크를 열면 같은 응모권이 읽기 전용으로 보인다
  const id = (await receipt.getAttribute("data-receipt")) as string;
  await page.getByRole("button", { name: "예측서 공유" }).click();
  const shared = () =>
    page.evaluate(
      () => (window as unknown as { __shared?: ShareData }).__shared ?? null,
    );
  await expect.poll(shared).not.toBeNull();
  const { text, url } = (await shared()) as { text: string; url: string };
  expect(text).toMatch(
    /^하늘의 별 따기 1회 예측서를 냈어요\. 관측은 오[전후] \d+시( \d+분)?!$/,
  );
  expect(url).toMatch(new RegExp(`/stardraw/ticket#1-${id}$`));
  if (!motion) {
    await page.goto(url);
    await expect(page.locator(`[data-receipt="${id}"]`)).toBeVisible();
    await expect(page.getByRole("status")).toContainText("관측까지");
    await expect(
      page.getByRole("link", { name: "나도 예측하기" }),
    ).toBeVisible();
    await noSideScroll(page);
    await page.screenshot({
      path: info.outputPath("stardraw-ticket.png"),
      fullPage: true,
    });
    await page.goBack();
    await expect(receipt).toBeVisible();
  }

  await page.locator("[data-tab='home']").click();
  // 등록한 사람: 응모한 회차는 추첨까지 시계와 고른 별·「영수증」. 인사 줄은 우주국 인사(IntroGate)로 옮겨 홈에는 없다(2026-11-02)
  await expect(page.locator("[data-greeting]")).toHaveCount(0);
  await expect(page.locator("[data-card='entered']")).toContainText(
    "1회 예측서를 냈어요",
  );
  await expect(page.locator("[data-countdown='draw']")).toBeVisible();
  await expect(page.getByRole("button", { name: "접수증" })).toBeVisible();
  await noSideScroll(page);
  await page.screenshot({
    path: info.outputPath("home-entered.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: /다음 관측까지 건너뛰기/ }).click();
  const envelope = page.locator("[data-envelope]").first();
  await expect(envelope).toBeVisible({ timeout: 60_000 });
  await page.screenshot({
    path: info.outputPath("home-result.png"),
    fullPage: true,
  });
  await envelope.click();
  if (motion) {
    // 처음 보는 추첨은 건너뛰는 단추 없이 연출이 돈다
    await expect(page.locator("[data-draw-result]")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "결과 바로 보기" }),
    ).toHaveCount(0);
  }
  await showDrawResult(page, motion);
  await expect(page.getByRole("status").first()).toHaveAttribute(
    "aria-label",
    /빛난 별 .+보너스/,
  );
  await page.screenshot({
    path: info.outputPath("stardraw-draw.png"),
    fullPage: true,
  });
  // 여기부터는 어느 크기든 연출 없이 본다. 등록증의 신분증 제시 연출은 「등록증 끌기」 시험이 본다
  if (motion) await page.emulateMedia({ reducedMotion: "reduce" });
  // 휴대폰은 추첨 머리 줄 「홈」, PC는 위쪽 메뉴 줄 「홈」
  await page.locator("[data-tab='home']").click();
  // 결과를 본 뒤에는 지난 회차 한 줄에 내 등수와 「다시 보기」
  await expect(page.locator("[data-last-round='1']")).toBeVisible();
  await page.getByRole("button", { name: /내 예측/ }).click();
  await expect(page.getByRole("button", { name: /제 1회/ })).toBeVisible();
  // 게임 화면은 단순하게: 열쇠 칩·"서버가 가진 것" 비교는 설명 페이지에만
  await expect(page.getByText("서버와 공개 장부에 있는 것")).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("stardraw-mine.png"),
    fullPage: true,
  });
  // 새로고침해도 내 응모 화면에 머물고 응모권이 남는다
  await expect(page).toHaveURL(/\/stardraw\/mine$/);
  await page.reload();
  await expect(page.getByRole("button", { name: /제 1회/ })).toBeVisible();

  // 탭바 「더 보기」 맨 위에 내 이름, 누르면 내 등록증. 같은 공개 열쇠라 같은 등록증이고, 발급일은 이제 등록 회차의 날짜다
  await page.locator("[data-tab='more']").click();
  await page.locator("[data-my-name]").click();
  await expect(page).toHaveURL(/\/stardraw\/id$/);
  const myCard = page.locator(`[data-idcard="${number}"]`);
  await expect(myCard).toBeVisible();
  await expect(myCard.locator("[data-issue-date]")).toHaveText(
    /^\d{4}\. \d{1,2}\. \d{1,2}\.$/,
  );
  // 누르면 주인 확인: 패스키로 새 문제 값에 서명하고 이 기기에서 확인한다. 시각이 초 단위로 흐른다
  await myCard.click({ position: CARD_TAP });
  await expect(myCard.locator("[data-owner-ok]")).toBeVisible({
    timeout: 30_000,
  });
  await expect(myCard.locator("[data-owner-time]")).toHaveText(
    /^\d{2}:\d{2}:\d{2}$/,
  );
  // 새로 연 페이지라 호출 수는 처음부터 센다: 주인 확인 한 번
  expect(await passkeyCalls(page)).toEqual({ create: 0, get: 1 });
  await noSideScroll(page);
  await page.screenshot({
    path: info.outputPath("stardraw-id-owner.png"),
    fullPage: true,
  });
  // 뒷면: 뒤집으면 공개 열쇠는 가려 있고, 가린 줄을 누르면 본인 확인 뒤 꺼내 보인다
  await page.locator("[data-flip-card]").click();
  const back = page.locator("[data-idcard-back]");
  await expect(back.locator("[data-key-mask]")).toBeVisible();
  // 열쇠에서 정한 지문 도장이 「본인 서명」으로 찍혀 있다
  await expect(
    back.locator("[data-back-fingermark] [data-fingermark]"),
  ).toBeVisible();
  await expect(back.locator("[data-public-key]")).toHaveCount(0);
  await expect(back.locator("[data-back-notes]")).toContainText(
    "진위는 아래 공개 열쇠로",
  );
  await page.screenshot({ path: info.outputPath("stardraw-id-back.png") });
  await back.locator("[data-key-mask]").click();
  await expect(back.locator("[data-public-key]")).toHaveText(
    /^04[0-9a-f]{128}$/,
    { timeout: 30_000 },
  );
  await expect(back.getByRole("button", { name: "복사" })).toBeVisible();
  expect(await passkeyCalls(page)).toEqual({ create: 0, get: 2 });
  await noSideScroll(page);
  await page.screenshot({
    path: info.outputPath("stardraw-id-back.png"),
    fullPage: true,
  });
  // 다시 뒤집으면 가린다
  await page.locator("[data-flip-card]").click();
  await expect(back.locator("[data-public-key]")).toHaveCount(0);
  // 여기부터는 공유 글과 장부 찾기만 보고 배치는 보지 않아, 한 크기로 본다
  if (info.project.name !== "phone-portrait") return;
  // 등록증 공유: "끝 천체에 거주하는 이름"과 공유본 주소(공개 열쇠 없이 등록증에 보이는 값만, docs/36 11-66)
  await page.getByRole("button", { name: "등록증 공유" }).click();
  await expect
    .poll(async () => ((await shared()) as { text: string }).text)
    .toMatch(/^.+에 거주하는 .+, 하늘의 별 따기 우주인으로 등록했어요\.$/);
  const cardUrl = ((await shared()) as { url: string }).url;
  expect(cardUrl).toMatch(/\/stardraw\/card\?c=v1\.[\w-]{35}$/);
  // 응모하고 관측까지 지난 회차라 등록이 장부에 올라 있다: 공유본이 장부에서 찾힌다
  await page.goto(cardUrl);
  await expect(page.locator(`[data-card-copy="${number}"]`)).toBeVisible();
  await expect(page.locator("[data-card-check]")).toHaveAttribute(
    "data-card-check",
    "found",
  );

  // 추첨 뒤 공유 링크는 장부에서 찾아 결과까지 보여 준다
  await page.goto(url);
  const shown = page.locator(`[data-receipt="${id}"]`);
  await expect(shown).toBeVisible();
  await expect(shown).toContainText(/[1-5]등|등수에 들지 못했습니다/);
  await expect(page.getByText("관측까지")).toHaveCount(0);
  await page.goto(`/stardraw/ticket#1-${"0".repeat(64)}`);
  await expect(page.getByText("이 예측서를 찾을 수 없어요")).toBeVisible();
});

test("패스키 만들기를 취소하면 만들어지지 않았다고 알리고 설명으로 이어 준다", async ({
  page,
}) => {
  await virtualAuthenticator(page, false);
  await toEntry(page);
  const setup = page.locator("[data-key-setup]");
  await setup.getByRole("button", REGISTER).click();
  // Next.js 경로 안내용 빈 alert가 따로 있어 문구로 고른다
  const alert = setup.getByRole("alert").filter({ hasText: "취소" });
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await expect(alert).toContainText("등록하지 않았어요");
  await expect(alert.getByRole("link", { name: "자세히" })).toHaveAttribute(
    "href",
    "/stardraw/about#passkey",
  );
  // 별 고르기로 넘어가지 않는다
  await expect(setup).toBeVisible();
  await expect(page.getByRole("button", ENTER)).toHaveCount(0);
  await noSideScroll(page);
});

test("패스키가 없는 브라우저는 미리 안내하고, 앱 안 브라우저는 시도한 뒤 실패하면 바깥으로 여는 안내", async ({
  browser,
  page,
}, info) => {
  // WebAuthn이 없는 브라우저: 시도할 수 없어 단추 대신 미리 안내
  await page.addInitScript(() => {
    // @ts-expect-error 시험: 패스키가 없는 브라우저 흉내
    delete window.PublicKeyCredential;
  });
  await toEntry(page);
  await expect(page.getByRole("note")).toContainText(
    "이 브라우저는 패스키를 지원하지 않습니다.",
  );
  await expect(page.getByRole("button", REGISTER)).toHaveCount(0);

  // 카카오톡 안 브라우저(WebAuthn 있음): 막지 않고 시도한다(2026-11-03 사용자). 웹뷰는 패스키를 못 쓸 때도
  // 취소와 같은 오류를 내서, 지문 확인이 안 되는 가상 인증기로 그 실패를 낸다
  const kakao = await browser.newContext({ userAgent: KAKAO_UA });
  const inApp = await kakao.newPage();
  await virtualAuthenticator(inApp, false);
  await toEntry(inApp);
  const setup = inApp.locator("[data-key-setup]");
  const register = setup.getByRole("button", REGISTER);
  await expect(register).toBeVisible();
  // 미리 보이는 안내 줄은 두지 않는다(실패한 뒤에만)
  await expect(inApp.locator("[data-in-app-notice]")).toHaveCount(0);
  await register.click();
  const note = setup.locator("[data-in-app-notice='tried']");
  await expect(note).toContainText(
    "카카오톡 안에서는 패스키 확인을 마치지 못했습니다. Safari로 옮겨 오시면 이어서 접수하겠습니다.",
  );
  // 카카오톡은 바깥 브라우저로 여는 단추와, 안 열릴 때 손으로 여는 메뉴 자리
  await expect(
    note.getByRole("link", { name: "Safari로 열기" }),
  ).toHaveAttribute("href", /^kakaotalk:\/\/web\/openExternal\?url=http/);
  await expect(note).toContainText("공유 단추");
  await expect(note.getByRole("button", { name: "주소 복사" })).toBeVisible();
  // 다시 시도하는 것도 막지 않는다
  await expect(register).toBeEnabled();
  await kakao.close();

  // 카카오톡에서 처음 온 사람이 편지의 「우주인 등록」을 누르면 신청서가 뜨고, 내서 실패하면 신청서 위에 같은 안내
  const kakaoLetter = await browser.newContext({
    userAgent: KAKAO_UA,
    reducedMotion: "no-preference",
  });
  const first = await kakaoLetter.newPage();
  await fixStardrawClock(first);
  await virtualAuthenticator(first, false);
  await first.goto("/stardraw");
  // 봉투가 내려오는 동안 자리를 재서 누르면 빗나갈 수 있어 키보드로 연다(눌러 여는 것은 stardraw-greeting이 본다)
  await pressWhenShown(first, first.locator("[data-letter-stage='arrive']"));
  await first
    .getByRole("dialog", { name: "카노푸스 우주국 편지" })
    .getByRole("button", { name: "우주인 등록", exact: true })
    .click();
  const finger = first.getByRole("button", {
    name: "본인 확인으로 신청서 서명",
  });
  await pressWhenShown(first, finger);
  const help = first.locator(
    "[data-register-help] [data-in-app-notice='tried']",
  );
  await fastForwardUntil(first, () => help.isVisible());
  await expect(help).toContainText(
    "카카오톡 안에서는 패스키 확인을 마치지 못했습니다",
  );
  await expect(help.getByRole("link", { name: "Safari로 열기" })).toBeVisible();
  // 신청서는 서명 전으로 돌아가 지문 단추가 다시 기다린다(다시 서명할 수 있다)
  await expect(first.locator("[data-register-form]")).toBeVisible();
  await fastForwardUntil(first, () => finger.isVisible());
  await expect(first.locator("[data-register-signed]")).toHaveCount(0);
  // 안내가 붙어 길어져도 지문 단추와 「취소」는 겹치지 않는다(길면 오버레이 안에서 스크롤)
  const fingerBox = await finger.boundingBox();
  const cancelBox = await first
    .getByRole("button", { name: "취소", exact: true })
    .boundingBox();
  if (!fingerBox || !cancelBox) throw new Error("자리 없음");
  expect(fingerBox.y + fingerBox.height).toBeLessThanOrEqual(cancelBox.y);
  await first.screenshot({
    path: info.outputPath("stardraw-kakao-register-failed.png"),
  });
  await kakaoLetter.close();
});

test("화면마다 주소가 있어 뒤로가기는 바로 전 화면, 새로고침은 그 화면에 머문다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 주소·기록은 한 크기로
  await page.goto("/stardraw");
  // 지난 회차는 탭바에서(처음 온 사람의 입구에서도)
  await page.locator("[data-tab='rounds']").click();
  await expect(page).toHaveURL(/\/stardraw\/rounds$/);
  await expect(page.getByRole("region", { name: "지난 회차" })).toBeVisible();
  // 새로고침해도 지난 회차
  await page.reload();
  await expect(page.getByRole("region", { name: "지난 회차" })).toBeVisible();
  // 뒤로가기는 게임 목록이 아니라 별 따기 첫 화면
  await page.goBack();
  await expect(page).toHaveURL(/\/stardraw$/);
  await expect(page.locator("[data-gate]")).toBeVisible();
  // 주소로 바로 연 화면도 메뉴 「홈」으로 첫 화면에 간다(화면 안 「처음으로」는 두지 않는다)
  await page.goto("/stardraw/rounds");
  await expect(page.getByRole("button", { name: /처음으로/ })).toHaveCount(0);
  await page.locator("[data-tab='home']").click();
  await expect(page).toHaveURL(/\/stardraw$/);
  // 당겨서 새로고침은 응모(하늘에서 별 고르기)와 추첨 연출에서만 막는다(회차 방은 당겨서 새로고침이 된다)
  const noPull = page.locator("html[data-no-pull]");
  await expect(noPull).toHaveCount(0);
  await page.goto("/stardraw/enter");
  await expect(noPull).toHaveCount(1);
  await page.goto("/stardraw");
  await expect(noPull).toHaveCount(0);
  // 확인 링크 주소: 없는 링크면 새 링크를 받으라고 안내한다
  await page.goto(`/stardraw/check#${"A".repeat(24)}`);
  await expect(page.locator("[data-check-link='missing']")).toContainText(
    "없는 링크이거나 기한(7일)이 지났습니다",
  );
});

test("설명 페이지: 입상자 확인과 패스키, 별 이야기로 가는 길", async ({
  page,
}) => {
  await page.goto("/stardraw/about");
  // 편지의 「20분마다」와 어긋나지 않게 시험 기간 주기도 말한다(2026-11-03 클로즈 베타 점검)
  await expect(page.locator("#flow")).toContainText(
    "시험 기간에는 20분마다 한 회차가 돌아갑니다.",
  );
  // 별 목록·자료 출처는 별 이야기로 옮겼다(2026-11-02)
  await expect(page.getByRole("heading", { name: "별 45개" })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "예측판의 별은 어떤 별인가요? 별 이야기" }),
  ).toHaveAttribute("href", "/stardraw/stars");
  await expect(
    page.getByText("판정은 늘 확인하는 사람의 기기에서 합니다", {
      exact: false,
    }),
  ).toBeVisible();
  // 패스키와 보안: 문답과 "서버가 가진 것 / 내 기기에만 있는 것"은 여기에
  await expect(
    page.getByRole("heading", { name: "패스키와 보안" }),
  ).toBeVisible();
  await expect(page.locator("#passkey")).toBeVisible();
  await expect(page.getByText("서버와 공개 장부에 있는 것")).toBeVisible();
  await expect(page.getByText("얼굴·지문이 서버로 가나요?")).toBeVisible();
  await expect(page.getByText(/솔직한 한계/)).toBeVisible();
  await expect(page.locator("[data-agency]")).toContainText("카노푸스 우주국");
  // 이야기 쪽(머리·흐름)은 기술 낱말 없이, 기술 쪽 첫머리에 짝 낱말 표 한 번(docs/36 11-47)
  for (const story of ["[data-agency]", "#flow"])
    await expect(page.locator(story)).not.toContainText(/난수|drand|서버/);
  await expect(page.locator("#tech [data-story-tech] dt")).toHaveCount(6);
  await expect(page.locator("#tech")).toContainText("drand 공개 난수");
  await expect(
    page.getByRole("heading", { name: "우주국이 보관하는 것" }),
  ).toBeVisible();
  await noSideScroll(page);
});

test("데모: 1등으로 예측해 입상자 확인 초록불까지(틀린 별, 가짜 입상자 포함)", async ({
  page,
}, info) => {
  // 데모는 실제 패스키를 만들지 않는다: 가상 인증기 없이 흉내 시트로만 끝까지 간다
  await watchCredentials(page);
  await page.goto("/stardraw/demo");
  await expect(page.getByRole("note")).toContainText("데모 · 실제 게임과 따로");

  // 처음엔 별을 고르기 전에 우주인 등록(흉내 시트 한 번). 먼저 취소해 본다
  const setup = page.locator("[data-key-setup]");
  await setup.getByRole("button", REGISTER).click();
  await expect(page.locator("[data-demo-unlock='create']")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("stardraw-demo-sheet.png"),
  });
  await demoUnlock(page, "create", false);
  await expect(
    setup.getByRole("alert").filter({ hasText: "등록하지 않았어요" }),
  ).toBeVisible();
  await setup.getByRole("button", REGISTER).click();
  // 패스키 만들기 창 하나만(장부 등록은 첫 응모 때 응모권과 함께)
  await demoUnlock(page, "create");
  await expect(page.locator("[data-issued='new']")).toBeVisible();
  // 등록증을 누르면 흉내 시트로 주인 확인
  const demoCard = page.locator("[data-idcard]");
  await expect(demoCard).toBeVisible();
  await demoCard.click({ position: CARD_TAP });
  await demoUnlock(page, "check");
  await expect(demoCard.locator("[data-owner-ok]")).toBeVisible();
  await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
  const afterCreate = await demoUnlocks(page);

  // 응모: 이번 회차 1등이 되게 채우고 낸다. 서명 시트 한 번
  await page.getByRole("button", { name: "1등 되게" }).click();
  await expect(page.getByText("6/6")).toBeVisible();
  await page.getByRole("button", ENTER).click();
  await demoUnlock(page, "sign");
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
  expect((await demoUnlocks(page)) - afterCreate).toBe(1);

  // 추첨
  await page.getByRole("button", { name: "지금 관측" }).click();
  await expect(page.locator("[data-demo-result]")).toHaveText("1등", {
    timeout: 60_000,
  });
  await page.getByRole("button", { name: "관측 보기" }).click();
  await showDrawResult(page);
  await expect(page.locator("[data-draw-result='1']")).toBeVisible();
  await page
    .getByRole("region", { name: /회 관측/ })
    .getByRole("button", { name: "← 돌아가기" })
    .click();
  await noSideScroll(page);

  const phone = isPhone(info.project.name);
  const toChecker = async () => {
    if (phone)
      await page.getByRole("tab", { name: "확인하는 사람 화면" }).click();
  };
  const toWinner = async () => {
    if (phone) await page.getByRole("tab", { name: "입상자 폰" }).click();
  };
  const checker = page.locator("[data-pane='checker']");
  const winner = page.locator("[data-pane='winner']");

  // 0) 당첨자 폰: 카노푸스 우주국 당첨 안내(장부로 기기가 계산) → 확인 링크 만들기(서명 시트 한 번)
  const notice = winner.locator("[data-win-notice]");
  await expect(notice).toContainText("카노푸스 우주국 입상 안내");
  await expect(notice).toContainText("1회 1등입니다");
  await notice.getByRole("button", { name: "확인 링크 만들기" }).click();
  await demoUnlock(page, "sign");
  await expect(notice.locator("[data-check-url]")).toHaveAttribute(
    "data-check-url",
    /\/stardraw\/check#[A-Za-z0-9_-]{24}$/,
  );
  await page.screenshot({
    path: info.outputPath("stardraw-demo-link.png"),
    fullPage: true,
  });

  // 1) 확인하는 사람: 링크를 열면 회차·등수가 보이고 「확인 시작」. 링크는 한 번만 쓰인다
  await toChecker();
  await expect(
    checker.getByText("1회 1등 입상자가 보낸 확인 링크입니다"),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("stardraw-demo-link-open.png"),
    fullPage: true,
  });
  await checker.getByRole("button", { name: "확인 시작" }).click();
  await expect(
    checker.getByText("입상자의 승인을 기다리고 있습니다"),
  ).toBeVisible();
  await checker
    .getByRole("button", { name: "다른 사람이 같은 링크를 열면?" })
    .click();
  await expect(
    checker.locator("[data-second-checker] [data-link-notice='used']"),
  ).toContainText("이미 사용된 링크입니다");
  await page.screenshot({
    path: info.outputPath("stardraw-demo-link-used.png"),
    fullPage: true,
  });

  // 2) 가짜 당첨자: 서명이 맞지 않아 빨간불
  await toWinner();
  await expect(
    winner.getByText(/보낸 확인 링크로 1회 1등 입상 확인 요청이 왔습니다/),
  ).toBeVisible();
  // 우주국은 전달만 한다
  await expect(winner).toContainText("에 만든 링크 · 전달: 카노푸스 우주국");
  await winner.getByRole("button", { name: "가짜 입상자로 답하기" }).click();
  await toChecker();
  await expect(checker.locator("[data-verdict='fail']").first()).toContainText(
    "본인 확인에 실패했습니다",
  );
  await expect(checker).toContainText("그 예측서를 낸 열쇠의 서명이 아닙니다");

  // 3) 새 링크를 보내면 진짜 당첨자가 승인하고 별 세 개를 받는다
  await toWinner();
  await notice
    .getByRole("button", { name: "다른 사람에게 보낼 새 링크" })
    .click();
  await demoUnlock(page, "sign");
  await toChecker();
  await checker.getByRole("button", { name: "확인 시작" }).click();
  await expect(
    checker.getByText("입상자의 승인을 기다리고 있습니다"),
  ).toBeVisible();
  await toWinner();
  // 「등록증으로 승인」: 내 등록증이 나타나 확인을 받고 별 세 개가 빛난다
  await winner.getByRole("button", { name: "등록증으로 승인" }).click();
  await expect(winner.locator("[data-approving='checking']")).toBeVisible();
  await demoUnlock(page, "sign");
  const sas = winner.locator("[data-sas]");
  await expect(sas).toBeVisible({ timeout: 30_000 });
  const stars = ((await sas.getAttribute("data-sas")) ?? "")
    .split(",")
    .map(Number);
  expect(stars).toHaveLength(3);
  await expect(winner).toContainText(
    "입상을 알렸던 그 메신저·메일로 이 세 별 이름을 차례대로 보내 주세요",
  );
  await expect(winner.locator("[data-sas-warning]")).toHaveText(
    "별 세 개는 내가 입상을 알린 그 사람에게만 보내세요.",
  );
  await page.screenshot({
    path: info.outputPath("stardraw-demo-winner.png"),
    fullPage: true,
  });

  // 3) 확인하는 사람: 일부러 차례를 바꿔 한 번 틀리고, 맞게 누른다
  await toChecker();
  await expect(
    checker.getByText("입상자가 보낸 별 세 개를 하늘에서 차례로 눌러 주세요"),
  ).toBeVisible();
  const sky = "[data-pane='checker'] canvas[data-sky='pick']";
  for (const n of [...stars].reverse()) await tapStar(page, sky, n);
  await expect(checker.locator("[data-verdict='wrong']")).toContainText(
    /별 세 개가 맞지 않습니다.*2번 더 할 수 있습니다/,
  );
  // 틀린 별은 잠시 뒤 지워진다
  await expect(checker.getByText("①").first()).toBeVisible();
  await expect
    .poll(async () =>
      checker.locator("ol li").filter({ hasText: /①|②|③/ }).allTextContents(),
    )
    .toEqual(["①", "②", "③"]);
  for (const n of stars) await tapStar(page, sky, n);
  // 이 흐름은 소속을 받지 않고 응모했다: 응모권 주인까지만 확인하고 소속 표시는 없음(2026-10-31 보안 검토 B1)
  await expect(checker.locator("[data-verdict='ok']")).toHaveText(
    "1회 1등 예측서의 주인이 맞습니다",
  );
  await expect(checker.locator("[data-qual-mark='none']")).toHaveText(
    "소속 표시: 없음(증서를 붙이지 않은 예측서)",
  );
  await page.screenshot({
    path: info.outputPath("stardraw-demo-checker.png"),
    fullPage: true,
  });
  await toWinner();
  await expect(
    winner.getByText("확인하는 분의 화면에 초록불이 켜졌습니다"),
  ).toBeVisible();
  await noSideScroll(page);
  // 끝까지 실제 패스키를 한 번도 부르지 않았다
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __credentialCalls: number }).__credentialCalls,
    ),
  ).toBe(0);
});

test("데모: 이미 해 본 기기에서 「1등 되게」를 누른 뒤 회차가 넘어가도 1등이 된다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 저장된 상태와 회차 흐름은 한 크기로
  await page.goto("/stardraw/demo");
  // 이미 해 본 기기: 한 회차 응모·추첨을 거쳐 열쇠와 장부가 저장된 상태(「데모 처음부터」를 누르지 않는다)
  await page.getByRole("button", REGISTER).click();
  await demoUnlock(page, "create");
  await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
  await page.getByRole("button", { name: "자동", exact: true }).click();
  await page.getByRole("button", ENTER).click();
  await demoUnlock(page, "sign");
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "지금 관측" }).click();
  await expect(page.locator("[data-demo-result]")).toBeVisible({
    timeout: 60_000,
  });
  await page.reload();

  // 「1등 되게」로 채운 뒤, 응모보다 먼저 「지금 마감」·「지금 추첨」을 눌러 회차를 넘긴다
  await page.getByRole("button", { name: "1등 되게" }).click();
  await expect(page.getByText("6/6")).toBeVisible();
  const before = await page
    .locator("[data-demo-round]")
    .getAttribute("data-demo-round");
  await page.getByRole("button", { name: "지금 마감" }).click();
  await page.getByRole("button", { name: "지금 관측" }).click();
  await expect(page.locator("[data-demo-round]")).not.toHaveAttribute(
    "data-demo-round",
    before ?? "",
  );
  // 회차가 바뀌면 고른 등수(1등)로 새 회차 번호를 다시 채운다
  await expect(page.getByText("6/6")).toBeVisible();
  // 두 번째 응모: 패스키 만들기 없이 서명 시트 한 번
  const beforeEntry = await demoUnlocks(page);
  await page.getByRole("button", ENTER).click();
  await demoUnlock(page, "sign");
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
  expect((await demoUnlocks(page)) - beforeEntry).toBe(1);
  await page.getByRole("button", { name: "지금 관측" }).click();
  await expect(page.locator("[data-demo-result]")).toHaveText("1등", {
    timeout: 60_000,
  });
});

test(
  "데모 화면 둘러보기: 목록의 화면이 모두 가로 넘침 없이 열리고, 뒤로가기는 목록으로",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 휴대폰 세로 한 크기로
    await page.goto("/stardraw/demo");
    const list = page.getByRole("navigation", { name: "화면 둘러보기" });
    // 목록에서 들어가면 # 조각이 기록에 남아, 뒤로가기와 「화면 목록」이 목록으로 돌아온다
    await list.getByRole("link", { name: "결과 봉투" }).click();
    await expect(page).toHaveURL(/#tour-envelope$/);
    const screen = page.locator("[data-tour-screen][data-tour-ready]");
    await expect(screen.locator("[data-envelope='1']")).toBeVisible({
      timeout: 30_000,
    });
    await page.goBack();
    await expect(list).toBeVisible();
    await list.getByRole("link", { name: "내 예측" }).click();
    await expect(screen.getByText("제 1회").first()).toBeVisible();
    await page.getByRole("button", { name: "← 화면 목록" }).click();
    await expect(list).toBeVisible();
    await expect(page).not.toHaveURL(/#tour/);

    const expectations: [
      string,
      (s: typeof screen) => ReturnType<Page["locator"]>,
    ][] = [
      ["enter", (s) => s.locator("[data-entry-slip]")],
      ["receipt", (s) => s.locator("[data-receipt]")],
      ["draw", (s) => s.locator("[data-draw-result]")],
      ["envelope", (s) => s.locator("[data-envelope='1']")],
      ["rank-1", (s) => s.locator("[data-draw-result='1']")],
      ["rank-2", (s) => s.locator("[data-draw-result='2']")],
      ["rank-3", (s) => s.locator("[data-draw-result='3']")],
      ["rank-4", (s) => s.locator("[data-draw-result='4']")],
      ["rank-5", (s) => s.locator("[data-draw-result='5']")],
      ["lose", (s) => s.getByText("이번에는 등수에 들지 못했습니다")],
      ["mine", (s) => s.getByText("제 1회").first()],
      ["rounds", (s) => s.getByRole("heading", { name: "지난 회차" })],
      ["win-notice", (s) => s.locator("[data-check-url]")],
      ["link-open", (s) => s.getByRole("button", { name: "확인 시작" })],
      ["link-used", (s) => s.locator("[data-link-notice='used']")],
      ["winner", (s) => s.getByText(/입상 확인 요청이 왔습니다/).first()],
      ["checker", (s) => s.getByText("입상자의 승인을 기다리고 있습니다")],
      ["check-ok", (s) => s.locator("[data-verdict='ok']")],
      ["check-fail", (s) => s.locator("[data-verdict='fail']")],
      ["register", (s) => s.getByRole("button", REGISTER)],
      ["id-card", (s) => s.locator("[data-idcard]")],
      [
        "id-earth",
        (s) => s.getByText("우리 은하 › 오리온 팔 › 태양계 › 지구 › 남극"),
      ],
      ["id-laika", (s) => s.locator("[data-egg='laika']")],
      ["id-prince", (s) => s.locator("[data-egg='prince']")],
      ["id-rabbit", (s) => s.locator("[data-egg='rabbit']")],
      ["sheet-create", () => page.locator("[data-demo-unlock='create']")],
      ["sheet-sign", () => page.locator("[data-demo-unlock='sign']")],
      ["sheet-check", () => page.locator("[data-demo-unlock='check']")],
      [
        "in-app",
        (s) => s.getByText(/카카오톡 안에서는 패스키 확인을 마치지 못했습니다/),
      ],
      ["no-passkey", (s) => s.getByText(/패스키를 지원하지 않습니다/)],
      // 연출 항목: 시험은 움직임 줄이기라 결과 모습만 보인다
      ["fx-gate", (s) => s.locator("[data-gate]")],
      ["fx-issue", (s) => s.locator("[data-issued='new']")],
      [
        "fx-issue-earth",
        (s) => s.locator("[data-issued-origin]").filter({ hasText: "지구" }),
      ],
      [
        "fx-issue-andromeda",
        (s) =>
          s.locator("[data-issued-origin]").filter({ hasText: "안드로메다" }),
      ],
      ["fx-welcome", (s) => s.locator("[data-idcard]")],
      ["fx-submit", (s) => s.locator("[data-receipt]")],
      ["fx-print", (s) => s.locator("[data-receipt]")],
      ["fx-bounce", () => page.locator("[data-bounce]")],
      [
        "fx-error-busy",
        () =>
          page.locator("[data-entry-error]").filter({ hasText: "너무 바빠" }),
      ],
      [
        "fx-error-offline",
        () =>
          page.locator("[data-entry-error]").filter({ hasText: "연락이 닿지" }),
      ],
      ["fx-card-open", (s) => s.locator("[data-card='open']")],
      ["fx-card-entered", (s) => s.locator("[data-card='entered']")],
      [
        "fx-card-drawing",
        (s) => s.locator("[data-round-note='closed-entered']"),
      ],
      [
        "fx-card-closed-none",
        (s) => s.locator("[data-round-note='closed-none']"),
      ],
    ];
    for (const [id, find] of expectations) {
      await page.evaluate((h) => {
        window.location.hash = h;
      }, `#tour-${id}`);
      await expect(page.locator(`[data-tour-screen='${id}']`)).toBeVisible();
      await expect(find(screen)).toBeVisible();
      await noSideScroll(page);
      await page.screenshot({
        path: info.outputPath(`stardraw-tour-${id}.png`),
        fullPage: true,
      });
    }
    // 남의 등록증(드문 사진 견본)은 이 기기의 열쇠로 서명해도 맞지 않아 조용히 실패한다
    await page.evaluate(() => {
      window.location.hash = "#tour-id-laika";
    });
    const egg = screen.locator("[data-idcard]");
    await expect(egg).toBeVisible();
    await egg.click({ position: CARD_TAP });
    await expect(screen.getByText("확인하지 못했습니다")).toBeVisible();
    await expect(egg.locator("[data-owner-ok]")).toHaveCount(0);
    // 내 것(데모 열쇠)은 통과
    await page.evaluate(() => {
      window.location.hash = "#tour-id-card";
    });
    const own = screen.locator("[data-idcard]");
    await own.click({ position: CARD_TAP });
    await expect(own.locator("[data-owner-ok]")).toBeVisible();
  },
);

test("데모 둘러보기 연출: 접수증 출력이 오버레이로 나왔다 걷히고, 「다시 보기」로 다시 나온다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 한 크기로
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/stardraw/demo#tour-fx-print");
  const overlay = page.locator("[data-stage-overlay]");
  await expect(overlay).toBeVisible({ timeout: 30_000 });
  // 오버레이는 걷히고(조건으로 기다린다) 영수증 화면이 남는다
  await expect(overlay).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("[data-receipt]")).toBeVisible();
  await page.getByRole("button", { name: "다시 보기" }).click();
  await expect(overlay).toBeVisible();
});

/**
 * 「관측지로 가기」로 결과 전에 들어가면 남은 시간을 보이며 기다리고, 결과가 들어오는 순간 추첨으로 바뀐다.
 * 결과 전에 나가면 "열어 봄"이 남지 않아 정답 가리기가 그대로다(연습 장부의 건너뛰기로 결과를 결정적으로 들인다)
 */
test("관측지로 가기: 결과 전에는 기다리고, 결과가 오면 바로 관측", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  await virtualAuthenticator(page);
  await page.goto("/stardraw");
  await page.getByRole("button", REGISTER).click();
  await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
  await page.getByRole("button", { name: "자동", exact: true }).click();
  await page.getByRole("button", ENTER).click();
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
  await page.goto("/stardraw");
  await page.locator("[data-card='entered'] [data-go-draw]").click();
  await expect(page).toHaveURL(/#draw-1$/);
  const wait = page.locator("[data-draw-wait='1']");
  await expect(wait).toContainText("관측까지");
  // 결과 전에 나갔다 와도 정답 가리기가 풀리지 않는다(열어 봄이 남지 않는다)
  await page.locator("[data-tab='home']").click();
  await page.locator("[data-card='entered'] [data-go-draw]").click();
  await expect(wait).toBeVisible();
  // 기다리는 동안 결과가 들어오면 그 자리에서 추첨으로
  await page.getByRole("button", { name: /다음 관측까지 건너뛰기/ }).click();
  await expect(page.locator("[data-draw-result]")).toBeVisible({
    timeout: 30_000,
  });
  await expect(wait).toHaveCount(0);
});

/**
 * 이 기기의 첫 추첨은 끝까지 보고(건너뛰기 없음), 그 뒤로는 이미 결과가 나온 회차를 열면 「추첨 건너뛰기」가 있다.
 * 건너뛰면 바로 결과이고 열어 봄으로 친다. 실시간(기다리던 화면에서 결과가 들어와 시작한 추첨)에는 없다.
 * 응모는 움직임 줄이기로 빨리 지나고, 추첨만 연출을 켜서 본다
 */
test("관측 건너뛰기: 첫 관측은 끝까지, 그 뒤 나중에 연 회차만", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  test.setTimeout(150_000);
  await virtualAuthenticator(page);
  const skipDraw = page.getByRole("button", { name: "관측 건너뛰기" });
  const result = page.locator("[data-draw-result]");
  const enter = async (first: boolean) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/stardraw");
    if (first) {
      await page.getByRole("button", REGISTER).click();
      await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
    } else await page.getByRole("button", { name: TO_PICK }).click();
    await page.getByRole("button", { name: "자동", exact: true }).click();
    await page.getByRole("button", ENTER).click();
    await expect(page.locator("[data-receipt]")).toBeVisible({
      timeout: 30_000,
    });
    await page.goto("/stardraw");
  };
  const skipToDraw = async () => {
    const skip = page.getByRole("button", { name: /다음 관측까지 건너뛰기/ });
    await skip.click();
    await expect(skip).toBeEnabled({ timeout: 30_000 });
  };

  // (가) 첫 추첨: 건너뛰기 없이 끝까지
  await enter(true);
  await skipToDraw();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator("[data-envelope]").click();
  await expect(page.locator("[data-draw-ball], canvas").first()).toBeVisible();
  await expect(skipDraw).toHaveCount(0);
  await showDrawResult(page, true);

  // (나) 끝까지 본 뒤 나중에 연 회차: 건너뛰기가 있고, 누르면 바로 결과·열어 봄
  await enter(false);
  await skipToDraw();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator("[data-envelope]").click();
  await skipDraw.click({ timeout: 10_000 });
  await expect(result).toBeVisible({ timeout: 5_000 });
  await page.locator("[data-tab='home']").click();
  await expect(page.locator("[data-envelope]")).toHaveCount(0);

  // (다) 실시간: 기다리는 화면에서 결과가 들어와 시작한 추첨에는 건너뛰기가 없다
  await enter(false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator("[data-card='entered'] [data-go-draw]").click();
  await expect(page.locator("[data-draw-wait]")).toBeVisible();
  await page.getByRole("button", { name: /다음 관측까지 건너뛰기/ }).click();
  await expect(page.locator("[data-draw-wait]")).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect(skipDraw).toHaveCount(0);
  await showDrawResult(page, true);
  await expect(skipDraw).toHaveCount(0);
});

/** 마감 직전 응모까지 가는 길: 등록하고, 연습 장부 시각을 화면 마감(12:54:55) 15초 전으로 옮겨 응모를 시작한다 */
async function toEntryEdge(page: Page) {
  await virtualAuthenticator(page);
  await page.goto("/stardraw");
  await page.getByRole("button", REGISTER).click();
  await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
  await page.clock.setSystemTime(new Date("2026-11-02T03:54:40Z"));
  await expect(page.locator("[data-hurry]")).toContainText(
    "예측 접수에 시간이 걸리니 서둘러 주세요.",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("button", { name: "자동", exact: true }).click();
  await page.getByRole("button", ENTER).click();
  // 남은 시간이 연출보다 짧아 용지는 한 번에 칠해져 곧바로 내기를 기다린다
  await page
    .locator("[aria-label='예측서 제출'][aria-disabled='false']")
    .press("Enter", { timeout: 10_000 });
  return page.locator("[aria-label='신분증 제출'][aria-disabled='false']");
}

/**
 * 마감 안내는 장부(서버) 시각으로 화면 마감 1분 전부터, 하늘판 위쪽 가장자리에 겹쳐 뜬다.
 * 자리를 차지하지 않아 들어올 때 화면이 1px도 밀리지 않고, 머리 줄 「홈」과 겹치지 않는다
 */
test("마감 안내: 1분 전부터, 화면을 밀지 않고 하늘판 위에", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  await virtualAuthenticator(page);
  await page.goto("/stardraw");
  await page.getByRole("button", REGISTER).click();
  await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
  const hurry = page.locator("[data-hurry]");
  const sky = page.locator("[data-sky-wrap]");
  const cta = page.getByRole("button", ENTER);
  await page.clock.setSystemTime(new Date("2026-11-02T03:53:54Z"));
  await expect(hurry).toHaveCount(0);
  const skyBefore = await sky.boundingBox();
  const ctaBefore = await cta.boundingBox();
  await page.clock.setSystemTime(new Date("2026-11-02T03:53:56Z"));
  await expect(hurry).toContainText("마감까지 0:59");
  expect(await sky.boundingBox()).toEqual(skyBefore);
  expect(await cta.boundingBox()).toEqual(ctaBefore);
  const back = await page
    .getByRole("button", { name: "홈", exact: true })
    .boundingBox();
  const box = await hurry.boundingBox();
  expect(box && back && box.y >= back.y + back.height).toBe(true);
  expect(box && skyBefore && box.y >= skyBefore.y).toBe(true);
  await page.clock.setSystemTime(new Date("2026-11-02T03:53:54Z"));
  await expect(hurry).toHaveCount(0);
});

/**
 * 예측이 마감되면 접수처는 하늘 아래를 닫고 몇 초 뒤 관측지로 옮긴다(2026-11-02 사용자). 접수처 밖의 화면에는
 * 우주국 방송 토스트가 뜨고, 누르면 관측지로 간다
 */
test(
  "예측 마감: 접수처는 몇 초 뒤 관측지로, 다른 화면엔 방송 토스트",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 휴대폰 세로 한 크기로
    // 진동을 부른 기록(방송이 내려오는 순간 [30, 80, 30] 한 번, docs/36 11-70)
    await page.addInitScript(() => {
      const w = window as unknown as { __vibrated: unknown[] };
      w.__vibrated = [];
      Object.defineProperty(navigator, "vibrate", {
        configurable: true,
        value: (p: unknown) => {
          w.__vibrated.push(p);
          return true;
        },
      });
    });
    const broadcastBuzzes = () =>
      page.evaluate(() =>
        (window as unknown as { __vibrated: unknown[] }).__vibrated.filter(
          (p) => JSON.stringify(p) === "[30,80,30]",
        ),
      );
    await virtualAuthenticator(page);
    await page.goto("/stardraw");
    await page.getByRole("button", REGISTER).click();
    await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
    await expect(page).toHaveURL(/\/stardraw\/now$/);
    await expect(page.getByRole("button", ENTER)).toBeVisible();
    const toast = page.locator("[data-broadcast]");
    // 화면 마감(:54:55) 뒤: 하늘 아래를 닫고 안내(접수처에는 토스트를 겹쳐 띄우지 않는다)
    // 시계를 멈춰 몇 초 뒤 옮겨 가기 전에 안내를 본다
    await page.clock.pauseAt(new Date("2026-11-02T03:54:57Z"));
    const closed = page.locator("[data-enter-closed]");
    await expect(closed).toContainText("1회 예측이 마감되었습니다.");
    await expect(closed).toContainText("초 뒤 관측지로 이동합니다.");
    await expect(page.getByRole("button", ENTER)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "자동", exact: true }),
    ).toHaveCount(0);
    await expect(toast).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath("stardraw-enter-closed.png"),
      fullPage: true,
    });
    // 「홈」으로 나가면 첫 화면이 다 뜨고 잠깐 쉰 뒤 방송이 내려온다(뜨자마자 덮지 않는다), 누르면 관측지
    await page.getByRole("button", { name: "홈", exact: true }).click();
    await expect(page).toHaveURL(/\/stardraw$/);
    await expect(page.locator("nav [data-tab='home']:visible")).toBeVisible();
    await expect(toast).toHaveCount(0);
    await fastForwardUntil(page, async () => (await toast.count()) > 0);
    await expect(toast).toContainText("카노푸스 우주국");
    // 관측까지 5분 남은 마감 직후에는 「곧 시작」 대신 마감과 관측 시각(관측 15초 전 관측 안내부터 관측지로 부른다)
    await expect(toast).toContainText(
      /1회 예측을 마감했습니다\. 관측은 \d\d:00입니다\./,
    );
    expect(await broadcastBuzzes()).toHaveLength(1);
    await page.screenshot({ path: info.outputPath("stardraw-broadcast.png") });
    await toast.click();
    await expect(page).toHaveURL(/\/stardraw\/now$/);
    await expect(page.locator("[data-draw-wait='1']")).toBeVisible();
    await expect(toast).toHaveCount(0);
  },
);

/**
 * 지금 회차(/stardraw/now): 고르던 별은 자동 저장되고, 마감 몇 초 뒤 관측지로 옮겨 간다. 방송은 밀면 사라진다.
 * 다음 회차에 접수처로 오면 「바구니에 담아 둔 별」을 불러와 한 칸씩 옮겨 적는다
 */
test(
  "지금 회차: 마감 뒤 관측지로, 방송은 밀어 닫고, 쓰던 예측서를 불러온다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 휴대폰 세로 한 크기로
    await virtualAuthenticator(page);
    await page.goto("/stardraw");
    await page.getByRole("button", REGISTER).click();
    await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
    await page.getByRole("button", { name: "자동", exact: true }).click();
    await page.clock.pauseAt(new Date("2026-11-02T03:54:57Z"));
    const closed = page.locator("[data-enter-closed]");
    await expect(closed).toContainText("예측이 마감되었습니다.");
    // 몇 초 뒤 같은 주소에서 관측지로
    await page.clock.fastForward(6000);
    await page.clock.resume();
    await expect(page.locator("[data-draw-wait='1']")).toBeVisible();
    await expect(page).toHaveURL(/\/stardraw\/now$/);
    // 첫 화면의 방송은 아래로 조금 끌면 뒤를 보이고 제자리로, 더 밀면 그 회차 동안 사라진다(옆으로 미는 판정은 단위 시험)
    await page.getByRole("button", { name: "홈", exact: true }).click();
    const toast = page.locator("[data-broadcast]");
    await fastForwardUntil(page, () => toast.isVisible());
    const box = await toast.boundingBox();
    if (!box) throw new Error("토스트 자리 없음");
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 40, { steps: 4 });
    await page.mouse.up();
    await expect(toast).toBeVisible();
    // 제자리로 돌아온 뒤 다시 잡는다(돌아오는 0.3초 사이에는 처음 잰 자리에 토스트가 없을 수 있다)
    await expect
      .poll(async () => Math.round((await toast.boundingBox())?.y ?? -1))
      .toBe(Math.round(box.y));
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy + 120, { steps: 5 });
    await page.mouse.up();
    await expect(toast).toHaveCount(0);
    // 1회 관측(정각부터 1분)이 끝나 2회가 열리면 접수처에 쓰던 예측서
    await page.clock.setSystemTime(new Date("2026-11-02T04:01:30Z"));
    await page
      .getByRole("button", { name: "별 6개 고르기" })
      .click({ timeout: 30_000 });
    const draft = page.getByRole("region", { name: "바구니에 담아 둔 별" });
    await expect(draft).toContainText("바구니에 담아 둔 별이 있어요 · 6개");
    await page.screenshot({
      path: info.outputPath("stardraw-draft.png"),
      fullPage: true,
    });
    await draft.getByRole("button", { name: "불러오기" }).click();
    await expect(draft).toHaveCount(0);
    await page.clock.fastForward(4000);
    await expect(page.getByText("6/6", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", ENTER)).toBeEnabled();
  },
);

/** 마감 직전: 위에 "마감까지 …" 안내가 뜨고, 연출을 줄여 마감 전에 접수된다 */
test("마감 직전 예측: 줄인 연출로 마감 전에 접수", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  const card = await toEntryEdge(page);
  await card.press("Enter", { timeout: 10_000 });
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
});

/**
 * 손짓 안내 스크린샷용: 되풀이하는 손짓을 한 바퀴의 `at`(0~1) 자리에 세운다(어느 순간에 찍혀도 같은 그림이 되게).
 * 찍은 뒤에는 다시 돌린다
 */
async function holdHint(
  hint: Locator,
  at: number,
  run: () => Promise<unknown>,
) {
  const set = (paused: boolean) =>
    hint.evaluate(
      (el, a) => {
        for (const x of el.getAnimations({ subtree: true })) {
          const d = Number(x.effect?.getComputedTiming().duration ?? 0);
          if (a.paused) {
            x.pause();
            x.currentTime = d * a.at;
          } else x.play();
        }
      },
      { paused, at },
    );
  await set(true);
  await run();
  await set(false);
}

/**
 * 예측판·예측서·신분증을 기다리며 가만히 있으면 손짓이 나오고(별·지문 단추는 누르기, 예측서는 밀어 올리기), 손을 대면
 * 사라진다. 신분증은 등록증이 가운데에 다 보이고 아래 지문 단추를 누른다(docs/36 11-63)
 */
test(
  "가만히 있으면 손짓 안내: 예측서는 밀어 올리기, 지문 단추는 누르기",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 휴대폰 세로 한 크기로
    await virtualAuthenticator(page);
    await page.goto("/stardraw");
    await page.getByRole("button", REGISTER).click();
    await page.getByRole("button", { name: TO_PICK_ISSUED }).click();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    // 편지 → 등록 신청 → 등록증 덮개가 겹쳐 열렸다 닫혀도 뒤 페이지 스크롤이 풀려 있다(2026-11-03 PC 제보)
    await expect(page.locator("[data-stage-overlay]")).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.style.overflow))
      .toBe("");
    // 별을 아직 안 골랐으면 아무 별 하나 위에서 누르는 손짓
    await speedUpAnimations(page);
    const star = page.locator("[data-star-hint]");
    await fastForwardUntil(page, () => star.isVisible());
    await expect(star).toHaveCSS("pointer-events", "none");
    await holdHint(star.locator("[data-idle-hint='tap']"), 0.4, () =>
      page.screenshot({ path: info.outputPath("stardraw-hint-star.png") }),
    );
    await page.getByRole("button", { name: "자동", exact: true }).click();
    await expect(star).toHaveCount(0);
    await page.getByRole("button", ENTER).click();
    const sheet = page.locator(
      "[aria-label='예측서 제출'][aria-disabled='false']",
    );
    const swipe = sheet.locator("[data-idle-hint='swipe-up']");
    await fastForwardUntil(page, () => swipe.isVisible());
    // 손짓은 예측서 안에 겹치고, 누름을 가로채지 않는다
    await expect(swipe).toHaveCSS("pointer-events", "none");
    await expect(swipe).toHaveText("");
    await holdHint(swipe, 0.45, () =>
      page.screenshot({ path: info.outputPath("stardraw-hint-swipe.png") }),
    );
    // 손을 대면(키) 곧바로 사라진다
    await page.keyboard.press("Shift");
    await expect(swipe).toHaveCount(0);
    await sheet.press("Enter");

    const card = page.locator(
      "[aria-label='신분증 제출'][aria-disabled='false']",
    );
    const finger = page.getByRole("button", {
      name: "본인 확인으로 신분증 제출",
    });
    const cancel = page.getByRole("button", { name: "취소", exact: true });
    // 지문 단추·「취소」는 아래에서 살짝 올라오며 나타난다(끝나도 남는 연출). 숨 쉬듯 되풀이하는 것은 끝나지 않아 뺀다
    const appeared = (target: Locator) =>
      target.evaluate((el) =>
        el
          .getAnimations()
          .every(
            (a) =>
              a.playState === "finished" ||
              a.effect?.getComputedTiming().iterations === Infinity,
          ),
      );
    // 등록증이 가운데로 다 올라오고 지문 단추·「취소」도 다 나타난 뒤(움직임이 끝난 뒤) 자리를 잰다.
    // 등록증만 기다리면 부하 아래 단추가 아직 올라오는 중에 재어 위아래 순서가 어긋날 수 있다
    await fastForwardUntil(
      page,
      async () =>
        (await finger.isVisible()) &&
        (await card.evaluate((el) => el.getAnimations().length === 0)) &&
        (await appeared(finger)) &&
        (await appeared(cancel)),
    );
    // 휴대폰(터치)은 지문을 가리키는 문구. 등록증은 화면 안에 다 보이고, 지문 단추·「취소」와 겹치지 않는다
    await expect(
      page.getByText("지문을 눌러 신분증을 제출해 주세요.", { exact: true }),
    ).toBeVisible();
    await expect(finger).toContainText("본인 확인");
    const view = page.viewportSize() as { width: number; height: number };
    const cardBox = await card.boundingBox();
    const fingerBox = await finger.boundingBox();
    const cancelBox = await cancel.boundingBox();
    if (!cardBox || !fingerBox || !cancelBox) throw new Error("자리 없음");
    expect(cardBox.y).toBeGreaterThanOrEqual(0);
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(fingerBox.y);
    expect(fingerBox.y + fingerBox.height).toBeLessThanOrEqual(cancelBox.y);
    expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(view.height);
    const tap = finger.locator("[data-idle-hint='tap']");
    await fastForwardUntil(page, () => tap.isVisible());
    await expect(tap).toHaveCSS("pointer-events", "none");
    await expect(card.locator("[data-idle-hint]")).toHaveCount(0);
    await holdHint(tap, 0.4, () =>
      page.screenshot({ path: info.outputPath("stardraw-hint-tap.png") }),
    );
    await finger.click();
    await expect(finger).toHaveCount(0);
    await untilStageGone(page);
    await expect(page.locator("[data-receipt]")).toBeVisible({
      timeout: 30_000,
    });
  },
);

/**
 * 우주인 등록 신청서(docs/36 11-65): 서명 전에는 지문 단추와 안심 한 줄, 밀어 올려도 내지 않는다. 지문 단추를 누르면
 * 패스키를 만들고 서명 칸에 지문 도장, 성명·주소가 채워진 뒤 밀어 올려 낸다. 낼 때 패스키 창은 다시 뜨지 않는다.
 * 휴대폰은 지문, PC는 「본인 확인」을 가리키는 문구
 */
test(
  "우주인 등록 신청서: 지문으로 서명해 채우고 밀어 올려 낸다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 PC 한 크기씩
    const touch = info.project.name === "phone-portrait";
    await virtualAuthenticator(page);
    await countPasskeyCalls(page);
    await toEntry(page);
    // 편지 연출 없이 입구에서 바로 등록을 누르고, 신청서부터 연출을 켠다
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page
      .locator("[data-key-setup]")
      .getByRole("button", REGISTER)
      .click();
    await speedUpAnimations(page);
    const form = page.locator("[data-register-form]");
    const sheet = page.locator("[aria-label='신청서 제출']");
    const finger = page.getByRole("button", {
      name: "본인 확인으로 신청서 서명",
    });
    // 신청서가 다 올라오고 지문 단추가 나타난 뒤 자리를 잰다(되풀이하는 떠오름은 끝나지 않으니 뺀다)
    await fastForwardUntil(
      page,
      async () =>
        (await finger.isVisible()) &&
        (await sheet.evaluate((el) =>
          el
            .getAnimations()
            .every(
              (x) => x.effect?.getComputedTiming().iterations === Infinity,
            ),
        )),
    );
    await expect(
      page.getByText(
        touch
          ? "지문을 눌러 신청서에 서명해 주세요."
          : "「본인 확인」을 눌러 신청서에 서명해 주세요.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.locator("[data-register-note]")).toHaveText(
      "지문·얼굴 정보는 이 기기 밖으로 나가지 않습니다. 이름·이메일·비밀번호는 받지 않습니다.",
    );
    await expect(form.locator("th")).toHaveText([
      "신청 구분",
      "작성일",
      "성명",
      "주소",
      "신분 확인",
      "서명",
    ]);
    await expect(form).not.toContainText("등록번호");
    await expect(form.locator("[data-register-field='name']")).toHaveText("");
    // 서명 칸(「(인)」 자리)에 빛나는 지문 자리(11-70). 서명 칸 안에 들어 있다
    const seal = form.getByRole("button", { name: "서명 칸에 지문으로 서명" });
    await expect(seal).toBeVisible();
    // 지문 자리는 신청서가 올라온 뒤 아래에서 6px 떠오르며 나타난다(sd-finger-in). 떠오르는 중에 재면 칸 밖으로
    // 1px쯤 나와 가끔 실패했다(2026-12-02 이 맥, 588.46 > 587.5). 떠오름이 끝난 자리를 잰다
    await animationsDone(seal);
    const sealBox = await seal.boundingBox();
    const cellBox = await form
      .locator("td:has([data-register-seal])")
      .boundingBox();
    if (!sealBox || !cellBox) throw new Error("서명 칸 자리 없음");
    expect(sealBox.y).toBeGreaterThanOrEqual(cellBox.y);
    expect(sealBox.y + sealBox.height).toBeLessThanOrEqual(
      cellBox.y + cellBox.height,
    );
    // 신청서·지문 단추·「취소」가 화면 안에서 겹치지 않는다(휴대폰은 작은 화면 360×640에서도)
    const fits = async () => {
      const view = page.viewportSize() as { width: number; height: number };
      const formBox = await form.boundingBox();
      const fingerBox = await finger.boundingBox();
      const cancelBox = await page
        .getByRole("button", { name: "취소", exact: true })
        .boundingBox();
      if (!formBox || !fingerBox || !cancelBox) throw new Error("자리 없음");
      expect(formBox.y).toBeGreaterThanOrEqual(0);
      expect(formBox.y + formBox.height).toBeLessThanOrEqual(fingerBox.y);
      expect(fingerBox.y + fingerBox.height).toBeLessThanOrEqual(cancelBox.y);
      expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(view.height);
    };
    await fits();
    if (touch) {
      const size = page.viewportSize() as { width: number; height: number };
      await page.setViewportSize({ width: 360, height: 640 });
      await fits();
      if (SAVE_SCREENSHOTS)
        await page.screenshot({ path: info.outputPath("register-small.png") });
      await page.setViewportSize(size);
    }
    // 서명 전에는 밀어 올려도 내지 않는다(패스키도 열지 않는다)
    await expect(sheet).toHaveAttribute("aria-disabled", "true");
    await sheet.press("Enter");
    expect(await passkeyCalls(page)).toEqual({ create: 0, get: 0 });
    // 가만히 있으면 지문 단추 위에 누르는 손짓
    const tap = finger.locator("[data-idle-hint='tap']");
    await fastForwardUntil(page, () => tap.isVisible());
    await holdHint(tap, 0.4, () =>
      page.screenshot({
        path: info.outputPath(touch ? "register-sign.png" : "register-pc.png"),
      }),
    );

    await finger.click();
    const ready = page.locator(
      "[aria-label='신청서 제출'][aria-disabled='false']",
    );
    await fastForwardUntil(page, () => ready.isVisible());
    expect(await passkeyCalls(page)).toEqual({ create: 1, get: 0 });
    await expect(
      page.getByText("신청서를 밀어 올려서 제출해 주세요.", { exact: true }),
    ).toBeVisible();
    await expect(
      form.locator("[data-register-signed] [data-fingermark]"),
    ).toBeVisible();
    // 지문 자리는 걷히고 그 자리에 도장이 남았다
    await expect(form.locator("[data-register-seal]")).toHaveCount(0);
    const name = form.locator("[data-register-field='name']");
    await expect(name).not.toHaveText("");
    await expect(form.locator("[data-register-field='address']")).toContainText(
      "›",
    );
    await expect(page.locator("[data-register-note]")).toHaveCount(0);
    if (SAVE_SCREENSHOTS) {
      await animationsDone(form);
      await page.screenshot({ path: info.outputPath("register-signed.png") });
    }
    const who = (await name.textContent()) as string;
    await ready.press("Enter");
    const issued = page.locator("[data-issued='new']");
    await fastForwardUntil(page, () => issued.isVisible());
    await expect(issued).toContainText(`${who} 님,`);
    // 낼 때 패스키 창은 다시 뜨지 않았다
    expect(await passkeyCalls(page)).toEqual({ create: 1, get: 0 });
  },
);

/** 내밀기를 미루다 마감을 넘겨 반송받고, 「이 답안지 보관하기」로 챙긴다 */
async function bounceAndKeep(page: Page) {
  const card = await toEntryEdge(page);
  await card.waitFor({ timeout: 10_000 });
  await page.clock.runFor(25_000);
  await card.press("Enter");
  // 마감을 넘겼으니 반송까지의 연출은 빨리 감는다(CSS 20배, 타이머는 시계로)
  await speedUpAnimations(page);
  const bounce = page.locator("[data-bounce]");
  await fastForwardUntil(page, () =>
    bounce
      .getByText("예측 마감(12:54:55) 뒤에 도착했습니다.")
      .isVisible()
      .catch(() => false),
  );
  // 냈던 1회 용지가 칠한 칸 그대로 「접수 반송」 도장과 함께 돌아온다
  await expect(
    bounce.getByRole("group", { name: "1회 예측서" }).locator("[data-marked]"),
  ).toHaveCount(6);
  await expect(bounce).toContainText("접수 반송");
  await expect(
    page
      .getByRole("dialog", { name: "접수 반송" })
      .getByRole("button", { name: "닫기" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "이 예측서 보관하기" }).click();
  await expect(page.getByText("이번 회차 관측지로 가 볼까요?")).toBeVisible();
  return card;
}

/**
 * 마감을 넘겨 반송된 용지를 보관하면 추첨을 보러 갈지 묻는다. 다음 회차가 열리면 어느 입구(추첨 화면의 「다음 회차
 * 응모」, 회차 카드의 「별 6개 고르기」)로 들어와도 응모 페이지 하늘 위에 보관한 답안지 칸이 있고, 「이 답안지로 응모」면
 * 새 회차로 다시 서명해 접수된다. 반송은 내 응모에 남지 않고, 낸 뒤에는 보관한 답안지가 사라진다
 */
test("반송된 예측서 보관: 관측 화면에서 다음 회차 예측으로 들어와 이 예측서로 내기", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  await bounceAndKeep(page);
  await page
    .getByRole("dialog", { name: "접수 반송" })
    .getByRole("button", { name: "관측지로 가기" })
    .click();
  // 마감한 회차의 관측지는 지금 회차 화면 안에 있다
  await expect(page).toHaveURL(/\/stardraw\/now$/);
  // 1회 관측(마감 5분 뒤 13:00부터 1분)이 끝나 2회가 열리면 추첨 결과 아래 「다음 회차 응모」
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setSystemTime(new Date("2026-11-02T04:01:30Z"));
  await page
    .getByRole("button", { name: "다음 회차 예측" })
    .click({ timeout: 30_000 });
  const kept = page.getByRole("region", { name: "보관한 예측서" });
  await expect(kept).toContainText("보관한 예측서(1회)");
  await kept.getByRole("button", { name: "이 예측서로 내기" }).click();
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
  // 반송된 1회 용지는 내 응모에 남지 않고 다시 낸 2회 하나만, 보관한 답안지는 사라진다
  // (새로고침하면 시험 시계가 처음으로 돌아가 앱 안에서 옮겨 다닌다)
  await page.getByRole("button", { name: "내 예측", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "내 예측" }).getByRole("listitem"),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "홈", exact: true }).click();
  await expect(page.locator("[data-round-note]")).toHaveAttribute(
    "data-round-note",
    "open-entered",
  );
  await expect(page.locator("[data-kept-note]")).toHaveCount(0);
});

/**
 * 회차 카드는 「별 6개 고르기」 하나에 "보관한 답안지가 있어요."만 알린다. 응모 페이지에서 보관한 답안지를 두고 하늘에서
 * 새로 골라 내면, 응모가 접수된 뒤 보관한 답안지는 저절로 버려진다
 */
test("반송된 예측서 보관: 회차 카드로 들어와 새로 고르면 보관한 예측서가 사라진다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  await bounceAndKeep(page);
  await page.getByRole("button", { name: "첫 화면으로" }).click();
  await page.clock.setSystemTime(new Date("2026-11-02T04:01:30Z"));
  await expect(page.locator("[data-kept-note]")).toHaveText(
    "보관한 예측서가 있어요.",
    { timeout: 30_000 },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "별 6개 고르기" }).click();
  await expect(
    page.getByRole("region", { name: "보관한 예측서" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "자동", exact: true }).click();
  await page.getByRole("button", ENTER).click();
  await expect(page.locator("[data-receipt]")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "홈", exact: true }).click();
  await expect(page.locator("[data-round-note]")).toHaveAttribute(
    "data-round-note",
    "open-entered",
  );
  await expect(page.locator("[data-kept-note]")).toHaveCount(0);
});

test(
  "등록증 끌기: 가로는 민 방향으로 뒤집고 못 넘기면 제자리, 세로는 기울기만, 단추는 그대로. 등록증을 내밀면 본인 확인과 열쇠 꺼내기",
  {
    tag: "@no-phone-landscape",
  },
  async ({ page }, info) => {
    // PC와 휴대폰 세로로
    // 끄는 동안 따라 도는 모습까지 보려고 움직임을 켠다. 판정은 각도 변수와 뒤집힘 표시로만(시간을 기다리지 않는다)
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/stardraw/demo#tour-id-card");
    const screen = page.locator("[data-tour-screen][data-tour-ready]");
    const stage = screen.locator("[data-idcard-stage]");
    await expect(stage.locator("[data-idcard]")).toBeVisible({
      timeout: 30_000,
    });
    const turn = stage.locator(".sd-idcard-flip");
    const angle = (name: "--ang" | "--rx") =>
      turn.evaluate(
        (el, n) => Number.parseFloat(el.style.getPropertyValue(n) || "0"),
        name,
      );
    const box = (await stage.boundingBox()) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    /** 가운데에서 (fx, fy)만큼(카드 너비·높이 비율) 끈다. 떼기 전 할 일은 `during` */
    const drag = async (
      fx: number,
      fy: number,
      during?: () => Promise<void>,
    ) => {
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + box.width * fx, cy + box.height * fy, {
        steps: 5,
      });
      await during?.();
      await page.mouse.up();
    };

    // 조금 밀면 민 만큼 돌고(너비 20% = 26도) 떼면 제자리
    await drag(0.2, 0, async () => {
      await expect.poll(() => angle("--ang")).toBeGreaterThan(20);
      expect(await angle("--ang")).toBeLessThan(32);
    });
    await expect(turn).not.toHaveAttribute("data-flipped");
    expect(await angle("--ang")).toBe(0);

    // 문턱을 넘겨 오른쪽으로 밀면 오른쪽으로(+180) 뒤집힌다
    await drag(0.5, 0);
    await expect(turn).toHaveAttribute("data-flipped", "");
    expect(await angle("--ang")).toBe(180);
    await expect(screen.locator("[data-key-mask]")).toBeVisible();
    // 뒷면에서 왼쪽으로 밀면 왼쪽으로 돌아 앞면, 한 번 더 왼쪽이면 -180(각이 쌓인다)
    await drag(-0.5, 0);
    await expect(turn).not.toHaveAttribute("data-flipped");
    expect(await angle("--ang")).toBe(0);
    await drag(-0.5, 0);
    await expect(turn).toHaveAttribute("data-flipped", "");
    expect(await angle("--ang")).toBe(-180);
    // 「앞면 보기」 단추는 그대로
    await page.locator("[data-flip-card]").click();
    await expect(turn).not.toHaveAttribute("data-flipped");
    expect(await angle("--ang")).toBe(0);

    // 세로로 크게 끌어도 위아래로 기울 뿐(최대 22도) 뒤집히지 않는다
    await drag(0, 0.45, async () => {
      await expect.poll(() => angle("--rx")).toBeLessThan(-10);
      expect(await angle("--rx")).toBeGreaterThanOrEqual(-22);
      expect(await angle("--ang")).toBe(0);
    });
    await expect(turn).not.toHaveAttribute("data-flipped");
    expect(await angle("--rx")).toBe(0);

    // 주소 단추 위에서 시작해 끌면 단추가 눌리지 않고, 짧게 누르면 눌린다
    const address = stage.getByRole("button", { name: /^주소:/ });
    const at = (await address.boundingBox()) as { x: number; y: number };
    await page.mouse.move(at.x + 4, at.y + 4);
    await page.mouse.down();
    await page.mouse.move(at.x + 40, at.y + 4, { steps: 4 });
    await page.mouse.up();
    await expect(screen.locator("[data-full-address]")).toHaveCount(0);
    await address.click();
    await expect(screen.locator("[data-full-address]")).toBeVisible();
    // 카드를 짧게 누르면 본인 확인(둘러보기는 확인을 바로 통과시킨다)
    await stage.locator("[data-idcard]").click({ position: CARD_TAP });
    // 본인 확인은 신분증 제시 틀: 아래에서 올라온 등록증을 내밀면(Enter도 같다) 확인, 연출이 끝나면 카드에 확인됨.
    // 끌기 판정이 끝났으니 여기부터 연출은 실제 시간으로 기다리지 않는다(CSS 20배, 타이머는 시계로 빨리 감기)
    await pressWhenShown(
      page,
      page.locator("[aria-label='신분증 확인'][aria-disabled='false']"),
    );
    await fastForwardUntil(page, () =>
      stage.locator("[data-owner-ok]").isVisible(),
    );
    await expect(stage.locator("[data-owner-ok]")).toBeVisible();
    // 뒷면 열쇠 꺼내기도 같은 틀: 가린 줄을 누르고 등록증을 내밀면 열쇠가 보인다. 틀은 위에서 두 크기로 보았으니 PC에서만
    if (info.project.name !== "desktop") return;
    await page.locator("[data-flip-card]").click();
    await expect(screen.locator("[data-public-key]")).toHaveCount(0);
    await screen.locator("[data-key-mask]").click();
    await pressWhenShown(
      page,
      page.locator("[aria-label='신분증 확인'][aria-disabled='false']"),
    );
    await fastForwardUntil(page, () =>
      screen.locator("[data-public-key]").isVisible(),
    );
    await expect(screen.locator("[data-public-key]")).toHaveText(
      /^04[0-9a-f]{128}$/,
    );
  },
);

test(
  "입상 축하: 맞은 내 별로 나만의 별자리, 1~3등은 입상 직인, 5등은 가볍게",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 데스크톱·휴대폰 세로로
    // 움직임 줄이기(화면 시험 기본): 별자리와 직인이 처음부터 다 보이고 별똥별은 없다
    const cases = [
      { rank: 1, stars: 6, seal: true },
      { rank: 3, stars: 5, seal: true },
      { rank: 5, stars: 3, seal: false },
    ] as const;
    for (const c of cases) {
      await page.goto(`/stardraw/demo#tour-rank-${c.rank}`);
      const screen = page.locator("[data-tour-screen][data-tour-ready]");
      await expect(
        screen.locator(`[data-draw-result='${c.rank}']`),
      ).toBeVisible({
        timeout: 30_000,
      });
      const party = screen.locator(`[data-celebration='${c.rank}']`);
      await expect(party).toBeAttached();
      await expect(party.locator(".sd-cel-star")).toHaveCount(c.stars);
      await expect(party.locator(".sd-cel-line")).toHaveCount(c.stars - 1);
      await expect(party.locator(".sd-cel-meteor").first()).toBeHidden();
      await expect(screen.locator("[data-win-seal]")).toHaveCount(
        c.seal ? 1 : 0,
      );
      if (c.seal)
        await expect(
          screen.getByRole("img", { name: "카노푸스 우주국 입상 직인" }),
        ).toBeVisible();
      await noSideScroll(page);
      await page.screenshot({
        path: info.outputPath(`stardraw-win-${c.rank}.png`),
        fullPage: true,
      });
    }
    // 낙첨은 축하가 없다
    await page.evaluate(() => {
      window.location.hash = "#tour-lose";
    });
    await expect(
      page.getByText("이번에는 등수에 들지 못했습니다"),
    ).toBeVisible();
    await expect(page.locator("[data-celebration]")).toHaveCount(0);
  },
);

test(
  "입상 축하 연출: 1등은 별똥별 비, 직인이 찍히는 순간 짧게 떨린다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 데스크톱 한 크기로
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      const w = window as unknown as { __vibrated: unknown[] };
      w.__vibrated = [];
      Object.defineProperty(navigator, "vibrate", {
        configurable: true,
        value: (p: unknown) => {
          w.__vibrated.push(p);
          return true;
        },
      });
    });
    await page.goto("/stardraw/demo#tour-rank-1");
    const party = page.locator("[data-celebration='1']");
    await expect(party).toBeAttached({ timeout: 30_000 });
    await expect(party.locator(".sd-cel-meteor")).toHaveCount(18);
    // 직인이 찍힌 뒤에 한 번 떨린다(시각은 연출 계산에서 정해진다)
    await expect
      .poll(
        () =>
          page.evaluate(
            () => (window as unknown as { __vibrated: unknown[] }).__vibrated,
          ),
        { timeout: 20_000 },
      )
      .toEqual([[40, 60, 80]]);
    await expect(page.locator("[data-win-seal]")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("stardraw-win-1-motion.png"),
    });
  },
);

/**
 * 관측 박자 진동(docs/36 11-73): 공이 하나 나올 때마다 아주 짧은 톡(12ms), 내가 예측한 별이면 톡톡([25, 50, 25]).
 * 움직임 줄이기라 공이 한꺼번에 보이면 울리지 않는다. 카운트다운 3·2·1은 관측지(서버) 화면이라 단위 시험이 맡는다
 */
test("관측 진동: 공마다 톡, 내 별은 톡톡, 한꺼번에 보이면 없음", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 휴대폰 세로 한 크기로
  await page.addInitScript(() => {
    const w = window as unknown as { __vibrated: unknown[] };
    w.__vibrated = [];
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: (p: unknown) => {
        w.__vibrated.push(p);
        return true;
      },
    });
  });
  const vibrated = () =>
    page.evaluate(() =>
      (window as unknown as { __vibrated: unknown[] }).__vibrated.map((p) =>
        JSON.stringify(p),
      ),
    );
  const row = page.locator("[data-tour-screen] [data-roulette-stop='7']");
  const hits = row.locator(".sd-ball-hit");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  // 공은 페이지를 열면 바로 나오기 시작한다: 열기 전에 시계를 멈춘다
  await holdClock(page);
  await page.goto("/stardraw/demo#tour-draw");
  await expect(page.locator("[data-tour-screen] canvas[data-sky]")).toBeVisible(
    { timeout: 30_000 },
  );
  await speedUpAnimations(page);
  await fastForwardUntil(page, () => row.isVisible(), { step: 200 });
  const mine = await hits.count();
  expect(mine).toBeGreaterThan(0);
  expect((await vibrated()).sort()).toEqual(
    [...Array(7 - mine).fill("12"), ...Array(mine).fill("[25,50,25]")].sort(),
  );

  // 움직임 줄이기: 공 일곱이 바로 보이고 공 진동은 없다
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(row).toBeVisible({ timeout: 30_000 });
  await page.clock.fastForward(2000);
  expect(
    (await vibrated()).filter((p) => p === "12" || p === "[25,50,25]"),
  ).toEqual([]);
});

test(
  "HDR 별빛: HDR 화면에서만 맞은 내 별 위에 HDR 그림을 겹치고, 예측 하늘에는 늘 켜진 HDR이 없다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 데스크톱 한 크기로
    const glows = page.locator("[data-tour-screen] img[data-hdr-glow]");
    // SDR 화면(헤드리스 기본): 그림을 겹치지도 받지도 않는다
    await page.goto("/stardraw/demo#tour-rank-1");
    await expect(page.locator("[data-draw-result='1']")).toBeVisible({
      timeout: 30_000,
    });
    await expect(glows).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("stardraw-hdr-sdr.png") });

    // HDR 화면 흉내: dynamic-range: high 질의만 참으로 답한다
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q.includes("dynamic-range: high")
          ? ({
              matches: true,
              media: q,
              onchange: null,
              addEventListener() {},
              removeEventListener() {},
              addListener() {},
              removeListener() {},
              dispatchEvent: () => false,
            } as MediaQueryList)
          : original(q);
    });
    await page.reload();
    await expect(page.locator("[data-draw-result='1']")).toBeVisible({
      timeout: 30_000,
    });
    // 1등: 맞은 별 6개만 은은하게(움직임 줄이기라 번쩍임은 없다)
    await expect(page.locator("img[data-hdr-glow='hit']")).toHaveCount(6);
    await expect(page.locator("img[data-hdr-glow='flash']")).toHaveCount(0);
    // 그림이 실제로 풀린다(AVIF 256px)
    await expect
      .poll(() =>
        page
          .locator("img[data-hdr-glow]")
          .first()
          .evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth,
          ),
      )
      .toBe(256);
    await page.screenshot({ path: info.outputPath("stardraw-hdr-hit.png") });

    // 응모 하늘: 늘 켜진 HDR은 없다(배터리·화면 밝기 출렁임)
    await page.evaluate(() => {
      window.location.hash = "#tour-enter";
    });
    await expect(page.locator("[data-tour-screen='enter']")).toBeVisible();
    await expect(page.locator("canvas[data-sky='pick']")).toBeVisible();
    await expect(page.locator("img[data-hdr-glow]")).toHaveCount(0);
  },
);
