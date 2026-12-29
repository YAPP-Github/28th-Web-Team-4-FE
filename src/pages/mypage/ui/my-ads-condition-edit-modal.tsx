'use client';

import { useState, type JSX, type ReactNode } from 'react';
import { Field } from '@base-ui/react/field';
import { RotateCcw } from 'lucide-react';

import {
  CAMPAIGN_PERIOD_OPTION_LIST,
  CATEGORY_OPTION_LIST,
  SERVICE_TYPE_OPTION_LIST,
  type BudgetRange,
} from '@/features/ad-onboarding/model/common-onboarding-options';
import {
  clampBudgetMaxAmount,
  clampBudgetMinAmount,
  commitBudgetInputValue,
  getBudgetInputValue,
  isBudgetRangeEmpty,
  snapBudgetAmount,
} from '@/features/ad-onboarding/lib/budget-snap';
import type { BudgetInputRange } from '@/features/ad-onboarding/model/budget-range-input';
import {
  AD_GOAL_OPTION_LIST,
  AGE_RANGE_OPTION_LIST,
  type AgeRangeId,
} from '@/features/ad-onboarding/model/recommend-onboarding-options';
import { isAgeRangeOptionDisabled } from '@/features/ad-onboarding/model/recommend-onboarding-rules';
import { BudgetRangeControl } from '@/features/ad-onboarding/ui/questions/common/budget/budget-range-control';
import { getApiErrorMessage } from '@/shared/api/api-error';
import {
  AGE_RANGE_VALUES_BY_LABEL,
  DEFAULT_MY_ADS_CONDITION_EDIT_VALUES,
  type MyAdsConditionEditValues,
} from '@/pages/mypage/model/my-ads-condition-edit';
import { Button } from '@/shared/ui/button';
import { Dropdown, type DropdownOption } from '@/shared/ui/dropdown';
import { Flex } from '@/shared/ui/layout/flex';
import { HStack } from '@/shared/ui/layout/h-stack';
import { Stack } from '@/shared/ui/layout/stack';
import { VStack } from '@/shared/ui/layout/v-stack';
import { Modal } from '@/shared/ui/modal';
import { Select } from '@/shared/ui/select';
import { Text } from '@/shared/ui/text';

const CATEGORY_OPTIONS = toDropdownOptions(CATEGORY_OPTION_LIST);
const SERVICE_TYPE_OPTIONS = toDropdownOptions(SERVICE_TYPE_OPTION_LIST);
const WEB_AD_GOAL_OPTIONS = toAdGoalOptions(AD_GOAL_OPTION_LIST.slice(0, 5));
const APP_AD_GOAL_OPTIONS = toAdGoalOptions(AD_GOAL_OPTION_LIST);
const CAMPAIGN_PERIOD_OPTIONS = toDropdownOptions(
  CAMPAIGN_PERIOD_OPTION_LIST.map((option) => ({
    ...option,
    label: normalizeCampaignPeriodLabel(option.label),
  })),
);

const APP_ONLY_AD_GOAL_TOPICS: Readonly<Record<string, string>> = {
  '앱 설치': "'앱 설치'는",
  '인앱 구매·행동': "'인앱 구매·행동'은",
};

type MyAdsConditionEditModalProps = {
  initialValues?: MyAdsConditionEditValues;
  isPending: boolean;
  error: unknown;
  onSave: (values: MyAdsConditionEditValues) => void;
  onStartOver: () => void;
};

type MyAdsConditionFormValues = Omit<MyAdsConditionEditValues, 'ageRange'> & {
  ageRange: AgeRangeId[];
};

/** '200만 원', '0원'처럼 숫자로 시작하는 금액. '회원가입'의 '원'은 일치하지 않는다. */
const BUDGET_AMOUNT_PATTERN = /(\d[\d,]*)\s*(만)?\s*원/;

