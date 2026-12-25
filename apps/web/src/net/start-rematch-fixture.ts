/** 시험용: 한 판 더를 누르고, 방장이 새 게임을 준비해 새 약속을 기다리기 시작할 때까지 기다린다 */
import type { LobbyState } from "./protocol";

/**
 * 대국이 비는 것(`match === null`)은 새 비밀 값의 약속을 계산하기 전이라, 그것만 보고 시계를 감거나 방장을
 * 새로고침하면 기기 속도에 따라 결과가 달라진다. 준비를 마치고 알리는 대기실 정보를 기다린다.
 */
export async function startRematch<T>(host: {
  readonly match: unknown;
  onLobby(listener: (lobby: LobbyState) => void): () => void;
  rematch(): Promise<T>;
}): Promise<{ next: Promise<T> }> {
  let next!: Promise<T>;
  await new Promise<void>((resolve) => {
    const off = host.onLobby(() => {
      if (host.match !== null) return;
      off();
      resolve();
    });
    next = host.rematch();
  });
  // 준비하는 중에 시험이 끝나 방을 닫으면 시작을 그만둔다
  next.catch(() => {});
  // 약속 자체를 돌려주면 `await`가 새 게임까지 기다리므로 감싼다.
  return { next };
}

/**
 * 이 자리 사람의 새 약속이 방장에게 닿았는가. 시계를 30초 감아 다른 사람을 두고 시작하게 할 때, 남을 사람마다 먼저 본다.
 * 앞 게임 검증을 마쳐야 약속을 내므로, 느린 기기에서는 이 사람까지 자리를 잃을 수 있다
 */
export function recommitted(host: unknown, seat: number): boolean {
  const { guests } = host as { guests: Map<number, { commit: string }> };
  return (guests.get(seat)?.commit ?? "") !== "";
}
