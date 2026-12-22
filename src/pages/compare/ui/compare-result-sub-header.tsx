import type { JSX, ReactNode } from 'react';

import { Box } from '@/shared/ui/layout/box';
import { Flex } from '@/shared/ui/layout/flex';
import { HStack } from '@/shared/ui/layout/h-stack';
import { Text } from '@/shared/ui/text';

import { CompareResultSubHeaderInfoPopover } from './compare-result-sub-header-info-popover';

type CompareResultSubHeaderProps = {
  action: ReactNode;
  info?: ReactNode;
  title?: string;
};

export function CompareResultSubHeader({
  action,
  info = <CompareResultSubHeaderInfoPopover />,
  title = '선택한 채널별 특징과 성과를 비교한 결과예요',
}: CompareResultSubHeaderProps): JSX.Element {
  return (
    <Box className="bg-surface-lowest border-outline-low min-h-072 px-016 py-016 sm:px-032 w-full shrink-0 border-y lg:px-120 lg:py-0">
      <Flex className="gap-016 lg:min-h-072 w-full max-w-[1200px] flex-col lg:mx-auto lg:flex-row lg:items-center lg:justify-between">
        <HStack className="gap-006 max-w-full min-w-0">
          <Text
            as="h1"
            variant="heading-lg"
            className="text-text-highest min-w-0 [overflow-wrap:anywhere] break-keep"
          >
            {title}
          </Text>
          {info}
        </HStack>
        {action}
      </Flex>
    </Box>
  );
}
