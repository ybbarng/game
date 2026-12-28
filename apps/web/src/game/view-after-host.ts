import type { HostLeft } from "@/net/audit-text";
import { useFairBar } from "@/net/fair-bar";

import { haltedView, type StopKit, stoppedView } from "./stopped-view";

interface Shown<View> {
  view: View | null;
  hostLeft: HostLeft | false;
  /** 아직 보이지 않은 장면. 장면을 바로 보이는 게임(원카드)에는 없다 */
  queue?: readonly unknown[];
}
type AnyView = { readonly phase: string; readonly decision: unknown };

/** 받은 화면마다 한 번만 만든다. 그릴 때마다 새로 만들면 화면으로 셈한 것(`useMemo`)을 매번 다시 센다 */
const made = new WeakMap<object, object>();
const halted = new WeakMap<object, object>();
function once<View extends object>(
  kept: WeakMap<object, object>,
  view: View,
  make: () => View,
): View {
  const shown = (kept.get(view) as View | undefined) ?? make();
  kept.set(view, shown);
  return shown;
}

/**
 * 방장이 나간 뒤 그릴 화면. 방장의 창이 그냥 닫히면 끝 화면이 오지 않아 받은 화면은 하던 차례에 멈춘다. 하던 판은
 * 중간에 끝낸 화면(`stoppedView`)으로 바꾸고, 판이 끝난 화면은 결과를 두고 「다음 판」만 없앤다.
 *
 * 받았지만 아직 보이지 않은 장면이 있으면 기다린다. 방장이 마지막 수를 두고 바로 나가면 그 안에 제대로 끝난 화면이 있다
 */
export function viewAfterHost<View extends AnyView>(
  kit: StopKit<View>,
  { view, hostLeft, queue = [] }: Shown<View>,
): View | null {
  if (!view || !hostLeft || queue.length > 0 || kit.isOver(view)) return view;
  return once(made, view, () =>
    view.phase === "roundEnd"
      ? { ...view, decision: null }
      : stoppedView(kit, view),
  );
}

/** 문제를 찾아 멈춘 판의 화면. 판이 끝난 화면은 결과를 그대로 둔다 */
export function viewWhenHalted<View extends AnyView>(
  kit: StopKit<View>,
  view: View | null,
): View | null {
  if (!view || view.phase === "roundEnd" || kit.isOver(view)) return view;
  return once(halted, view, () => haltedView(view));
}

/**
 * 게임 화면이 그릴 화면. 방장이 나갔으면 `viewAfterHost`, 암호화방이 문제를 찾아 멈췄으면(`incident`) `viewWhenHalted`다.
 * 저장소의 화면은 바꾸지 않는다: 내 연결만 끊긴 것이면 다시 이어져 하던 판을 이어 가고, 기록과 검증도 받은 화면을 쓴다.
 * 장면이 바뀌었는지 보는 연출과 잠금에는 이것이 아니라 저장소의 `view`나 `seq`를 넘긴다
 */
export function useViewAfterHost<View extends AnyView>(
  kit: StopKit<View>,
  useStore: <T>(select: (state: Shown<View>) => T) => T,
): View | null {
  const stopped = useFairBar((s) => s.fair && s.incident !== null);
  const view = useStore((state) => viewAfterHost(kit, state));
  return stopped ? viewWhenHalted(kit, view) : view;
}
