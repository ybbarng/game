import type {
  BrowserContext,
  CDPSession,
  Page,
  TestInfo,
} from "@playwright/test";

/**
 * 화면 시험이 멈추거나 탭이 죽었을 때 무슨 일인지 가르는 진단(Chromium만).
 *
 * 2026-12-14 PR #694 CI(run 49215260649)에서 `stardraw-learn.spec.ts` 한 시험이 펼치기 단추 클릭에서 88초 멈춰
 * 제한 시간 90초를 넘겼다. trace는 클릭 「performing click action」에서 끊겼고 화면 기록도 그 순간 멈췄는데,
 * 남은 기록으로는 페이지 JS가 바빴는지, 그리기만 멈췄는지, 탭이 죽었는지 가를 수 없었다. 다시 나면 가르도록
 * 아래를 남긴다. 정상 시험에서는 탭마다 CDP 세션 하나(`Inspector.enable`)만 더하고, 무거운 일은 제한 시간에
 * 걸린 시험의 정리 단계에서만 한다.
 *
 * 2026-12-22 같은 자리의 멈춤을 CI에서 되풀이해 재현했다. 페이지 JS가 바쁜 것이 아니라 Chrome이 화면을 넘기지 못해
 * 주 스레드가 잠든 것이었다(docs/38 2절, 피하는 스위치는 e2e/browser.ts). 이 진단에는 「JS가 답하지 않음」으로 나온다.
 *
 * 바쁜 페이지의 JS 호출 스택은 남기지 않는다. 시도한 길 셋이 모두 막혔다(2026-12-14):
 * - `Debugger.pause`는 바쁜 JS를 끊고 들어가지만 `Debugger.enable`이 먼저 돼 있어야 한다. 멈춘 뒤에 켜면
 *   주 스레드가 비기를 기다려 처리되지 않았다(끝없는 고리로 잼).
 * - 탭마다 `Debugger.enable`을 미리 켜 두자 CI에서 별 따기 화면 시험이 실패했다(PR #696, 두 번 돌려 두 번 모두,
 *   빼자 모두 통과). 이 맥에서는 재현되지 않았다. 별 따기만 걸려 작업 증명의 WebAssembly(`hash-wasm`)가 디버거
 *   아래에서 달리 도는 것으로 짐작하지만 확인하지 않았다.
 * - 브라우저 추적의 V8 CPU 표본(`disabled-by-default-v8.cpu_profiler`)은 멈춘 렌더러에서 11초 뒤에야 끝났고
 *   JS 표본이 없었다.
 */

/** 진단 단계 하나가 답을 기다리는 상한. 멈춘 렌더러를 기다리다 정리 시간까지 다 쓰지 않게 짧게 둔다 */
const STEP_LIMIT = 2_000;

/** 죽은 탭. 진단에서 답을 기다리지 않는다 */
const crashed = new WeakSet<Page>();

/** 탭이 죽으면(`page.on("crash")`, CDP `Inspector.targetCrashed`) 시각·주소를 `log`에 적고 바로 출력한다 */
export function watchCrash(page: Page, log: string[]): void {
  const note = (how: string) => {
    crashed.add(page);
    const line = `${new Date().toISOString()} ${how} ${page.url()}`;
    log.push(line);
    console.error(`[e2e 진단] 탭이 죽었다: ${line}`);
  };
  page.on("crash", () => note("page.on(crash)"));
  page
    .context()
    .newCDPSession(page)
    .then(async (cdp) => {
      cdp.on("Inspector.targetCrashed", () =>
        note("CDP Inspector.targetCrashed"),
      );
      await cdp.send("Inspector.enable");
    })
    // 이미 닫힌 탭이면 볼 것이 없다
    .catch(() => undefined);
}

type Step = { ok: boolean; ms: number; value?: unknown; error?: string };

