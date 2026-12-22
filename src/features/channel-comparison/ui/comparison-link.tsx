'use client';

import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Link, { useLinkStatus } from 'next/link';
import { Button } from '@/shared/ui/button';
import { ctaButtonVariants } from '@/shared/ui/button/cta-button';
import { standardButtonVariants } from '@/shared/ui/button/standard-button';
import { cn } from '@/shared/ui/cn';
import {
  prefetchChannelComparison,
  type ComparisonAuthScope,
} from '@/features/channel-comparison/api/channel-comparison-query-options';
import type { ComparisonEntryPoint } from '@/features/channel-comparison/model/analytics';
import {
  createChannelComparisonHref,
  isComparisonSelectionComplete,
  normalizeComparisonChannelIds,
} from '@/features/channel-comparison/model/channel-comparison-query';
import { startComparisonAttempt } from '@/features/channel-comparison/model/comparison-attempt';
import { useComparisonCancellation } from '@/features/channel-comparison/model/use-comparison-tracking';

type ComparisonLinkProps = {
  authScope: ComparisonAuthScope | null;
  channelIds: readonly string[];
  entryPoint: ComparisonEntryPoint;
  onboardingId?: string;
  children: ReactNode;
  label: string;
};

const compareButton = { frame: 'button', tone: 'secondary', size: 'm' } as const;
const recommendButton = { frame: 'cta', tone: 'primary' } as const;

function ComparisonLinkContent({ children, label }: { children: ReactNode; label: string }) {
  const { pending } = useLinkStatus();
  return (
    <span aria-busy={pending || undefined} data-pending={pending || undefined}>
      {pending ? (
        '비교 결과로 이동 중...'
      ) : (
        <>
          <span className="sr-only">{label}</span>
          <span aria-hidden="true">{children}</span>
        </>
      )}
    </span>
  );
}

export function ComparisonLink({
  authScope,
  channelIds,
  entryPoint,
  onboardingId,
  children,
  label,
}: ComparisonLinkProps) {
  const client = useQueryClient();
  useComparisonCancellation(client);
  const isCompare = entryPoint === 'compare';
  const className = isCompare ? 'h-[44px] w-full max-w-[320px]' : 'h-[50px] w-full';
  if (!isComparisonSelectionComplete(channelIds)) {
    return (
      <Button
        {...(isCompare ? compareButton : recommendButton)}
        className={className}
        aria-label={label}
        disabled
      >
        {children}
      </Button>
    );
  }

  const input = {
    channelIds: normalizeComparisonChannelIds(channelIds),
    onboardingId: onboardingId ?? null,
  };
  const href = createChannelComparisonHref(input.channelIds, { onboardingId });
  return (
    <Link
      href={href}
      className={cn(
        isCompare ? standardButtonVariants(compareButton) : ctaButtonVariants(recommendButton),
        className,
        'has-[[data-pending=true]]:cursor-wait',
      )}
      onNavigate={() => {
        startComparisonAttempt(client, input, entryPoint, performance.now());
        if (authScope !== null) {
          void prefetchChannelComparison(client, input, authScope);
        }
      }}
    >
      <ComparisonLinkContent label={label}>{children}</ComparisonLinkContent>
    </Link>
  );
}
