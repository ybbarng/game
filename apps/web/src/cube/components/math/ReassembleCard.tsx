"use client";

import {
  applyMoves,
  cubeTopology,
  parseMoves,
  pieceName,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { useMemo, useState } from "react";

import { AnswerBox } from "@/components/AnswerBox";
import { cn } from "@/lib/cn";
import { obj } from "@/lib/josa";
import type { StickerMarks } from "../../bridge";
import { COUNT_PLANS, groupDigits, reassemblyCount } from "../../math/counts";
import { invariants, rotatePieceInPlace, swapPieces } from "../../math/pieces";
import type { CubeSettings } from "../../settings";
import { CubePosterPair } from "../CubePosterPair";
import { StateCube } from "./StateCube";
import { Big, Lead, Meter, Notation, Source } from "./ui";

const N = 3;
const FACES = ["R", "L", "U", "D", "F", "B"];
const SUFFIX = ["", "'", "2"];

function randomTurns(count: number): string {
  const out: string[] = [];
  let last = "";
  while (out.length < count) {
    const f = FACES[Math.floor(Math.random() * 6)] as string;
    if (f === last) continue;
    last = f;
    out.push(f + SUFFIX[Math.floor(Math.random() * 3)]);
  }
  return out.join(" ");
}

const pieceByName = (name: string) =>
  cubeTopology(N).pieces.findIndex((_, q) => pieceName(N, q) === name);

/** 뽑아서 다시 끼우기(중심 카드): 조각을 골라 뒤집거나 비틀거나 바꿔 끼우고, 돌려서 풀 수 있는지 맞힌다 */
export function ReassembleCard({ settings }: { settings: CubeSettings }) {
  const topo = cubeTopology(N);
  const [state, setState] = useState<PuzzleState>(() => solvedCube(N));
  const [token, setToken] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const [guess, setGuess] = useState<boolean | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const v = useMemo(() => invariants(N, state), [state]);
  const all = reassemblyCount(COUNT_PLANS[3].steps);
  const total = COUNT_PLANS[3].total;

  const update = (next: PuzzleState, what: string) => {
    setState(next);
    setToken((t) => t + 1);
    setGuess(null);
    setLog((l) => [...l, what].slice(-6));
  };
  const reset = () => {
    setPicked(null);
    setSwapFrom(null);
    setLog([]);
    setState(solvedCube(N));
    setToken((t) => t + 1);
    setGuess(null);
  };

  const kind = picked === null ? null : topo.pieces[picked]?.kind;
  const pick = (q: number) => {
    const k = topo.pieces[q]?.kind;
    if (k !== "corner" && k !== "edge") return;
    if (swapFrom !== null) {
      if (topo.pieces[swapFrom]?.kind === k && swapFrom !== q) {
        update(
          swapPieces(N, state, swapFrom, q),
          `${pieceName(N, swapFrom)} ↔ ${pieceName(N, q)} 맞바꾸기`,
        );
      }
      setSwapFrom(null);
      setPicked(q);
      return;
    }
    setPicked(q);
  };
  // 고른 조각의 칸(자리) → 그 칸에 든 스티커 정체마다 「고름」 표시(큐브 그림은 정체로 칠한다)
  const marks = useMemo((): StickerMarks | null => {
    const slots = [picked, swapFrom].flatMap((q) =>
      q === null ? [] : [...(topo.pieces[q]?.stickers ?? [])],
    );
    if (slots.length === 0) return null;
    const out: ("pick" | null)[] = Array.from(state.perm, () => null);
    for (const slot of slots) out[state.perm[slot] as number] = "pick";
    return out;
  }, [picked, swapFrom, topo, state]);

  const flipRule = v.flipSum % 2 === 0;
  const twistRule = v.twistSum % 3 === 0;
  const parityRule = v.cornerParity === v.edgeParity;
  const solvable = v.solvable;

  return (
    <div className="flex flex-col gap-3">
      <Lead>
        돌려서 섞은 큐브는 언제나 다시 맞출 수 있어요. 그런데 큐브를 뜯어서
        조각을 아무렇게나 다시 끼우면 못 맞추는 큐브가 될 수 있어요. 얼마나
        자주일까요?
      </Lead>
      <div className="grid grid-cols-1 gap-1 rounded-xl bg-black/30 p-3 text-center sm:grid-cols-2">
        <div>
          <p className="text-white/60 text-xs">뽑아서 끼우는 방법</p>
          <p className="font-mono text-sm">8! × 3⁸ × 12! × 2¹²</p>
          <p className="break-all font-mono text-xs text-white/70">
            {groupDigits(all)}
          </p>
        </div>
        <div>
          <p className="text-white/60 text-xs">돌려서 만들 수 있는 모양</p>
          <p className="font-mono text-sm">8! × 3⁷ × 12! × 2¹¹ ÷ 2</p>
          <p className="break-all font-mono text-xs text-white/70">
            {groupDigits(total)}
          </p>
        </div>
        <Big className="sm:col-span-2">
          <span data-reassemble-ratio>{String(all / total)} = 2 × 3 × 2</span>
        </Big>
        <p className="text-sm text-white/80 sm:col-span-2">
          아무렇게나 끼우면 12개 중 1개만 맞출 수 있어요.
        </p>
      </div>

      <Lead>
        왜 12일까요? 큐브를 돌리기만 해서는 절대 깨지지 않는 규칙이 셋
        있어서예요. 앞 카드에서 나눈 ÷ 3, ÷ 2, ÷ 2가 바로 이 셋이에요.
      </Lead>
      <ul className="flex list-disc flex-col gap-1 break-keep pl-5 text-sm text-white/85">
        <li>
          엣지 방향: 엣지 블럭마다 바른 방향으로 끼워져 있으면 0, 뒤집혀 있으면
          1이라고 해요. 이 값을 모두 더한 「뒤집힘 합」이 늘 짝수예요.
        </li>
        <li>
          코너 방향: 코너 블럭마다 바른 방향에서 몇 번 비틀렸는지를 0, 1, 2로
          세요. 이 값을 모두 더한 「비틀림 합」이 늘 3의 배수예요.
        </li>
        <li>
          자리 홀짝: 조각 자리를 둘씩 맞바꾸기로 만든다고 할 때 맞바꾼 횟수가
          짝수인지 홀수인지를 「홀짝」이라고 해요. 코너 블럭의 홀짝과 엣지
          블럭의 홀짝은 늘 같아요.
        </li>
      </ul>
      <Lead>
        엣지 블럭과 코너 블럭에서 어느 쪽이 바른 방향인지는 다음 카드에서 정확히
        정해요. 맞춘 큐브에서 놓인 방향이 바른 방향이라고 보면 돼요.
      </Lead>
      <Lead>
        아무렇게나 끼우면 엣지 방향 규칙은 2번에 1번, 코너 방향 규칙은 3번에
        1번, 자리 홀짝 규칙은 2번에 1번만 지켜져요. 그래서 셋을 모두 지키는 것은
        2 × 3 × 2 = 12번에 1번이에요.
      </Lead>
      <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
        <Factor
          n="× 2"
          title="엣지 방향"
          rule="뒤집힘 합이 짝수"
          broken={!flipRule}
        />
        <Factor
          n="× 3"
          title="코너 방향"
          rule="비틀림 합이 3의 배수"
          broken={!twistRule}
        />
        <Factor
          n="× 2"
          title="자리 홀짝"
          rule="코너 홀짝 = 엣지 홀짝"
          broken={!parityRule}
        />
      </div>

      <Lead>
        이제 직접 뽑아서 다시 끼워 봐요. 아래 큐브 그림 둘은 앞쪽 세 면과,
        큐브를 뒤집어 본 뒤쪽 세 면이에요. 그림의 조각을 골라 뒤집거나 비틀거나
        다른 조각과 바꿔 끼울 수 있어요. 고른 조각과 한 일은 아래 표기로 적혀요.
      </Lead>
      <Notation open />
      <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start">
        <StateCube
          n={N}
          state={state}
          syncToken={token}
          settings={settings}
          className="relative aspect-square w-full max-w-[240px]"
        />
        <div className="flex w-full max-w-[280px] flex-col gap-2">
          <CubePosterPair
            n={N}
            state={state}
            settings={settings}
            marks={marks}
            onSticker={(s) => pick(topo.stickers[s]?.piece as number)}
            className="w-full"
          />
          <p className="text-white/70 text-xs" data-reassemble-picked>
            {swapFrom !== null
              ? `${pieceName(N, swapFrom)}: 맞바꿀 다른 ${obj(topo.pieces[swapFrom]?.kind === "corner" ? "코너 블럭" : "엣지 블럭")} 고르는 중.`
              : picked !== null
                ? `고른 조각: ${pieceName(N, picked)} ${kind === "corner" ? "코너" : "엣지"} 블럭.`
                : "고른 조각 없음."}
          </p>
          <div className="flex flex-wrap gap-1.5 text-sm">
            <button
              type="button"
              disabled={picked === null}
              data-op-rotate
              onClick={() =>
                picked !== null &&
                update(
                  rotatePieceInPlace(N, state, picked),
                  `${pieceName(N, picked)} ${kind === "corner" ? "비틀기" : "뒤집기"}`,
                )
              }
              className="rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-black disabled:opacity-40"
            >
              {kind === "corner" ? "↻ 비틀어 끼우기" : "⇅ 뒤집어 끼우기"}
            </button>
            <button
              type="button"
              disabled={picked === null}
              data-op-swap
              onClick={() => setSwapFrom(picked)}
              className="rounded-lg bg-white/10 px-3 py-1.5 disabled:opacity-40"
            >
              ⇄ 다른 조각과 바꾸기
            </button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <button
          type="button"
          data-op-preset="flip"
          onClick={() =>
            update(rotatePieceInPlace(N, state, pieceByName("UF")), "UF 뒤집기")
          }
          className="rounded-lg bg-white/10 px-2.5 py-1"
        >
          엣지 블럭 하나 뒤집기
        </button>
        <button
          type="button"
          onClick={() =>
            update(
              rotatePieceInPlace(N, state, pieceByName("UFR")),
              "UFR 비틀기",
            )
          }
          className="rounded-lg bg-white/10 px-2.5 py-1"
        >
          코너 블럭 하나 비틀기
        </button>
        <button
          type="button"
          onClick={() =>
            update(
              swapPieces(N, state, pieceByName("UF"), pieceByName("UR")),
              "UF ↔ UR 맞바꾸기",
            )
          }
          className="rounded-lg bg-white/10 px-2.5 py-1"
        >
          엣지 블럭 둘 맞바꾸기
        </button>
        <button
          type="button"
          data-op-turns
          onClick={() => {
            const alg = randomTurns(8);
            update(applyMoves(N, state, parseMoves(N, alg)), `돌리기 ${alg}`);
          }}
          className="rounded-lg bg-white/10 px-2.5 py-1"
        >
          8수 돌려 섞기
        </button>
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-white/10 px-2.5 py-1"
        >
          처음으로
        </button>
      </div>
      {log.length > 0 && (
        <p className="break-keep text-[11px] text-white/50">
          한 일: {log.join(" → ")}
        </p>
      )}

      <div
        className="flex flex-col gap-2 rounded-xl bg-black/25 p-3"
        data-reassemble-guess
      >
        <p className="font-semibold text-sm">
          이 큐브, 돌려서 다시 맞출 수 있을까요?
        </p>
        <div className="flex gap-2">
          {[true, false].map((g) => (
            <button
              key={String(g)}
              type="button"
              aria-pressed={guess === g}
              data-guess={g ? "yes" : "no"}
              onClick={() => setGuess(g)}
              className={cn(
                "flex-1 rounded-lg px-3 py-2 text-sm",
                guess === g
                  ? g === solvable
                    ? "bg-emerald-500/30"
                    : "bg-red-500/30"
                  : "bg-white/5 hover:bg-white/10",
              )}
            >
              {g ? "맞출 수 있다" : "절대 못 맞춘다"}
            </button>
          ))}
        </div>
        <AnswerBox turn={String(guess)}>
          {guess !== null && (
            <p
              className="text-sm"
              data-verdict={solvable ? "solvable" : "impossible"}
            >
              {guess === solvable ? "맞아요! " : "아쉬워요. "}
              {solvable
                ? "세 규칙을 모두 지켜서 돌려서 맞출 수 있어요."
                : "규칙을 어긴 게 있어서 아무리 돌려도 못 맞춰요. 다시 뽑아서 고쳐 끼워야 해요."}
            </p>
          )}
        </AnswerBox>
        {guess !== null && (
          <div className="grid grid-cols-3 gap-1.5">
            <Meter
              label="엣지 뒤집힘 합"
              value={v.flipSum}
              rule="짝수"
              ok={flipRule}
            />
            <Meter
              label="코너 비틀림 합"
              value={v.twistSum}
              rule="3의 배수"
              ok={twistRule}
            />
            <Meter
              label="코너 홀짝 / 엣지 홀짝"
              value={`${v.cornerParity ? "홀수" : "짝수"} / ${v.edgeParity ? "홀수" : "짝수"}`}
              rule="같다"
              ok={parityRule}
            />
          </div>
        )}
      </div>
      <Lead>
        못 맞추는 큐브도 다시 뽑아서 어긋난 값을 메우면 맞출 수 있게 돼요. 엣지
        블럭 하나를 뒤집었으면 엣지 블럭을 하나 더 뒤집어 뒤집힘 합을 짝수로
        만들어요. 코너 블럭 하나를 한 번 비틀었으면 다른 코너 블럭을 두 번
        비틀어 비틀림 합을 3의 배수로 만들어요. 엣지 블럭 둘을 맞바꿨으면 코너
        블럭 둘도 맞바꿔 두 홀짝을 같게 만들어요.
      </Lead>
      <Source>
        세 규칙과 그것으로 12가 나오는 셈은 군론으로 증명돼요. 군론은 되돌릴 수
        있는 움직임들의 모임을 다루는 수학이에요. 맞출 수 있는지는 이 페이지가
        조각 배치를 보고 직접 계산해요.
      </Source>
    </div>
  );
}

function Factor({
  n,
  title,
  rule,
  broken,
}: {
  n: string;
  title: string;
  rule: string;
  broken: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-lg border p-2",
        broken
          ? "border-red-400/70 bg-red-500/20"
          : "border-white/15 bg-white/5",
      )}
      data-factor-broken={broken ? "" : undefined}
    >
      <b className="font-mono text-lg">{n}</b>
      <span className="break-keep font-semibold">{title}</span>
      <span className="break-keep text-white/60">{rule}</span>
    </div>
  );
}
