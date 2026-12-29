'use client';

import { useRef, useState, type JSX } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import Script from 'next/script';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { refreshSessionAfterLogin, useLastLoginMethod } from '@/features/auth/session';
import { AuthForm } from '@/features/auth/auth-form';
import { usePasswordRecoveryStore } from '@/features/auth/password-recovery';
import { trackClientEvent } from '@/shared/lib/analytics/track-client';
import { getApiErrorMessage } from '@/shared/api/api-error';
import { withAuthReturnPath } from '@/shared/lib/auth/auth-return-path';
import { Flex } from '@/shared/ui/layout/flex';
import { Stack } from '@/shared/ui/layout/stack';
import { Button } from '@/shared/ui/button';
import { GoogleLogo } from '@/shared/ui/google-logo';
import { InputField } from '@/shared/ui/input-field';
import { Text } from '@/shared/ui/text';
import { authEntrySchema } from '@/pages/auth/auth-entry/model/auth-entry-schema';
import { authenticateLocal } from '@/pages/auth/auth-entry/api/authenticate-local';
import { useGoogleAuthFlow } from '@/pages/auth/auth-entry/model/use-google-auth-flow';
import { useResolveAuthEmail } from '@/pages/auth/auth-entry/model/use-resolve-auth-email';
import { GoogleLinkModal } from '@/pages/auth/auth-entry/ui/google-link-modal';
import { LastLoginTooltip } from '@/pages/auth/auth-entry/ui/last-login-tooltip';

type AuthEntryInput = z.input<typeof authEntrySchema>;
type AuthEntryOutput = z.output<typeof authEntrySchema>;

const EMAIL_TOOLTIP_ID = 'last-login-email-tooltip';
const GOOGLE_TOOLTIP_ID = 'last-login-google-tooltip';

function ExistingAccountForm({
  email,
  onBack,
  returnTo,
}: {
  email: string;
  onBack: () => void;
  returnTo: string;
}): JSX.Element {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string>();
  const [isPending, setIsPending] = useState(false);
  const startPasswordRecovery = usePasswordRecoveryStore((state) => state.startRecovery);

  const openPasswordRecovery = () => {
    startPasswordRecovery(email);
    router.push(withAuthReturnPath('/password-recovery', returnTo));
  };

  const submit = async () => {
    if (!password || isPending) {
      return;
    }

    setErrorMessage(undefined);
    setIsPending(true);

    try {
      await authenticateLocal(email, password);
      trackClientEvent('login', { method: 'email' });
      refreshSessionAfterLogin(queryClient, 'email');
      router.replace(returnTo);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error, '로그인 중 문제가 발생했어요.'));
      setIsPending(false);
    }
  };

  return (
    <AuthForm
      actions={
        <Stack className="gap-012 w-full">
          <button
            type="button"
            className="typo-subtitle-xxs text-text-medium self-center underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isPending}
            onClick={openPasswordRecovery}
          >
            비밀번호를 잊으셨나요?
          </button>
          <Button frame="cta" tone="login" type="submit" disabled={!password || isPending}>
            로그인하기
          </Button>
          <button
            type="button"
            className="typo-subtitle-xxs text-text-medium self-center underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isPending}
            onClick={() => router.push('/')}
          >
            서비스로 돌아가기
          </button>
        </Stack>
      }
      className="gap-12"
      title="로그인하기"
      titleId="auth-entry-title"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Stack className="gap-024">
        <Stack as="label" className="gap-008">
          <Text variant="body-xl" className="text-text-medium">
            아이디
          </Text>
          <InputField
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            readOnly
            className="cursor-pointer"
            onClick={onBack}
          />
        </Stack>
        <Stack className="gap-008">
          <Text as="label" htmlFor="login-password" variant="body-xl" className="text-text-medium">
            비밀번호
          </Text>
          <InputField
            id="login-password"
            frame="password"
            name="password"
            autoComplete="current-password"
            placeholder="비밀번호를 입력해 주세요"
            value={password}
            disabled={isPending}
            feedback={errorMessage ? { tone: 'error', message: errorMessage } : undefined}
            onChange={(event) => {
              setPassword(event.currentTarget.value);
              setErrorMessage(undefined);
            }}
          />
        </Stack>
      </Stack>
    </AuthForm>
  );
}

