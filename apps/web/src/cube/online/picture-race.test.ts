import { levelText } from "@game/cube-ai";
import {
  applyMoves,
  type CubeMove,
  invertMoves,
  isSolved,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { Scramble } from "@game/cube-scramble";
import { ManualClock } from "@game/fair-play";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { DelayNet, OffsetClock, runUntil } from "@/net/race/race-fixture";
import type { Transport } from "@/net/transport";
import { CENTER_SPLIT, groupSplits } from "../progress/splits";
import { checkBotRun, planHere, sameAsBotSolve } from "./bot-racer";
import {
  createCubeRaceGame,
  PICTURE_TAG,
  type Scrambler,
  scrambleSeed,
  stageLabel,
} from "./race-game";
import { splitCell, splitColumns, splitsFromLog } from "./race-stages";
import {
  CubeRoom,
  type PictureScrambler,
  type RoomSettings,
  raceOptionsFor,
} from "./room";
import type { SeatStore } from "./seat";

/**
 * 그림 큐브 대결(docs/47 16-67): 대결 틀 그림 판(판정·지문·진행), 방 설정의 종류(바꿈·검사·되찾기), 컴퓨터 계획 다시 계산.
 * 그림 섞기는 짧은 가짜다: 윗면 센터만 반 바퀴 돌리는 공식(Jaap, docs/55 6-2) 뒤에 조각 섞기 몇 수
 */

/** 윗면 센터만 반 바퀴(조각은 제자리) */
const U_CENTER_HALF = "R L U2 R' L' U R L U2 R' L' U";
const PIECES = ["R U F", "F R' U", "U2 R F'"];

const fake: Scrambler = (event, seed) => ({
  event,
  text: PIECES[seed % PIECES.length] as string,
  official: false,
});
const fakePicture: PictureScrambler = (seed) => ({
  event: "333",
  text: `${U_CENTER_HALF} ${PIECES[seed % PIECES.length]}`,
  official: false,
});
/** 대결 틀 꼴로 감싼 그림 섞기(대결 틀 단위 시험) */
const pictureScrambler: Scrambler = (_event, seed) =>
  fakePicture(seed) as Scramble;

const start = (alg: string) => applyMoves(3, solvedCube(3), parseMoves(3, alg));

describe("대결 틀 그림 판", () => {
  const game = createCubeRaceGame(
    3,
    pictureScrambler,
    undefined,
    {},
    false,
    undefined,
    true,
  );

  it("조각만 맞고 센터가 돌아 있으면 끝이 아니고, 센터까지 맞아야 끝이다", () => {
    const centersOnly = start(U_CENTER_HALF);
    expect(isSolved(3, centersOnly)).toBe(true);
    expect(game.isSolved(centersOnly)).toBe(false);
    expect(game.isSolved(solvedCube(3))).toBe(true);
    // 통째로 돌려 쥔 맞춘 큐브도 끝
    expect(game.isSolved(start("x y"))).toBe(true);
  });

  it("단계 이름은 조각이 다 맞으면 「센터 방향」, 센터까지 맞으면 「끝」, 진행은 센터가 돌아 있으면 끝까지 차지 않는다", () => {
    const centersOnly = start(U_CENTER_HALF);
    expect(stageLabel(3, centersOnly, undefined, true)).toBe("센터 방향");
    expect(stageLabel(3, solvedCube(3), undefined, true)).toBe("끝");
    // 일반 판은 센터를 보지 않는다
    expect(stageLabel(3, centersOnly)).toBe("끝");
    expect(game.progress(centersOnly)).toBeLessThan(1);
    expect(game.progress(centersOnly)).toBeGreaterThan(0.9);
    expect(game.progress(solvedCube(3))).toBe(1);
  });

  it("시작 상태 지문 끝에 「|picture」가 붙어, 같은 섞기 글이라도 일반 판과 지문이 다르다", () => {
    const same: Scrambler = (event) => ({
      event,
      text: "R U F",
      official: false,
    });
    const normal = createCubeRaceGame(3, same);
    const picture = createCubeRaceGame(
      3,
      same,
      undefined,
      {},
      false,
      undefined,
      true,
    );
    normal.prepare?.("s", undefined);
    picture.prepare?.("s", undefined);
    const a = normal.startFingerprint?.("s", undefined) as string;
    const b = picture.startFingerprint?.("s", undefined) as string;
    expect(b).toBe(`${a}${PICTURE_TAG}`);
    expect(a.endsWith(PICTURE_TAG)).toBe(false);
  });

  it("그림 판은 3×3 일반 대결만 만든다(다른 크기·파티 모드·목표 다르게면 RangeError)", () => {
    const make = (
      n: number,
      goals: Record<string, "cross"> = {},
      party = false,
    ) => createCubeRaceGame(n, fake, undefined, goals, party, undefined, true);
    expect(() => make(2)).toThrow(RangeError);
    expect(() => make(3, { a: "cross" })).toThrow(RangeError);
    expect(() => make(3, {}, true)).toThrow(RangeError);
    expect(() => make(3)).not.toThrow();
  });
});

const BASE: RoomSettings = {
  n: 3,
  format: "single",
  target: 3,
  inspection: false,
  timeLimitSec: 300,
};

describe("판정 설정 지문", () => {
  it("그림 판만 지문에 종류가 들어가고 일반 판은 예전 지문 그대로, 「수가 지나치게 적음」은 그림에서도 30수", () => {
    expect(raceOptionsFor(BASE)).not.toHaveProperty("gameOptions");
    const o = raceOptionsFor({ ...BASE, kind: "picture" });
    expect(o.gameOptions).toEqual({ kind: "picture" });
    expect(o.suspicion?.minMoves).toBe(30);
    // 3×3이 아니면 그림 판이 아니다
    expect(
      raceOptionsFor({ ...BASE, n: 2, kind: "picture" }),
    ).not.toHaveProperty("gameOptions");
  });
});

// ---- 방 ----

function memoryStore(): SeatStore {
  const data = new Map<string, string>();
  return {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      data.set(k, v);
    },
    remove: (k) => {
      data.delete(k);
    },
  };
}

