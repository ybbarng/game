/**
 * 마지막 요청만 돌린다(타이머 섞기, 2026-12-14).
 *
 * 섞기 워커는 받은 일을 차례로 끝까지 한다. 「다음 섞기」를 여러 번 누르거나 블라인드를 켰다 끄면 버릴 섞기까지
 * 줄을 서서, 마지막 섞기가 그것들을 모두 기다렸다(3×3 무작위 상태 섞기는 씨앗에 따라 몇 ms에서 1초 넘게 걸린다).
 * 이 도우미는 한 번에 하나만 돌리고, 도는 동안 온 요청은 마지막 것 하나만 남겨 도는 일이 끝나면 그것을 돌린다.
 * 건너뛴 요청과 밀려난 요청의 결과는 알리지 않는다. 그래서 기다림은 많아야 「도는 일 하나 + 마지막 요청」이다.
 */
export function latestRequest<A, R>(
  run: (arg: A) => Promise<R>,
): (arg: A, onDone: (result: R) => void, onFail: () => void) => void {
  interface Job {
    arg: A;
    onDone: (result: R) => void;
    onFail: () => void;
  }
  let running = false;
  let waiting: Job | null = null;

  const start = (job: Job): void => {
    running = true;
    const finish = (report: () => void): void => {
      running = false;
      const next = waiting;
      if (next) {
        // 도는 동안 새 요청이 왔다: 이 결과는 버리고 마지막 요청을 돌린다
        waiting = null;
        start(next);
        return;
      }
      report();
    };
    let promise: Promise<R>;
    try {
      promise = run(job.arg);
    } catch (e) {
      promise = Promise.reject(e);
    }
    promise.then(
      (result) => finish(() => job.onDone(result)),
      () => finish(job.onFail),
    );
  };

  return (arg, onDone, onFail) => {
    const job = { arg, onDone, onFail };
    if (running) waiting = job;
    else start(job);
  };
}
