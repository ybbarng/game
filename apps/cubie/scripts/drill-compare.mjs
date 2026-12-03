// 상황 반복 연습(docs/47 16-52~16-54)의 Cubie 앱·사이트 미니 화면 비교판 둘.
// 1) compare-drill: 3×3 PLL T 퍼뮤, 씨앗 7. 공식 목록을 연 화면 → 첫 공식을 골라 반쯤 친 화면 → 한 수 벗어났다 되돌려
//    끝까지 친 통과 화면. 앱은 화면 밖 스크린샷(큐브·말풍선·공식 목록 창), 사이트는 앱과 같은 엔진 WebKit(배율 2, 96pt
//    창, 앱처럼 투명 바탕)으로 같은 단계·상황·씨앗을 열어 찍고 웹이 앱에 보낸 말풍선 줄(`hint`)을 앱 말풍선 꼴로 그린다.
// 2) compare-drill-small: 96pt 창에서 공식 목록을 연 화면(상황 이름이 긴 2×2 「윗면」과 짧은 3×3 PLL). 사이트는 창 안 목록,
//    앱은 큐브 창 밖 공식 목록 창(`AlgsPanel`). 사이트 목록은 머리가 한 줄인지·줄이 보이는지·눌러 고를 수 있는지 재서 적는다.
//
//   apps/cubie/build.sh 뒤
//     CUBIE_NATIVE=1 CUBIE_NATIVE_N=3 CUBIE_NATIVE_SHOT=<폴더>/n3 apps/cubie/Cubie.app/Contents/MacOS/Cubie
//     CUBIE_NATIVE=1 CUBIE_NATIVE_N=2 CUBIE_NATIVE_SHOT=<폴더>/n2 apps/cubie/Cubie.app/Contents/MacOS/Cubie
//   pnpm --filter @game/web build && pnpm --filter @game/web exec serve out -l 4391
//   node apps/cubie/scripts/drill-compare.mjs <폴더> [사이트 주소, 기본 http://localhost:4391]
//
// 결과: <폴더>/compare-drill.png·compare-drill-small.png, 사이트 그림 web-drill-*.png, 잰 값 small-check.json.
// 이 Playwright 판의 WebKit을 받지 않았으면 `CUBIE_WEBKIT=<받아 둔 WebKit의 pw_run.sh>`(브라우저를 새로 받지 않는다).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../web/package.json"));
const { webkit } = require("@playwright/test");

const dir = path.resolve(process.argv[2] ?? ".");
const BASE = process.argv[3] ?? "http://localhost:4391";
const SIDE = 96;
const SEED = 7;
const DESK = "#2a2b30";
/** 앱 화면 밖 스크린샷이 수 사이에 두는 시간(ms, NativeShot과 같다) */
const GAP = 250;

/** 앱 다리 흉내, 앱이 넣는 투명 바탕, 「표기」 키 배치(수 표기 글자 = 키), 연습 씨앗 고정(앱 스크린샷과 같은 씨앗) */
function appLike() {
  const sent = [];
  window.__toApp = sent;
  window.webkit = {
    messageHandlers: { cubie: { postMessage: (m) => sent.push(m) } },
  };
  localStorage.setItem(
    "cube.keymap.v1",
    JSON.stringify({
      version: 1,
      preset: "notation",
      bindings: [],
      mouseRotate: false,
    }),
  );
  // 연습을 여는 순간에만 씨앗을 준다(미니 화면은 crypto.getRandomValues로 씨앗 하나를 뽑는다)
  const orig = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = (a) => {
    if (
      window.__drillSeed != null &&
      a instanceof Uint32Array &&
      a.length === 1
    ) {
      a[0] = window.__drillSeed;
      return a;
    }
    return orig(a);
  };
  const put = () => {
    const s = document.createElement("style");
    s.textContent =
      "html,body,main[data-mini]{background:transparent!important}";
    document.head.append(s);
  };
  if (document.head) put();
  else document.addEventListener("DOMContentLoaded", put);
}

const fromApp = (page, detail) =>
  page.evaluate(
    (d) => window.dispatchEvent(new CustomEvent("cubie", { detail: d })),
    detail,
  );
const lastHint = (page) =>
  page.evaluate(
    () => window.__toApp.filter((m) => m.type === "hint").at(-1)?.lines ?? null,
  );
const mini = (page, attr) => page.locator("main[data-mini]").getAttribute(attr);