/** 바꿀 설정(값이 undefined인 칸은 지운다) */
type SettingsPatch = {
  [K in keyof RoomSettings]?: RoomSettings[K] | undefined;
};

/** 받은 방 상태의 설정을 바꿔 넘기는 연결(방장이 한 손님에게만 다른 설정을 보냄) */
function tampered(base: Transport, patch: SettingsPatch): Transport {
  return {
    selfId: base.selfId,
    send: (m, to) => base.send(m, to),
    onMessage: (h) =>
      base.onMessage((m, from) => {
        const msg = m as { type?: string; state?: { settings: RoomSettings } };
        if (msg.type === "cube-room" && msg.state) {
          const settings = { ...msg.state.settings, ...patch };
          for (const [k, v] of Object.entries(patch))
            if (v === undefined) delete settings[k as keyof RoomSettings];
          h({ ...msg, state: { ...msg.state, settings } }, from);
        } else h(m, from);
      }),
    onPeerJoin: (h) => base.onPeerJoin(h),
    onPeerLeave: (h) => base.onPeerLeave(h),
    leave: () => base.leave(),
  };
}

const PICTURE_SETTINGS: Partial<RoomSettings> = {
  n: 3,
  inspection: false,
  timeLimitSec: 300,
  kind: "picture",
};

function setup(guestPatch?: SettingsPatch) {
  const clock = new ManualClock();
  const net = new DelayNet(clock);
  const wall = () => clock.now() + 1_700_000_000_000;
  const hostStore = memoryStore();
  const guestStore = memoryStore();
  const common = {
    clock,
    wall,
    scrambler: fake,
    pictureScrambler: fakePicture,
  };
  const host = new CubeRoom({
    ...common,
    transport: net.join("h"),
    isHost: true,
    name: "방장",
    settings: PICTURE_SETTINGS,
    seat: hostStore,
  });
  const joined = net.join("g");
  const guest = new CubeRoom({
    ...common,
    transport: guestPatch ? tampered(joined, guestPatch) : joined,
    isHost: false,
    hostId: "h",
    name: "손님",
    seat: guestStore,
  });
  clock.advance(200);
  /** 탭을 새로 고친다: 끊긴 뒤 `awayMs` 지나 새 연결 `next`로 같은 탭 저장소를 들고 다시 연다 */
  const reload = (room: CubeRoom, next: string, awayMs: number) => {
    const isHost = room.isHost;
    room.dispose();
    net.disconnect(room.device);
    clock.advance(awayMs);
    return new CubeRoom({
      ...common,
      transport: net.join(next),
      clock: new OffsetClock(clock, -clock.now() + 3),
      isHost,
      ...(isHost ? {} : { hostId: "h" }),
      name: isHost ? "방장" : "손님",
      seat: isHost ? hostStore : guestStore,
    });
  };
  return { clock, host, guest, reload };
}

