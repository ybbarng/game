// 시험 도우미(시험·bench에서만 불러 쓴다): 「금지에서 빠져나오기(흑)」에서 빠져나오는 방법에 맞는데 지는 수(함정)마다, 문제에
// 적은 백의 첫 수 뒤 백이 반드시 이기는지 양쪽 모든 수 읽기(forced-win-suite.ts)로 증명한다.
// 판마다 몇 초~몇 분이 걸려 bench(escape-trap.strength.ts)가 돌리고 결과를 escape-trap-proof.json에 남긴다.
// 단위 시험(study-escape.test.ts)은 기록이 지금 문제·지금 소스로 만든 것이고 걸림이 없는지, 함정이 방법에 맞는 지는 수
// 모두인지 본다.
//
// 증명하는 것(함정 흑 수 `at`, 백의 첫 수 `white`): 흑이 `at`에 두고 백이 `white`에 두면, 흑이 어떻게 받아도 백이 `white`를
// 포함해 `within`수 안에 다섯을 만든다. `within`은 2부터 문제의 가르는 수까지 늘려 처음 이기는 수다(그보다 짧게는 그 첫 수로
// 이기지 못한다).
import { type Cell, pointAt, pointName } from "@game/omok-engine";

import { ForcedWinLimit, forcedWinAfter, playable } from "./forced-win-suite";

/** 함정 하나를 가를 때 볼 수 있는 판 수 */
export const TRAP_LIMIT = 200_000_000;

export interface TrapScene {
  id: string;
  black: readonly string[];
  white: readonly string[];
  /** 문제의 가르는 수(백 수, 마지막 다섯 포함) */
  within: number;
  /** 함정 흑 수와 백의 첫 수 */
  traps: readonly { at: string; white: string }[];
}

export interface TrapRecord {
  at: string;
  white: string;
  /** 백이 `white`를 두고 반드시 이기는 가장 짧은 수(백 수, `white`와 마지막 다섯 포함). 못 이기면 0 */
  within: number;
}

export interface TrapProof {
  /** 문제 번호·판·함정·가르는 수. 하나라도 바뀌면 기록이 낡았다 */
  key: string;
  traps: TrapRecord[];
  nodes: number;
  problems: string[];
}

export const trapKey = (s: TrapScene) =>
  `${s.id}|${s.black.join(",")}|${s.white.join(",")}|${s.traps
    .map((t) => `${t.at}>${t.white}`)
    .join(",")}|${s.within}`;

/** 문제 하나의 함정을 모두 증명한다(무겁다: bench에서만) */
export function proveTraps(
  scene: TrapScene,
  board: readonly Cell[],
): TrapProof {
  const problems: string[] = [];
  const traps: TrapRecord[] = [];
  let nodes = 0;
  try {
    for (const { at, white } of scene.traps) {
      const r = pointAt(at);
      if (!playable(board, 1, "renju").includes(r)) {
        problems.push(`${at}: 흑이 둘 수 없는 자리다`);
        continue;
      }
      const after = [...board];
      after[r] = 1;
      let within = 0;
      for (let n = 2; n <= scene.within && within === 0; n++) {
        const answer = forcedWinAfter(
          after,
          2,
          "renju",
          pointAt(white),
          n,
          TRAP_LIMIT,
        );
        nodes += answer.nodes;
        if (answer.wins) within = n;
      }
      if (within === 0)
        problems.push(
          `${at}: 백이 ${white}에 두어도 ${scene.within}수 안에 이기지 못한다`,
        );
      traps.push({ at: pointName(r), white, within });
    }
  } catch (e) {
    if (!(e instanceof ForcedWinLimit)) throw e;
    problems.push("읽기가 상한을 넘었다");
  }
  return { key: trapKey(scene), traps, nodes, problems };
}
