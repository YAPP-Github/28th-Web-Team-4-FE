'use client';

import { useState, type FormEventHandler } from 'react';
import { trackClientEvent } from '@/shared/lib/analytics/track-client';
import { markRecommendEntry } from '@/shared/lib/analytics/recommend-entry';
import { useRouter } from 'next/navigation';
import { createSerializer, parseAsString } from 'nuqs';

const serializeRecommendOnboardingHref = createSerializer({
  serviceName: parseAsString,
});

export function useHomeServiceNameForm() {
  const router = useRouter();
  const [serviceName, setServiceName] = useState('');
  const normalizedServiceName = serviceName.trim();

  const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();

    if (!normalizedServiceName) {
      return;
    }

    trackClientEvent('home_feature_selected', {
      feature: 'recommendation',
      placement: 'finder',
      service_name_prefilled: true,
    });
    markRecommendEntry();
    router.push(
      serializeRecommendOnboardingHref('/recommend', {
        serviceName: normalizedServiceName,
      }),
    );
  };

  return {
    canSubmit: normalizedServiceName.length > 0,
    handleSubmit,
    serviceName,
    setServiceName,
  };
}