/** `work`가 `limit` 안에 끝나는지와 걸린 시간. 끝나지 않으면 기다리지 않고 넘어간다(뒤늦은 답·오류는 버린다) */
async function timed<T>(work: Promise<T>, limit = STEP_LIMIT): Promise<Step> {
  const start = Date.now();
  work.catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((done) => {
    timer = setTimeout(() => done("late"), limit);
  });
  try {
    const value = await Promise.race([work, late]);
    if (value === "late")
      return {
        ok: false,
        ms: Date.now() - start,
        error: `${limit}ms 안에 답 없음`,
      };
    return { ok: true, ms: Date.now() - start, value };
  } catch (e) {
    return { ok: false, ms: Date.now() - start, error: String(e) };
  } finally {
    clearTimeout(timer);
  }
}

/** 실제 프레임이 하나 그려질 때까지(가짜 시계가 건드리지 않는 ResizeObserver로 잰다, test.ts `realFrames`와 같은 방식) */
const ONE_FRAME = `new Promise((done) => {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none";
  document.documentElement.append(box);
  let seen = 0;
  const ro = new ResizeObserver(() => {
    if (++seen > 1) { ro.disconnect(); box.remove(); done(true); return; }
    box.style.width = "2px";
  });
  ro.observe(box);
})`;

/** 탭 하나: 페이지 JS가 답하는지, 답하면 실제 프레임이 그려지는지 */
async function diagnosePage(page: Page, index: number): Promise<string> {
  const state = page.isClosed()
    ? "(닫힘) "
    : crashed.has(page)
      ? "(죽음) "
      : "";
  const lines = [`[탭 ${index}] ${state}${page.url()}`];
  if (state) return lines.join("\n");
  const session = await timed(page.context().newCDPSession(page));
  if (!session.ok) {
    lines.push(`  CDP 세션 열기: 실패(${session.error}, ${session.ms}ms)`);
    return lines.join("\n");
  }
  const cdp = session.value as CDPSession;
  const js = await timed(
    cdp.send("Runtime.evaluate", { expression: "1", returnByValue: true }),
  );
  lines.push(
    `  JS 답(Runtime.evaluate "1"): ${js.ok ? `${js.ms}ms` : `없음(${js.error})`}`,
  );
  if (js.ok) {
    const frame = await timed(
      cdp.send("Runtime.evaluate", {
        expression: ONE_FRAME,
        awaitPromise: true,
        returnByValue: true,
      }),
    );
    lines.push(
      `  프레임(ResizeObserver 한 번): ${frame.ok ? `${frame.ms}ms` : `없음(${frame.error})`}`,
    );
  }
  cdp.detach().catch(() => undefined);
  return lines.join("\n");
}

/**
 * 제한 시간(시험·`expect`·동작)에 걸린 시험의 정리 단계에서 부른다. 브라우저 프로세스(`Browser.getVersion`)와 탭마다 JS·프레임이
 * 답하는지 재서 `stall-diagnosis` 첨부와 출력으로 남긴다. JS가 답하지 않으면 페이지 JS가 바쁘거나 렌더러가 멈춘
 * 것이고, JS는 답하는데 프레임이 없으면 그리기가 멈춘 것이고, 둘 다 답하면 Playwright 쪽(동작 대기·기록)에서
 * 멈춘 것이다
 */
export async function diagnoseStall(
  context: BrowserContext,
  testInfo: TestInfo,
): Promise<void> {
  const lines = [
    `${new Date().toISOString()} 제한 시간에 걸린 시험 진단(${testInfo.status})`,
  ];
  const browser = context.browser();
  if (browser) {
    const version = await timed(
      browser.newBrowserCDPSession().then(async (cdp) => {
        const v = await cdp.send("Browser.getVersion");
        cdp.detach().catch(() => undefined);
        return v.product;
      }),
    );
    lines.push(
      `브라우저 프로세스(Browser.getVersion): ${version.ok ? `${version.ms}ms ${String(version.value)}` : `답 없음(${version.error})`}`,
    );
  }
  for (const [i, page] of context.pages().entries())
    lines.push(await diagnosePage(page, i));
  const body = lines.join("\n");
  console.error(`[e2e 진단] ${testInfo.titlePath.join(" › ")}\n${body}`);
  await testInfo.attach("stall-diagnosis", {
    body,
    contentType: "text/plain",
  });
}
