import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
// 워크플로·Dockerfile·설정·스크립트 글과 결과물의 빌드 정보는 import로 읽어, 바뀌면 `vitest --changed`가 이 시험을 고른다(docs/38 16절)
import dockerignore from "../.dockerignore?raw";
import ciYml from "../.github/workflows/ci.yml?raw";
import imageYml from "../.github/workflows/image.yml?raw";
import gitignore from "../.gitignore?raw";
import entryText from "../apps/web/scripts/add-bungeo.mjs?raw";
import {
  addBungeo,
  checkCommit,
  readBuildInfo,
  siteProblems,
  VENDOR_DIR,
} from "../apps/web/scripts/add-bungeo-core.mjs";
import vendorEntryText from "../apps/web/scripts/vendor-bungeo.mjs?raw";
import {
  BUNGEO_REPO,
  BUNGEO_SITE_URL,
  buildDate,
  bungeoEnv,
  vendorBungeo,
} from "../apps/web/scripts/vendor-bungeo-core.mjs";
import buildInfo from "../apps/web/vendor/bungeo/build.json";
import biomeJson from "../biome.json";
import dockerfile from "../Dockerfile?raw";

/**
 * 무량 붕어빵 웹판 결과물의 약속.
 * - 복사(apps/web/scripts/add-bungeo.mjs → add-bungeo-core.mjs): 이미지 빌드·재현 확인·CI가 커밋된 결과물을 out/bungeo/ 로 옮긴다
 * - 빌드(vendor-bungeo.mjs → vendor-bungeo-core.mjs): 비공개 저장소를 받을 권한이 있는 기기에서 받아 결과물 폴더를 바꾼다.
 *   git·pnpm 은 가짜 실행 함수로 바꿔 부른 차례·인자·환경 변수만 본다(실제 네트워크 없음)
 * 파일은 시험이 만든 임시 폴더만 쓴다(scripts/repo-reading-tests.test.mjs 「임시 폴더만」). 실행 파일 시험은
 * 결과물·네트워크에 닿기 전에 끝나는 입력만 넘긴다(그 파일 글은 위에서 import 한다). 저장소의 실제 결과물 폴더는
 * CI `bungeo` 작업이 복사해 보며 같은 검사(siteProblems)를 돌린다.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENTRY = path.join(ROOT, "apps/web/scripts/add-bungeo.mjs");
const VENDOR_ENTRY = path.join(ROOT, "apps/web/scripts/vendor-bungeo.mjs");
const COMMIT = "2635e9ba2094b5ab9e5280bb93bde4d7db2dbf53";
const OTHER = "0123456789abcdef0123456789abcdef01234567";
/** 2026-12-16 15:30 UTC = 서울 2026-12-17 00:30 */
const NOW = new Date("2026-12-16T15:30:00Z");

const temps = [];
function tempDir() {
  const d = mkdtempSync(path.join(tmpdir(), "add-bungeo-test-"));
  temps.push(d);
  return d;
}
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** 폴더 안 파일(상대 경로)과 내용 */
function writeFiles(dir, files) {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), text);
  }
}

/** 약속을 지키는 웹판 결과물 */
const GOOD_SITE = {
  "index.html": '<script type="module" src="./assets/index-AbC12_-x.js">',
  "assets/index-AbC12_-x.js": "app",
  "assets/glint-Zz.png": "png",
  "sw.js": "sw",
  "manifest.webmanifest": "{}",
};

const sorted = (dir) =>
  readdirSync(dir, { recursive: true })
    .map((f) => f.split(path.sep).join("/"))
    .sort();

/** 결과물 폴더: site/ 와 build.json */
function vendorDir({ site = GOOD_SITE, commit = COMMIT } = {}) {
  const vendor = tempDir();
  writeFiles(path.join(vendor, "site"), site);
  writeFileSync(
    path.join(vendor, "build.json"),
    JSON.stringify({ commit, builtAt: "2026-12-16" }),
  );
  return vendor;
}

/** 사이트 빌드가 있는 out 폴더. 지난 웹판 파일도 하나 둔다 */
function siteOut() {
  const out = tempDir();
  writeFileSync(path.join(out, "index.html"), "<!doctype html>");
  writeFiles(path.join(out, "bungeo"), { "old.js": "old" });
  return out;
}

