import { nameNoteAt } from "@/lib/bracket-josa";
import { KeepJosa } from "./KeepJosa";

/**
 * 이름만 놓이는 칸(동작·공식·상황 이름)의 글. 이름 끝에 빈칸이 든 괄호 풀이가 붙으면 풀이 앞에서 줄을 바꿀 수 있고,
 * 풀이는 한 덩이로 내려간다(「뒤 살짝 보기 / (누르는 동안)」). 풀이가 칸보다 길 때만 그 안에서 줄을 바꾼다.
 * 문장 속 이름은 `KeepJosa`로 그린다(여는 괄호를 앞말과 묶는다). Cubie 앱은 `TextWrap.keepName`이 같은 자리에서 나눈다
 */
export function KeepName({ text }: { text: string }) {
  const at = nameNoteAt(text);
  if (at < 0) return <KeepJosa text={text} />;
  return (
    <>
      <KeepJosa text={text.slice(0, at)} />
      <span className="inline-block" data-name-note>
        <KeepJosa text={text.slice(at)} />
      </span>
    </>
  );
}