/** 이 판 섞기의 조각 섞기만 되돌리는 수(센터는 돌아 있는 채로 남는다) */
function piecesOnly(room: CubeRoom): CubeMove[] {
  const seed = room.session()?.snapshot().seed as string;
  const text = PIECES[scrambleSeed(seed) % PIECES.length] as string;
  return invertMoves(parseMoves(3, text)) as CubeMove[];
}

/** 이 판 섞기 전체를 되돌리는 수(센터까지 맞는다) */
function wholeSolution(room: CubeRoom): CubeMove[] {
  const seed = room.session()?.snapshot().seed as string;
  const text = fakePicture(scrambleSeed(seed)) as Scramble;
  return invertMoves(parseMoves(3, text.text)) as CubeMove[];
}

const raceOn = (room: CubeRoom) => room.session()?.snapshot().phase === "race";

describe("방 설정 종류", () => {
  it("그림은 3×3에서만: 크기를 바꾸면 일반으로 돌아가고, 다른 크기에서 그림을 고르면 받지 않는다", () => {
    const { host } = setup();
    expect(host.kind()).toBe("picture");
    host.setSettings({ n: 2 });
    expect(host.state?.settings).not.toHaveProperty("kind");
    expect(host.kind()).toBe("normal");
    host.setKind("picture");
    expect(host.kind()).toBe("normal");
    host.setSettings({ n: 3 });
    host.setKind("picture");
    expect(host.state?.settings.kind).toBe("picture");
    host.setKind("normal");
    expect(host.state?.settings).not.toHaveProperty("kind");
  });

  it("그림을 고르면 파티 모드·모양 만들기·공식 연습·핸디캡 목표·평균 대비가 꺼지고, 그 규칙을 켜면 그림이 꺼진다", () => {
    const { host } = setup();
    host.setParty("hp");
    expect(host.state?.settings.party).toBe("hp");
    expect(host.kind()).toBe("normal");
    host.setKind("picture");
    expect(host.state?.settings.party).toBeUndefined();
    expect(host.kind()).toBe("picture");

    host.setShape({ start: "solved", pick: "easy" });
    expect(host.kind()).toBe("normal");
    host.setKind("picture");
    expect(host.state?.settings.shape).toBeUndefined();

    host.setPractice({ stage: "beginner-second" });
    expect(host.kind()).toBe("normal");
    host.setKind("picture");
    expect(host.state?.settings.practice).toBeUndefined();
    // 공식 연습의 긴 제한 시간은 3×3 기본으로 돌린다
    expect(host.state?.settings.timeLimitSec).toBe(300);

    host.setHandicap({ goal: { h: "cross" }, score: "avg", delay: { h: 3 } });
    expect(host.state?.settings.handicap).toEqual({ delay: { h: 3 } });
  });

  it("손님도 방장이 고른 종류를 받고, 겹칠 수 없는 설정(그림 + 파티 모드)이 든 방 상태는 버린다", () => {
    const ok = setup();
    expect(ok.guest.state?.settings.kind).toBe("picture");
    expect(ok.guest.kind()).toBe("picture");
    const bad = setup({ party: "hp" });
    expect(bad.guest.state).toBeNull();
    const badSize = setup({ n: 2 });
    expect(badSize.guest.state).toBeNull();
  });
});

