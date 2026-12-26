/** 이만큼(ms) 쉬지 않고 계산했으면 차례를 넘긴다 */
export const BREATHE_EVERY = 50;

/**
 * 오래 도는 계산이 화면에 차례를 넘긴다. 도는 자리마다 부르면 `BREATHE_EVERY`가 지났을 때만 쉰다.
 * `setTimeout`은 가려진 탭에서 1초(5분 뒤에는 1분)에 한 번으로 늦춰져, 다른 탭을 보는 동안 검사가 멈춘 듯 늘어진다.
 * `MessageChannel`은 늦춰지지 않는다
 */
export function breather(
  now: () => number = () => performance.now(),
): () => Promise<void> {
  let last = now();
  return async () => {
    if (now() - last < BREATHE_EVERY) return;
    await new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        // 닫지 않으면 터미널 검사기가 끝나지 않는다
        port1.close();
        resolve();
      };
      port2.postMessage(null);
    });
    last = now();
  };
}
