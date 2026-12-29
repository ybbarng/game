/** 명령줄 읽기(시험하기 쉽게 따로 둔다) */

import { topic } from "@game/mighty-engine/josa";

import { SITE_SCOPE_LABEL } from "./site";

export const DEFAULT_API = "https://game.byb.kr/stardraw-api";
export const DEFAULT_SITE = "https://game.byb.kr";

/** 장부를 받을 곳: 앵커 저장소(GitHub raw), 우리 서버, 앵커 저장소를 받아 둔(git clone) 폴더 */
export type LedgerSource =
  | { kind: "github" }
  | { kind: "server" }
  | { kind: "folder"; path: string };

export type Command =
  | {
      kind: "ledger";
      /** 우리 서버 주소(원천이 server일 때, 그리고 아직 앵커에 오르지 않은 회차 세기·대조에 쓴다) */
      base: string;
      source: LedgerSource;
      /** 두 원천(서버와 앵커 저장소)을 받아 겹치는 회차가 같은지 대조 */
      compare: boolean;
      tickets: string[];
      powSample: number;
      anchorRepo: string | null | undefined;
      json: boolean;
      /** 무효 회차의 추첨 전 봉인 증거로 넣을 폴더(`watch`가 받아 둔 봉인 파일, docs/36 11-20) */
      evidence: string | undefined;
    }
  | {
      kind: "watch";
      base: string;
      /** 봉인 파일을 받아 둘 폴더 */
      out: string;
      /** 몇 초마다 물을지 */
      interval: number;
      /** 한 번만 묻고 끝낸다 */
      once: boolean;
      /** 관측 전 사본을 찾을 앵커 저장소(기본 ybbarng/stardraw-ledger, null이면 보지 않음) */
      anchorRepo: string | null | undefined;
    }
  | {
      kind: "site";
      site: string;
      hashes: string | undefined;
      build: string | undefined;
      all: boolean;
      download: boolean;
      json: boolean;
    }
  | { kind: "help" };

export const USAGE = `stardraw-verify — 하늘의 별 따기 독립 검사기

서버나 우리 화면을 거치지 않고, 공개 장부 전체와 사이트 화면 코드를 내 컴퓨터에서 검사합니다.

  stardraw-verify [ledger] [서버 주소]        공개 장부 전체 검사(서버 기본 ${DEFAULT_API})
      --source <github|server|폴더>  장부를 받을 곳(기본 github: 앵커 저장소의 장부 사본).
                               폴더는 앵커 저장소를 git clone 받은 곳
      --compare                서버와 앵커 저장소 사본이 겹치는 회차에서 같은지 대조
      --ticket <회차-일련번호>   내 예측서 확인(여러 번 줄 수 있음). 일련번호는 접수증 앞 12자리면 됩니다.
                               공유 주소(…/stardraw/ticket#12-…)를 그대로 넣어도 됩니다
      --pow-sample <n>         회차마다 작업 증명을 계산할 표본 수(기본 8). 내 예측서·입상 예측서는 늘 전부
      --pow-all                작업 증명을 모두 계산(느림)
      --anchor-repo <소유자/이름>  앵커 저장소(기본 ybbarng/stardraw-ledger)
      --no-anchor              앵커 저장소를 보지 않음
      --evidence <폴더>         watch로 받아 둔 봉인 파일을 무효 회차의 증거로 넣음
      --json                   결과를 JSON으로
      환경 변수 GITHUB_TOKEN이 있으면 관측 전 사본의 커밋 시각·활동 기록을 물을 때 함께 보냅니다
      (인증 없이는 IP당 1시간 60번이라, 정식 회차가 많으면 일부가 「확인 못 함」이 됩니다)

  stardraw-verify watch [서버 주소]          봉인 파일과 관측 전 사본을 나오는 대로 받아 둠(관측 전 증거 모으기)
      --out <폴더>              받아 둘 폴더(기본 stardraw-evidence). 관측 전 사본은 early-seals/, 처음 본 시각은 seen.jsonl
      --anchor-repo <소유자/이름>  관측 전 사본을 찾을 앵커 저장소(기본 ybbarng/stardraw-ledger)
      --no-anchor              관측 전 사본은 받지 않음
      --interval <초>           몇 초마다 물을지(기본 15)
      --once                   한 번만 묻고 끝냄

  stardraw-verify site [사이트 주소]         화면 코드 해시 비교(기본 ${DEFAULT_SITE})
      --hashes <파일|주소>      해시 목록(기본 <사이트>/build-hashes.json)
      --build <out 폴더>        같은 커밋으로 직접 빌드한 out/ 을 목록과 비교
      --all                    기본 범위(${SITE_SCOPE_LABEL})뿐 아니라 목록의 모든 파일(그림 포함)을 비교
      --no-download            사이트에서 파일을 받지 않음(--build 비교만)
      --json                   결과를 JSON으로

끝 상태: 0 어긋남 없음(건너뜀·주의 포함), 1 어긋남, 2 사용법 오류이거나 다 받지 못해 검사하지 못함`;

