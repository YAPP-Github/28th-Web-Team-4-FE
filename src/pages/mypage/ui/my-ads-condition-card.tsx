'use client';

import { useState, type JSX } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { useUpdateMyOnboardingTag } from '@/pages/mypage/api/use-update-my-onboarding-tag';
import { createUpdateOnboardingTagRequest } from '@/pages/mypage/lib/create-update-onboarding-tag-request';
import type { MyAdsConditionEditValues } from '@/pages/mypage/model/my-ads-condition-edit';
import type { ApiResponseMyOnboardingTagResponse } from '@/shared/api/generated/types.gen';
import { myOnboardingTagQueryKey } from '@/shared/lib/query-keys';
import { Badge } from '@/shared/ui/badge';
import { Flex } from '@/shared/ui/layout/flex';
import { Stack } from '@/shared/ui/layout/stack';
import { Modal } from '@/shared/ui/modal';
import { Text } from '@/shared/ui/text';
import { showToast } from '@/shared/ui/toast';

import {
  createMyAdsConditionEditValues,
  MyAdsConditionEditModal,
} from './my-ads-condition-edit-modal';
import { MyAdsConditionResetModal } from './my-ads-condition-reset-modal';

const ADS_CONDITION_UPDATE_TOAST_ID = 'ads-condition-update-success';
const ADS_CONDITION_UPDATE_TOAST_TIMEOUT = 3_000;

type MyAdsConditionCardProps = {
  tags: readonly string[];
};

function formatTag(tag: string): string {
  return tag.startsWith('#') ? tag : `#${tag}`;
}

export function MyAdsConditionCard({ tags }: MyAdsConditionCardProps): JSX.Element {
  const [activeModal, setActiveModal] = useState<'edit' | 'reset' | null>(null);
  /** 수정하기로 새로 열 때만 바뀌어, 이전에 저장하지 않은 입력을 버린다. */
  const [editSession, setEditSession] = useState(0);
  const queryClient = useQueryClient();
  const updateMutation = useUpdateMyOnboardingTag();

  const handleEditOpenChange = (open: boolean): void => {
    // 저장 중에는 취소 버튼처럼 Esc·바깥 클릭으로도 닫지 않아 저장 결과를 놓치지 않게 한다.
    if (updateMutation.isPending) {
      return;
    }

    if (open) {
      updateMutation.reset();
      setEditSession((currentSession) => currentSession + 1);
    }

    setActiveModal(open ? 'edit' : null);
  };

  const handleSave = (values: MyAdsConditionEditValues): void => {
    updateMutation.mutate(
      { body: createUpdateOnboardingTagRequest(values) },
      {
        onSuccess: ({ data: updatedTag }) => {
          queryClient.setQueryData<ApiResponseMyOnboardingTagResponse>(
            myOnboardingTagQueryKey,
            (currentResponse) =>
              currentResponse ? { ...currentResponse, data: updatedTag } : currentResponse,
          );
          showToast({
            id: ADS_CONDITION_UPDATE_TOAST_ID,
            description: '저장했어요',
            timeout: ADS_CONDITION_UPDATE_TOAST_TIMEOUT,
            type: 'success',
          });
          setActiveModal(null);
        },
      },
    );
  };

  return (
    <Stack
      as="section"
      aria-labelledby="my-ads-condition-title"
      className="bg-surface-lowest gap-020 px-030 py-024 w-full rounded-[var(--radius-l)]"
    >
      <Stack className="gap-002 h-048 w-full">
        <Text
          as="h2"
          id="my-ads-condition-title"
          variant="heading-lg"
          className="text-text-highest"
        >
          내 광고 조건
        </Text>
        <Text as="p" variant="body-xl" className="text-text-low">
          온보딩에서 입력한 조건이에요
        </Text>
      </Stack>
      <Flex className="gap-008 w-full flex-wrap items-start">
        {tags.map((tag) => (
          <Badge key={tag} frame="indicator" tone="orange" size="m">
            {formatTag(tag)}
          </Badge>
        ))}
      </Flex>
      <Modal.Root open={activeModal === 'edit'} onOpenChange={handleEditOpenChange}>
        <Modal.Trigger
          render={
            <button
              type="button"
              className="typo-body-xl bg-btn-sub-low text-text-default border-btn-sub-selected focus-visible:outline-sys-primary-default h-036 px-020 py-008 w-full cursor-pointer rounded-[var(--radius-s)] border transition-opacity outline-none hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 active:opacity-100"
            >
              수정하기
            </button>
          }
        />
        <MyAdsConditionEditModal
          key={editSession}
          initialValues={createMyAdsConditionEditValues(tags)}
          isPending={updateMutation.isPending}
          error={updateMutation.error}
          onSave={handleSave}
          onStartOver={() => setActiveModal('reset')}
        />
      </Modal.Root>
      <Modal.Root
        open={activeModal === 'reset'}
        onOpenChange={(open) => setActiveModal(open ? 'reset' : 'edit')}
      >
        <MyAdsConditionResetModal />
      </Modal.Root>
    </Stack>
  );
}
