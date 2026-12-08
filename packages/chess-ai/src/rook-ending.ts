/*
 * 룩 끝내기 기초의 두 방법과 그 확인(docs/26 6절 「룩 끝내기 기초」).
 * - 루세나(이기는 쪽, 백 폰): 다리 놓기. `lucenaMove`가 백의 수를 고른다
 * - 필리도르(지키는 쪽, 흑 폰을 백이 막음): 셋째 줄 방어 뒤 뒤에서 체크. `philidorMove`가 백의 수를 고른다
 * 두 방법 모두 위에서부터 단계를 보고 처음 맞는 단계의 수를 둔다(웹 강의 글 `chess/rook-lesson.ts`와 한 단계씩 같다).
 *
 * 확인(`proveLucena`·`provePhilidor`)은 표 없이, 방법이 고른 백의 수와 흑이 둘 수 있는 모든 수를 끝까지 따라간다.
 * 끝 판은 아래처럼 본다(`rookOutcome`).
 * - 폰이 퀸이 되고 그 편 상대가 바로 퀸을 잡을 수 없다: 폰 편의 이김. 퀸이 생긴 뒤(퀸 대 룩)는 끝까지 읽지 않고
 *   공개 자료대로 이김으로 본다(루세나는 백 룩도 남아 있다)
 * - 폰이 사라졌다: 룩 대 룩은 비김으로 본다(바로 잡히는 룩이 없을 때만)
 * - 지키는 쪽 룩이 사라졌다: 지키는 쪽이 폰 편 룩을 되잡히지 않게 바로 잡을 수 없으면 폰 편 이김(폰은 잃어도
 *   룩 대 킹이 남는다)
 * - 폰 편 룩이 사라졌다: 지키는 쪽 킹이 폰 앞을 막고 룩을 바로 잃지 않으면 비김
 * - 룩이 둘 다 사라졌다: 킹+폰 대 킹 승패표(`kpk.ts`)로 정한다
 * - 메이트·스테일메이트
 */

import { kpkWins } from "./kpk";
import {
  attackedBy,
  fileOf,
  inCheckSide,
  kingDistance,
  playRook,
  type RookEnding,
  type RookMove,
  type RookSide,
  rankFor,
  rookKey,
  rookLine,
  rookMoves,
  rowOf,
} from "./krpkr";

/** 판을 위아래로 뒤집은 칸(흑 폰 판을 백 폰 표로 볼 때) */
const flip = (i: number) => (7 - rowOf(i)) * 8 + fileOf(i);

/** 룩이 둘 다 없는 판: 폰 편이 이기나(킹+폰 대 킹 승패표) */
function pawnSideWinsKpk(s: RookEnding): boolean {
  if (s.pawn === "w") return kpkWins(s.turn === "w" ? 0 : 1, s.wk, s.bk, s.p);
  return kpkWins(s.turn === "b" ? 0 : 1, flip(s.bk), flip(s.wk), flip(s.p));
}

/** 끝 판의 결과: 폰 편이 이김(win), 폰 편이 이기지 못함(hold), 아직 끝나지 않음(null) */
export type RookOutcome = "win" | "hold" | null;

/**
 * 수를 둔 뒤 판(둘 차례가 바뀐 판)이 끝났나. 폰 편 기준으로 이김·못 이김을 돌려준다.
 * 끝으로 보는 판은 파일 머리 주석
 */
export function rookOutcome(s: RookEnding): RookOutcome {
  const attacker = s.pawn;
  const defender: RookSide = attacker === "w" ? "b" : "w";
  const moves = rookMoves(s);
  if (moves.length === 0) {
    if (inCheckSide(s, s.turn)) return s.turn === defender ? "win" : "hold";
    return "hold";
  }
  const aRook = attacker === "w" ? s.wr : s.br;
  const dRook = defender === "w" ? s.wr : s.br;
  if (s.queen >= 0) {
    // 상대가 지키지 않은 퀸을 바로 잡을 수 있으면 아직 모른다(방법은 그런 승급을 두지 않는다, 확인에서는 실패로 센다).
    // 지킨 퀸을 룩으로 잡으면 되잡아 룩 대 킹이 남는다
    if (
      s.turn === defender &&
      attackedBy(s, s.queen, defender) &&
      !attackedBy(s, s.queen, attacker)
    )
      return null;
    return "win";
  }
  if (s.p < 0) {
    if (aRook >= 0 && dRook >= 0) {
      // 룩 대 룩: 둘 차례가 지키지 않은 상대 룩을 바로 잡을 수 있으면 아직 모른다. 아니면 비김
      const foeRook = s.turn === "w" ? s.br : s.wr;
      if (
        attackedBy(s, foeRook, s.turn) &&
        !attackedBy(s, foeRook, s.turn === "w" ? "b" : "w")
      )
        return null;
      return "hold";
    }
    // 룩 하나 대 킹: 룩 편이 이긴다(룩 편 차례이거나, 상대가 그 룩을 바로 잡을 수 없을 때)
    const lone = aRook >= 0 ? attacker : dRook >= 0 ? defender : null;
    if (!lone) return "hold";
    const r = lone === attacker ? aRook : dRook;
    if (s.turn !== lone && attackedBy(s, r, s.turn) && !attackedBy(s, r, lone))
      return null;
    return lone === attacker ? "win" : "hold";
  }
  if (aRook < 0 && dRook < 0) return pawnSideWinsKpk(s) ? "win" : "hold";
  if (dRook < 0) {
    // 지키는 쪽 룩이 없다: 폰 편의 룩을 지키는 쪽이 그냥(되잡히지 않게) 잡을 수 없으면 이김으로 본다.
    // 폰은 잃어도 룩 대 킹이 남는다
    if (
      s.turn === defender &&
      attackedBy(s, aRook, defender) &&
      !attackedBy(s, aRook, attacker)
    )
      return null;
    return "win";
  }
  if (aRook < 0) {
    // 폰 편 룩이 없다: 지키는 쪽 킹이 폰 앞(같은 세로줄, 승급 쪽)을 막고 룩을 바로 잃지 않으면 못 이김으로 본다
    const dKing = defender === "w" ? s.wk : s.bk;
    const ahead =
      fileOf(dKing) === fileOf(s.p) &&
      rankFor(attacker, dKing) > rankFor(attacker, s.p);
    if (ahead && !(s.turn === attacker && attackedBy(s, dRook, attacker)))
      return "hold";
    return null;
  }
  return null;
}