export function parseArgs(argv: readonly string[]): Command {
  const args = [...argv];
  if (args.includes("--help") || args.includes("-h")) return { kind: "help" };
  let kind: "ledger" | "site" | "watch" = "ledger";
  if (args[0] === "site" || args[0] === "ledger" || args[0] === "watch") {
    kind = args.shift() as "ledger" | "site" | "watch";
  }
  const positional: string[] = [];
  const tickets: string[] = [];
  let powSample = 8;
  let source: LedgerSource = { kind: "github" };
  let compare = false;
  let anchorRepo: string | null | undefined;
  let json = false;
  let hashes: string | undefined;
  let build: string | undefined;
  let all = false;
  let download = true;
  let evidence: string | undefined;
  let out = "stardraw-evidence";
  let interval = 15;
  let once = false;
  const value = (flag: string): string => {
    const v = args.shift();
    if (v === undefined || v.startsWith("--"))
      throw new Error(`${flag} 뒤에 값이 필요합니다`);
    return v;
  };
  while (args.length > 0) {
    const a = args.shift() as string;
    const only = (k: "ledger" | "site" | "watch") => {
      if (kind !== k) throw new Error(`${topic(a)} ${k} 명령에서만 씁니다`);
    };
    switch (a) {
      case "--json":
        json = true;
        break;
      case "--ticket":
        only("ledger");
        tickets.push(value(a));
        break;
      case "--pow-sample": {
        only("ledger");
        const n = Number(value(a));
        if (!Number.isInteger(n) || n < 0)
          throw new Error("--pow-sample은 0 이상의 정수입니다");
        powSample = n;
        break;
      }
      case "--source": {
        only("ledger");
        const v = value(a);
        source =
          v === "github" || v === "server"
            ? { kind: v }
            : { kind: "folder", path: v };
        break;
      }
      case "--compare":
        only("ledger");
        compare = true;
        break;
      case "--pow-all":
        only("ledger");
        powSample = Number.POSITIVE_INFINITY;
        break;
      case "--anchor-repo":
        if (kind === "site") only("ledger");
        anchorRepo = value(a);
        break;
      case "--no-anchor":
        if (kind === "site") only("ledger");
        anchorRepo = null;
        break;
      case "--evidence":
        only("ledger");
        evidence = value(a);
        break;
      case "--out":
        only("watch");
        out = value(a);
        break;
      case "--interval": {
        only("watch");
        const n = Number(value(a));
        if (!Number.isFinite(n) || n < 5)
          throw new Error("--interval은 5초 이상입니다(서버에 짐이 되지 않게)");
        interval = n;
        break;
      }
      case "--once":
        only("watch");
        once = true;
        break;
      case "--hashes":
        only("site");
        hashes = value(a);
        break;
      case "--build":
        only("site");
        build = value(a);
        break;
      case "--all":
        only("site");
        all = true;
        break;
      case "--no-download":
        only("site");
        download = false;
        break;
      default:
        if (a.startsWith("--")) throw new Error(`모르는 옵션 ${a}`);
        positional.push(a);
    }
  }
  if (positional.length > 1)
    throw new Error(`주소는 하나만 줍니다: ${positional.join(" ")}`);
  const trim = (url: string) => url.replace(/\/+$/, "");
  if (kind === "ledger")
    return {
      kind,
      base: trim(positional[0] ?? DEFAULT_API),
      source,
      compare,
      tickets,
      powSample,
      anchorRepo,
      json,
      evidence,
    };
  if (kind === "watch")
    return {
      kind,
      base: trim(positional[0] ?? DEFAULT_API),
      out,
      interval,
      once,
      anchorRepo,
    };
  if (!download && !build)
    throw new Error("--no-download이면 --build로 비교할 폴더를 주세요");
  return {
    kind,
    site: trim(positional[0] ?? DEFAULT_SITE),
    hashes,
    build,
    all,
    download,
    json,
  };
}
