import type { ClaimsResolved } from "./claim";
import type { ClaimHub } from "./claim-hub";
import type { Transport } from "./transport";

/**
 * 시험용 고친 방장: 이제부터 발표마다 판 번호를 `by`만큼 부풀려 모든 청구를 「늦음」으로 버린다. 엔진에도 넣지 않아 판 끝
 * 기록이 발표와 어긋나지 않는다
 */
export function inflateBoards(
  // biome-ignore lint/suspicious/noExplicitAny: 화면 모양은 게임마다 다르다
  hub: ClaimHub<any> | null,
  by: number,
): void {
  const { options } = hub as unknown as {
    options: { transport: Transport; apply?: unknown };
  };
  const { transport } = options;
  options.apply = () => {};
  options.transport = {
    ...transport,
    send: (message, to) => {
      const m = message as ClaimsResolved;
      transport.send(
        m.kind === "claims-resolved"
          ? {
              ...m,
              at: m.at + by,
              entries: m.entries.map(({ claim }) => ({
                claim,
                outcome: { status: "ignored", reason: "stale" },
              })),
            }
          : message,
        to,
      );
    },
  };
}
