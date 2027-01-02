/** 시험이 소스를 글로 읽을 때 쓰는 꼴(vitest가 풀어 준다) */
declare module "*?raw" {
  const text: string;
  export default text;
}