export function AuthEntryForm({ returnTo = '/' }: { returnTo?: string }): JSX.Element {
  const router = useRouter();
  const [existingAccountEmail, setExistingAccountEmail] = useState<string>();
  const resolveEmailMutation = useResolveAuthEmail();
  const lastLoginMethod = useLastLoginMethod();
  const {
    confirmGoogleLink,
    deferGoogleLink,
    dismissGoogleLink,
    googleErrorMessage,
    googleLinkError,
    googleLinkRequest,
    initializeGoogleIdentity,
    isGoogleAuthPending,
    isGoogleLinkPending,
    isGoogleReady,
  } = useGoogleAuthFlow({
    onDeferLink: (email) => setExistingAccountEmail(email),
    returnTo,
  });
  // 이메일 버튼 바로 위의 Google 오류 문구를 말풍선이 가리지 않게 한다.
  const showsEmailTooltip = lastLoginMethod === 'email' && !googleErrorMessage;
  const showsGoogleTooltip = lastLoginMethod === 'google';
  const googleButtonContainerRef = useRef<HTMLDivElement>(null);
  const isGoogleButtonDisabled =
    resolveEmailMutation.isPending || isGoogleAuthPending || !isGoogleReady;
  const {
    clearErrors,
    formState: { errors },
    handleSubmit,
    register,
    setError,
  } = useForm<AuthEntryInput, unknown, AuthEntryOutput>({
    defaultValues: { email: '' },
    mode: 'onSubmit',
    resolver: zodResolver(authEntrySchema),
    reValidateMode: 'onChange',
  });

  const submit = handleSubmit(({ email: validatedEmail }) => {
    clearErrors('email');
    resolveEmailMutation.mutate(validatedEmail, {
      onSuccess: (resolution) => {
        if (resolution.type === 'login') {
          setExistingAccountEmail(resolution.email);
          return;
        }

        if (resolution.type === 'google') {
          setError('email', {
            message: 'Google 계정으로 가입된 이메일이에요. Google 로그인을 이용해 주세요.',
            type: 'server',
          });
          return;
        }

        const searchParams = new URLSearchParams({ email: resolution.email });
        if (returnTo !== '/') {
          searchParams.set('returnTo', returnTo);
        }
        router.push(`/signup?${searchParams.toString()}`);
      },
      onError: (error: unknown) => {
        setError('email', {
          message: getApiErrorMessage(error, '이메일을 확인하는 중 문제가 발생했어요.'),
          type: 'server',
        });
      },
    });
  });
  if (existingAccountEmail) {
    return (
      <ExistingAccountForm
        email={existingAccountEmail}
        onBack={() => setExistingAccountEmail(undefined)}
        returnTo={returnTo}
      />
    );
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => initializeGoogleIdentity(googleButtonContainerRef.current)}
      />
      <AuthForm
        actions={
          <Stack className="gap-012 w-full">
            {googleErrorMessage ? (
              <p className="typo-body-lg text-sys-error-default text-center" role="alert">
                {googleErrorMessage}
              </p>
            ) : null}
            <LastLoginTooltip id={EMAIL_TOOLTIP_ID} visible={showsEmailTooltip}>
              <Button
                frame="cta"
                tone="login"
                type="submit"
                aria-describedby={showsEmailTooltip ? EMAIL_TOOLTIP_ID : undefined}
                disabled={resolveEmailMutation.isPending}
              >
                이메일로 시작하기
              </Button>
            </LastLoginTooltip>
            <Flex className="relative min-h-[50px] w-full justify-center">
              <LastLoginTooltip id={GOOGLE_TOOLTIP_ID} visible={showsGoogleTooltip}>
                <Button
                  frame="button"
                  tone="social"
                  type="button"
                  aria-describedby={showsGoogleTooltip ? GOOGLE_TOOLTIP_ID : undefined}
                  disabled={isGoogleButtonDisabled}
                  leftIcon={<GoogleLogo alt="" />}
                >
                  Google로 시작하기
                </Button>
              </LastLoginTooltip>
              <div
                ref={googleButtonContainerRef}
                className={`absolute inset-0 z-10 flex w-full justify-center opacity-0 ${
                  isGoogleButtonDisabled ? 'pointer-events-none' : 'pointer-events-auto'
                }`}
                aria-hidden="true"
              />
            </Flex>
            <button
              type="button"
              className="typo-subtitle-xxs text-text-medium self-center underline underline-offset-2"
              onClick={() => router.push('/')}
            >
              서비스로 돌아가기
            </button>
          </Stack>
        }
        className="gap-12"
        title="이메일로 시작하기"
        titleId="auth-entry-title"
        noValidate
        onSubmit={submit}
      >
        <InputField
          type="email"
          autoComplete="email"
          placeholder="이메일을 입력해 주세요"
          aria-label="이메일"
          disabled={resolveEmailMutation.isPending}
          feedback={
            errors.email
              ? {
                  tone: 'error',
                  message: errors.email.message,
                }
              : undefined
          }
          {...register('email')}
        />
      </AuthForm>
      <GoogleLinkModal
        open={googleLinkRequest !== undefined}
        errorMessage={googleLinkError}
        isPending={isGoogleLinkPending}
        onConfirm={() => void confirmGoogleLink()}
        onDefer={deferGoogleLink}
        onDismiss={dismissGoogleLink}
      />
    </>
  );
}
