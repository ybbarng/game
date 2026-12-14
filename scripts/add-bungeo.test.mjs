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

// 워크플로·Dockerfile·스크립트 글은 import로 읽어, 바뀌면 `vitest --changed`가 이 시험을 고른다(docs/38 16절)
import ciYml from "../.github/workflows/ci.yml?raw";
import imageYml from "../.github/workflows/image.yml?raw";
import entryText from "../apps/web/scripts/add-bungeo.mjs?raw";
import {
  addBungeo,
  BUNGEO_COMMIT,
  BUNGEO_REPO,
  bungeoEnv,
  checkCommit,
} from "../apps/web/scripts/add-bungeo-core.mjs";
import coreText from "../apps/web/scripts/add-bungeo-core.mjs?raw";
import dockerfile from "../Dockerfile?raw";

/**
 * 붕어빵 톡톡 웹판을 받아 넣는 스크립트(apps/web/scripts/add-bungeo.mjs → add-bungeo-core.mjs)의 약속.
 * git·pnpm 은 가짜 실행 함수로 바꿔 부른 차례·인자·환경 변수만 본다. 실제로 받아 빌드하는 것은 CI `bungeo` 작업이 맡는다.
 * 파일은 시험이 만든 임시 폴더만 쓴다(scripts/repo-reading-tests.test.mjs 「임시 폴더만」). 명령 실행 시험 하나만
 * 실행 파일을 돌리는데, 사이트 빌드가 없는 폴더를 넘겨 git·pnpm 을 부르기 전에 끝난다(그 파일 글은 위에서 import 한다).
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENTRY = path.join(ROOT, "apps/web/scripts/add-bungeo.mjs");
const OTHER = "0123456789abcdef0123456789abcdef01234567";

const temps = [];
function tempDir() {
  const d = mkdtempSync(path.join(tmpdir(), "add-bungeo-test-"));
  temps.push(d);
  return d;
}
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** 사이트 빌드가 있는 out 폴더. 지난 웹판 파일도 하나 둔다 */
function siteOut() {
  const out = tempDir();
  writeFileSync(path.join(out, "index.html"), "<!doctype html>");
  mkdirSync(path.join(out, "bungeo"));
  writeFileSync(path.join(out, "bungeo", "old.js"), "old");
  return out;
}

/**
 * 가짜 실행 함수. 부른 것을 적고, merge-base 는 `ancestor` 가 아니면 실패, rev-parse 는 `head` 를 돌려준다.
 * rev-parse 는 execFileSync 처럼 stdio 가 inherit 이면 null, encoding 이 없으면 Buffer 를 돌려준다.
 * pnpm build 는 웹판 dist 에 파일 둘을 만든다
 */