describe("그림 판(두 기기)", () => {
  it("조각만 맞춘 사람은 끝나지 않고, 센터까지 맞춘 사람이 이긴다. 두 기기가 같은 결과·같은 판 기록 종류를 낸다", () => {
    const { clock, host, guest } = setup();
    host.startRound();
    runUntil(clock, () => raceOn(host) && raceOn(guest));
    for (const m of piecesOnly(host)) expect(host.play(m).ok).toBe(true);
    clock.advance(1_000);
    expect(host.session()?.snapshot().result).toBeUndefined();
    for (const m of wholeSolution(guest)) expect(guest.play(m).ok).toBe(true);
    // 방장도 센터까지 맞춘다(조각만 되돌린 뒤 센터 공식)
    for (const m of parseMoves(3, U_CENTER_HALF))
      expect(host.play(m as CubeMove).ok).toBe(true);
    runUntil(
      clock,
      () => host.rounds.length === 1 && guest.rounds.length === 1,
    );
    const h = host.rounds[0];
    expect(h?.kind).toBe("picture");
    expect(guest.rounds[0]?.kind).toBe("picture");
    expect(h?.result.ranking).toEqual(["g", "h"]);
    expect(h?.result.players.h?.status).toBe("done");
    expect(guest.rounds[0]?.result).toEqual(h?.result);
    // 섞기는 그림 섞기 그대로(센터 공식 + 조각 섞기)
    expect(h?.scramble.startsWith(U_CENTER_HALF)).toBe(true);
  });

  it("방장이 한 손님에게만 종류를 일반으로 알리면 지문이 달라 판이 열리지 않는다", () => {
    const { clock, host, guest } = setup({ kind: undefined });
    expect(guest.state?.settings).not.toHaveProperty("kind");
    host.startRound();
    runUntil(
      clock,
      () => host.rounds.length === 1 && guest.rounds.length === 1,
      60_000,
      50,
    );
    const r = host.rounds[0]?.result;
    expect(r?.ranking.every((id) => r.players[id]?.status !== "done")).toBe(
      true,
    );
  });
});

describe("되찾기에서도 종류가 이어진다", () => {
  it("대기실에서 방장이 새로 고치면 새 연결도 그림 방이고, 손님도 그림 방 그대로 다음 판을 연다", () => {
    const { clock, host, guest, reload } = setup();
    const back = reload(host, "h2", 1_000);
    runUntil(clock, () => guest.state?.host === "h2");
    expect(back.kind()).toBe("picture");
    expect(guest.kind()).toBe("picture");
    expect(back.startRound()).toBe(true);
    runUntil(clock, () => raceOn(back) && raceOn(guest));
    expect(back.game()?.picture).toBe(true);
    expect(guest.game()?.picture).toBe(true);
  });

  it("판 도중 손님이 새로 고쳐도 그림 판을 이어 가, 센터까지 맞춰야 끝난다", () => {
    const { clock, host, guest, reload } = setup();
    host.startRound();
    runUntil(clock, () => raceOn(host) && raceOn(guest));
    const back = reload(guest, "g2", 2_000);
    runUntil(clock, () => raceOn(back));
    expect(back.kind()).toBe("picture");
    expect(back.game()?.picture).toBe(true);
    for (const m of piecesOnly(back)) expect(back.play(m).ok).toBe(true);
    clock.advance(500);
    expect(back.session()?.snapshot().result).toBeUndefined();
    for (const m of parseMoves(3, U_CENTER_HALF))
      expect(back.play(m as CubeMove).ok).toBe(true);
    for (const m of wholeSolution(host)) expect(host.play(m).ok).toBe(true);
    runUntil(clock, () => host.rounds.length === 1 && back.rounds.length === 1);
    expect(back.rounds[0]?.result).toEqual(host.rounds[0]?.result);
    expect(host.rounds[0]?.result.players.g?.status).toBe("done");
  });
});