/** 방법의 단계 이름(웹 강의 글이 같은 이름으로 단계 글을 둔다) */
export type LucenaRule =
  | "queen"
  | "capture"
  | "bridge"
  | "cut"
  | "fourth"
  | "out"
  | "down"
  | "dodge"
  | "under"
  | "shield"
  | "up"
  | "rescue"
  | "wait";
export type PhilidorRule =
  | "capture"
  | "dodge"
  | "home"
  | "guard"
  | "rescue"
  | "behind"
  | "check"
  | "far"
  | "third"
  | "hold"
  | "wait";

export interface RookGuide<R> {
  from: number;
  to: number;
  rule: R;
}

const isWhiteMove = (s: RookEnding, m: RookMove) =>
  m.from !== s.bk && m.from !== s.br && !(s.pawn === "b" && m.from === s.p);

/** 수를 둔 뒤 그 칸의 기물을 상대가 잡을 수 있나 */
const hangsAfter = (s: RookEnding, m: RookMove) => {
  const a = playRook(s, m);
  return attackedBy(a, m.to, a.turn);
};

/**
 * 백 룩이 위험한가: 흑이 노리는데 백이 지키지 않거나, 흑 폰·흑 킹이 노린다
 * (지켜도 폰과 룩을 바꾸게 되고, 흑 킹은 체크로 내 킹을 떼어 놓은 뒤 잡는다)
 */
function rookInDanger(a: RookEnding): boolean {
  if (a.wr < 0 || !attackedBy(a, a.wr, "b")) return false;
  const pawnHit =
    a.pawn === "b" &&
    a.p >= 0 &&
    rowOf(a.wr) === rowOf(a.p) + 1 &&
    Math.abs(fileOf(a.wr) - fileOf(a.p)) === 1;
  return pawnHit || kingDistance(a.bk, a.wr) <= 1 || !attackedBy(a, a.wr, "w");
}

/** 백 수 가운데 고르는 칸이 여럿이면 앞 고르기(first)·뒤 고르기(last) */
export type RookTie = "first" | "last";

function pick<R>(
  moves: RookMove[],
  rule: R,
  tie: RookTie,
): RookGuide<R> | null {
  const m = tie === "first" ? moves[0] : moves[moves.length - 1];
  return m ? { from: m.from, to: m.to, rule } : null;
}

/** 점수가 가장 큰 수들(같은 점수는 모두) */
function best(moves: RookMove[], score: (m: RookMove) => number): RookMove[] {
  let top = -Infinity;
  let out: RookMove[] = [];
  for (const m of moves) {
    const v = score(m);
    if (v > top) {
      top = v;
      out = [m];
    } else if (v === top) out.push(m);
  }
  return out;
}

/**
 * 루세나 방법(백 차례, 백 폰). 위에서부터 처음 맞는 단계의 수.
 * `d`는 흑 킹 쪽 세로줄 방향(폰 세로줄에서 흑 킹이 있는 쪽, 같은 세로줄이면 h쪽)
 */