/** 마이페이지 광고 조건 태그를 수정 폼 값으로 변환한다. 예산은 만원 단위 문자열이다. */
export function createMyAdsConditionEditValues(tags: readonly string[]): MyAdsConditionEditValues {
  const normalizedTags = tags.map((tag) => tag.replace(/^#/, ''));
  const budgetTag = normalizedTags.find((tag) => BUDGET_AMOUNT_PATTERN.test(tag));
  const budgetValues = budgetTag
    ? [...budgetTag.matchAll(new RegExp(BUDGET_AMOUNT_PATTERN, 'g'))].map(([, amount, manUnit]) =>
        toBudgetInputText(amount, manUnit !== undefined),
      )
    : [];
  // 금액이 하나인 태그는 최소·최대가 같다는 뜻이다.
  const minBudget = budgetValues.at(0);
  const maxBudget = budgetValues.at(-1);

  return {
    category: normalizedTags[0] ?? DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.category,
    serviceType: normalizedTags[1] ?? DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.serviceType,
    ageRange: normalizedTags[2] ?? DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.ageRange,
    adGoal:
      normalizedTags[3]?.replace('구매·결제 전환', '구매 전환') ??
      DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.adGoal,
    minBudget: minBudget ?? DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.minBudget,
    maxBudget: maxBudget ?? DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.maxBudget,
    campaignPeriod: normalizedTags[5]
      ? normalizeCampaignPeriodLabel(normalizedTags[5])
      : DEFAULT_MY_ADS_CONDITION_EDIT_VALUES.campaignPeriod,
  };
}

function toBudgetInputText(amount: string, isManUnit: boolean): string {
  const value = Number(amount.replaceAll(',', ''));

  return String(isManUnit ? value : value / 10_000);
}

export function MyAdsConditionEditModal({
  initialValues = DEFAULT_MY_ADS_CONDITION_EDIT_VALUES,
  isPending,
  error,
  onSave,
  onStartOver,
}: MyAdsConditionEditModalProps): JSX.Element {
  const [values, setValues] = useState<MyAdsConditionFormValues>(() => ({
    ...initialValues,
    ageRange: getAgeRangeValues(initialValues.ageRange),
  }));

  // 고른 목표는 values에 그대로 두어, 앱 서비스 형태로 되돌리면 다시 선택된 상태가 되게 한다.
  const adGoalError = getAdGoalError(values.serviceType, values.adGoal);
  // 단계에 없는 저장값도 화면에는 보정되어 보이므로, 보이는 금액을 기준으로 판단한다.
  const isBudgetEmpty = isBudgetRangeEmpty({
    minAmount: snapBudgetAmount(Number(values.minBudget)),
    maxAmount: snapBudgetAmount(Number(values.maxBudget)),
  });
  const isSaveDisabled =
    isPending || values.ageRange.length === 0 || adGoalError !== undefined || isBudgetEmpty;

  const handleSave = (): void => {
    if (isSaveDisabled) {
      return;
    }

    onSave({ ...values, ageRange: formatAgeRangeValues(values.ageRange) });
  };

  const updateValue = <Key extends keyof MyAdsConditionFormValues>(
    key: Key,
    value: MyAdsConditionFormValues[Key],
  ): void => {
    setValues((currentValues) => ({ ...currentValues, [key]: value }));
  };

  return (
    <Modal.Portal>
      <Modal.Backdrop className="backdrop-blur-[2px]" />
      <Modal.Popup className="gap-026 px-030 pb-024 pt-030 w-[568px] items-center">
        <VStack className="gap-020 w-full">
          <HStack className="gap-018 w-full">
            <Modal.Title
              render={<Text as="h2" variant="heading-xl" className="typo-heading-xxl" />}
              className="text-text-high flex-1 text-left"
            >
              내 광고 조건
            </Modal.Title>
            <button
              type="button"
              onClick={onStartOver}
              disabled={isPending}
              className="gap-002 typo-body-sm text-text-low focus-visible:outline-sys-primary-default rounded-xxs inline-flex shrink-0 items-center underline underline-offset-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <RotateCcw aria-hidden className="size-014" strokeWidth={1.5} />
              새로 설정하기
            </button>
          </HStack>

          <Stack as="form" className="gap-020 w-full" onSubmit={(event) => event.preventDefault()}>
            <ConditionDropdownField
              label="업종"
              value={values.category}
              options={CATEGORY_OPTIONS}
              onValueChange={(value) => updateValue('category', value)}
            />
            <ConditionDropdownField
              label="서비스 형태"
              value={values.serviceType}
              options={SERVICE_TYPE_OPTIONS}
              onValueChange={(value) => updateValue('serviceType', value)}
            />
            <AgeRangeField
              label="주요 연령대"
              value={values.ageRange}
              onValueChange={(value) => updateValue('ageRange', value)}
            />
            <ConditionDropdownField
              label="광고 목표"
              value={adGoalError === undefined ? values.adGoal : null}
              error={adGoalError}
              options={getAdGoalOptions(values.serviceType)}
              renderValue={(value) => value}
              onValueChange={(value) => updateValue('adGoal', value)}
            />
            <BudgetField
              minBudget={values.minBudget}
              maxBudget={values.maxBudget}
              error={isBudgetEmpty}
              onMinBudgetChange={(value) => updateValue('minBudget', value)}
              onMaxBudgetChange={(value) => updateValue('maxBudget', value)}
            />
            <ConditionDropdownField
              label="집행 기간"
              value={values.campaignPeriod}
              options={CAMPAIGN_PERIOD_OPTIONS}
              onValueChange={(value) => updateValue('campaignPeriod', value)}
            />
          </Stack>
        </VStack>

        {error ? (
          <Text as="p" variant="body-sm" className="text-sys-error-default w-full" role="alert">
            {getApiErrorMessage(error, '광고 조건을 저장하지 못했어요. 다시 시도해 주세요.')}
          </Text>
        ) : null}

        <Flex className="gap-010 h-12 w-full">
          <Modal.CloseButton
            frame="button"
            tone="stroke"
            className="h-12 flex-1"
            disabled={isPending}
          >
            취소
          </Modal.CloseButton>
          <Button
            frame="button"
            tone="secondary"
            size="m"
            className="h-12 flex-1"
            type="button"
            disabled={isSaveDisabled}
            onClick={handleSave}
          >
            {isPending ? '저장 중...' : '저장하기'}
          </Button>
        </Flex>
      </Modal.Popup>
    </Modal.Portal>
  );
}

function AgeRangeField({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: AgeRangeId[];
  onValueChange: (value: AgeRangeId[]) => void;
}): JSX.Element {
  const selectedValues = value;
  const options = AGE_RANGE_OPTION_LIST.map((option) => ({
    ...option,
    disabled: isAgeRangeOptionDisabled(option.value, selectedValues),
  }));

  return (
    <Stack className="gap-008 w-full items-start">
      <Text variant="body-xl" className="text-text-medium">
        {label}
      </Text>
      <Select
        options={options}
        value={selectedValues}
        onValueChange={onValueChange}
        placeholder="선택해 주세요"
        triggerAriaLabel={label}
        renderValue={formatAgeRangeValues}
        valueClassName="!typo-subtitle-xxs !text-text-high"
        listClassName="!py-0"
        optionClassName="!h-[42px] !min-h-0 !py-010 border-b border-outline-default last:border-b-0"
      />
      {selectedValues.length === 0 ? (
        <Text variant="body-sm" className="text-sys-error-default" role="alert">
          주요 연령대를 선택해 주세요.
        </Text>
      ) : null}
    </Stack>
  );
}

function ConditionDropdownField({
  label,
  value,
  options,
  error,
  renderValue,
  onValueChange,
}: {
  label: string;
  value: string | null;
  options: readonly DropdownOption[];
  error?: string;
  renderValue?: (value: string) => ReactNode;
  onValueChange: (value: string) => void;
}): JSX.Element {
  return (
    <Field.Root
      invalid={error !== undefined}
      render={<Stack className="gap-008 w-full items-start" />}
    >
      <Text variant="body-xl" className="text-text-medium">
        {label}
      </Text>
      <Dropdown
        options={options}
        value={value}
        onValueChange={(nextValue) => {
          if (nextValue) {
            onValueChange(nextValue);
          }
        }}
        placeholder="선택해 주세요"
        triggerAriaLabel={label}
        // renderValue를 넘기면 빈 값에도 호출되어 placeholder가 표시되지 않는다.
        renderValue={value === null ? undefined : renderValue}
      />
      {error ? (
        <Field.Error
          match
          role="alert"
          render={<Text variant="body-sm" className="text-sys-error-default" />}
        >
          {error}
        </Field.Error>
      ) : null}
    </Field.Root>
  );
}

function getAgeRangeValues(label: string): AgeRangeId[] {
  const normalizedLabel = label.trim();
  const presetValues = AGE_RANGE_VALUES_BY_LABEL[normalizedLabel];

  if (presetValues) {
    return [...presetValues];
  }

  return [
    ...new Set(
      normalizedLabel.split(',').flatMap((part) => AGE_RANGE_VALUES_BY_LABEL[part.trim()] ?? []),
    ),
  ];
}

function formatAgeRangeValues(values: readonly AgeRangeId[]): string {
  if (values.length === 0) {
    return '선택해 주세요';
  }

  if (values.length === 2 && values.includes('THIRTIES') && values.includes('FORTIES')) {
    return '30~40대';
  }

  return AGE_RANGE_OPTION_LIST.filter((option) => values.includes(option.value))
    .map((option) => option.label)
    .join(', ');
}

function getAdGoalOptions(serviceType: string): readonly DropdownOption[] {
  return isAppServiceType(serviceType) ? APP_AD_GOAL_OPTIONS : WEB_AD_GOAL_OPTIONS;
}

function isAppServiceType(serviceType: string): boolean {
  return serviceType === '모바일 앱' || serviceType === '앱 + 웹 모두';
}

function getAdGoalError(serviceType: string, adGoal: string): string | undefined {
  const goalTopic = APP_ONLY_AD_GOAL_TOPICS[adGoal];

  if (!goalTopic || isAppServiceType(serviceType)) {
    return undefined;
  }

  const serviceName = serviceType === '기타' ? '기타 서비스' : serviceType;

  return `${goalTopic} ${serviceName}에서 선택할 수 없어요. 광고 목표를 다시 선택해 주세요.`;
}

function normalizeCampaignPeriodLabel(label: string): string {
  return label.replace(/\s*\([^)]*\)$/, '');
}

function BudgetField({
  minBudget,
  maxBudget,
  error,
  onMinBudgetChange,
  onMaxBudgetChange,
}: {
  minBudget: string;
  maxBudget: string;
  error: boolean;
  onMinBudgetChange: (value: string) => void;
  onMaxBudgetChange: (value: string) => void;
}): JSX.Element {
  const [budgetState, setBudgetState] = useState(() =>
    createBudgetFieldState(minBudget, maxBudget),
  );

  const updateInputRange = (key: keyof BudgetInputRange, value: number | null): void => {
    setBudgetState((currentState) => ({
      ...currentState,
      inputRange: { ...currentState.inputRange, [key]: value },
    }));
  };

  const commitRange = (range: BudgetRange): void => {
    setBudgetState({ range, inputRange: getBudgetInputRange(range) });
    onMinBudgetChange(String(getBudgetInputValue(range.minAmount)));
    onMaxBudgetChange(String(getBudgetInputValue(range.maxAmount)));
  };

  return (
    <Stack className="gap-008 w-full items-start">
      <Text variant="body-xl" className="text-text-medium">
        총 예산
      </Text>
      <BudgetRangeControl
        range={budgetState.range}
        inputRange={budgetState.inputRange}
        error={error}
        onMinInputValueChange={(value) => updateInputRange('minInputValue', value)}
        onMaxInputValueChange={(value) => updateInputRange('maxInputValue', value)}
        onMinInputValueCommit={(value) => {
          const committedValue = commitBudgetInputValue(value);
          const minAmount = clampBudgetMinAmount(
            committedValue.amount,
            budgetState.range.maxAmount,
          );

          commitRange({ ...budgetState.range, minAmount });
        }}
        onMaxInputValueCommit={(value) => {
          if (value === null) {
            commitRange({ minAmount: 0, maxAmount: 0 });
            return;
          }

          const committedValue = commitBudgetInputValue(value);
          const maxAmount = clampBudgetMaxAmount(
            committedValue.amount,
            budgetState.range.minAmount,
          );

          commitRange({ ...budgetState.range, maxAmount });
        }}
        onSliderRangePreviewChange={(range) =>
          setBudgetState({ range, inputRange: getBudgetInputRange(range) })
        }
        onSliderRangeChange={commitRange}
      />
    </Stack>
  );
}

type BudgetFieldState = {
  range: BudgetRange;
  inputRange: BudgetInputRange;
};

function createBudgetFieldState(minBudget: string, maxBudget: string): BudgetFieldState {
  const rawMinAmount = snapBudgetAmount(Number(minBudget));
  const rawMaxAmount = snapBudgetAmount(Number(maxBudget));
  const maxAmount = clampBudgetMaxAmount(rawMaxAmount, rawMinAmount);
  const range = {
    minAmount: clampBudgetMinAmount(rawMinAmount, maxAmount),
    maxAmount,
  } satisfies BudgetRange;

  return { range, inputRange: getBudgetInputRange(range) };
}

function getBudgetInputRange(range: BudgetRange): BudgetInputRange {
  return {
    minInputValue: getBudgetInputValue(range.minAmount),
    maxInputValue: getBudgetInputValue(range.maxAmount),
  };
}

function toDropdownOptions<T extends { label: string }>(
  options: readonly T[],
): readonly DropdownOption[] {
  return options.map((option) => ({ value: option.label, label: option.label }));
}

function toAdGoalOptions(options: readonly { label: string }[]): readonly DropdownOption[] {
  return toDropdownOptions(options).map((option) =>
    option.value === '구매·결제 전환' ? { ...option, value: '구매 전환' } : option,
  );
}
