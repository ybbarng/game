/*
 * 마이티 단원 기록의 소스 지문만 갱신한다. 두 명 판의 컴퓨터만 고친 것처럼 다섯 명 판의 수가 그대로인데 소스가 바뀌었을 때,
 * 전부 다시 재는 대신(묶음 하나에 한 시간이 넘는다) 자리마다 판을 뽑아 다시 두고 기록과 똑같은지 본다:
 * `ONLY=basics pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/tutorial/restamp.strength.ts`
 * `UPDATE=1`을 주면 뽑은 판이 모두 같을 때만 지문을 갈아 끼운다(잰 값은 그대로 둔다). 지문을 손으로 고치지 않는다.
 * 한 판이라도 다르면 컴퓨터의 수가 달라진 것이니 그 기록의 bench로 다시 잰다. `ONLY`는 basics·again·bid·lead·power·joker·notrump·nthands·reveal 가운데 하나이고 없으면 모두다.
 * `FROM=<폴더>`를 주면 그 폴더의 기록을 읽는다. 이 소스를 따로 풀어 재어 온 기록을 들일 때 쓴다. 이때도 뽑은 판이 모두 같을 때만 여기에 쓴다.
 *
 * 뽑는 자리는 결과를 보고 고르지 않게 씨앗(`SAMPLE.seed`)으로 정한다: 기록을 앞·가운데·뒤 셋으로 나눠 두 판씩.
 * - 초급 2·3 장면(basics-bench.json)과 다시 추측한 기록(review-again.json)은 몇 분이면 되어 뽑지 않고 모두 다시 잰다.
 * - 공약 표(bid-rounds·bid-cells)는 칸마다 뽑아 다시 두고, 칸을 채운 씨앗의 차례는 모두 다시 맞춰 본다.
 * - 두 갈래 비교(lead-pairs·power-pairs·joker-pairs·no-trump-pairs·no-trump-hands·reveal-pairs)는 자리마다 뽑아 다시 두고, 바로 앞 판까지의 씨앗이 여전히 맞지 않는 패인지도 본다.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { createRng, nextInt } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { basicsSourceHash } from "./basics-hash-suite";
import { BASICS_SELECT, selectBasics } from "./basics-select-suite";
import { bidCellsSourceHash } from "./bid-cells-hash-suite";
import {
  BID_CELLS,
  type BidRounds,
  dealtHand,
  HIGHER,
  play,
  summarize,
} from "./bid-cells-suite";
import { jokerPairsSourceHash } from "./joker-pairs-hash-suite";
import {
  findJokerSpots,
  JOKER_IDS,
  JOKER_PAIRS,
  measurePlaces,
} from "./joker-pairs-suite";
import { leadPairsSourceHash } from "./lead-pairs-hash-suite";
import {
  LEAD_PAIRS,
  type Pair,
  playPair,
  SITUATION_IDS,
} from "./lead-pairs-suite";
import { BID_HANDS, type BidHandId } from "./no-trump-hands";
import {
  NEARBY,
  type NearbyId,
  NO_TRUMP_HANDS,
  playHand,
  playNearby,
} from "./no-trump-hands-suite";
import {
  noTrumpHandsSourceHash,
  noTrumpPairsSourceHash,
} from "./no-trump-pairs-hash-suite";
import {
  NO_TRUMP_IDS,
  NO_TRUMP_PAIRS,
  type NoTrumpPair,
  playNoTrump,
} from "./no-trump-pairs-suite";
import { powerPairsSourceHash } from "./power-pairs-hash-suite";
import {
  findSpots,
  POWER_IDS,
  POWER_PAIRS,
  type PowerPair,
  playPower,
} from "./power-pairs-suite";
import { revealPairsSourceHash } from "./reveal-pairs-hash-suite";
import {
  playReveal,
  REVEAL_IDS,
  REVEAL_PAIRS,
  type RevealPair,
  secondTurn,
} from "./reveal-pairs-suite";
import { reviewAgainSourceHash } from "./review-again-hash-suite";
import { measureReviewAgain } from "./review-again-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
const ONLY = process.env.ONLY;
const HOURS = 3_600_000;
const GROUPS = ["a", "b"] as const;
/** 표준 규칙의 가장 낮은 공약(`measureBidCells`가 부르는 공약) */
const LOWEST_GOAL = 13;

const SAMPLE = { seed: 20261224, perThird: 2 };