function fakeExec({ ancestor = true, head = BUNGEO_COMMIT } = {}) {
  const calls = [];
  const exec = (cmd, args, options) => {
    calls.push({ cmd, args, options });
    if (cmd === "git" && args.includes("merge-base") && !ancestor)
      throw new Error("not ancestor");
    if (cmd === "git" && args.includes("rev-parse")) {
      if (options?.stdio === "inherit") return null;
      return options?.encoding === "utf8"
        ? `${head}\n`
        : Buffer.from(`${head}\n`);
    }
    if (cmd === "pnpm" && args.at(-1) === "build") {
      const dist = path.join(args[1], "dist");
      mkdirSync(path.join(dist, "assets"), { recursive: true });
      writeFileSync(path.join(dist, "index.html"), "bungeo");
      writeFileSync(path.join(dist, "assets", "app.js"), "app");
    }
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

describe("커밋 검사", () => {
  it("고정 커밋은 40자 소문자 hex다", () => {
    expect(BUNGEO_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    expect(() => checkCommit(BUNGEO_COMMIT)).not.toThrow();
  });

  it("브랜치 이름·짧은 커밋·대문자 커밋은 실패한다", () => {
    for (const bad of ["main", BUNGEO_COMMIT.slice(0, 39), OTHER.toUpperCase()])
      expect(() => checkCommit(bad), bad).toThrow(
        "BUNGEO_COMMIT 은 커밋 40자여야 한다",
      );
  });
});

describe("웹판 빌드 환경 변수", () => {
  it("VITE_GAME_SERVER 는 바깥 값이 있어도 비운다", () => {
    expect(bungeoEnv({ VITE_GAME_SERVER: "https://ads.example" })).toEqual({
      VITE_GAME_SERVER: "",
      VITE_SITE_URL: "https://game.byb.kr/bungeo/",
    });
  });

  it("VITE_SITE_URL 은 NEXT_PUBLIC_SITE_URL 끝 빗금을 떼고 /bungeo/ 를 붙인다", () => {
    expect(
      bungeoEnv({ NEXT_PUBLIC_SITE_URL: "https://stage.example/" })
        .VITE_SITE_URL,
    ).toBe("https://stage.example/bungeo/");
    expect(
      bungeoEnv({ NEXT_PUBLIC_SITE_URL: "http://localhost:3456" })
        .VITE_SITE_URL,
    ).toBe("http://localhost:3456/bungeo/");
  });

  it("NEXT_PUBLIC_SITE_URL 이 없거나 비면 운영 주소 https://game.byb.kr 로 쓴다", () => {
    expect(bungeoEnv({}).VITE_SITE_URL).toBe("https://game.byb.kr/bungeo/");
    expect(bungeoEnv({ NEXT_PUBLIC_SITE_URL: "" }).VITE_SITE_URL).toBe(
      "https://game.byb.kr/bungeo/",
    );
  });

  it("다른 환경 변수는 그대로 넘긴다", () => {
    expect(bungeoEnv({ PATH: "/bin", SOURCE_COMMIT: "abc" })).toMatchObject({
      PATH: "/bin",
      SOURCE_COMMIT: "abc",
    });
  });
});

describe("받아 빌드해 넣기", () => {
  it("차례: git init → fetch main → main 조상 확인 → checkout → HEAD 확인 → pnpm install → pnpm build", () => {
    const { exec, calls } = fakeExec();
    addBungeo({ out: siteOut(), env: {}, exec, log: () => {} });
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

  it("git 은 받는 폴더 안에서, 붕어빵 저장소 main 을 받아 고정 커밋이 FETCH_HEAD 의 조상인지 보고 그 커밋을 꺼낸다", () => {
    const { exec, calls } = fakeExec();
    addBungeo({ out: siteOut(), env: {}, exec, log: () => {} });
    const src = calls[0].args.at(-1);
    expect(calls.slice(0, 5).map((c) => c.args)).toEqual([
      ["init", "-q", src],
      ["-C", src, "fetch", "-q", BUNGEO_REPO, "main"],
      ["-C", src, "merge-base", "--is-ancestor", BUNGEO_COMMIT, "FETCH_HEAD"],
      [
        "-C",
        src,
        "-c",
        "advice.detachedHead=false",
        "checkout",
        "-q",
        BUNGEO_COMMIT,
      ],
      ["-C", src, "rev-parse", "HEAD"],
    ]);
    // HEAD 는 글로 받아 견준다(stdio 를 inherit 로 두면 받을 글이 없다)
    expect(calls[4].options).toEqual({ encoding: "utf8" });
    expect(BUNGEO_REPO).toBe("https://github.com/ybbarng/bungeo-toktok.git");
  });

  it("pnpm 은 저장소 맨 위에서 web/ 을 설치 스크립트 없이 lockfile 그대로 설치하고 빌드하며, 둘 다 웹판 환경 변수를 받는다", () => {
    const { exec, calls } = fakeExec();
    const env = { NEXT_PUBLIC_SITE_URL: "https://x.example/", PATH: "/bin" };
    addBungeo({ out: siteOut(), env, exec, log: () => {} });
    const web = path.join(calls[0].args.at(-1), "web");
    const pnpm = calls.filter((c) => c.cmd === "pnpm");
    expect(pnpm.map((c) => c.args)).toEqual([
      ["--dir", web, "install", "--frozen-lockfile", "--ignore-scripts"],
      ["--dir", web, "build"],
    ]);
    for (const { options } of pnpm) {
      expect(path.resolve(options.cwd)).toBe(ROOT);
      expect(options.env).toEqual({
        NEXT_PUBLIC_SITE_URL: "https://x.example/",
        PATH: "/bin",
        VITE_GAME_SERVER: "",
        VITE_SITE_URL: "https://x.example/bungeo/",
      });
    }
  });

  it("out/bungeo 를 지우고 웹판 dist 를 그대로 복사한 뒤, 받은 폴더를 지우고 짧은 커밋과 자리를 알린다", () => {
    const out = siteOut();
    const { exec, calls } = fakeExec();
    const logs = [];
    addBungeo({ out, env: {}, exec, log: (m) => logs.push(m) });
    const target = path.join(out, "bungeo");
    expect(readdirSync(target, { recursive: true }).sort()).toEqual([
      "assets",
      path.join("assets", "app.js"),
      "index.html",
    ]);
    expect(readFileSync(path.join(target, "index.html"), "utf8")).toBe(
      "bungeo",
    );
    expect(existsSync(workDirOf(calls))).toBe(false);
    expect(logs).toEqual([
      `붕어빵 톡톡 ${BUNGEO_COMMIT.slice(0, 7)} → ${target}`,
    ]);
  });

  it("out 에 사이트 빌드(index.html)가 없으면 아무것도 부르지 않고 실패한다", () => {
    const out = tempDir();
    const { exec, calls } = fakeExec();
    expect(() => addBungeo({ out, env: {}, exec, log: () => {} })).toThrow(
      `${out} 에 사이트 빌드가 없다. 먼저 @game/web 을 빌드한다`,
    );
    expect(calls).toEqual([]);
  });

  it("커밋이 40자 hex 가 아니면 아무것도 부르지 않고 실패한다", () => {
    const { exec, calls } = fakeExec();
    expect(() =>
      addBungeo({ out: siteOut(), commit: "main", exec, log: () => {} }),
    ).toThrow("BUNGEO_COMMIT 은 커밋 40자여야 한다");
    expect(calls).toEqual([]);
  });

  it("고정 커밋이 main 조상이 아니면 checkout·pnpm 을 부르지 않고 실패하며, out/bungeo 는 그대로 두고 받은 폴더는 지운다", () => {
    const out = siteOut();
    const { exec, calls } = fakeExec({ ancestor: false });
    expect(() => addBungeo({ out, env: {}, exec, log: () => {} })).toThrow(
      `BUNGEO_COMMIT ${BUNGEO_COMMIT} 이 ${BUNGEO_REPO} main 에 없다`,
    );
    expect(steps(calls)).toEqual(["git init", "git fetch", "git merge-base"]);
    expect(calls[2].options).toEqual({
      stdio: ["ignore", "ignore", "inherit"],
    });
    expect(readdirSync(path.join(out, "bungeo"))).toEqual(["old.js"]);
    expect(existsSync(workDirOf(calls))).toBe(false);
  });

  it("꺼낸 HEAD 가 고정 커밋과 다르면 pnpm 을 부르지 않고 실패하며, out/bungeo 는 그대로 두고 받은 폴더는 지운다", () => {
    const out = siteOut();
    const { exec, calls } = fakeExec({ head: OTHER });
    expect(() => addBungeo({ out, env: {}, exec, log: () => {} })).toThrow(
      `받은 커밋 ${OTHER} 이 ${BUNGEO_COMMIT} 과 다르다`,
    );
    expect(calls.some((c) => c.cmd === "pnpm")).toBe(false);
    expect(readdirSync(path.join(out, "bungeo"))).toEqual(["old.js"]);
    expect(existsSync(workDirOf(calls))).toBe(false);
  });
});

describe("스크립트를 부르는 곳", () => {
  it("명령으로 부르면 실행 경로가 심볼릭 링크여도 늘 돌아, 사이트 빌드가 없는 폴더에서 오류 코드 1로 끝난다", () => {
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

  it("CI bungeo 작업의 BUNGEO_COMMIT 줄 읽기(grep -oE)가 고정 커밋을 둔 core 모듈에서 고정 커밋 하나를 읽는다", () => {
    expect(ciYml).toContain("script=apps/web/scripts/add-bungeo-core.mjs");
    const pick = ciYml.match(/pick\(\) \{ grep -oE '([^']+)'/);
    expect(pick, "ci.yml pick()").not.toBeNull();
    const line = new RegExp(pick[1]);
    const found = coreText
      .split("\n")
      .map((l) => l.match(line)?.[0].match(/[0-9a-f]{40}/)?.[0])
      .filter(Boolean);
    expect(found).toEqual([BUNGEO_COMMIT]);
  });

  it("CI는 실행 파일이나 core 모듈이 바뀐 PR에서 bungeo 작업을 돌린다", () => {
    const step = ciYml.split("- id: bungeo")[1] ?? "";
    const pattern = step.match(/pattern='([^']+)'/);
    expect(pattern, "ci.yml bungeo 단계의 pattern").not.toBeNull();
    const picks = new RegExp(pattern[1]);
    for (const f of [
      "apps/web/scripts/add-bungeo.mjs",
      "apps/web/scripts/add-bungeo-core.mjs",
    ])
      expect(picks.test(f), f).toBe(true);
  });

  it("이미지 빌드(Dockerfile)와 재현 확인(image.yml)은 웹판을 넣은 뒤 해시 목록을 다시 적는다", () => {
    const both =
      "node apps/web/scripts/add-bungeo.mjs && node apps/web/scripts/build-hashes.mjs";
    expect(dockerfile).toContain(`RUN ${both}`);
    expect(imageYml).toContain(`- run: ${both}`);
  });
});
