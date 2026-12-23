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
  // 약속 자체를 돌려주면 `await`가 새 게임까지 기다리므로 감싼다.
  return { next };
}
