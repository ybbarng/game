// 시험 도우미(시험·bench에서만 불러 쓴다): 끝내기 연습 시험이 읽는 승패표 값을 기록(endgame-practice-tables.json)에서 가져온다.
// 연습의 표는 조합마다 131만 칸이라 만드는 데 1~2초 걸리는데, 연습을 두어 보며 읽는 칸은 그 가운데 몇백 개뿐이다.
// 기록은 bench endgame-practice.strength.ts가 같은 시험을 진짜 표로 돌리며 읽은 칸을 모아 쓴다.
// - 표를 만드는 소스가 바뀌면 지문이 달라져 모든 연습 시험이 bench를 다시 돌리라고 실패한다.
// - 연습이나 판정이 바뀌어 기록에 없는 칸을 읽으면 0(외통하지 못함)으로 보지 않고 실패한다.
// - 기록에 없는 조합을 읽으면 승패표 코드가 진짜 표를 만들어 버리므로, 시험마다 끝난 뒤 그런 표가 있으면 실패한다.

import {
  type AttackKind,
  builtEndgameTables,
  type EndgameMaterial,
  type EndgameTable,
  endgameTable,
  materialKey,
  setEndgameTable,
  type TableRule,
} from "@game/janggi-ai/endgame-table";

import { endgameSourceHash } from "./endgame-hash-suite";
import RECORDED from "./endgame-practice-tables.json";

/** 기록 한 벌: 표를 만든 소스 지문, 표(「R+C/0 score」)마다 읽은 칸 「판 번호:값」을 번호 차례로 이은 글 */
export interface PracticeTables {
  source: string;
  tables: Record<string, string>;
}

const REDO =
  "UPDATE=1 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/janggi/endgame-practice.strength.ts";

/** 표 이름(「R+C/0 score」)을 조합과 규칙으로 */
export function parseTableKey(key: string): {
  material: EndgameMaterial;
  rule: TableRule;
} {
  const [name = "", rule] = key.split(" ");
  const [attack = "", guards] = name.split("/");
  return {
    material: {
      attack: attack.split("+") as AttackKind[],
      guards: Number(guards) as 0 | 1 | 2,
    },
    rule: rule as TableRule,
  };
}

/** 칸을 읽을 때마다 `read(판 번호)`를 부르는 표 값(표 읽기는 `value[판 번호]`뿐이다) */
const valueBy = (read: (index: number) => number): Uint8Array =>
  new Proxy(new Uint8Array(0), {
    get: (_, index) => read(Number(index)),
  });

/** 기록의 표로 바꿔 넣는다. 기록이 지금 소스로 만든 것이 아니면 실패한다 */
function installRecorded(recorded: PracticeTables): void {
  if (recorded.source !== endgameSourceHash())
    throw new Error(
      `승패표 소스가 바뀌어 연습 기록이 낡았다. 다시 만든다: ${REDO}`,
    );
  for (const [key, cells] of Object.entries(recorded.tables)) {
    const values = new Map(
      cells
        .split(" ")
        .map((cell) => cell.split(":").map(Number) as [number, number]),
    );
    setEndgameTable({
      ...parseTableKey(key),
      value: valueBy((index) => {
        const value = values.get(index);
        if (value === undefined)
          throw new Error(
            `연습 기록에 없는 판을 읽었다(${key} ${index}). 연습이나 판정을 바꿨으면 다시 만든다: ${REDO}`,
          );
        return value;
      }),
    });
  }
}

/** bench가 모으는 칸(표 이름 → 판 번호 → 값). 단위 시험에서는 null */
let reads: Map<string, Map<number, number>> | null = null;
let installed = false;

/** bench: 기록 대신 진짜 표를 만들어 쓰고, 읽은 칸을 모은다(시험이 돌기 전에 부른다) */
export function recordReads(
  materials: readonly { material: EndgameMaterial; rule: TableRule }[],
): void {
  for (const { material, rule } of materials) endgameTable(material, rule);
  const all = new Map<string, Map<number, number>>();
  // 바뀐 조합(기물이 잡힌 뒤)의 표까지 모두 만든 뒤에 감싼다(만드는 동안 읽은 칸은 모으지 않는다)
  for (const table of builtEndgameTables()) {
    const cells = new Map<number, number>();
    all.set(`${materialKey(table.material)} ${table.rule}`, cells);
    const real: EndgameTable["value"] = table.value;
    setEndgameTable({
      ...table,
      value: valueBy((index) => {
        const value = real[index] as number;
        cells.set(index, value);
        return value;
      }),
    });
  }
  reads = all;
  installed = true;
}

/** bench: 지금까지 읽은 칸으로 만든 기록 */
export function recordedReads(): PracticeTables {
  const tables: Record<string, string> = {};
  for (const [key, cells] of [...(reads ?? [])].sort(([a], [b]) =>
    a < b ? -1 : 1,
  ))
    if (cells.size > 0)
      tables[key] = [...cells]
        .sort(([a], [b]) => a - b)
        .map(([index, value]) => `${index}:${value}`)
        .join(" ");
  return { source: endgameSourceHash(), tables };
}

/** 시험마다 먼저 부른다: 연습이 읽을 표를 기록에서 넣는다(bench가 진짜 표를 넣었으면 그대로 둔다) */
export function usePracticeTables(): void {
  if (installed) return;
  installRecorded(RECORDED);
  installed = true;
}

/** 시험마다 끝난 뒤 부른다: 기록에 없는 조합의 표를 새로 만들었으면 실패한다(bench는 진짜 표를 만들므로 보지 않는다) */
export function rejectUnrecordedTables(): void {
  if (reads) return;
  const unrecorded = builtEndgameTables()
    .map((table) => `${materialKey(table.material)} ${table.rule}`)
    .filter((key) => !(key in RECORDED.tables));
  if (unrecorded.length > 0)
    throw new Error(
      `연습 기록에 없는 조합의 표를 만들었다(${unrecorded.join(", ")}). 연습이나 판정을 바꿨으면 다시 만든다: ${REDO}`,
    );
}
