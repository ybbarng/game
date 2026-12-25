/**
 * 게임을 중간에 끝냈을 때(「그만하기」, 온라인 방 끝내기, 끝내기 투표) 모든 게임이 쓰는 글.
 * 끝까지 하지 않은 게임이라 승패나 이긴 소리와 함께 쓰지 않는다. 온라인 윷놀이·숫자야구 대결·은하는 함께 내거나
 * 여는 차례에 기다리던 사람이 하나뿐이면 그 사람이 진 것으로 끝나, 이 글 대신 결과를 보인다
 */

/** 상태 줄에 쓰는 문장 */
export const QUIT_STATUS = "게임을 중간에 끝냈어요.";

/** 결과 상자 제목(제목이라 마침표가 없다) */
export const QUIT_TITLE = QUIT_STATUS.slice(0, -1);

const stopped = new WeakMap<object, object>();

/**
 * 방장이 나간 뒤(`hostLeft`) 그릴 화면. 방장의 창이 그냥 닫히면 받은 화면은 하던 차례 그대로 남는다. 그대로 그리면
 * 「내 차례」와 가는 시계, 누를 수 있는 것이 남으므로, 방장이 「나가기」로 끝냈을 때와 같은 끝난 화면으로 바꾼다. 판이 끝난
 * 화면은 결과를 그대로 두고 「다음 판」만 없앤다.
 *
 * 스토어의 화면은 바꾸지 않는다. 내 연결만 끊긴 것이면 다시 이어져 하던 판을 이어 가고, 기록과 검증도 받은 화면을 쓴다
 */
export function viewAfterHost<
  V extends { readonly phase: string; readonly decision: unknown },
>(view: V, hostLeft: unknown, over: V["phase"]): V;
export function viewAfterHost<
  V extends { readonly phase: string; readonly decision: unknown },
>(view: V | null, hostLeft: unknown, over: V["phase"]): V | null;
export function viewAfterHost<
  V extends { readonly phase: string; readonly decision: unknown },
>(view: V | null, hostLeft: unknown, over: V["phase"]): V | null {
  if (view === null || !hostLeft || view.phase === over) return view;
  // 그릴 때마다 새로 만들면 화면이 바뀐 줄 알고 연출이 다시 돈다
  const kept = stopped.get(view) as V | undefined;
  if (kept) return kept;
  const shown: V =
    view.phase === "roundEnd"
      ? { ...view, decision: null }
      : { ...view, phase: over, decision: null, retired: true };
  // 판 게임은 둘 수 있는 수와 둘 수 없는 자리를 할 일과 따로 싣는다
  for (const key of ["legal", "forbidden"])
    if (key in shown) Object.assign(shown, { [key]: [] });
  stopped.set(view, shown);
  return shown;
}