async function openDrill(browser, n, stage, caseId) {
  const ctx = await browser.newContext({
    viewport: { width: SIDE, height: SIDE },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    colorScheme: "dark",
  });
  await ctx.addInitScript(appLike);
  const page = await ctx.newPage();
  await page.clock.install({ time: Date.UTC(2026, 11, 2, 7, 0) });
  await page.goto(`${BASE}/cube/mini`);
  await page.waitForSelector("main[data-mini][data-input-ready]", {
    timeout: 60_000,
  });
  await fromApp(page, { type: "focus", focused: true });
  await fromApp(page, { type: "caps", hintBubble: true });
  await fromApp(page, { type: "mirror", on: false });
  if (n !== 3) {
    await fromApp(page, { type: "size", n });
    await page.waitForSelector(`main[data-mini-n='${n}']`);
  }
  await page.evaluate((s) => {
    window.__drillSeed = s;
  }, SEED);
  await fromApp(page, { type: "practice", stage, case: caseId });
  await page.waitForSelector(
    `main[data-mini-practice='${stage}'][data-mini-practice-case='${caseId}'][data-mini-practice-phase='play']`,
  );
  await page.evaluate(() => {
    window.__drillSeed = null;
  });
  await page.waitForSelector("[data-cube-canvas][data-cube-ready]");
  await page.clock.runFor(800);
  // 설치한 가짜 시계는 실제 시간으로도 흐른다. 찍는 동안(약 20ms) 흐른 시간이 통과 시간에 더해지지 않게 멈추고,
  // 그 뒤로는 runFor로 감은 만큼만 흐르게 한다
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  return page;
}

/** 수 표기 하나를 「표기」 배치 키로(2는 두 번), 키마다 GAP만큼 시계를 감는다 */
async function typeMove(page, token, first) {
  const code = `Key${token[0]}`;
  const keys = token.endsWith("2")
    ? [code, code]
    : [token.endsWith("'") ? `Shift+${code}` : code];
  for (const [i, k] of keys.entries()) {
    if (!(first && i === 0)) await page.clock.runFor(GAP);
    await page.keyboard.press(k);
  }
}

const shot = (page) => page.screenshot({ omitBackground: true, type: "png" });

