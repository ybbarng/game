// 붕어빵 톡톡 웹판을 정한 커밋으로 받아 빌드하고 결과물 폴더(apps/web/vendor/bungeo/)를 통째로 바꾸는 일(vendor-bungeo.mjs 가 부른다).
// 그 저장소는 비공개라(2026-12-16) 받을 권한이 있는 이 맥에서 HQ가 손으로 돌린다. 이미지 빌드·CI는 이것을 부르지 않는다.
// 약속은 시험(scripts/add-bungeo.test.mjs)이 본다(git·pnpm 실행은 가짜로 바꿔 넣는다).
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCommit, checkSite, VENDOR_DIR } from "./add-bungeo-core.mjs";

export const BUNGEO_REPO = "https://github.com/ybbarng/bungeo-toktok.git";
/** 링크 미리보기(og:image·og:url)를 절대 주소로 만드는 데 쓰는 웹판 주소. 결과물은 운영에 그대로 나가므로 운영 주소다 */
export const BUNGEO_SITE_URL = "https://game.byb.kr/bungeo/";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

/**
 * 웹판 빌드에 넘길 환경 변수. 바깥의 `VITE_*` 는 모두 빼고(vite 가 결과물에 넣는다) 둘만 둔다.
 * `VITE_GAME_SERVER` 는 비운다: 웹판은 광고 보상 서버를 읽지 않는다
 */
export function bungeoEnv(env) {
  const rest = Object.fromEntries(
    Object.entries(env).filter(([name]) => !name.startsWith("VITE_")),
  );
  return { ...rest, VITE_GAME_SERVER: "", VITE_SITE_URL: BUNGEO_SITE_URL };
}

/** 빌드 날짜(서울 날짜, YYYY-MM-DD) */
export function buildDate(now) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
}

/**
 * 웹판을 받아 빌드해 `<vendor>/site/` 를 통째로 바꾸고 `<vendor>/build.json` 에 커밋·날짜를 적는다.
 * `exec` 는 git·pnpm 을 부르는 함수로 `execFileSync` 와 같은 꼴(명령, 인자, 설정)이다. 시험은 가짜를 넣는다
 */
export function vendorBungeo({
  commit,
  vendor = VENDOR_DIR,
  env = process.env,
  exec = execFileSync,
  now = new Date(),
  log = console.log,
}) {
  checkCommit(commit);

  const run = (cmd, args, options = {}) =>
    exec(cmd, args, { stdio: "inherit", ...options });
  const work = mkdtempSync(join(tmpdir(), "bungeo-"));
  try {
    // 커밋을 git으로 받는다. git은 받은 객체마다 해시를 다시 계산하므로, 꺼낸 내용은 그 커밋 그대로다.
    // 커밋 하나만 받지 않고 main 이력을 받아, 그 커밋이 main의 조상인지 먼저 본다. GitHub는 포크끼리 객체를
    // 함께 써서 포크에만 있는 커밋도 원래 저장소 주소로 받아지기 때문이다(main 이력을 받으면 포크에만 있는 객체는 들어오지 않는다)
    const src = join(work, "src");
    const git = (...args) => run("git", ["-C", src, ...args]);
    run("git", ["init", "-q", src]);
    git("fetch", "-q", BUNGEO_REPO, "main");
    try {
      exec(
        "git",
        ["-C", src, "merge-base", "--is-ancestor", commit, "FETCH_HEAD"],
        // git 오류 글(없는 커밋인지 등)은 로그에 남긴다
        { stdio: ["ignore", "ignore", "inherit"] },
      );
    } catch {
      throw new Error(
        `붕어빵 커밋 ${commit} 이 ${BUNGEO_REPO} main 에 없다. 포크·다른 브랜치의 커밋은 넣지 않는다(main 에 머지된 커밋으로 바꾼다)`,
      );
    }
    git("-c", "advice.detachedHead=false", "checkout", "-q", commit);
    const head = exec("git", ["-C", src, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim();
    if (head !== commit)
      throw new Error(`받은 커밋 ${head} 이 ${commit} 과 다르다`);
    const web = join(src, "web");

    // pnpm 은 이 저장소 맨 위에서 부른다: corepack 이 package.json 의 packageManager 판을 고른다.
    // 설치 스크립트는 돌리지 않는다
    const buildEnv = bungeoEnv(env);
    run(
      "pnpm",
      ["--dir", web, "install", "--frozen-lockfile", "--ignore-scripts"],
      { cwd: repoRoot, env: buildEnv },
    );
    run("pnpm", ["--dir", web, "build"], { cwd: repoRoot, env: buildEnv });

    // 결과물이 어긋났으면(필수 파일이 없거나 소스 지도가 있으면) 결과물 폴더를 건드리지 않고 실패한다
    const dist = join(web, "dist");
    checkSite(dist);
    const site = join(vendor, "site");
    rmSync(site, { recursive: true, force: true });
    cpSync(dist, site, { recursive: true });
    const info = { commit, builtAt: buildDate(now) };
    writeFileSync(
      join(vendor, "build.json"),
      `${JSON.stringify(info, null, 2)}\n`,
    );
    log(`붕어빵 톡톡 ${commit.slice(0, 7)} → ${site}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
