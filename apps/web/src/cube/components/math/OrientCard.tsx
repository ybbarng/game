"use client";

import {
  applyMove,
  applyMoves,
  type CubeMove,
  centerTwists,
  cornerTwists,
  cubeTopology,
  edgeFlips,
  invertMove,
  parseMoves,
  pieceName,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { useCallback, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import type { Command } from "../../input";
import { COUNT_PLANS, groupDigits } from "../../math/counts";
import { CENTER_HALF_TURN } from "../../math/examples";
import { invariants, isFaceTurn } from "../../math/pieces";
import { type CubeSettings, hexColor } from "../../settings";
import { CubePlay } from "../CubePlay";
import { Lead, Meter, Notation, Quiz, Source } from "./ui";

const N = 3;

/** 방향과 홀짝: 직접 돌리는 동안 계기가 바뀌어도 규칙은 늘 지켜진다. 센터 방향(그림 큐브)까지 */
export function OrientCard({ settings }: { settings: CubeSettings }) {
  const [state, setState] = useState<PuzzleState>(() => solvedCube(N));
  const [token, setToken] = useState(0);
  const [moves, setMoves] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const live = useRef({ state, history: [] as CubeMove[] });

  const set = (s: PuzzleState, history: CubeMove[]) => {
    live.current = { state: s, history };
    setState(s);
    setMoves(history.length);
  };

  const onMove = useCallback((m: CubeMove) => {
    if (!isFaceTurn(N, m)) {
      setBlocked(true);
      return false;
    }
    setBlocked(false);
    const c = live.current;
    const next = applyMove(N, c.state, m);
    live.current = { state: next, history: [...c.history, m] };
    setState(next);
    setMoves(c.history.length + 1);
    return true;
  }, []);

  const onCommand = useCallback((cmd: Command): CubeMove | null => {
    const c = live.current;
    if (cmd === "undo") {
      const last = c.history.at(-1);
      if (!last) return null;
      const back = invertMove(last);
      const next = applyMove(N, c.state, back);
      live.current = { state: next, history: c.history.slice(0, -1) };
      setState(next);
      setMoves(c.history.length - 1);
      return back;
    }
    if (cmd === "reset" || cmd === "scramble") {
      live.current = { state: solvedCube(N), history: [] };
      setState(live.current.state);
      setMoves(0);
      setToken((t) => t + 1);
    }
    return null;
  }, []);

  const v = useMemo(() => invariants(N, state), [state]);
  const corners = useMemo(() => cornerTwists(N, state), [state]);
  const edges = useMemo(() => edgeFlips(N, state), [state]);
  const centers = useMemo(() => centerTwists(N, state), [state]);
  const topo = cubeTopology(N);
  const centerFace = (q: number) =>
    topo.stickers[topo.pieces[q]?.stickers[0] as number]?.face as number;
  const supercube = (COUNT_PLANS[3].total * 4n ** 6n) / 2n;

  return (
    <div className="flex flex-col gap-3">
      <Lead>
        앞 카드의 세 규칙을 직접 재 봐요. 먼저 조각마다 방향을 숫자로 매기는
        기준을 정해요. 조각마다 「기준 스티커」를 하나 골라요. 맞춘 큐브에서
        윗면이나 아랫면에 있던 스티커가 기준 스티커예요. 기본 색으로는 흰색이나
        노란색 스티커예요. 윗면·아랫면 스티커가 없는 엣지 블럭은 맞춘 큐브에서
        앞면이나 뒷면에 있던 스티커, 기본 색으로 초록이나 파랑 스티커가 기준
        스티커예요. 색은 어느 스티커를 볼지 알려 주는 표시일 뿐이고, 재는 것은
        조각이 놓인 방향이에요.
      </Lead>
      <Lead>
        코너 블럭을 큐브 바깥에서 꼭짓점 쪽으로 마주 보면 스티커 셋이 빙 둘러
        있어요. 셋 가운데 하나는 윗면이나 아랫면을 봐요. 기준 스티커가 바로 그
        쪽에 있으면 0, 거기서 시계 반대 방향으로 옆에 있으면 1, 시계 방향으로
        옆에 있으면 2예요. 이 값이 앞 카드의 「비틀림」이에요. 엣지 블럭은 기준
        스티커가 위나 아래를 보면 0, 아니면 1이에요. 위층과 아래층 사이의 가운데
        층 자리에서는 기준 스티커가 앞이나 뒤를 보면 0이에요. 이 값이
        「뒤집힘」이에요.
      </Lead>
      <Lead>
        센터 블럭은 자리를 옮기지 않고 제자리에서 돌기만 해요. 맞춘 상태에서
        90°씩 몇 번 돌아갔는지를 한쪽 방향으로만 세어 0, 1, 2, 3으로 적어요.
        반대쪽으로 90° 돈 것은 3이에요. 여섯 개를 더한 것이 「센터 회전
        합」이에요. 색만 보면 티가 안 나지만, 면마다 그림이 그려진 큐브라면
        보여요. 이런 큐브를 「그림 큐브」라고 불러요.
      </Lead>
      <Lead>
        이 카드의 큐브는 R·L·U·D·F·B처럼 바깥 면 하나를 돌리는 수만 받아요.
        가운데 층을 돌리는 M 같은 수는 센터 블럭을 다른 자리로 옮겨서 받지
        않아요. 큐브를 돌리면 숫자는 바뀌어도 규칙은 절대 안 깨져요.
      </Lead>
      <Notation />

      <div
        className="grid grid-cols-2 gap-1.5 sm:grid-cols-5"
        data-orient-meters
      >
        <Meter
          attr="twist"
          label="코너 비틀림 합"
          value={v.twistSum}
          rule="3의 배수"
          ok={v.twistSum % 3 === 0}
        />
        <Meter
          attr="flip"
          label="엣지 뒤집힘 합"
          value={v.flipSum}
          rule="짝수"
          ok={v.flipSum % 2 === 0}
        />
        <Meter
          attr="corner-parity"
          label="코너 자리 홀짝"
          value={v.cornerParity ? "홀수" : "짝수"}
          rule="엣지 홀짝과 같다"
          ok={v.cornerParity === v.edgeParity}
        />
        <Meter
          attr="edge-parity"
          label="엣지 자리 홀짝"
          value={v.edgeParity ? "홀수" : "짝수"}
          rule="코너 홀짝과 같다"
          ok={v.cornerParity === v.edgeParity}
        />
        <Meter
          attr="center"
          label="센터 회전 합, 90° 단위"
          value={v.centerTurnSum}
          rule="홀짝이 코너 홀짝과 같다"
          ok={v.centerTurnSum % 2 === v.cornerParity}
        />
      </div>
      <p
        className="text-center text-white/60 text-xs"
        data-orient-moves={moves}
      >
        면 돌리기 {moves}수
        {blocked && (
          <span className="ml-2 text-amber-300">
            이 카드는 바깥 면 하나를 돌리는 수만 받아요.
          </span>
        )}
      </p>

      <CubePlay
        n={N}
        state={state}
        mask={null}
        syncToken={token}
        settings={settings}
        onMove={onMove}
        onCommand={onCommand}
      />

      <div className="flex flex-col gap-2 rounded-xl bg-black/25 p-3 text-xs">
        <p className="text-white/70">
          조각마다의 방향 값이에요. 코너 블럭은 비틀림, 엣지 블럭은
          뒤집힘이에요.
        </p>
        <div className="flex flex-wrap gap-1">
          {corners.map((c) => (
            <span
              key={c.piece}
              className={cn(
                "rounded px-1.5 py-0.5 font-mono",
                c.twist ? "bg-amber-400/80 text-black" : "bg-white/10",
              )}
            >
              {pieceName(N, c.piece)} {c.twist}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {edges.map((e) => (
            <span
              key={e.piece}
              className={cn(
                "rounded px-1.5 py-0.5 font-mono",
                e.flip ? "bg-sky-400/80 text-black" : "bg-white/10",
              )}
            >
              {pieceName(N, e.piece)} {e.flip}
            </span>
          ))}
        </div>
        <p className="mt-1 text-white/70">
          센터 블럭 방향이에요. 그림 큐브라면 눈에 보여요.
        </p>
        <div className="flex flex-wrap gap-2" data-orient-centers>
          {centers.map((c) => (
            <CenterArrow
              key={c.piece}
              color={settings.colors[centerFace(c.piece)] ?? 0x888888}
              turns={c.twist}
            />
          ))}
        </div>
      </div>

      <Lead>
        면 하나를 90° 돌리면 그 면의 센터 블럭이 90° 돌고, 코너 블럭 4개와 엣지
        블럭 4개가 한 자리씩 옮겨 한 바퀴 돌아요. 4개가 한 바퀴 도는 것은
        맞바꾸기 3번과 같아요. 3은 홀수라 코너 블럭의 홀짝과 엣지 블럭의 홀짝이
        함께 바뀌어요. 센터 회전 합도 90° 하나만큼 늘거나 줄어서, 이 수가
        짝수인지 홀수인지도 함께 바뀌어요. 그래서 셋은 늘 함께 짝수이거나 함께
        홀수예요.
      </Lead>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-orient-center-alg
          onClick={() => {
            const s = applyMoves(
              N,
              live.current.state,
              parseMoves(N, CENTER_HALF_TURN),
            );
            const h = [
              ...live.current.history,
              ...parseMoves(N, CENTER_HALF_TURN),
            ];
            set(s, h);
            setToken((t) => t + 1);
          }}
          className="rounded-lg bg-white/10 px-3 py-1.5 text-sm"
        >
          윗면 센터 블럭만 180° 돌리는 공식 넣기
        </button>
        <code className="text-white/60 text-xs">{CENTER_HALF_TURN}</code>
      </div>
      <Quiz
        id="supercube"
        question="그림 큐브를 다 맞췄는데 센터 블럭 그림만 어긋났어요. 돌려서 절대 생기지 않는 모양은?"
        choices={[
          "센터 블럭 하나만 90° 돌아간 것",
          "센터 블럭 하나만 180° 돌아간 것",
          "센터 블럭 둘이 90°씩 돌아간 것",
        ]}
        answer={0}
        why="다 맞췄으면 코너 블럭의 홀짝이 짝수니, 센터 회전 합도 짝수여야 해요. 90° 하나는 합이 1이라 안 되고, 180° 하나나 90° 둘은 합이 2라 돼요."
      />
      <Lead>
        그림 큐브는 센터 블럭의 방향까지 맞춰야 해서 「슈퍼큐브」라고도 불러요.
        센터 블럭 6개가 저마다 4방향이라 3×3 모양 수에 4를 6번 곱하고, 위 홀짝
        규칙 때문에 그 절반만 나와요. 모두{" "}
        <b className="font-mono">{groupDigits(supercube)}</b>가지예요.
      </Lead>
      <Source>위 숫자들은 한 수 돌릴 때마다 이 페이지가 직접 계산해요.</Source>
    </div>
  );
}

function CenterArrow({ color, turns }: { color: number; turns: number }) {
  return (
    <span
      className="flex h-8 w-8 items-center justify-center rounded border border-black/40"
      style={{ background: hexColor(color) }}
      data-center-turns={turns}
    >
      <span
        className="font-bold text-black text-lg leading-none"
        style={{ transform: `rotate(${turns * 90}deg)` }}
      >
        ↑
      </span>
    </span>
  );
}
