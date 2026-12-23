// @vitest-environment jsdom

import type { PlayerView } from "@game/mighty-engine";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RemoteMatch } from "@/net/guest-room";
import { replayArchive } from "@/review/replay";
import { showStep } from "@/review/replay-step";
import { replayTableFor } from "@/review/replay-tables";

import { firstRound, type PlayedRound, playRounds } from "./bot-rounds-fixture";
import type { MightyLocalMatch } from "./mighty-local-match";
import { roundStartMoney } from "./round-start-money";
import { useGame } from "./store";

const isBankrupt = ({ view }: PlayedRound) => view.money.some((m) => m <= 0);

/** 파산으로 끝난 여섯 명 게임의 마지막 판. 여당이 이긴 판과 야당이 이긴 판 */
const RULING_WON = 3;
const OPPOSITION_WON = 2;
function bankruptRound(seed: number) {
  const { match, rounds } = playRounds(6, seed);
  const last = rounds.at(-1) as PlayedRound;
  expect(isBankrupt(last)).toBe(true);
  return { match, ...last };
}

afterEach(() => {
  useGame.getState().leave();
  vi.useRealTimers();
});

describe("끝난 판의 화면에서 거꾸로 센 시작 돈", () => {
  it.each([2, 3, 4, 5, 6, 7])(
    "표준 %i마: 열 판 모두 그 판을 시작할 때의 돈과 같다",
    (players) => {
      const played: PlayedRound[] = [];
      // 열 판을 채우기 전에 파산하면 다음 씨앗의 게임으로 이어서 채운다
      for (let seed = 7; played.length < 10; seed++)
        played.push(
          ...playRounds(
            players,
            seed,
            (rounds) => played.length + rounds.length === 10,
          ).rounds.filter((r) => !isBankrupt(r)),
        );
      for (const [i, { view, start }] of played.entries())
        expect(roundStartMoney(view), `${i + 1}번째 판`).toEqual(start);
    },
  );

  it("여당이 이긴 판에서 누가 파산하면 파산한 사람과 덜 받은 주공만 모른다", () => {
    const { view, start } = bankruptRound(RULING_WON);
    expect([view.declarer, view.money.indexOf(0)]).toEqual([2, 3]);
    expect(start).toEqual([144, 146, 12, 12, 130, 156]);
    expect(roundStartMoney(view)).toEqual([
      144,
      146,
      undefined,
      undefined,
      130,
      156,
    ]);
  });

  it("야당이 이긴 판에서 주공이 파산하면 주공과 덜 받은 야당만 모른다(프렌드와 죽은 사람은 안다)", () => {
    const { view, start } = bankruptRound(OPPOSITION_WON);
    expect([view.declarer, view.friend, view.dead]).toEqual([5, 2, [0]]);
    expect(start).toEqual([91, 73, 83, 191, 158, 4]);
    expect(roundStartMoney(view)).toEqual([
      91,
      undefined,
      83,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

/** 온라인 참가자 화면: 방장이 준 첫 화면으로 들어가 화면에 붙인다 */
function joinOnline(first: PlayerView) {
  const remote = new RemoteMatch(
    first.seat,
    { view: first, events: [] },
    () => true,
  );
  useGame.getState().attachOnline(remote, ["나", "가", "나나", "다", "라"]);
  return remote;
}

/** 다시 보기에서 마지막 판 끝으로 바로 간다 */
function jumpToEnd(match: MightyLocalMatch) {
  const table = replayTableFor("mighty");
  if (!table) throw new Error("마이티 다시 보기 표가 없다");
  const { rules, seed, log } = match.save();
  const replayed = replayArchive(table.kit, {
    id: `solo:${seed}`,
    game: "mighty",
    mode: "solo",
    startedAt: 0,
    updatedAt: 0,
    rules,
    seed,
    log,
    seat: 0,
    seatNames: null,
    rounds: 1,
    over: false,
  });
  showStep(table, replayed, 0, null, replayed.states.length - 1);
}

describe("판이 끝난 화면을 바로 열었을 때 판 시작의 돈", () => {
  it("이어하기", () => {
    const { match, start } = firstRound();
    useGame.getState().resume(match.save());
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });

  it("온라인 대국에 다시 들어오기", () => {
    const { view, start } = firstRound();
    joinOnline(view);
    expect(useGame.getState().view?.phase).toBe("roundEnd");
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });

  it("온라인에서 끊긴 사이 다음 판이 시작되거나 끝나고 지금 화면만 다시 받기", () => {
    const { rounds } = playRounds(5, 41, (r) => r.length === 3);
    const [first, second, third] = rounds as [
      PlayedRound,
      PlayedRound,
      PlayedRound,
    ];
    vi.useFakeTimers();
    const remote = joinOnline(first.view);
    // 둘째 판이 끝난 화면: 그 판의 시작 돈을 거꾸로 센다
    remote.receive({ view: second.view, events: [] });
    vi.runAllTimers();
    expect(useGame.getState().view?.roundNumber).toBe(2);
    expect(useGame.getState().roundStartMoney).toEqual(second.start);
    // 셋째 판을 치는 중인 화면: 지금 돈이 시작 돈이다
    remote.receive({
      view: {
        ...third.view,
        phase: "play",
        result: null,
        history: null,
        money: third.start,
      },
      events: [],
    });
    vi.runAllTimers();
    expect(useGame.getState().view?.roundNumber).toBe(3);
    expect(useGame.getState().roundStartMoney).toEqual(third.start);
  });

  it("다시 보기에서 판 끝으로 바로 가기", () => {
    const { match, start } = firstRound();
    jumpToEnd(match);
    expect(useGame.getState().view?.phase).toBe("roundEnd");
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });

  it("파산한 판도 다시 보기는 기록에 시작 돈이 있어 모든 자리를 안다", () => {
    const { match, start } = bankruptRound(RULING_WON);
    jumpToEnd(match);
    expect(useGame.getState().view?.phase).toBe("gameOver");
    expect(useGame.getState().roundStartMoney).toEqual(start);
  });
});
