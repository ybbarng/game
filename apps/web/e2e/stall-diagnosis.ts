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
 * 걸린 시험의 정리 단계에서만 한다
 */

/** 진단 단계 하나가 답을 기다리는 상한. 멈춘 렌더러를 기다리다 정리 시간까지 다 쓰지 않게 짧게 둔다 */
const STEP_LIMIT = 2_000;

/** 탭마다 미리 열어 둔 감시 세션. 멈춘 뒤에는 `Debugger.enable`이 처리되지 않아, 멈춤 진단은 이 세션으로 한다 */
const watchers = new WeakMap<Page, Promise<CDPSession | undefined>>();

/** 죽은 탭. 진단에서 답을 기다리지 않는다 */
const crashed = new WeakSet<Page>();

/**
 * 탭이 죽으면(`page.on("crash")`, CDP `Inspector.targetCrashed`) 시각·주소를 `log`에 적고 바로 출력한다.
 * 같은 세션에서 `Debugger`도 미리 켠다. `Debugger.pause`는 실행 중인 JS를 끊고 들어가지만 `Debugger.enable`은
 * 주 스레드가 비어야 처리돼, 멈춘 뒤에 켜면 스택을 얻지 못했다(2026-12-14 끝없는 고리로 잼). 중단점이 없으면
 * 켜 두기만 해서는 V8이 코드를 느리게 돌리지 않는다
 */
export function watchCrash(page: Page, log: string[]): void {
  const note = (how: string) => {
    crashed.add(page);
    const line = `${new Date().toISOString()} ${how} ${page.url()}`;
    log.push(line);
    console.error(`[e2e 진단] 탭이 죽었다: ${line}`);
  };
  page.on("crash", () => note("page.on(crash)"));
  watchers.set(
    page,
    page
      .context()
      .newCDPSession(page)
      .then(async (cdp) => {
        cdp.on("Inspector.targetCrashed", () =>
          note("CDP Inspector.targetCrashed"),
        );
        await Promise.all([
          cdp.send("Inspector.enable"),
          cdp.send("Debugger.enable"),
        ]);
        return cdp;
      })
      // 이미 닫힌 탭이면 볼 것이 없다
      .catch(() => undefined),
  );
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

/** 바쁜 페이지를 `Debugger.pause`로 세워 그때 JS 호출 스택을 글로 */
async function pausedStack(cdp: CDPSession): Promise<Step> {
  const paused = new Promise<string>((done) => {
    cdp.once("Debugger.paused", (event) =>
      done(
        [
          `reason=${event.reason}`,
          ...event.callFrames.map(
            (f) =>
              `  at ${f.functionName || "(이름 없음)"} ${f.url}:${f.location.lineNumber + 1}:${(f.location.columnNumber ?? 0) + 1}`,
          ),
        ].join("\n"),
      ),
    );
  });
  // 감시 세션이 Debugger를 미리 켜 두었다. pause는 실행 중인 JS를 끊고 들어간다
  cdp.send("Debugger.pause").catch(() => undefined);
  const step = await timed(paused, STEP_LIMIT * 2);
  cdp.send("Debugger.resume").catch(() => undefined);
  return step;
}

/** 탭 하나: 브라우저 프로세스가 답하는지, 페이지 JS가 답하는지, 프레임이 그려지는지, 바쁘면 그때 호출 스택 */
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
  } else {
    const watcher = await timed(
      watchers.get(page) ?? Promise.resolve<CDPSession | undefined>(undefined),
    );
    const stack = watcher.value
      ? await pausedStack(watcher.value as CDPSession)
      : { ok: false, ms: 0, error: "감시 세션 없음" };
    lines.push(
      stack.ok
        ? `  Debugger.pause 호출 스택(${stack.ms}ms):\n${String(stack.value)}`
        : `  Debugger.pause: 멈추지 않음(${stack.error})`,
    );
  }
  cdp.detach().catch(() => undefined);
  return lines.join("\n");
}

/**
 * 제한 시간에 걸린 시험의 정리 단계에서 부른다. 브라우저 프로세스(`Browser.getVersion`)와 탭마다 JS·프레임이
 * 답하는지 재서 `stall-diagnosis` 첨부와 출력으로 남긴다. JS가 답하지 않으면 페이지 JS가 바쁜 것이고(스택을 남긴다),
 * JS는 답하는데 프레임이 없으면 그리기가 멈춘 것이고, 둘 다 답하면 Playwright 쪽(동작 대기·기록)에서 멈춘 것이다
 */
export async function diagnoseStall(
  context: BrowserContext,
  testInfo: TestInfo,
): Promise<void> {
  const lines = [`${new Date().toISOString()} 제한 시간에 걸린 시험 진단`];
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
  const pages = context.pages();
  for (const [i, page] of pages.entries())
    lines.push(await diagnosePage(page, i));
  const body = lines.join("\n");
  console.error(`[e2e 진단] ${testInfo.titlePath.join(" › ")}\n${body}`);
  await testInfo.attach("stall-diagnosis", {
    body,
    contentType: "text/plain",
  });
}