const browser = await webkit.launch(
  process.env.CUBIE_WEBKIT ? { executablePath: process.env.CUBIE_WEBKIT } : {},
);
try {
  // 1) 3×3 PLL T 퍼뮤 세 장면
  const scenes = [];
  {
    const page = await openDrill(browser, 3, "pll", "pll-t");
    await page.keyboard.press("F2");
    await page.waitForSelector("main[data-mini-practice-algs='open']");
    await page.clock.runFor(300);
    scenes.push({
      key: "start",
      title: "공식 목록을 연 화면",
      web: await shot(page),
      lines: await lastHint(page),
    });
    await page.locator('[data-mini-alg="0"]').click();
    await page.keyboard.press("F2");
    await page.waitForFunction(
      () => !document.querySelector("main[data-mini-practice-algs]"),
    );
    const tokens = (await mini(page, "data-mini-practice-follow-tokens")).split(
      " ",
    );
    const half = Math.floor(tokens.length / 2);
    for (const [i, t] of tokens.slice(0, half).entries())
      await typeMove(page, t, i === 0);
    // 찍으려고 감는 시간도 판 시간에 들어간다. 다음 수까지의 간격(GAP) 안에서 찍고, 다음 수는 간격 없이 친다
    // (앱 스크린샷처럼 수 사이가 늘 GAP. 예전에는 여기서 300ms를 더 감아 통과 시간이 0.3초 길게 나왔다)
    await page.clock.runFor(GAP);
    scenes.push({
      key: "half",
      title: "공식을 반쯤 친 화면",
      web: await shot(page),
      lines: await lastHint(page),
      tokens,
    });
    for (const [i, t] of ["D", "D'", ...tokens.slice(half)].entries())
      await typeMove(page, t, i === 0);
    await page.waitForSelector("main[data-mini-practice-passes='1']");
    await page.clock.runFor(300);
    scenes.push({
      key: "passed",
      title: "통과 화면",
      web: await shot(page),
      lines: await lastHint(page),
    });
    await page.context().close();
  }
  for (const s of scenes)
    writeFileSync(path.join(dir, `web-drill-${s.key}.png`), s.web);

  // 2) 96pt 창 공식 목록
  const [, case222] = readFileSync(path.join(dir, "n2/drill-222.txt"), "utf8")
    .trim()
    .split(" ");
  const small = [];
  for (const [n, stage, caseId, nativeFile] of [
    [2, "222-top-face", case222, "n2/native-drill-algs-222.png"],
    [3, "pll", "pll-t", "n3/native-drill-algs.png"],
  ]) {
    const page = await openDrill(browser, n, stage, caseId);
    await page.keyboard.press("F2");
    await page.waitForSelector("[data-mini-algs]");
    await page.clock.runFor(300);
    const web = await shot(page);
    // 머리 줄 수(높이 ÷ 줄 높이), 잘렸는지, 목록 안에 다 보이는 줄 수
    const check = await page.evaluate(() => {
      const sec = document.querySelector("[data-mini-algs]");
      const h2 = sec.querySelector("h2");
      const cs = getComputedStyle(h2);
      const lineH = Number.parseFloat(cs.lineHeight);
      const textH =
        h2.clientHeight -
        Number.parseFloat(cs.paddingTop) -
        Number.parseFloat(cs.paddingBottom);
      const box = sec.getBoundingClientRect();
      const rows = [...sec.querySelectorAll("[data-mini-alg]")];
      const fully = rows.filter((r) => {
        const b = r.getBoundingClientRect();
        return b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5;
      }).length;
      return {
        title: h2.textContent,
        titleLines: Math.round(textH / lineH),
        titleClipped: h2.scrollHeight > h2.clientHeight + 1,
        rows: rows.length,
        rowsFullyShown: fully,
        rowHeight: rows[0]?.getBoundingClientRect().height ?? 0,
      };
    });
    // 첫 줄을 눌러 고를 수 있는지(가려졌으면 Playwright 누르기가 실패한다)
    await page.locator('[data-mini-alg="0"]').click({ timeout: 5000 });
    check.picked = (await mini(page, "data-mini-practice-follow")) === "0";
    small.push({
      n,
      stage,
      caseId,
      web,
      check,
      native: readFileSync(path.join(dir, nativeFile)),
    });
    writeFileSync(path.join(dir, `web-drill-small-${n}.png`), web);
    await page.context().close();
  }
  writeFileSync(
    path.join(dir, "small-check.json"),
    `${JSON.stringify(
      small.map(({ n, stage, caseId, check }) => ({
        n,
        stage,
        caseId,
        ...check,
      })),
      null,
      2,
    )}\n`,
  );

  const esc = (t) =>
    String(t).replace(
      /[&<>]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c],
    );
  const img = (buf, w) =>
    `<img src="data:image/png;base64,${buf.toString("base64")}" style="${w ? `width:${w}px` : "zoom:0.5"}">`;
  const native = (f) => readFileSync(path.join(dir, f));
  /** 앱 말풍선(`HintBubble.swift`) 꼴로 웹 줄을 그린다(readme-shots와 같은 색) */
  function bubble(lines) {
    if (!lines) return "<i>말풍선 없음</i>";
    const LINE = {
      title: "font:600 12px -apple-system,sans-serif;color:#fff",
      note: "font:11px -apple-system,sans-serif;color:#badeff",
      alg: "font:600 14px ui-monospace,Menlo,monospace;color:#fff",
      ok: "font:600 12px -apple-system,sans-serif;color:#32d74b",
      plain: "font:12px -apple-system,sans-serif;color:#fff",
    };
    const SPAN = {
      done: "color:#32d74b",
      now: "text-decoration:underline",
      wrong: "color:#ff453a",
      next: "color:#ffffff99",
    };
    const body = lines
      .map((l) => {
        const inner = l.spans
          ? l.spans
              .map(
                (sp) =>
                  `<span style="${SPAN[sp.style] ?? ""};white-space:pre-wrap">${esc(sp.text)}</span>`,
              )
              .join("")
          : esc(l.text);
        return `<div style="${LINE[l.style] ?? LINE.plain};margin-bottom:3px">${inner}</div>`;
      })
      .join("");
    return `<div style="display:inline-block;max-width:280px;padding:10px;border-radius:10px;background:#141414eb;border:1px solid #ffffff26">${body}</div>`;
  }
  const head = (
    title,
    check,
    look,
  ) => `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:14px;background:#1b1c20;font:13px -apple-system,sans-serif;color:#eee;width:max-content}
    h1{font-size:15px;margin:0 0 6px} p{margin:0 0 4px;color:#ccc}
    table{border-collapse:collapse;margin-top:10px} td,th{padding:8px 10px;vertical-align:top;border-top:1px solid #333}
    th{font-weight:600;text-align:left;white-space:nowrap}
    .desk{background:${DESK};width:${SIDE}px;height:${SIDE}px}
    .note{color:#bbb;font-size:12px;max-width:260px}
  </style><h1>${title}</h1><p>확인하실 것: ${check}</p><p>볼 곳: ${look}</p>`;

  const sheet = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 1200, height: 800 },
  });
  const nativeSide = {
    start: `${img(native("n3/native-drill-algs.png"))}`,
    half: img(native("n3/native-drill-bubble-half.png")),
    passed: img(native("n3/native-drill-bubble-passed.png")),
  };
  const drillHtml = `${head(
    "상황 반복 연습: Cubie 앱과 사이트 미니(3×3 PLL T 퍼뮤, 씨앗 7)",
    "같은 단계·상황·씨앗에서 앱과 미니의 큐브 모양·말풍선·공식 목록이 같은지.",
    "큐브 윗층 모양, 말풍선 첫 줄과 공식 색(친 수 초록·다음 수 밑줄), 통과 줄의 시간·수. 앱 공식 목록은 큐브 창 밖 창이고 미니는 창 안 목록이에요.",
  )}<table><tr><th></th><th>앱 큐브</th><th>앱 말풍선·공식 목록 창</th><th>미니 큐브(96pt 창)</th><th>미니 말풍선(앱에 보낸 줄)</th></tr>
  ${scenes
    .map(
      (s) => `<tr><th>${s.title}</th>
      <td><div class="desk">${img(native(`n3/native-drill-scene-${s.key}.png`), SIDE)}</div></td>
      <td>${s.key === "start" ? `${img(native("n3/native-drill-bubble-start.png"))}<br>${nativeSide.start}` : nativeSide[s.key]}</td>
      <td><div class="desk">${img(s.web, SIDE)}</div></td>
      <td>${bubble(s.lines)}</td></tr>`,
    )
    .join("")}</table>`;
  await sheet.setContent(drillHtml);
  await sheet.waitForFunction(() =>
    [...document.images].every((i) => i.complete),
  );
  await sheet
    .locator("body")
    .screenshot({ path: path.join(dir, "compare-drill.png") });

  const smallHtml = `${head(
    "작은 창(96pt)의 공식 목록: 사이트 미니와 Cubie 앱",
    "미니 목록 머리가 한 줄로 잘리고 목록 줄이 보이며 누를 수 있는지, 앱 공식 목록 창 머리가 창 안에 드는지.",
    "목록 머리(상황 이름이 긴 2×2 「윗면」), 보이는 줄 수. 앱 목록 창은 큐브 창과 따로 떠 폭이 340pt예요.",
  )}<table><tr><th></th><th>미니 96pt 창(목록 연 화면)</th><th>미니 잰 값</th><th>앱 공식 목록 창</th></tr>
  ${small
    .map(
      (
        s,
      ) => `<tr><th>${s.n}×${s.n}<br><span class="note">${esc(s.stage)}<br>${esc(s.caseId)}</span></th>
      <td><div class="desk">${img(s.web, SIDE)}</div></td>
      <td class="note">머리 ${s.check.titleLines}줄${s.check.titleClipped ? "(잘림)" : ""}<br>줄 ${s.check.rows}개 중 다 보이는 줄 ${s.check.rowsFullyShown}개(줄 높이 ${s.check.rowHeight.toFixed(0)}px)<br>첫 줄 누르기: ${s.check.picked ? "고름" : "안 됨"}<br><br>${esc(s.check.title)}</td>
      <td>${img(s.native)}</td></tr>`,
    )
    .join("")}</table>`;
  await sheet.setContent(smallHtml);
  await sheet.waitForFunction(() =>
    [...document.images].every((i) => i.complete),
  );
  await sheet
    .locator("body")
    .screenshot({ path: path.join(dir, "compare-drill-small.png") });
  console.log(path.join(dir, "compare-drill.png"));
  console.log(path.join(dir, "compare-drill-small.png"));
  console.log(JSON.stringify(small.map((s) => s.check)));
} finally {
  await browser.close();
}
