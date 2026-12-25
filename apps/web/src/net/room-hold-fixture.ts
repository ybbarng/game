import type { Locks } from "./room-hold";

/** 시험용 Web Locks. 이름마다 하나만 잡고, 놓으면 기다리던 차례대로 잡는다 */
export function memoryLocks(): Locks {
  const queues = new Map<string, Promise<unknown>>();
  /** 이름마다 잡고 있거나 기다리는 수 */
  const users = new Map<string, number>();
  const request = async (
    name: string,
    { signal, ifAvailable }: LockOptions,
    granted: LockGrantedCallback<unknown>,
  ) => {
    const count = users.get(name) ?? 0;
    if (ifAvailable && count > 0) return granted(null);
    users.set(name, count + 1);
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
      users.set(name, (users.get(name) ?? 1) - 1);
      finish();
    }
  };
  return { request: request as Locks["request"] };
}
