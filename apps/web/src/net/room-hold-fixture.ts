import type { Locks } from "./room-hold";

/** 시험용 Web Locks. 이름마다 하나만 잡고, 놓으면 기다리던 차례대로 잡는다 */
export function memoryLocks(): Locks {
  const queues = new Map<string, Promise<unknown>>();
  const request = async (
    name: string,
    { signal }: LockOptions,
    granted: LockGrantedCallback<unknown>,
  ) => {
    const before = queues.get(name) ?? Promise.resolve();
    let finish = () => {};
    const mine = new Promise<void>((resolve) => {
      finish = resolve;
    });
    queues.set(
      name,
      before.then(() => mine),
    );
    try {
      await new Promise<void>((resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason));
        void before.then(() => resolve());
      });
      return await granted({ name, mode: "exclusive" });
    } finally {
      finish();
    }
  };
  return { request: request as Locks["request"] };
}
