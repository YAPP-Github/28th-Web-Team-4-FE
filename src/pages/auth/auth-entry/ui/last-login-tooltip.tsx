'use client';

// 마지막으로 사용한 로그인 버튼 위에 표시하는 안내 말풍선.
import type { JSX, ReactNode } from 'react';

import { Tooltip } from '@/shared/ui/tooltip';

// 디자인상 말풍선 아래쪽이 버튼 위쪽 경계와 3px 겹친다.
const TOOLTIP_OFFSET_PX = -3;

type LastLoginTooltipProps = {
  children: ReactNode;
  id: string;
  visible: boolean;
};

/**
 * 버튼을 감싸고 `visible`일 때만 말풍선을 띄운다. 레이아웃과 클릭에는 영향을 주지 않는다.
 * 버튼에는 호출부에서 같은 `id`를 `aria-describedby`로 연결한다.
 */
export function LastLoginTooltip({ children, id, visible }: LastLoginTooltipProps): JSX.Element {
  return (
    <Tooltip.Root offset={TOOLTIP_OFFSET_PX} strategy="absolute" allowFlip={false}>
      <Tooltip.Anchor className="w-full">{children}</Tooltip.Anchor>
      {visible ? (
        <Tooltip.Content
          id={id}
          role="tooltip"
          className="bg-surface-highest pointer-events-none z-20"
          arrowClassName="bg-surface-highest"
        >
          마지막으로 로그인한 수단이에요
        </Tooltip.Content>
      ) : null}
    </Tooltip.Root>
  );
}
