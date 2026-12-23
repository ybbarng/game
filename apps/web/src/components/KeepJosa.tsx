import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactNode,
} from "react";

import { glueParts } from "@/lib/bracket-josa";

/**
 * 닫는 괄호·낫표 뒤 조사와 숫자·단위 뒤 조사(「2.6%예요」), 가운뎃점·여는 괄호 앞, 한글 사이 붙임표 뒤(「위-오른쪽」), 카드 무늬 뒤(「◆A예요」), 기호 뒤(「✓예요」)에서 줄이
 * 바뀌지 않게 그리는 도우미(고정 규칙 3절 줄바꿈, `lib/bracket-josa.ts` `glueRanges`).
 * 배우기 글(`RichText`)과 같은 묶음을 큐브 강·보안 배우기처럼 `RichText`를 쓰지 않는 글과 큐브 경우·공식 이름 칸에도 붙인다.
 * 글자는 그대로다.
 */

/** 그릴 조각과 그 조각이 든 묶음 번호(밖은 -1) */
export type GlueItem = { glue: number; node: ReactNode };

/** 같은 묶음 번호로 이어진 조각을 줄바꿈 없는 묶음 하나로 감싼다. 묶음 밖 조각은 그대로 */
export function glueGroups(items: readonly GlueItem[]): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < items.length; ) {
    const item = items[i] as GlueItem;
    if (item.glue < 0) {
      out.push(<Fragment key={i}>{item.node}</Fragment>);
      i++;
      continue;
    }
    const start = i;
    const group: ReactNode[] = [];
    while (i < items.length && items[i]?.glue === item.glue) {
      group.push(<Fragment key={i}>{items[i]?.node}</Fragment>);
      i++;
    }
    out.push(
      <span key={start} className="whitespace-nowrap" data-keep-josa>
        {group}
      </span>,
    );
  }
  return out;
}

/**
 * JSX 글(보안 배우기·별 따기 배우기 본문처럼 글 속에 `<b>`·`<code>`가 섞인 것)의 글 마디마다 묶음을 넣는다. HTML 태그
 * 안으로는 내려가고, 컴포넌트(`<Mono>` 등)는 그대로 둔다. 괄호와 조사가 다른 마디에 갈린 꼴(`지문(<b>x</b>)를`)은 마디마다 「지문(」과 「)를」을 따로 묶는다
 */
export function keepJosaTree(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === "string")
      return glueParts(child).some((p) => p.glue >= 0) ? (
        <KeepJosa text={child} />
      ) : (
        child
      );
    if (
      isValidElement<{ children?: ReactNode }>(child) &&
      (typeof child.type === "string" || child.type === Fragment) &&
      child.props.children !== undefined
    )
      return cloneElement(child, undefined, keepJosaTree(child.props.children));
    return child;
  });
}

/** 문단·목록을 감싸 안의 글 마디마다 묶음을 넣는다(`keepJosaTree`) */
export function KeepJosaTree({ children }: { children: ReactNode }) {
  return <>{keepJosaTree(children)}</>;
}

/** 날글 하나를 묶음을 넣어 그린다 */
export function KeepJosa({ text }: { text: string }) {
  return (
    <>
      {glueGroups(glueParts(text).map((p) => ({ glue: p.glue, node: p.text })))}
    </>
  );
}