export function lucenaMove(
  s: RookEnding,
  tie: RookTie = "first",
): RookGuide<LucenaRule> | null {
  const legal = rookMoves(s).filter((m) => isWhiteMove(s, m));
  if (legal.length === 0) return null;
  if (s.p < 0) {
    // 폰을 잡힌 뒤: 흑 룩을 되잡을 수 있으면 잡는다(룩 대 킹)
    const back = legal.filter((m) => m.to === s.br && !hangsAfter(s, m));
    return pick(back, "capture", tie);
  }
  const pf = fileOf(s.p);
  const d = Math.sign(fileOf(s.bk) - pf) || 1;
  const cutFile = pf + 2 * d;
  const kingMoves = legal.filter((m) => m.from === s.wk);
  const rookMovesW = legal.filter((m) => m.from === s.wr);
  const checked = inCheckSide(s, "w");

  // 1. 퀸 되기: 밀어 생긴 퀸을 흑이 노리지 않거나 내가 지키면
  const push = legal.filter((m) => m.from === s.p && rowOf(m.to) === 0);
  const safePush = push.filter((m) => rookOutcome(playRook(s, m)) === "win");
  if (safePush.length) return pick(safePush, "queen", tie);

  // 2. 룩 잡기: 흑 룩을 잡고 그 기물을 흑이 되잡을 수 없거나, 되잡아도 킹과 폰만 남아 이기면
  const takes = legal.filter((m) => {
    if (m.to !== s.br) return false;
    const a = playRook(s, m);
    // 잡은 뒤 스테일메이트면 안 된다(흑 킹만 남아 둘 곳이 없을 수 있다)
    if (!hangsAfter(s, m)) return rookOutcome(a) === "win";
    return rookMoves(a)
      .filter((r) => r.to === m.to)
      .every((r) => rookOutcome(playRook(a, r)) === "win");
  });
  if (takes.length) return pick(takes, "capture", tie);

  // 3. 다리 놓기: 뒤(아래)에서 체크를 받고, 내 룩이 사이로 와서 킹이 지키는 칸에 설 수 있으면 막는다
  const pawnShielded =
    s.wr >= 0 && fileOf(s.wr) === pf && rowOf(s.wr) > rowOf(s.p);
  if (checked && !pawnShielded && s.br >= 0) {
    // 체크하는 흑 룩과 내 킹 사이, 킹 바로 옆 칸(킹이 지킨다)
    const blocks = rookMovesW.filter((m) => {
      const a = playRook(s, m);
      return (
        !inCheckSide({ ...a, turn: "w" }, "w") &&
        kingDistance(m.to, s.wk) <= 1 &&
        kingDistance(m.to, s.bk) > 1 &&
        m.to !== s.br
      );
    });
    if (blocks.length) return pick(blocks, "bridge", tie);
  }
  // 체크가 아니어도: 킹이 승급 칸을 떠났고 흑 룩이 폰 세로줄 아래에서 폰을 노리면, 그 사이 킹 옆 칸에 룩을 넣어 막는다
  if (
    !checked &&
    s.wk !== s.p - 8 &&
    s.br >= 0 &&
    fileOf(s.br) === pf &&
    rowOf(s.br) > rowOf(s.p)
  ) {
    const blocks = rookMovesW.filter(
      (m) =>
        fileOf(m.to) === pf &&
        rowOf(m.to) > rowOf(s.p) &&
        rowOf(m.to) < rowOf(s.br) &&
        kingDistance(m.to, s.wk) <= 1 &&
        kingDistance(m.to, s.bk) > 1,
    );
    if (blocks.length) return pick(blocks, "bridge", tie);
  }

  // 4. 킹 내려가기: 체크를 받으면 킹을 넷째 줄 쪽으로 한 칸(폰을 잡히지 않게, 폰 세로줄 → 흑 킹 쪽 옆 세로줄)
  const safeKing = kingMoves.filter((m) => {
    const a = playRook(s, m);
    if (pawnLost(a)) return false;
    return !(
      a.wr >= 0 &&
      attackedBy(a, a.wr, "b") &&
      !attackedBy(a, a.wr, "w")
    );
  });
  if (checked && s.br >= 0 && rowOf(s.br) === rowOf(s.wk)) {
    // 옆(가로줄)에서 오는 체크: 폰 곁(폰 바로 옆 칸)에 남으며, 폰 세로줄 너머(흑 룩 반대쪽, 폰이 가려 주는 쪽) → 승급 쪽 위 칸
    const pool = safeKing.length ? safeKing : kingMoves;
    const side = pool.filter((m) => kingDistance(m.to, s.p) <= 1);
    const list = best(
      side.length ? side : pool,
      (m) =>
        ((fileOf(m.to) - pf) * (pf - fileOf(s.br)) > 0 ? 100 : 0) +
        rankFor("w", m.to) * 10 -
        Math.abs(fileOf(m.to) - fileOf(s.br)),
    );
    return pick(list, "dodge", tie);
  }
  if (checked) {
    const pool = safeKing.length ? safeKing : kingMoves;
    const near = pool.filter(
      (m) => fileOf(m.to) === pf || fileOf(m.to) === pf + d,
    );
    // 흑 룩 바로 옆 칸(지키지 않은 흑 룩을 노리는 칸)이 있으면 먼저
    const hits = (m: RookMove) =>
      s.br >= 0 &&
      kingDistance(m.to, s.br) <= 1 &&
      !attackedBy({ ...playRook(s, m), br: -1 }, s.br, "b");
    const list = best(
      near.length ? near : pool,
      (m) =>
        (hits(m) ? 100 : 0) -
        rankFor("w", m.to) * 10 +
        (fileOf(m.to) === pf ? 2 : fileOf(m.to) === pf + d ? 1 : 0),
    );
    return pick(list, "down", tie);
  }

  const outside = s.wk !== s.p - 8;
  // 다리 줄로 옮기기: 킹이 나간 뒤 체크가 멈췄으면 룩을 자르는 세로줄의 킹 바로 아래 가로줄로(다음 체크를 바로 막는다)
  const bridgeRankOut = rankFor("w", s.wk) - 1;
  if (
    outside &&
    s.br >= 0 &&
    rankFor("w", s.br) < rankFor("w", s.wk) &&
    bridgeRankOut >= 4 &&
    bridgeRankOut <= 5 &&
    s.wr >= 0 &&
    fileOf(s.wr) === cutFile &&
    rankFor("w", s.wr) !== bridgeRankOut
  ) {
    const back = rookMovesW.filter(
      (m) =>
        fileOf(m.to) === cutFile &&
        rankFor("w", m.to) === bridgeRankOut &&
        !hangsAfter(s, m),
    );
    if (back.length) return pick(back, "under", tie);
  }
  // 가림막: 다리 칸에 둘 수 없으면, 룩을 킹이 선 세로줄의 아래쪽(같은 가로줄)으로 옮겨 그 세로줄 체크를 막는다
  if (
    outside &&
    s.wr >= 0 &&
    fileOf(s.wk) !== pf &&
    fileOf(s.wr) !== fileOf(s.wk) &&
    rankFor("w", s.wk) <= 6
  ) {
    const shield = rookMovesW.filter(
      (m) =>
        fileOf(m.to) === fileOf(s.wk) &&
        rowOf(m.to) === rowOf(s.wr) &&
        rowOf(m.to) > rowOf(s.wk) &&
        !hangsAfter(s, m),
    );
    if (shield.length) return pick(shield, "shield", tie);
  }
  // 5. 룩 살리기: 흑 킹이 지키지 않은 내 룩을 노리면, 자르는 세로줄을 따라 흑 킹에서 가장 먼 칸으로
  if (s.wr >= 0 && attackedBy(s, s.wr, "b") && !attackedBy(s, s.wr, "w")) {
    const along = rookMovesW.filter(
      (m) => fileOf(m.to) === fileOf(s.wr) && !hangsAfter(s, m),
    );
    const list = best(along, (m) => kingDistance(m.to, s.bk));
    if (list.length) return pick(list, "rescue", tie);
  }
  // 6. 킹 올라가기: 킹이 승급 칸을 떠났고 폰을 밀 수 없으면, 폰 옆 7번째 가로줄 칸으로(폰이 묶였으면 폰 바로 아래 칸으로)
  if (outside) {
    const hitsRook = (m: RookMove) =>
      s.br >= 0 &&
      kingDistance(m.to, s.br) <= 1 &&
      !attackedBy({ ...playRook(s, m), br: -1 }, s.br, "b");
    const up = best(
      safeKing.filter((m) => kingDistance(m.to, s.p) <= 1),
      (m) =>
        (hitsRook(m) ? 50 : 0) +
        // 폰 옆 7번째 가로줄에 서 있으면 바로 위 8번째 가로줄로(폰이 밀 길을 비키며 다음 수에 퀸)
        (rankFor("w", s.wk) === 7 &&
        rankFor("w", m.to) === 8 &&
        fileOf(m.to) === fileOf(s.wk)
          ? 70
          : 0) +
        (rankFor("w", m.to) === 7 && rankFor("w", s.wk) !== 7 ? 20 : 0) +
        (m.to === s.p + 8 ? 10 : 0) +
        (fileOf(m.to) === pf + d ? 1 : 0),
    );
    if (up.length) return pick(up, "up", tie);
  }

  // 6. 밀어내기: 흑 킹이 폰 세로줄에서 세 줄 넘게 떨어져 있지 않거나 룩이 두 줄 떨어진 세로줄에 없으면, 룩을 그 세로줄로
  const bkFar = (fileOf(s.bk) - pf) * d >= 3;
  if (
    !outside &&
    cutFile >= 0 &&
    cutFile < 8 &&
    (!bkFar || fileOf(s.wr) !== cutFile)
  ) {
    const across = rookMovesW.filter(
      (m) =>
        fileOf(m.to) === cutFile &&
        rowOf(m.to) === rowOf(s.wr) &&
        !hangsAfter(s, m),
    );
    if (across.length) return pick(across, "cut", tie);
    // 옆으로 옮길 칸이 흑 킹 옆이면, 먼저 지금 세로줄을 따라 흑 킹에서 가장 먼 칸으로
    const far = best(
      rookMovesW.filter(
        (m) => fileOf(m.to) === fileOf(s.wr) && !hangsAfter(s, m),
      ),
      (m) => kingDistance(m.to, s.bk),
    );
    const first = far[0];
    if (first && kingDistance(first.to, s.bk) > kingDistance(s.wr, s.bk))
      return pick(far, "cut", tie);
  }

  // 7. 다리 줄로: 룩을 자르는 세로줄을 따라 다리 놓을 가로줄로. 보통 넷째 가로줄, 흑 룩이 3번째 가로줄보다 위면 흑 룩보다 두 줄 위
  // 넷째 가로줄(흑 킹·흑 룩에 바로 잡히지 않는 칸)
  if (!outside && fileOf(s.wr) === cutFile && rankFor("w", s.wr) !== 4) {
    const fourth = rookMovesW.filter(
      (m) =>
        fileOf(m.to) === cutFile &&
        rankFor("w", m.to) === 4 &&
        !hangsAfter(s, m),
    );
    if (fourth.length) return pick(fourth, "fourth", tie);
  }

  // 8. 킹 나가기: 킹이 승급 칸에 있으면 흑 킹 쪽 옆 칸(7번째 가로줄)으로, 그 칸을 흑이 노리면 반대쪽 옆 칸으로
  if (s.wk === s.p - 8) {
    for (const side of [d, -d]) {
      const out = kingMoves.filter(
        (m) =>
          fileOf(m.to) === pf + side &&
          rankFor("w", m.to) === 7 &&
          !pawnLost(playRook(s, m)),
      );
      if (out.length) return pick(out, "out", tie);
    }
  }

  // 9. 그 밖에: 룩을 자르는 세로줄 안에서 흑 킹에서 먼 칸으로 옮겨 차례를 넘긴다
  const wait = rookMovesW.filter(
    (m) => fileOf(m.to) === fileOf(s.wr) && !hangsAfter(s, m),
  );
  const list = best(wait.length ? wait : legal, (m) =>
    kingDistance(m.to, s.bk),
  );
  return pick(list, "wait", tie);
}