/** 판 n개짜리 기록에서 다시 둘 차례(앞·가운데·뒤에서 `perThird`개씩) */
function sampleIndexes(n: number, key: string): number[] {
  const salt = [...key].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0;
  const rng = createRng((SAMPLE.seed ^ salt) >>> 0);
  const third = Math.floor(n / 3);
  const picked = new Set<number>();
  for (const part of [0, 1, 2]) {
    const from = part * third;
    const size = part === 2 ? n - from : third;
    const goal = picked.size + Math.min(SAMPLE.perThird, size);
    while (picked.size < goal) picked.add(from + nextInt(rng, size));
  }
  return [...picked].sort((a, b) => a - b);
}

const HERE = new URL("./", import.meta.url).pathname;
const FROM = process.env.FROM ?? HERE;
const textOf = (name: string) => readFileSync(`${FROM}/${name}.json`, "utf8");
const read = (name: string) => JSON.parse(textOf(name));

/** 확인이 끝난 기록의 지문만 갈아 끼운다. 지문 밖의 글자는 그대로다 */
function restamp(name: string, hash: string, checked: string) {
  const text = textOf(name);
  const old = JSON.parse(text).source as string;
  const mark = `"${old}"`;
  expect(text.split(mark)).toHaveLength(2);
  console.log(
    `${name}: ${checked} 기록과 같음, 지문 ${old} → ${hash}${UPDATE ? "" : " (UPDATE=1이면 갱신)"}`,
  );
  if (UPDATE)
    writeFileSync(`${HERE}/${name}.json`, text.replace(mark, `"${hash}"`));
}

