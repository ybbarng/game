/**
 * 무거운 계산을 웹 워커에 맡기는 틀(컴퓨터 수 `game/bot-runner.ts`, 다시 보기 해설 `review/use-step-review.ts`).
 *
 * 워커에는 `{ id, ...일 }`을 보내고 `{ id, ...답 }`이나 `{ id, error }`를 받는다. 워커는 받은 차례로 하나씩 센다.
 * 워커를 만들 수 없거나 죽으면 남은 일부터 그 뒤의 모든 일을 `inline`으로 화면 스레드에서 센다. 넘길 수 없는
 * 모양의 일(복사할 수 없는 값)도 그렇게 센다. 답은 늘 비동기로 온다
 */
export interface JobWorker<Payload extends object, Result extends object> {
  /** `signal`이 끊기면 계산을 버리고 이름이 AbortError인 오류로 거절한다 */
  run(
    payload: Payload,
    inline: () => Promise<Result>,
    signal?: AbortSignal,
  ): Promise<Result>;
}

export type JobMessage<Payload extends object> = Payload & { id: number };
export type JobReply<Result extends object> =
  | (Result & { id: number })
  | { id: number; error: string };

interface Job<Payload, Result> {
  payload: Payload;
  inline: () => Promise<Result>;
  resolve: (result: Result) => void;
  reject: (err: unknown) => void;
}

/** `spawn`에는 번들러가 알아보는 모양(`new Worker(new URL(…, import.meta.url))`)을 그대로 적는다 */
export function createJobWorker<Payload extends object, Result extends object>(
  spawn: () => Worker,
): JobWorker<Payload, Result> {
  let worker: Worker | null = null;
  /** 워커를 만들 수 없거나 워커가 죽었다. 그 뒤로는 화면 스레드에서 센다 */
  let broken = false;
  let nextId = 1;
  /** 워커에 보내 답을 기다리는 일 */
  const jobs = new Map<number, Job<Payload, Result>>();

  const runInline = (job: Job<Payload, Result>) => {
    job.inline().then(job.resolve, job.reject);
  };

  const ensureWorker = (): Worker | null => {
    if (worker || broken) return worker;
    try {
      const created = spawn();
      created.onmessage = (event: MessageEvent<JobReply<Result>>) => {
        const reply = event.data;
        const job = jobs.get(reply.id);
        if (!job) return;
        jobs.delete(reply.id);
        if ("error" in reply) job.reject(new Error(reply.error));
        else {
          const { id: _id, ...result } = reply;
          job.resolve(result as unknown as Result);
        }
      };
      created.onerror = (event) => {
        // 워커 파일을 못 불러왔거나 워커가 죽었다: 남은 일은 화면 스레드에서 센다.
        event.preventDefault();
        broken = true;
        created.terminate();
        if (worker === created) worker = null;
        for (const [id, job] of [...jobs]) {
          jobs.delete(id);
          runInline(job);
        }
      };
      worker = created;
    } catch {
      broken = true;
    }
    return worker;
  };

  const post = (id: number, job: Job<Payload, Result>) => {
    const target = ensureWorker();
    if (target)
      try {
        target.postMessage({
          ...job.payload,
          id,
        } satisfies JobMessage<Payload>);
        return;
      } catch {
        // 넘길 수 없는 모양이면(복사할 수 없는 값) 여기서 센다.
      }
    jobs.delete(id);
    runInline(job);
  };

  /** 계산을 버린다. 워커가 그 일을 세는 중일 수 있으니 워커를 끝내고, 남은 일은 새 워커에 다시 보낸다 */
  const cancel = (id: number) => {
    jobs.delete(id);
    if (!worker) return;
    worker.terminate();
    worker = null;
    for (const [rest, job] of [...jobs]) post(rest, job);
  };

  return {
    run(payload, inline, signal) {
      if (signal?.aborted) return Promise.reject(abortError());
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const job: Job<Payload, Result> = { payload, inline, resolve, reject };
        jobs.set(id, job);
        signal?.addEventListener(
          "abort",
          () => {
            if (!jobs.has(id)) return;
            cancel(id);
            reject(abortError());
          },
          { once: true },
        );
        post(id, job);
      });
    },
  };
}

function abortError(): Error {
  const err = new Error("계산을 버렸다");
  err.name = "AbortError";
  return err;
}

export const isAbort = (err: unknown): boolean =>
  err instanceof Error && err.name === "AbortError";