describe("커밋과 빌드 정보", () => {
  it("결과물 폴더의 build.json 은 커밋 40자 소문자 hex 와 빌드 날짜(YYYY-MM-DD)를 둔다", () => {
    expect(Object.keys(buildInfo).sort()).toEqual(["builtAt", "commit"]);
    expect(buildInfo.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(buildInfo.builtAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(path.resolve(VENDOR_DIR)).toBe(
      path.join(ROOT, "apps/web/vendor/bungeo"),
    );
  });

  it("브랜치 이름·짧은 커밋·대문자 커밋·빈 값은 실패한다", () => {
    expect(() => checkCommit(COMMIT)).not.toThrow();
    for (const bad of [
      "main",
      COMMIT.slice(0, 39),
      OTHER.toUpperCase(),
      undefined,
    ])
      expect(() => checkCommit(bad), String(bad)).toThrow(
        "붕어빵 커밋은 40자 소문자 hex 여야 한다",
      );
  });

  it("readBuildInfo 는 build.json 이 없거나 커밋이 어긋나면 실패한다", () => {
    expect(readBuildInfo(vendorDir())).toEqual({
      commit: COMMIT,
      builtAt: "2026-12-16",
    });
    const empty = tempDir();
    expect(() => readBuildInfo(empty)).toThrow(
      `${path.join(empty, "build.json")} 이 없다`,
    );
    expect(() => readBuildInfo(vendorDir({ commit: "main" }))).toThrow(
      "붕어빵 커밋은 40자 소문자 hex 여야 한다",
    );
  });
});

describe("결과물 검사", () => {
  const problemsOf = (site) => {
    const dir = tempDir();
    writeFiles(dir, site);
    return siteProblems(dir);
  };
  const without = (name) =>
    Object.fromEntries(Object.entries(GOOD_SITE).filter(([f]) => f !== name));

  it("약속을 지키면 어긋난 것이 없다", () => {
    expect(problemsOf(GOOD_SITE)).toEqual([]);
  });

  it("필수 파일(index.html·sw.js·manifest.webmanifest)이 없으면 하나씩 알린다", () => {
    expect(problemsOf(without("sw.js"))).toEqual(["sw.js 가 없다"]);
    expect(problemsOf(without("manifest.webmanifest"))).toEqual([
      "manifest.webmanifest 가 없다",
    ]);
    expect(problemsOf(without("index.html"))).toEqual(["index.html 가 없다"]);
  });

  it("첫 화면 코드 assets/index-*.js 가 없거나 index.html 이 부르는 자산이 없으면 알린다", () => {
    expect(
      problemsOf({
        ...without("assets/index-AbC12_-x.js"),
        "assets/other.js": "x",
      }),
    ).toEqual([
      "assets/index-*.js 가 없다",
      "index.html 이 부르는 assets/index-AbC12_-x.js 가 없다",
    ]);
    expect(
      problemsOf({
        ...GOOD_SITE,
        "index.html": `${GOOD_SITE["index.html"]}<link href="assets/style-1.css">`,
      }),
    ).toEqual(["index.html 이 부르는 assets/style-1.css 가 없다"]);
  });

  it("코드가 new URL 로 부르는 자산(소리·그림)이 assets/ 에 없으면 알린다", () => {
    const code =
      "x=new URL(`01-Ab.m4a`,document.currentScript.src);y=new URL(\"glint-Cd.png\",import.meta.url);z=new URL('tap-Ef.m4a',b)";
    const site = { ...GOOD_SITE, "assets/index-AbC12_-x.js": code };
    expect(
      problemsOf({
        ...site,
        "assets/01-Ab.m4a": "a",
        "assets/glint-Cd.png": "p",
        "assets/tap-Ef.m4a": "t",
      }),
    ).toEqual([]);
    expect(problemsOf({ ...site, "assets/glint-Cd.png": "p" })).toEqual([
      "assets/index-AbC12_-x.js 가 부르는 assets/01-Ab.m4a 가 없다",
      "assets/index-AbC12_-x.js 가 부르는 assets/tap-Ef.m4a 가 없다",
    ]);
  });

  it("서비스 워커가 미리 받는 목록(PRECACHE)의 파일이 없으면 알린다(하나라도 없으면 설치가 실패한다)", () => {
    const sw = (list) => `const PRECACHE = ${JSON.stringify(list)};\nself.x=1`;
    const site = {
      ...GOOD_SITE,
      "icon-192.png": "i",
      "sw.js": sw(["./icon-192.png", "./assets/glint-Zz.png", "./index.html"]),
    };
    expect(problemsOf(site)).toEqual([]);
    expect(
      problemsOf({ ...site, "sw.js": sw(["./icon-512.png", "./index.html"]) }),
    ).toEqual(["sw.js 가 미리 받는 icon-512.png 가 없다"]);
  });

  it("new URL 의 바깥 주소·경로·확장자 없는 이름은 자산으로 보지 않는다", () => {
    const code =
      'new URL("https://a.example/x.png");new URL("./sw.js",location.href);new URL(`bungeo`,b)';
    expect(
      problemsOf({ ...GOOD_SITE, "assets/index-AbC12_-x.js": code }),
    ).toEqual([]);
  });

  it("소스 지도 파일이 있거나 코드가 소스 지도를 가리키면 알린다(소스가 통째로 들어갈 수 있다)", () => {
    expect(
      problemsOf({
        ...GOOD_SITE,
        "assets/index-AbC12_-x.js": "app\n//# sourceMappingURL=index.js.map",
        "assets/index.js.map": "{}",
      }),
    ).toEqual([
      "assets/index-AbC12_-x.js 가 소스 지도를 가리킨다",
      "소스 지도 assets/index.js.map 가 있다",
    ]);
  });

  it("폴더가 없으면 그것만 알린다", () => {
    const gone = path.join(tempDir(), "site");
    expect(siteProblems(gone)).toEqual([`${gone} 이 없다`]);
  });
});

describe("결과물 복사(add-bungeo)", () => {
  it("out/bungeo 를 지우고 site/ 를 그대로 복사하며 build.json 은 넣지 않고, 짧은 커밋과 자리를 알린다", () => {
    const out = siteOut();
    const logs = [];
    addBungeo({ out, vendor: vendorDir(), log: (m) => logs.push(m) });
    const target = path.join(out, "bungeo");
    expect(sorted(target)).toEqual(
      ["assets", ...Object.keys(GOOD_SITE)].sort(),
    );
    expect(readFileSync(path.join(target, "sw.js"), "utf8")).toBe("sw");
    expect(logs).toEqual([`무량 붕어빵 ${COMMIT.slice(0, 7)} → ${target}`]);
  });

  it("out 에 사이트 빌드(index.html)가 없으면 실패한다", () => {
    const out = tempDir();
    expect(() =>
      addBungeo({ out, vendor: vendorDir(), log: () => {} }),
    ).toThrow(`${out} 에 사이트 빌드가 없다. 먼저 @game/web 을 빌드한다`);
    expect(readdirSync(out)).toEqual([]);
  });

  it("필수 파일이 없거나 build.json 커밋이 어긋나면 실패하고 out/bungeo 는 그대로 둔다", () => {
    const { "sw.js": _, ...noSw } = GOOD_SITE;
    for (const [vendor, message] of [
      [vendorDir({ site: noSw }), "붕어빵 결과물이 어긋났다:\n- sw.js 가 없다"],
      [
        vendorDir({ commit: "main" }),
        "붕어빵 커밋은 40자 소문자 hex 여야 한다",
      ],
    ]) {
      const out = siteOut();
      expect(() => addBungeo({ out, vendor, log: () => {} })).toThrow(message);
      expect(readdirSync(path.join(out, "bungeo"))).toEqual(["old.js"]);
    }
  });
});

/**
 * 가짜 실행 함수. 부른 것을 적고, merge-base 는 `ancestor` 가 아니면 실패, rev-parse 는 `head` 를 돌려준다.
 * pnpm build 는 웹판 dist 에 `dist` 파일들을 만든다
 */
function fakeExec({ ancestor = true, head = COMMIT, dist = GOOD_SITE } = {}) {
  const calls = [];
  const exec = (cmd, args, options) => {
    calls.push({ cmd, args, options });
    if (cmd === "git" && args.includes("merge-base") && !ancestor)
      throw new Error("not ancestor");
    if (cmd === "git" && args.includes("rev-parse"))
      return options?.encoding === "utf8"
        ? `${head}\n`
        : Buffer.from(`${head}\n`);
    if (cmd === "pnpm" && args.at(-1) === "build")
      writeFiles(path.join(args[1], "dist"), dist);
    return "";
  };
  return { exec, calls };
}

/** 부른 명령을 `git init`·`pnpm build` 처럼 짧게 */
const steps = (calls) =>
  calls.map(({ cmd, args }) => {
    const a = args[0] === "-C" || args[0] === "--dir" ? args.slice(2) : args;
    const sub = a[0] === "-c" ? a[2] : a[0];
    return `${cmd} ${sub}`;
  });

const workDirOf = (calls) => path.dirname(calls[0].args.at(-1));

/** 커밋·환경 변수·시각을 정해 vendorBungeo 를 부른다 */
const runVendor = (options) =>
  vendorBungeo({
    commit: COMMIT,
    env: {},
    now: NOW,
    log: () => {},
    ...options,
  });

/** 옛 결과물이 든 결과물 폴더 */
function oldVendor() {
  return vendorDir({
    site: { ...GOOD_SITE, "assets/index-OLD.js": "old" },
    commit: OTHER,
  });
}

describe("결과물 빌드(vendor-bungeo)", () => {
  it("웹판 빌드 환경 변수: 바깥 VITE_* 는 모두 빼고 VITE_GAME_SERVER 는 비우며 VITE_SITE_URL 은 운영 주소, 다른 변수는 그대로", () => {
    expect(
      bungeoEnv({
        VITE_GAME_SERVER: "https://ads.example",
        VITE_OTHER: "x",
        NEXT_PUBLIC_SITE_URL: "https://stage.example",
        PATH: "/bin",
      }),
    ).toEqual({
      NEXT_PUBLIC_SITE_URL: "https://stage.example",
      PATH: "/bin",
      VITE_GAME_SERVER: "",
      VITE_SITE_URL: "https://game.byb.kr/bungeo/",
    });
    expect(BUNGEO_SITE_URL).toBe("https://game.byb.kr/bungeo/");
  });

  it("빌드 날짜는 서울 날짜다", () => {
    expect(buildDate(NOW)).toBe("2026-12-17");
    expect(buildDate(new Date("2026-12-16T14:59:59Z"))).toBe("2026-12-16");
  });

  it("차례: git init → fetch main → main 조상 확인 → checkout → HEAD 확인 → pnpm install → pnpm build", () => {
    const { exec, calls } = fakeExec();
    runVendor({ vendor: oldVendor(), exec });
    expect(steps(calls)).toEqual([
      "git init",
      "git fetch",
      "git merge-base",
      "git checkout",
      "git rev-parse",
      "pnpm install",
      "pnpm build",
    ]);
  });

  it("git 은 받는 폴더 안에서, 붕어빵 저장소 main 을 받아 커밋이 FETCH_HEAD 의 조상인지 보고 그 커밋을 꺼낸다", () => {
    const { exec, calls } = fakeExec();
    runVendor({ vendor: oldVendor(), exec });
    const src = calls[0].args.at(-1);
    expect(calls.slice(0, 5).map((c) => c.args)).toEqual([
      ["init", "-q", src],
      ["-C", src, "fetch", "-q", BUNGEO_REPO, "main"],
      ["-C", src, "merge-base", "--is-ancestor", COMMIT, "FETCH_HEAD"],
      ["-C", src, "-c", "advice.detachedHead=false", "checkout", "-q", COMMIT],
      ["-C", src, "rev-parse", "HEAD"],
    ]);
    // HEAD 는 글로 받아 견준다(stdio 를 inherit 로 두면 받을 글이 없다)
    expect(calls[4].options).toEqual({ encoding: "utf8" });
    expect(calls[2].options).toEqual({
      stdio: ["ignore", "ignore", "inherit"],
    });
    expect(BUNGEO_REPO).toBe("https://github.com/ybbarng/bungeo-toktok.git");
  });

  it("pnpm 은 저장소 맨 위에서 web/ 을 설치 스크립트 없이 lockfile 그대로 설치하고 빌드하며, 둘 다 웹판 환경 변수를 받는다", () => {
    const { exec, calls } = fakeExec();
    const env = { VITE_X: "1", PATH: "/bin" };
    runVendor({ vendor: oldVendor(), env, exec });
    const web = path.join(calls[0].args.at(-1), "web");
    const pnpm = calls.filter((c) => c.cmd === "pnpm");
    expect(pnpm.map((c) => c.args)).toEqual([
      ["--dir", web, "install", "--frozen-lockfile", "--ignore-scripts"],
      ["--dir", web, "build"],
    ]);
    for (const { options } of pnpm) {
      expect(path.resolve(options.cwd)).toBe(ROOT);
      expect(options.env).toEqual(bungeoEnv(env));
    }
  });

  it("site/ 를 dist 로 통째로 바꾸고 build.json 에 커밋과 서울 날짜를 적은 뒤, 받은 폴더를 지우고 짧은 커밋과 자리를 알린다", () => {
    const vendor = oldVendor();
    const { exec, calls } = fakeExec();
    const logs = [];
    runVendor({ vendor, exec, log: (m) => logs.push(m) });
    const site = path.join(vendor, "site");
    expect(sorted(site)).toEqual(["assets", ...Object.keys(GOOD_SITE)].sort());
    expect(readFileSync(path.join(vendor, "build.json"), "utf8")).toBe(
      `{\n  "commit": "${COMMIT}",\n  "builtAt": "2026-12-17"\n}\n`,
    );
    expect(existsSync(workDirOf(calls))).toBe(false);
    expect(logs).toEqual([`무량 붕어빵 ${COMMIT.slice(0, 7)} → ${site}`]);
  });

  it("커밋이 40자 hex 가 아니면 아무것도 부르지 않고 실패한다", () => {
    const { exec, calls } = fakeExec();
    expect(() =>
      runVendor({ commit: "main", vendor: oldVendor(), exec }),
    ).toThrow("붕어빵 커밋은 40자 소문자 hex 여야 한다");
    expect(calls).toEqual([]);
  });

  /** 실패한 뒤 결과물 폴더가 옛것 그대로이고 받은 폴더는 지워졌는지 */
  function expectUntouched(vendor, calls) {
    expect(sorted(path.join(vendor, "site"))).toContain("assets/index-OLD.js");
    expect(readBuildInfo(vendor).commit).toBe(OTHER);
    expect(existsSync(workDirOf(calls))).toBe(false);
  }

  it("커밋이 main 조상이 아니면 checkout·pnpm 을 부르지 않고 실패하며, 결과물 폴더는 그대로 둔다", () => {
    const vendor = oldVendor();
    const { exec, calls } = fakeExec({ ancestor: false });
    expect(() =>
      vendorBungeo({ commit: COMMIT, vendor, env: {}, exec, log: () => {} }),
    ).toThrow(`붕어빵 커밋 ${COMMIT} 이 ${BUNGEO_REPO} main 에 없다`);
    expect(steps(calls)).toEqual(["git init", "git fetch", "git merge-base"]);
    expectUntouched(vendor, calls);
  });

  it("꺼낸 HEAD 가 커밋과 다르면 pnpm 을 부르지 않고 실패하며, 결과물 폴더는 그대로 둔다", () => {
    const vendor = oldVendor();
    const { exec, calls } = fakeExec({ head: OTHER });
    expect(() =>
      vendorBungeo({ commit: COMMIT, vendor, env: {}, exec, log: () => {} }),
    ).toThrow(`받은 커밋 ${OTHER} 이 ${COMMIT} 과 다르다`);
    expect(calls.some((c) => c.cmd === "pnpm")).toBe(false);
    expectUntouched(vendor, calls);
  });

  it("빌드 결과물에 필수 파일이 없거나 소스 지도가 있으면 실패하며, 결과물 폴더는 그대로 둔다", () => {
    const { "manifest.webmanifest": _, ...noManifest } = GOOD_SITE;
    for (const [dist, message] of [
      [noManifest, "manifest.webmanifest 가 없다"],
      [
        { ...GOOD_SITE, "assets/a.js.map": "{}" },
        "소스 지도 assets/a.js.map 가 있다",
      ],
    ]) {
      const vendor = oldVendor();
      const { exec, calls } = fakeExec({ dist });
      expect(() =>
        vendorBungeo({ commit: COMMIT, vendor, env: {}, exec, log: () => {} }),
      ).toThrow(message);
      expectUntouched(vendor, calls);
    }
  });
});

describe("스크립트를 부르는 곳", () => {
  it("복사 명령은 실행 경로가 심볼릭 링크여도 늘 돌아, 사이트 빌드가 없는 폴더에서 오류 코드 1로 끝난다", () => {
    expect(entryText).toContain('from "./add-bungeo-core.mjs"');
    const link = path.join(tempDir(), "add-bungeo.mjs");
    symlinkSync(ENTRY, link);
    const empty = tempDir();
    for (const p of [ENTRY, link]) {
      const r = spawnSync(process.execPath, [p, empty], { encoding: "utf8" });
      expect(r.status, p).toBe(1);
      expect(r.stderr, p).toContain(
        `${empty} 에 사이트 빌드가 없다. 먼저 @game/web 을 빌드한다`,
      );
    }
  });

  it("빌드 명령은 커밋을 주지 않으면 git 을 부르기 전에 오류 코드 1로 끝난다", () => {
    expect(vendorEntryText).toContain('from "./vendor-bungeo-core.mjs"');
    const r = spawnSync(process.execPath, [VENDOR_ENTRY], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("붕어빵 커밋은 40자 소문자 hex 여야 한다");
  });

  it("CI는 결과물 폴더·스크립트·이미지 빌드가 바뀐 PR에서 bungeo 작업을 돌리고, 다른 파일만 바뀌면 돌리지 않는다", () => {
    const step = ciYml.split("- id: bungeo")[1] ?? "";
    const pattern = step.match(/pattern='([^']+)'/);
    expect(pattern, "ci.yml bungeo 단계의 pattern").not.toBeNull();
    const picks = new RegExp(pattern[1]);
    for (const f of [
      "apps/web/vendor/bungeo/build.json",
      "apps/web/vendor/bungeo/site/assets/index-AbC.js",
      "apps/web/scripts/add-bungeo.mjs",
      "apps/web/scripts/add-bungeo-core.mjs",
      "apps/web/scripts/vendor-bungeo.mjs",
      "apps/web/scripts/vendor-bungeo-core.mjs",
      "apps/web/scripts/build-hashes.mjs",
      "Dockerfile",
      ".dockerignore",
      ".github/workflows/image.yml",
    ])
      expect(picks.test(f), f).toBe(true);
    for (const f of [
      "apps/web/src/app/page.tsx",
      "Dockerfile.bak",
      "docs/x.md",
    ])
      expect(picks.test(f), f).toBe(false);
  });

  it("CI bungeo 작업은 받거나 빌드하지 않고 결과물을 복사해 보며, 비공개 저장소 링크를 찍지 않는다", () => {
    const job = ciYml.split("\n  bungeo:\n")[1]?.split(/\n {2}\S/)[0] ?? "";
    expect(job).toContain("info=apps/web/vendor/bungeo/build.json");
    expect(job).toContain('node apps/web/scripts/add-bungeo.mjs "$out"');
    for (const no of [
      "pnpm",
      "vendor-bungeo",
      "github.com/ybbarng/bungeo-toktok",
    ])
      expect(job, no).not.toContain(no);
    expect(ciYml).toMatch(/needs: \[[^\]]*\bbungeo\b[^\]]*\]/);
  });

  it("이미지 빌드(Dockerfile)와 재현 확인(image.yml)은 웹판을 넣은 뒤 해시 목록을 다시 적고, 이미지 빌드는 git 을 설치하지 않는다", () => {
    const both =
      "node apps/web/scripts/add-bungeo.mjs && node apps/web/scripts/build-hashes.mjs";
    expect(dockerfile).toContain(`RUN ${both}`);
    expect(imageYml).toContain(`- run: ${both}`);
    expect(dockerfile).not.toMatch(/apt-get install[^\n]*\bgit\b/);
    expect(dockerfile).toContain("COPY . .");
  });

  it("결과물 폴더는 Docker 빌드 문맥·git 에서 빠지지 않고, lint 만 결과물 site/ 를 건너뛴다", () => {
    for (const text of [dockerignore, gitignore])
      expect(text).not.toMatch(/vendor|^\/?apps\/web\/?$|^\/?apps\/?$/m);
    // .gitignore 의 dist/·out/·build 꼴에 걸리지 않게 결과물은 site/ 에 둔다
    expect(gitignore).toMatch(/^dist\/$/m);
    expect(biomeJson.files.includes).toContain("!apps/web/vendor/bungeo/site");
  });
});
