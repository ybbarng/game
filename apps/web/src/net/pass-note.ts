import type { PartySnapshot } from "@game/fair-play";

/** 하트: 마지막 판에서 넘기려고 고른 자리와 건넨 자리. 탭 저장소가 꽉 차도 남는 작은 칸에 적는다 */
export interface PassNote {
  deal: number;
  /** 마지막에 고른 것까지 `PICKS_KEPT`개 */
  picked: number[][];
  /** 그 앞에 고른 것이 더 있다 */
  cut?: true;
  given?: number[];
  /** 건넨 기기 */
  to?: number;
}

type Snapshots = Record<number, PartySnapshot>;

const PICKS_KEPT = 3;

const lastFirst = (snapshots: Snapshots) =>
  Object.entries(snapshots)
    .map(([deal, snap]) => [Number(deal), snap] as const)
    .sort(([a], [b]) => b - a);

/**
 * 작은 칸에 적을 것. 아직 고르지 않은 판도 적어, 새로고침한 뒤 그 판부터는 온전히 남겼다는 것을 안다. 하트가 아니거나, 앞서
 * 잃어 남은 것이 맞는지 모르면 없다
 */
export function passNoteOf(snapshots: Snapshots): PassNote | undefined {
  for (const [deal, snap] of lastFirst(snapshots)) {
    const { picked, given, givenTo, passKept } = snap;
    if (picked === undefined) continue;
    if (passKept === "lost") return;
    return {
      deal,
      picked: picked.slice(-PICKS_KEPT),
      ...(picked.length > PICKS_KEPT || passKept === "cut"
        ? { cut: true as const }
        : {}),
      ...(given ? { given } : {}),
      ...(givenTo !== undefined ? { to: givenTo } : {}),
    };
  }
}

/** 이 판의 기록이 작은 칸에 없을 때 얼마나 믿을 수 있나 */
function keptWithout(
  { picked, passKept }: PartySnapshot,
  isLater: boolean,
  { unsaved, noteLost }: { unsaved: boolean; noteLost: boolean },
): PartySnapshot["passKept"] {
  // 하트가 아니면 고른 칸이 없다
  if (picked === undefined || passKept === "lost") return passKept;
  // 뒤 판의 것이 칸을 차지한 앞 판이면 남긴 것이 낡았을 수 있다
  if (!isLater) return unsaved ? "lost" : (passKept ?? "whole");
  if (noteLost || (unsaved && picked.length > 0)) return "lost";
  return passKept ?? "whole";
}

/** 새로고침한 뒤 남긴 판에 작은 칸의 것을 옮긴다. 판은 앞서 남긴 것이라 낡았을 수 있고, 작은 칸은 늘 마지막 것이다 */
export function withPassNote(
  snapshots: Snapshots,
  note: PassNote | undefined,
  lost: { unsaved: boolean; noteLost: boolean },
): Snapshots {
  const out: Snapshots = {};
  for (const [deal, snap] of lastFirst(snapshots)) {
    if (deal !== note?.deal) {
      const passKept = keptWithout(snap, deal > (note?.deal ?? 0), lost);
      out[deal] = { ...snap, ...(passKept ? { passKept } : {}) };
      continue;
    }
    const { given: _, givenTo: _to, ...rest } = snap;
    out[deal] = {
      ...rest,
      picked: note.picked,
      ...(note.given ? { given: note.given } : {}),
      ...(note.to !== undefined ? { givenTo: note.to } : {}),
      passKept: note.cut ? "cut" : "whole",
    };
  }
  return out;
}