describe("그림 판 컴퓨터", () => {
  it("컴퓨터가 센터까지 맞추고, 다른 기기가 그림 계획으로 다시 계산해 확인한다(일반 계획으로 다시 계산하면 다르다)", async () => {
    const clock = new ManualClock();
    const room = new CubeRoom({
      clock,
      isHost: true,
      name: "나",
      scrambler: fake,
      pictureScrambler: fakePicture,
      botPlan: planHere,
      // 나는 두지 않으니 판은 제한 시간에 끝난다(컴퓨터 고수는 짧은 섞기를 몇 초에 맞춘다)
      settings: { ...PICTURE_SETTINGS, timeLimitSec: 60 },
    });
    room.addBot(levelText("pro"));
    room.startRound();
    runUntil(clock, () => room.rounds.length === 1, 120_000, 100);
    const r = room.rounds[0];
    expect(r?.result.players.bot1?.status).toBe("done");
    const startState = r?.start as PuzzleState;
    const log = r?.logs.bot1 ?? [];
    const end = applyMoves(
      3,
      startState,
      parseMoves(3, log.map((x) => x.m).join(" ")),
    );
    expect(isSolved(3, end, { orientCenters: true })).toBe(true);
    const check = (picture: boolean) =>
      checkBotRun(
        levelText("pro"),
        3,
        startState,
        r?.seed as string,
        "bot1",
        log,
        undefined,
        false,
        undefined,
        picture,
      );
    expect(await check(true)).toBe(true);
    expect(await check(false)).toBe(false);
  });

  it("사람 풀이가 2단계 해법 + 센터 공식과 같으면 그림 판에서 「컴퓨터 풀이와 같음」으로 잡는다(일반 판으로 견주면 못 잡는다)", async () => {
    const s = start(`${U_CENTER_HALF} R U F`);
    const auto = (await planHere("expert", 3, s, 0, undefined, true)).moves
      .filter((m) => !m.slip)
      .map((m) => ({ m: m.move }));
    const end = applyMoves(3, s, parseMoves(3, auto.map((x) => x.m).join(" ")));
    expect(isSolved(3, end, { orientCenters: true })).toBe(true);
    expect(await sameAsBotSolve(3, s, auto, planHere, true)).toBe("2단계 해법");
    expect(await sameAsBotSolve(3, s, auto, planHere, false)).toBeNull();
  });
});

describe("구간 기록 「센터 방향」", () => {
  // 섞기: 윗면 센터 반 바퀴 + R. 풀이: R'(조각이 다 맞음, 1초) → 센터 공식(마지막 수 3초)
  const startState = start(`${U_CENTER_HALF} R`);
  const centerMoves = parseMoves(3, U_CENTER_HALF).length;
  const log = [
    { m: "R'", t: 1_000 },
    ...U_CENTER_HALF.split(" ").map((m, i) => ({
      m,
      t: i === centerMoves - 1 ? 3_000 : 1_000 + i + 1,
    })),
  ];

  it("그림 판은 조각이 다 맞은 윗층 뒤에 센터 방향까지 맞은 순간을 「센터 방향」 구간으로 더하고, 일반 판은 더하지 않는다", () => {
    const picture = splitsFromLog(3, startState, log, true);
    expect(picture.find((s) => s.id === "ll")?.ms).toBe(1_000);
    expect(picture.find((s) => s.id === CENTER_SPLIT)?.ms).toBe(3_000);
    expect(
      splitsFromLog(3, startState, log).some((s) => s.id === CENTER_SPLIT),
    ).toBe(false);
    const groups = groupSplits(picture);
    expect(groups.at(-1)?.label).toBe("센터 방향");
    expect(groups.at(-1)?.lap).toBe(2_000);
  });

  it("결과 구간 표: 그림 판은 윗층과 마지막 「센터 방향」 칸에 시각이 있고, 일반 판은 다 맞춘 윗층 칸을 두지 않는다", () => {
    const picture = splitsFromLog(3, startState, log, true);
    const cols = splitColumns([groupSplits(picture)], true);
    expect(cols.slice(-2)).toEqual(["ll", CENTER_SPLIT]);
    expect(splitCell(picture, "ll", true)).toBe(1_000);
    expect(splitCell(picture, CENTER_SPLIT, true)).toBe(3_000);
    const normal = splitsFromLog(3, startState, log.slice(0, 1));
    expect(splitColumns([groupSplits(normal)])).not.toContain("ll");
  });
});