describe("마이티 단원 기록: 뽑은 판을 다시 두면 기록과 같다", () => {
  it.runIf(!ONLY || ONLY === "basics")(
    "초급 2·3 장면",
    () => {
      const { source: _old, ...record } = read("basics-bench");
      const again = { ...BASICS_SELECT, ...selectBasics(() => {}) };
      expect(JSON.parse(JSON.stringify(again))).toEqual(record);
      restamp("basics-bench", basicsSourceHash(), "장면을 모두 다시 골라");
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "again")(
    "내 판을 다시 추측한 기록",
    () => {
      // 평가마다 센 수만 남아 있어 뽑을 수 없다. 7분이면 되어 모두 다시 잰다
      const { bands } = read("review-again");
      expect(measureReviewAgain((row) => console.log(row.band))).toEqual(bands);
      restamp("review-again", reviewAgainSourceHash(), "모두 다시 재어");
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "bid").each(GROUPS)(
    "공약 어림하기 표 묶음 %s",
    (group) => {
      const { rounds, higher }: BidRounds = read(`bid-rounds-${group}`);
      const cells = Object.entries(rounds);
      // 칸을 채운 씨앗의 차례: 패를 나눠 칸만 정하는 것이라 모두 본다
      const seeds: Record<string, number[]> = Object.fromEntries(
        cells.map(([key]) => [key, []]),
      );
      const last = Math.max(...cells.map(([, list]) => list.at(-1)?.[0] ?? 0));
      for (
        let seed: number = BID_CELLS.firstSeed[group];
        seed <= last;
        seed++
      ) {
        const cell = seeds[dealtHand(seed).key] as number[];
        if (cell.length < BID_CELLS.rounds) cell.push(seed);
      }
      expect(seeds).toEqual(
        Object.fromEntries(cells.map(([k, list]) => [k, list.map(([s]) => s)])),
      );
      let played = 0;
      for (const [key, list] of cells)
        for (const i of sampleIndexes(list.length, `${group}${key}`)) {
          const [seed, points] = list[i] as [number, number];
          const dealt = dealtHand(seed);
          expect([key, seed, play(seed, dealt, LOWEST_GOAL)]).toEqual([
            key,
            seed,
            points,
          ]);
          played++;
          if (key !== HIGHER.cell) continue;
          expect([seed, play(seed, dealt, HIGHER.goal)]).toEqual([
            seed,
            higher[i],
          ]);
          played++;
        }
      // 화면이 쓰는 분포 기록은 판마다의 기록에서 다시 셈한 것과 같아야 한다
      const {
        source: _old,
        rounds: count,
        ...table
      } = read(`bid-cells-${group}`);
      expect(count).toBe(BID_CELLS.rounds);
      expect(table).toEqual(summarize({ rounds, higher }));
      for (const name of [`bid-rounds-${group}`, `bid-cells-${group}`])
        restamp(name, bidCellsSourceHash(), `뽑은 ${played}판이`);
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "lead").each(GROUPS)(
    "주공의 첫 턴과 기루다 빼기 묶음 %s",
    (group) => {
      const { pairs }: { pairs: Record<string, Pair[]> } = read(
        `lead-pairs-${group}`,
      );
      expect(Object.keys(pairs)).toEqual(SITUATION_IDS);
      let played = 0;
      for (const id of SITUATION_IDS) {
        const list = pairs[id] as Pair[];
        for (const i of sampleIndexes(list.length, `${group}${id}`)) {
          const want = list[i] as Pair;
          const from = list[i - 1]?.[0] ?? LEAD_PAIRS.firstSeed[group] - 1;
          for (let seed = from + 1; seed < want[0]; seed++)
            expect([id, seed, playPair(id, seed)]).toEqual([id, seed, null]);
          expect([id, playPair(id, want[0])]).toEqual([id, want]);
          played += 2;
        }
      }
      restamp(
        `lead-pairs-${group}`,
        leadPairsSourceHash(),
        `뽑은 ${played}판(두 갈래)이`,
      );
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "power").each(GROUPS)(
    "마이티·조커·조커콜 쓰는 때 묶음 %s",
    (group) => {
      const { pairs }: { pairs: Record<string, PowerPair[]> } = read(
        `power-pairs-${group}`,
      );
      expect(Object.keys(pairs)).toEqual(POWER_IDS);
      let played = 0;
      // 다시 잴 자리를 한 번에 알 수 있게, 어긋나도 끝까지 견주고 모아서 보인다
      const differs: string[] = [];
      for (const id of POWER_IDS) {
        const list = pairs[id] as PowerPair[];
        for (const i of sampleIndexes(list.length, `${group}${id}`)) {
          const want = list[i] as PowerPair;
          const from = list[i - 1]?.[0] ?? POWER_PAIRS.firstSeed[group] - 1;
          for (let seed = from + 1; seed < want[0]; seed++)
            if (findSpots([id], seed)[id])
              differs.push(`${id} ${seed}: 기록에 없는 자리`);
          const spot = findSpots([id], want[0])[id];
          const now = spot && playPower(spot, want[0]);
          if (now?.join() !== want.join())
            differs.push(`${id} 기록 ${want}, 지금 ${now ?? "맞는 자리 없음"}`);
          played += 2;
        }
      }
      expect(differs).toEqual([]);
      restamp(
        `power-pairs-${group}`,
        powerPairsSourceHash(),
        `뽑은 ${played}판(두 갈래)이`,
      );
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "joker").each(GROUPS)(
    "조커콜·조커 판단 묶음 %s",
    (group) => {
      const {
        places,
        pairs,
      }: { places: unknown; pairs: Record<string, PowerPair[]> } = read(
        `joker-pairs-${group}`,
      );
      expect(Object.keys(pairs)).toEqual(JOKER_IDS);
      let played = 0;
      const differs: string[] = [];
      for (const id of JOKER_IDS) {
        const list = pairs[id] as PowerPair[];
        for (const i of sampleIndexes(list.length, `${group}${id}`)) {
          const want = list[i] as PowerPair;
          const from = list[i - 1]?.[0] ?? JOKER_PAIRS.firstSeed[group] - 1;
          for (let seed = from + 1; seed < want[0]; seed++)
            if (findJokerSpots([id], seed)[id])
              differs.push(`${id} ${seed}: 기록에 없는 자리`);
          const spot = findJokerSpots([id], want[0])[id];
          const now = spot && playPower(spot, want[0]);
          if (now?.join() !== want.join())
            differs.push(`${id} 기록 ${want}, 지금 ${now ?? "맞는 자리 없음"}`);
          played += 2;
        }
      }
      expect(differs).toEqual([]);
      // 조커가 있는 곳은 센 수만 남아 있어 뽑지 않고 모두 다시 센다
      expect(measurePlaces(group)).toEqual(places);
      restamp(
        `joker-pairs-${group}`,
        jokerPairsSourceHash(),
        `뽑은 ${played}판(두 갈래)과 조커가 있는 곳이`,
      );
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "notrump").each(GROUPS)(
    "노기루다·노프렌드·런 묶음 %s",
    (group) => {
      const { pairs }: { pairs: Record<string, NoTrumpPair[]> } = read(
        `no-trump-pairs-${group}`,
      );
      expect(Object.keys(pairs)).toEqual(NO_TRUMP_IDS);
      let played = 0;
      const differs: string[] = [];
      for (const id of NO_TRUMP_IDS) {
        const list = pairs[id] as NoTrumpPair[];
        for (const i of sampleIndexes(list.length, `${group}${id}`)) {
          const want = list[i] as NoTrumpPair;
          const from = list[i - 1]?.[0] ?? NO_TRUMP_PAIRS.firstSeed[group] - 1;
          for (let seed = from + 1; seed < want[0]; seed++)
            if (playNoTrump(id, seed))
              differs.push(`${id} ${seed}: 기록에 없는 판`);
          const now = playNoTrump(id, want[0]);
          if (now?.join() !== want.join())
            differs.push(`${id} 기록 ${want}, 지금 ${now ?? "맞지 않는 패"}`);
          played += 2;
        }
      }
      expect(differs).toEqual([]);
      // 솜씨와 선거부터 둔 판은 센 수만 남아 있어 뽑을 수 없다. 같은 고수가 같은 엔진으로 두므로 위의 판이 같으면 그대로 둔다
      restamp(
        `no-trump-pairs-${group}`,
        noTrumpPairsSourceHash(),
        `뽑은 ${played}판(두 갈래)이`,
      );
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "nthands").each(GROUPS)(
    "무엇을 부를지 묻는 패 묶음 %s",
    (group) => {
      const record: Record<
        "hands" | "nearby",
        Record<string, NoTrumpPair[]>
      > = read(`no-trump-hands-${group}`);
      const spots = [
        ...(Object.keys(BID_HANDS) as BidHandId[]).map((id) => ({
          id,
          list: record.hands[id],
          again: (seed: number) => playHand(id, seed),
        })),
        ...(Object.keys(NEARBY) as NearbyId[]).map((id) => ({
          id,
          list: record.nearby[id],
          again: (seed: number) => playNearby(id, seed),
        })),
      ];
      expect([
        ...Object.keys(record.hands),
        ...Object.keys(record.nearby),
      ]).toEqual(spots.map(({ id }) => id));
      let played = 0;
      const differs: string[] = [];
      for (const { id, list = [], again } of spots) {
        expect(list).toHaveLength(NO_TRUMP_HANDS.rounds);
        for (const i of sampleIndexes(list.length, `${group}${id}`)) {
          const want = list[i] as NoTrumpPair;
          const from = list[i - 1]?.[0] ?? NO_TRUMP_HANDS.firstSeed[group] - 1;
          for (let seed = from + 1; seed < want[0]; seed++)
            if (again(seed)) differs.push(`${id} ${seed}: 기록에 없는 판`);
          const now = again(want[0]);
          if (now?.join() !== want.join())
            differs.push(`${id} 기록 ${want}, 지금 ${now ?? "맞지 않는 패"}`);
          played += 2;
        }
      }
      expect(differs).toEqual([]);
      restamp(
        `no-trump-hands-${group}`,
        noTrumpHandsSourceHash(),
        `뽑은 ${played}판(두 갈래)이`,
      );
    },
    HOURS,
  );

  it.runIf(!ONLY || ONLY === "reveal").each(GROUPS)(
    "프렌드의 정체를 알린 갈래 묶음 %s",
    (group) => {
      const { pairs }: { pairs: Record<string, RevealPair[]> } = read(
        `reveal-pairs-${group}`,
      );
      expect(Object.keys(pairs)).toEqual([...REVEAL_IDS]);
      let played = 0;
      const differs: string[] = [];
      for (const id of REVEAL_IDS) {
        const list = pairs[id] as RevealPair[];
        for (const i of sampleIndexes(list.length, `${group}${id}`)) {
          const want = list[i] as RevealPair;
          const from = list[i - 1]?.[0] ?? REVEAL_PAIRS.firstSeed[group] - 1;
          for (let seed = from + 1; seed < want[0]; seed++)
            if (secondTurn(id, seed))
              differs.push(`${id} ${seed}: 기록에 없는 판`);
          const now = playReveal(id, want[0]);
          if (now?.join() !== want.join())
            differs.push(`${id} 기록 ${want}, 지금 ${now ?? "맞지 않는 패"}`);
          played += 2;
        }
      }
      expect(differs).toEqual([]);
      restamp(
        `reveal-pairs-${group}`,
        revealPairsSourceHash(),
        `뽑은 ${played}판(두 갈래)이`,
      );
    },
    HOURS,
  );
});
