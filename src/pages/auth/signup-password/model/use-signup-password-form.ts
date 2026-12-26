'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';

import { newPasswordSchema, type NewPasswordValues } from '@/features/auth/new-password';
import { useSignupDraftStore } from '@/features/auth/signup-flow';

export function useSignupPasswordForm({
  email,
  initialPassword,
}: {
  email: string;
  initialPassword: string;
}) {
  const router = useRouter();
  const setStoredPassword = useSignupDraftStore((state) => state.setPassword);
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<NewPasswordValues>({
    defaultValues: {
      password: initialPassword,
      passwordConfirmation: initialPassword,
    },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    resolver: zodResolver(newPasswordSchema),
  });

  const submit = handleSubmit(({ password }) => {
    setStoredPassword(password);
    router.push('/signup/name');
  });

  const goToPreviousStep = () => {
    router.push(`/signup?email=${encodeURIComponent(email)}`);
  };

  return {
    errors,
    goToPreviousStep,
    register,
    submit,
  };
}