/** 흑 차례 판에서 흑이 폰을 그냥 잡을 수 있나(백이 되잡을 수 없다) */
function pawnLost(a: RookEnding): boolean {
  if (a.p < 0) return true;
  return attackedBy(a, a.p, "b") && !attackedBy(a, a.p, "w");
}

/**
 * 필리도르 방법(백 차례, 흑 폰을 백이 막음). 위에서부터 처음 맞는 단계의 수.
 * 셋째 줄은 백에서 센 3번째 가로줄, 먼 끝은 8번째 가로줄이다
 */
export function philidorMove(
  s: RookEnding,
  tie: RookTie = "first",
): RookGuide<PhilidorRule> | null {
  const legal = rookMoves(s).filter((m) => isWhiteMove(s, m));
  if (legal.length === 0) return null;
  const kingMoves = legal.filter((m) => m.from === s.wk);
  const rookMovesW = legal.filter((m) => m.from === s.wr);
  const pf = s.p >= 0 ? fileOf(s.p) : fileOf(s.wk);

  // 1. 잡기: 흑 폰이나 흑 룩을 잡고 흑이 되잡을 수 없으면. 흑 룩은 되잡혀도 킹과 폰만 남아 비기면 바꾼다
  const takes = legal.filter((m) => {
    if (m.to !== s.p && m.to !== s.br) return false;
    const a = playRook(s, m);
    // 잡고 나서 다른 내 룩을 흑 킹에게 그냥 내주면 잡지 않는다
    if (a.wr !== m.to && rookInDanger(a)) return false;
    if (!attackedBy(a, m.to, "b")) return true;
    if (m.to !== s.br) return false;
    return rookMoves(a)
      .filter((r) => r.to === m.to)
      .every((r) => rookOutcome(playRook(a, r)) === "hold");
  });
  if (takes.length) return pick(takes, "capture", tie);

  // 2. 체크 피하기: 킹을 폰 세로줄 1·2번째 가로줄로, 안 되면 옆 세로줄
  if (inCheckSide(s, "w")) {
    const list = best(kingMoves, (m) => {
      const fd = Math.abs(fileOf(m.to) - pf);
      return (
        -fd * 10 - rankFor("w", m.to) + (rankFor("w", m.to) <= 2 ? 100 : 0)
      );
    });
    return pick(list, "dodge", tie);
  }

  // 3. 룩 살리기: 흑이 지키지 않은 내 룩을 노리거나 흑 폰이 노리면, 같은 가로줄을 따라 흑 킹에서 가장 먼 안전한 칸으로
  if (rookInDanger(s)) {
    const away = rookMovesW.filter(
      (m) => rowOf(m.to) === rowOf(s.wr) && !hangsAfter(s, m),
    );
    const list = best(away, (m) => kingDistance(m.to, s.bk));
    if (list.length) return pick(list, "rescue", tie);
  }

  // 4. 킹을 승급 칸으로: 킹이 폰 세로줄에 없으면 폰 앞 승급 칸(1번째 가로줄)으로, 안 되면 그 위 칸으로
  if (s.p >= 0 && fileOf(s.wk) !== pf) {
    const home = kingMoves.filter((m) => {
      if (fileOf(m.to) !== pf || rankFor("w", m.to) > 2) return false;
      return !rookInDanger(playRook(s, m));
    });
    const list = best(home, (m) => -rankFor("w", m.to));
    if (list.length) return pick(list, "home", tie);
  }

  const pawnLow = s.p >= 0 && rankFor("w", s.p) <= 3;
  // 5. 킹 올리기: 폰이 4번째 가로줄이고 흑 킹이 폰 옆 셋째 줄 칸 옆에 있으면, 킹을 폰 세로줄 2번째 가로줄로 올려 그 칸을 지킨다
  //    (흑 룩이 그 칸에 와서 룩을 바꾸자고 하면, 흑 킹이 되잡지 못하게)
  if (s.p >= 0 && rankFor("w", s.p) === 4 && rankFor("w", s.wk) === 1) {
    const doors = [pf - 1, pf + 1]
      .filter((f) => f >= 0 && f < 8)
      .map((f) => 5 * 8 + f);
    if (doors.some((x) => kingDistance(x, s.bk) <= 1)) {
      const step = kingMoves.filter(
        (m) => m.to === s.wk - 8 && !rookInDanger(playRook(s, m)),
      );
      if (step.length) return pick(step, "guard", tie);
    }
  }
  if (!pawnLow && s.wr >= 0) {
    // 6. 셋째 줄로: 룩이 셋째 줄에 없으면
    if (rankFor("w", s.wr) !== 3) {
      const to3 = rookMovesW.filter(
        (m) => rankFor("w", m.to) === 3 && !hangsAfter(s, m),
      );
      const list = best(to3, (m) => kingDistance(m.to, s.bk));
      if (list.length) return pick(list, "third", tie);
    } else {
      // 7. 셋째 줄에서 기다리기: 셋째 줄을 따라 흑 킹에서 가장 먼 칸
      const hold = rookMovesW.filter(
        (m) => rankFor("w", m.to) === 3 && !hangsAfter(s, m),
      );
      const list = best(hold, (m) => kingDistance(m.to, s.bk));
      if (list.length) return pick(list, "hold", tie);
    }
    // 셋째 줄에 안전한 칸이 없으면 아래 단계(먼 끝으로)를 쓴다
  }
  if (s.wr >= 0) {
    // 8. 먼 끝으로: 폰이 셋째 줄까지 왔거나 셋째 줄을 지킬 수 없으면 룩을 먼 끝(8번째 가로줄)으로
    if (rankFor("w", s.wr) < 7) {
      // 8번째 가로줄이 막혔거나 흑이 노리면 7번째 가로줄로
      for (const rank of [8, 7]) {
        const up = rookMovesW.filter(
          (m) => rankFor("w", m.to) === rank && !hangsAfter(s, m),
        );
        const list = best(up, (m) => kingDistance(m.to, s.bk));
        if (list.length) return pick(list, "behind", tie);
      }
    }
    // 9. 뒤에서 체크: 흑 킹을 체크할 수 있는 먼 끝의 칸이 있으면
    const checks = rookMovesW.filter((m) => {
      if (rankFor("w", m.to) < 7 || hangsAfter(s, m)) return false;
      return inCheckSide(playRook(s, m), "b");
    });
    if (checks.length) return pick(checks, "check", tie);
    // 10. 먼 칸에서 기다리기: 지금 가로줄을 따라 흑 킹과 세로줄이 가장 많이 떨어진 칸
    const far = rookMovesW.filter(
      (m) => rankFor("w", m.to) === rankFor("w", s.wr) && !hangsAfter(s, m),
    );
    const list = best(far, (m) => Math.abs(fileOf(m.to) - fileOf(s.bk)));
    if (list.length) return pick(list, "far", tie);
  }

  // 11. 그 밖에: 킹을 폰 세로줄 쪽, 낮은 가로줄 칸으로
  const list = best(kingMoves.length ? kingMoves : legal, (m) => {
    const fd = Math.abs(fileOf(m.to) - pf);
    return -fd * 10 - rankFor("w", m.to);
  });
  return pick(list, "wait", tie);
}

