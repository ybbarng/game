// 붕어빵 톡톡 웹판(https://github.com/ybbarng/bungeo-toktok, MIT)을 정해 둔 커밋으로 받아 빌드하고 out/bungeo/ 에 넣는다.
// 빌드한 JS를 이 저장소에 커밋하지 않으려고, 이미지를 만들 때(Dockerfile)와 재현 확인(image.yml reproduce), PR CI(ci.yml bungeo)에서만 돈다.
// 넣은 뒤에는 build-hashes.mjs 를 다시 돌려 화면 코드 해시 목록에도 싣는다(같은 출처에서 돌아 별 따기 자격에 닿는 코드라 함께 확인한다, docs/36 11-8).
//
//   node apps/web/scripts/add-bungeo.mjs [out 폴더]   (기본 apps/web/out)
//
// 커밋을 올리는 법은 deploy/README.md 「붕어빵 톡톡 웹판」. CI(ci.yml)가 아래 BUNGEO_COMMIT 줄을 읽어 비교 링크를 찍으니 줄 꼴을 바꾸지 않는다.
// 약속은 scripts/add-bungeo.test.mjs 가 본다(git·pnpm 실행은 가짜로 바꿔 넣는다. 실제로 받아 빌드하는 것은 CI bungeo 작업).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const BUNGEO_REPO = "https://github.com/ybbarng/bungeo-toktok.git";
/** 넣을 커밋(40자). 브랜치 이름이 아니라 커밋으로 고정해, 같은 game 커밋이면 언제 빌드해도 같은 파일이 나온다 */
export const BUNGEO_COMMIT = "f31107b96c062614c92b55db823769d81fe68133";
/** 사이트 안 자리. nginx.conf 의 /bungeo/ 규칙과 같다 */
export const BUNGEO_DIR = "bungeo";
/** NEXT_PUBLIC_SITE_URL 이 비었을 때의 사이트 주소 */
export const DEFAULT_SITE_URL = "https://game.byb.kr";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

/** 커밋이 40자 hex 가 아니면 실패한다 */
export function checkCommit(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit))
    throw new Error("BUNGEO_COMMIT 은 커밋 40자여야 한다");
}

// VITE_GAME_SERVER 는 비운다: 웹판은 광고 보상 서버를 읽지 않는다.
// VITE_SITE_URL 은 링크 미리보기(og:image·og:url)를 절대 주소로 만드는 데 쓴다. 사이트 주소는 해시 목록에 기록되는
// NEXT_PUBLIC_SITE_URL 에서 가져와, 재현 빌드도 같은 값으로 다시 만든다. 비었을 때 기본값은 Next 쪽(localhost)과 달리
// 운영 주소다: 미리보기 태그는 운영에 올라가는 결과물에만 뜻이 있다
/** 웹판 빌드에 넘길 환경 변수 */
export function bungeoEnv(env) {
  const site = (env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(
    /\/$/,
    "",
  );
  return {
    ...env,
    VITE_GAME_SERVER: "",
    VITE_SITE_URL: `${site}/${BUNGEO_DIR}/`,
  };
}

/**
 * 웹판을 받아 빌드해 `<out>/bungeo/` 에 넣는다.
 * `exec` 는 git·pnpm 을 부르는 함수로 `execFileSync` 와 같은 꼴(명령, 인자, 설정)이다. 시험은 가짜를 넣는다
 */
export function addBungeo({
  out,
  env = process.env,
  commit = BUNGEO_COMMIT,
  exec = execFileSync,
  log = console.log,
}) {
  checkCommit(commit);
  if (!existsSync(join(out, "index.html")))
    throw new Error(`${out} 에 사이트 빌드가 없다. 먼저 @game/web 을 빌드한다`);

  const run = (cmd, args, options = {}) =>
    exec(cmd, args, { stdio: "inherit", ...options });
  const work = mkdtempSync(join(tmpdir(), "bungeo-"));
  try {
    // 커밋을 git으로 받는다. git은 받은 객체마다 해시를 다시 계산하므로, 꺼낸 내용은 그 커밋 그대로다.
    // 커밋 하나만 받지 않고 main 이력을 받아, 고정 커밋이 main의 조상인지 먼저 본다. GitHub는 포크끼리 객체를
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
        `BUNGEO_COMMIT ${commit} 이 ${BUNGEO_REPO} main 에 없다. 포크·다른 브랜치의 커밋은 넣지 않는다(main 에 머지된 커밋으로 바꾼다)`,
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

    const target = join(out, BUNGEO_DIR);
    rmSync(target, { recursive: true, force: true });
    cpSync(join(web, "dist"), target, { recursive: true });
    log(`붕어빵 톡톡 ${commit.slice(0, 7)} → ${target}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// 명령으로 부를 때만 돈다(시험은 import 해 함수만 쓴다)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  addBungeo({
    out: process.argv[2] ?? fileURLToPath(new URL("../out", import.meta.url)),
  });
