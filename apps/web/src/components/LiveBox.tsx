import { Fragment, type Key, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * 나중에 나오는 글(고른 답이 맞았는지, 결과, 연결 알림)을 화면 읽기 도구에 알리는 상자. 글과 함께 새로 생긴 상자는 읽지
 * 않는 도구가 있어, 알릴 것이 없을 때도 빈 채로 두고 글만 넣는다. 비었을 때는 자리도 앞뒤 틈(`gap`)도 만들지 않는다.
 * - `turn`(몇 번째로 고른 것인지, 어느 보기인지)이 바뀌면 같은 글도 새로 넣어, 또 틀린 것도 알린다
 * - `partly`면 바뀐 조각만 읽는다. 알림 여럿이나 단추, 표 수가 함께 든 상자에 쓴다. 아니면 하나만 바뀌어도 통째로 읽는다
 *
 * 판의 상태 줄(`role="status"`)은 화면마다 하나라 `aria-live`로 둔다
 */
export function LiveBox({
  turn = null,
  partly = false,
  className,
  children,
}: {
  turn?: Key | null | undefined;
  partly?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      aria-live="polite"
      aria-atomic={!partly}
      data-live-box
      className={cn("empty:absolute empty:size-0", className)}
    >
      <Fragment key={turn}>{children}</Fragment>
    </div>
  );
}