/**
 * 필리도르 연습에서 흑(폰 편)이 두는 수. 같은 판이면 늘 같은 수다.
 * - 바로 이기는 수(퀸 되기, 지키지 않은 룩 잡기 등)가 있으면 둔다
 * - 아니면 백이 방법대로 받을 때 기물을 잃지 않는 수 가운데, 폰을 밀기 → 체크 → 흑 룩을 백의 셋째 줄로(룩 바꾸자고 하기)
 *   → 흑 킹이 폰 앞쪽으로 다가가기 차례로 백을 가장 괴롭히는 수
 */
export function philidorAttack(s: RookEnding): RookMove | null {
  const moves = rookMoves(s);
  if (moves.length === 0) return null;
  const win = moves.find((m) => rookOutcome(playRook(s, m)) === "win");
  if (win) return win;
  let bestMove: RookMove | null = null;
  let bestScore = -Infinity;
  for (const m of moves) {
    const a = playRook(s, m);
    const out = rookOutcome(a);
    let score = 0;
    if (out === "hold") score -= 10_000;
    else {
      const g = philidorMove(a);
      if (g?.rule === "capture") score -= 1_000;
      if (a.p >= 0 && m.from === s.p) score += 300;
      if (inCheckSide(a, "w")) score += 100;
      if (m.from === s.br && rankFor("w", m.to) === 3) score += 50;
      if (m.from === s.bk && a.p >= 0)
        score += 10 * (7 - kingDistance(a.bk, a.p));
    }
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return bestMove;
}

/**
 * 루세나 연습의 흑(흑 차례 판): 아무도 지키지 않는 백 룩을 잡을 수 있으면 잡고, 바로 비기는 수(폰 잡기 등)가 있으면
 * 그 수, 없으면 루세나 방법이 이기기까지
 * 가장 오래 걸리는 수(방법이 이기지 못하는 갈래가 있으면 그 수). 같으면 앞의 수
 */
export function lucenaDefense(
  s: RookEnding,
  budget = LUCENA_DEFENSE_BUDGET,
  /** 재기용: 판 수 상한에 닿았는지 적어 준다 */
  info?: { hitBudget: boolean },
): RookMove | null {
  const moves = rookMoves(s);
  if (moves.length === 0) return null;
  // 아무도 지키지 않는 백 룩을 잡아 백의 이김이 아닌 판을 만들 수 있으면 잡는다(연습 판정의 「룩을 내줌」과 같다)
  const take = rookGiveaway(s, moves);
  if (take) return take;
  // 응수마다 방법을 끝까지 따라가되, 같은 판은 응수끼리 함께 기억하고 따라갈 판 수에 상한을 둔다
  // (화면이 기다리며 부른다). 상한을 넘은 갈래는 방법이 이긴다고 확인하지 못한 갈래로 보고 그 수를 둔다
  const solve = lucenaSolver("first", 60, budget);
  let bestMove: RookMove | null = null;
  let bestScore = -Infinity;
  const done = (m: RookMove | null) => {
    if (info) info.hitBudget = solve.nodes() >= budget;
    return m;
  };
  for (const m of moves) {
    const a = playRook(s, m);
    const out = rookOutcome(a);
    if (out === "hold") return done(m);
    let score = -1;
    if (out === null) {
      const n = solve(a);
      if (n < 0) return done(m);
      score = n;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return done(bestMove);
}

/** 확인 결과 */
export interface RookProof {
  /** 따라간 판(백 차례 판) 수 */
  nodes: number;
  /** 실패한 판(그 판에서 시작해 방법이 지거나 이기지 못한 판의 FEN 꼴 열쇠). 없으면 빈 배열 */
  failures: RookEnding[];
  /** 루세나: 가장 오래 걸린 수(백의 수). 필리도르는 0 */
  longest: number;
}

/**
 * 루세나 확인: 시작 판마다 방법이 고른 백의 수와 흑의 모든 수를 끝까지 따라가, 모든 갈래가 이김으로 끝나는지 본다.
 * 같은 판으로 되돌아오면(맴돌기) 실패. 같은 판은 한 번만 센다
 */
export function proveLucena(
  starts: readonly RookEnding[],
  tie: RookTie = "first",
  cap = 60,
  choose?: (s: RookEnding) => RookMove | null,
): RookProof {
  const failures: RookEnding[] = [];
  let longest = 0;
  const solve = lucenaSolver(tie, cap, Number.POSITIVE_INFINITY, choose);
  for (const s of starts) {
    const n = solve(s);
    if (n < 0) failures.push(s);
    else longest = Math.max(longest, n);
  }
  return { nodes: solve.nodes(), failures, longest };
}

/**
 * 루세나에서 백의 수 하나를 둔 결과. 연습 판정(웹 `judgeDrill`)과 증명(`proveLucena`·`lucenaDefense`)이 이 함수 하나로
 * 실패를 센다(그래서 「강의 범위 판 모두 실패 0」이 곧 「방법대로 두면 연습에서 어떤 실패도 나오지 않음」이다).
 * - win: 이기는 판이 됨(폰이 무사히 퀸, 흑 룩을 잡음, 메이트 등 `rookOutcome`의 이김)
 * - stalemate: 흑이 둘 수가 없고 체크도 아님
 * - rook: 흑이 다음 수에 아무도 지키지 않는 백 룩을 잡을 수 있고, 잡은 뒤 판이 백의 이김이 아님(흑 룩을 잡은 내 룩을
 *   흑 킹이 되잡아 이기는 킹과 폰 판이 남는 룩 바꾸기는 실패가 아니다)
 * - draw: 비기는 판이 되었거나, 흑이 다음 수에 비기는 판(폰 잡기 등)을 만들 수 있음
 * - next: 그 밖(흑이 받는다)
 */
export type LucenaVerdict = "win" | "stalemate" | "rook" | "draw" | "next";
export function lucenaVerdict(s: RookEnding, m: RookMove): LucenaVerdict {
  const a = playRook(s, m);
  const out = rookOutcome(a);
  if (out === "win") return "win";
  const replies = rookMoves(a);
  if (replies.length === 0 && !inCheckSide(a, "b")) return "stalemate";
  if (out === "hold") return "draw";
  if (rookGiveaway(a, replies)) return "rook";
  if (replies.some((r) => rookOutcome(playRook(a, r)) === "hold"))
    return "draw";
  return "next";
}

/** 흑 차례 판에서 흑이 아무도 지키지 않는 백 룩을 잡아 백의 이김이 아닌 판을 만드는 수(없으면 undefined) */
function rookGiveaway(
  a: RookEnding,
  replies: readonly RookMove[] = rookMoves(a),
): RookMove | undefined {
  if (a.wr < 0 || attackedBy(a, a.wr, "w")) return undefined;
  return replies.find(
    (r) => r.to === a.wr && rookOutcome(playRook(a, r)) !== "win",
  );
}

/** `lucenaDefense`가 한 번에 따라가는 판 수 상한(화면이 기다리며 부른다, 시간은 docs/26 6절 「루세나」) */
export const LUCENA_DEFENSE_BUDGET = 4000;

/**
 * 백 차례 판에서 루세나 방법이 흑의 모든 응수에 이기기까지 백의 수(-1은 `lucenaVerdict`가 실패로 보는 수를 둠·
 * 맴돌기·깊이나 판 수 상한 넘음). 같은 판은 한 번만 따라간다(돌려준 함수끼리 기억을 함께 쓴다).
 * `choose`로 방법 대신 다른 수를 고르게 할 수 있다(시험이 판정과 증명이 같은 실패를 세는지 본다)
 */
function lucenaSolver(
  tie: RookTie,
  cap: number,
  budget = Number.POSITIVE_INFINITY,
  choose: (s: RookEnding) => RookMove | null = (s) => lucenaMove(s, tie),
): ((s: RookEnding) => number) & { nodes: () => number } {
  const memo = new Map<number, number>(); // 백 차례 판 → 이김까지 백의 수(-1 실패)
  const onStack = new Set<number>();
  const solve = (s: RookEnding, depth: number): number => {
    const key = rookKey(s);
    const got = memo.get(key);
    if (got !== undefined) return got;
    if (onStack.has(key) || depth > cap || memo.size >= budget) return -1;
    onStack.add(key);
    let result = -1;
    const g = choose(s);
    const verdict = g ? lucenaVerdict(s, g) : "draw";
    if (verdict === "win") result = 1;
    else if (g && verdict === "next") {
      const a = playRook(s, g);
      {
        let worst = 0;
        for (const r of rookMoves(a)) {
          const b = playRook(a, r);
          const o = rookOutcome(b);
          if (o === "win") continue;
          if (o === "hold") {
            worst = -1;
            break;
          }
          const n = solve(b, depth + 1);
          if (n < 0) {
            worst = -1;
            break;
          }
          worst = Math.max(worst, n);
        }
        result = worst < 0 ? -1 : worst + 1;
      }
    }
    onStack.delete(key);
    memo.set(key, result);
    return result;
  };
  return Object.assign((s: RookEnding) => solve(s, 0), {
    nodes: () => memo.size,
  });
}

/**
 * 필리도르 확인: 시작 판에서 방법이 고른 백의 수와 흑의 모든 수로 닿는 판을 모두 찾아, 어느 판에서도
 * 흑이 이기지 못하는지 본다(끝 판이 「폰 편 이김」이거나, 방법이 둘 수를 못 찾으면 실패). 닿는 판이 끝나면
 * 흑은 어떻게 두어도 이기지 못한다(끝없이 이어지는 판은 되풀이나 50수 규칙으로 비긴다)
 */
export function provePhilidor(
  starts: readonly RookEnding[],
  tie: RookTie = "first",
  stopAt = 1,
): RookProof {
  const seen = new Set<number>();
  const failures: RookEnding[] = [];
  const queue: RookEnding[] = [];
  for (const s of starts) {
    const k = rookKey(s);
    if (!seen.has(k)) {
      seen.add(k);
      queue.push(s);
    }
  }
  for (let i = 0; i < queue.length && failures.length < stopAt; i++) {
    const s = queue[i] as RookEnding;
    const g = philidorMove(s, tie);
    if (!g) {
      failures.push(s);
      continue;
    }
    const a = playRook(s, g);
    const out = rookOutcome(a);
    if (out === "hold") continue;
    if (out === "win") {
      failures.push(s);
      continue;
    }
    for (const r of rookMoves(a)) {
      const b = playRook(a, r);
      const o = rookOutcome(b);
      if (o === "hold") continue;
      if (o === "win") {
        failures.push(s);
        break;
      }
      const k = rookKey(b);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(b);
    }
  }
  return { nodes: seen.size, failures, longest: 0 };
}

/** 같은 가로줄·세로줄로 막힘 없이 노리나(웹 해설 사실 확인에 쓴다) */
export { rookLine };

/** 판이 두기 전에 맞는 판인가: 기물이 겹치지 않고, 킹끼리 붙지 않고, 둘 차례가 아닌 편이 체크가 아님 */
function sane(s: RookEnding): boolean {
  const sq = [s.wk, s.wr, s.bk, s.br, s.p].filter((x) => x >= 0);
  if (new Set(sq).size !== sq.length) return false;
  if (kingDistance(s.wk, s.bk) <= 1) return false;
  if (inCheckSide(s, s.turn === "w" ? "b" : "w")) return false;
  return true;
}

/**
 * 루세나 꼴의 시작 판 모두(백 차례, 위키백과 「Lucena position」의 조건): 폰이 7번째 가로줄(룩 폰 아님),
 * 백 킹이 승급 칸, 백 룩이 폰과 흑 킹 사이 세로줄에서 흑 킹을 폰에서 한 줄 이상 떨어뜨려 자름,
 * 흑 룩이 폰 너머 반대쪽 옆 세로줄. 좌우 거울 판은 같은 판이라 흑 킹이 h쪽인 판만 만든다(폰 b~f).
 * 두 편 모두 체크가 아닌 판만
 */
export function lucenaStarts(
  minGap = 2,
  rookGap = 1,
  bkRows = 8,
  brRows = 8,
  wrRows = 8,
  maxGap = 7,
): RookEnding[] {
  const out: RookEnding[] = [];
  for (let pf = 1; pf <= 5; pf++)
    for (let bkf = pf + minGap; bkf < 8 && bkf <= pf + maxGap; bkf++)
      for (let rf = pf + rookGap; rf < bkf; rf++)
        for (let ry = 8 - wrRows; ry < 8; ry++)
          for (let by = 0; by < bkRows; by++)
            for (let bry = 8 - brRows; bry < 8; bry++) {
              const s: RookEnding = {
                wk: pf,
                p: 8 + pf,
                wr: ry * 8 + rf,
                bk: by * 8 + bkf,
                br: bry * 8 + pf - 1,
                pawn: "w",
                turn: "w",
                queen: -1,
              };
              if (sane(s) && !inCheckSide(s, "w")) out.push(s);
            }
  return out;
}

/**
 * 위키백과 「Lucena position」 첫 그림과 같은 꼴(백 차례): 백 킹이 승급 칸, 폰 7번째 가로줄, 백 룩이 폰 바로 옆 세로줄의
 * 1번째 가로줄, 흑 킹이 그 너머 세로줄의 8번째 가로줄, 흑 룩이 폰 너머 반대쪽 옆 세로줄(가로줄은 모두).
 * 폰 b~f(흑 킹이 h쪽, 거울 판은 같다). 그림은 b폰·흑 룩 a2
 */
export function lucenaCanonical(): RookEnding[] {
  return lucenaStarts(2, 1, 1, 8, 1, 2);
}

/**
 * 강의가 가르치는 루세나 자리(백 차례): 백 킹이 승급 칸, 폰 7번째 가로줄(룩 폰 아님),
 * 백 룩이 폰과 흑 킹 사이 세로줄의 1번째 가로줄, 흑 킹이 8번째 가로줄에서 폰과 두 세로줄 이상 떨어짐(룩이 한 세로줄
 * 이상 자름, 위키백과 첫 그림 포함), 흑 룩이 폰 너머 반대쪽 옆 세로줄의 1~7번째 가로줄(8번째면 백 킹이 체크라 빠진다).
 * 흑 킹이 h쪽인 245판(폰 b~f)과 그 좌우 거울 245판(흑 킹이 a쪽, 폰 c~g)을 모두 넣는다: 같은 점수의 칸은 수 만들기
 * 차례로 고르고 같은 세로줄이면 h쪽으로 재므로 거울 판을 따로 증명한다. 490판.
 * 위키백과 조건을 다 맞춘 더 넓은 판(13,720판)은 방법이 아직 다 이기지 못해 강의 범위 밖이다(docs/26 6절)
 */
export function lucenaDefinition(): RookEnding[] {
  const h = lucenaStarts(2, 1, 1, 8, 1, 7);
  return [...h, ...h.map(mirrorRook)];
}

/** 판의 좌우 거울(a↔h 세로줄) */
export function mirrorRook(s: RookEnding): RookEnding {
  const m = (i: number) => (i < 0 ? i : (i & ~7) | (7 - (i & 7)));
  return {
    ...s,
    wk: m(s.wk),
    wr: m(s.wr),
    bk: m(s.bk),
    br: m(s.br),
    p: m(s.p),
    queen: m(s.queen),
  };
}

/**
 * 필리도르 꼴의 시작 판(백 차례, 강의 「필리도르 자리」 네 가지): 백 킹이 흑 폰의 승급 칸, 흑 폰이 4번째 가로줄(셋째 줄 바로 위),
 * 흑 킹이 4번째 가로줄 이상(폰보다 백 쪽으로 앞서지 않음), 백 룩이 셋째 가로줄, 흑 룩은 아무 칸. 폰 a~h 모두.
 * 흑 킹이 체크인 판(놓일 수 없음)은 뺀다. 백 킹이 체크인 판은 넣는다. 흑 룩이 셋째 가로줄에 서거나 흑이 백 룩을 노리는 판은 「백 룩이 셋째 줄에서
 * 흑 킹을 막는다」가 깨져 뺀다(`keep`으로 넣어 재 볼 수 있다, docs/26 6절). 위키백과는 킹이 승급 칸 옆이거나 폰이 더 먼
 * 판도 필리도르 자리라 부르지만 이 방법으로는 지는 판이 남아 넣지 않는다(`kings`·`ranks`로 재 볼 수 있다).
 * `every`판마다 하나를 고른다(앞에서부터 `offset`번째부터)
 */
export function philidorStarts(
  every = 1,
  offset = 0,
  files: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7],
  kings: readonly (readonly [number, number])[] = [[0, 7]],
  /** 범위를 재는 도구용: 빼는 조건을 끈다(rank3 흑 룩 셋째 줄, attack 흑이 백 룩을 노림) */
  keep: { rank3?: boolean; attack?: boolean } = {},
  ranks: readonly number[] = [4],
): RookEnding[] {
  const out: RookEnding[] = [];
  let n = 0;
  for (const pf of files)
    for (const pr of ranks)
      for (const [kx, ky] of kings) {
        const wkf = pf + kx;
        if (wkf < 0 || wkf > 7) continue;
        for (let rf = 0; rf < 8; rf++)
          for (let bk = 0; bk < 64; bk++) {
            if (rankFor("w", bk) < 4) continue;
            for (let br = 0; br < 64; br++) {
              const s: RookEnding = {
                wk: ky * 8 + wkf,
                wr: 5 * 8 + rf,
                bk,
                br,
                p: (8 - pr) * 8 + pf,
                pawn: "b",
                turn: "w",
                queen: -1,
              };
              if (!sane(s)) continue;
              // 흑 룩이 백 룩과 같은 셋째 가로줄에 서거나, 흑이 백 룩을 노리면 백 룩이 그 줄을 지킨다는 조건이 깨진다
              if (!keep.rank3 && rankFor("w", br) === 3) continue;
              if (!keep.attack && attackedBy(s, s.wr, "b")) continue;
              // 흑 킹은 폰 옆이나 뒤(위키백과 그림은 폰 옆): 폰보다 백 쪽으로 앞선 판은 뺀다
              if (rankFor("w", bk) < pr) continue;
              if (n++ % every === offset) out.push(s);
            }
          }
      }
  return out;
}
