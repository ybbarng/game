/**
 * 연결이 바뀌어 돌아온 참가자를 방장이 다시 맞아 준다: 서명한 환영(`welcome`)과 놓친 것을 보내는 일이다. 여기서는 방장이
 * 환영에 서명하는 데 오래 걸린다. 참가자는 `sign`을 부를 때까지 환영을 받지 못하고, 그사이 방장이 보낸 것은 먼저
 * 닿는다. `asked`는 그 뒤 입장 요청이 왔는지다
 */
export function slowWelcome(host: object): {
  asked(): boolean;
  sign(): void;
} {
  const { identity } = host as { identity: Promise<unknown> };
  let asked = false;
  let sign = () => {};
  const signing = new Promise<void>((resolve) => {
    sign = resolve;
  });
  Object.defineProperty(host, "identity", {
    get: () => {
      asked = true;
      return signing.then(() => identity);
    },
  });
  return { asked: () => asked, sign };
}
