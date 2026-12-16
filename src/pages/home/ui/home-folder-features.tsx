'use client';

import { useRef, useState, type JSX } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { trackClientEvent } from '@/shared/lib/analytics/track-client';
import { markRecommendEntry } from '@/shared/lib/analytics/recommend-entry';
import { ArrowRight } from 'lucide-react';
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from 'motion/react';
import { Grid } from '@/shared/ui/layout/grid';
import { Stack } from '@/shared/ui/layout/stack';
import { VStack } from '@/shared/ui/layout/v-stack';
import { Button } from '@/shared/ui/button';
import { useHeroHeaderToneStore } from '@/shared/lib/hero-header-tone';
import { usePrefersReducedMotion } from '@/shared/lib/use-prefers-reduced-motion';

type FolderFeatureItem = {
  id: 'recommendation' | 'comparison' | 'simulator';
  category: string;
  title: string;
  buttonLabel: string;
  buttonHref: string;
  imageSrc: string;
  imageAlt: string;
};

const FEATURE_FOLDERS: FolderFeatureItem[] = [
  {
    id: 'recommendation',
    category: 'Recommendation',
    title: '내게 맞는 광고 채널을\n추천받아요',
    buttonLabel: '채널 추천받기',
    buttonHref: '/recommend',
    imageSrc: '/home-assets/feature-folders/folder-recommend.png',
    imageAlt: '채소집 채널 추천 기능 소개',
  },
  {
    id: 'comparison',
    category: 'Comparison',
    title: '여러 광고 채널을\n한눈에 비교해요',
    buttonLabel: '채널 비교하기',
    buttonHref: '/compare',
    imageSrc: '/home-assets/feature-folders/folder-compare.png',
    imageAlt: '채소집 채널 비교 기능 소개',
  },
  {
    id: 'simulator',
    category: 'Simulator',
    title: '예산에 따른 광고 성과를\n미리 시뮬레이션해요',
    buttonLabel: '예산 시뮬레이션 하기',
    buttonHref: '/simulator',
    imageSrc: '/home-assets/feature-folders/folder-simulator.png',
    imageAlt: '채소집 예산 시뮬레이션 기능 소개',
  },
];

type ProcessStepItem = {
  step: number;
  stepLabel: string;
  title: string;
  description: string;
  iconSrc: string;
  iconAlt: string;
};

const PROCESS_STEPS: ProcessStepItem[] = [
  {
    step: 1,
    stepLabel: 'Step 1',
    title: '우리 서비스의\n정보를 입력해요',
    description:
      '업종, 목표, 예산, 타깃 등\n채널을 선택하는 데 필요한 정보를\n챗봇에게 알려 주세요.',
    iconSrc: '/simulator-assets/clicks.svg',
    iconAlt: '서비스 정보 입력 단계 아이콘',
  },
  {
    step: 2,
    stepLabel: 'Step 2',
    title: '맞춤 채널을\n추천받아요 ',
    description:
      '입력한 정보를 바탕으로\n서비스에 딱 맞는 광고 채널을\n적합도 순으로 추천해 드려요.',
    iconSrc: '/simulator-assets/channels.svg',
    iconAlt: '맞춤 채널 추천 단계 아이콘',
  },
  {
    step: 3,
    stepLabel: 'Step 3',
    title: '채널별 정보를\n한눈에 비교해요',
    description:
      '노출, 클릭, 최소 예산, 과금 방식 등\n채널별 주요 정보와 예상 지표를\n손쉽게 비교할 수 있어요.',
    iconSrc: '/simulator-assets/impressions.svg',
    iconAlt: '채널 정보 비교 단계 아이콘',
  },
  {
    step: 4,
    stepLabel: 'Step 4',
    title: '예산을 설정하고\n성과를 확인해요',
    description: '설정한 예산에 맞는\n채널별 예상 기대 성과를\n슬라이더로 시뮬레이션해 봐요.',
    iconSrc: '/home-assets/process-icons/icon-step-4.svg',
    iconAlt: '예산 설정 및 성과 시뮬레이션 단계 아이콘',
  },
];

const STACK_SPRING = {
  type: 'spring',
  duration: 0.5,
  bounce: 0.1,
} as const;

const SCENE_TRANSITION = {
  duration: 0.4,
  ease: [0.23, 1, 0.32, 1],
} as const;

const REDUCED_MOTION_TRANSITION = {
  opacity: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
  transform: { duration: 0 },
} as const;

const PROCESS_CARD_CROSSFADE_TRANSITION = {
  duration: 0.15,
  ease: [0.23, 1, 0.32, 1],
} as const;

const FEATURE_OVERLAY_SCALE_CLASS =
  'scale-50 @min-[700px]:scale-[0.58] @min-[800px]:scale-[0.67] @min-[900px]:scale-75 @min-[1000px]:scale-[0.83] @min-[1100px]:scale-[0.92] @min-[1200px]:scale-100';

export function HomeFolderFeatures(): JSX.Element {
  const onFeatureClick = (feature: FolderFeatureItem['id']) => {
    trackClientEvent('home_feature_selected', {
      feature,
      placement: 'folder',
      service_name_prefilled: false,
    });
    if (feature === 'recommendation') {
      markRecommendEntry();
    }
  };
  const containerRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = usePrefersReducedMotion();
  const [activeStep, setActiveStep] = useState<number>(0);
  const [hoveredProcessIndex, setHoveredProcessIndex] = useState<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  });

  const setTheme = useHeroHeaderToneStore((state) => state.setTheme);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (latest < 0.18) {
      setActiveStep(0); // 1번 폴더
    } else if (latest < 0.38) {
      setActiveStep(1); // 2번 폴더
    } else if (latest < 0.58) {
      setActiveStep(2); // 3번 폴더 (3단 스택 완성)
    } else {
      setActiveStep(3); // 4단계: The Process로 씬 전환
    }

    // The Process가 끝나고 다음 페이지(FAQ)가 헤더 하단에 딱 걸치는 순간(0.975)에 흰색으로 전환
    if (latest >= 0.58 && latest < 0.975) {
      setTheme('process-dark');
    } else {
      setTheme('white');
    }
  });

  const isProcessScene = activeStep === 3;

  let card1Scale = 1;
  if (activeStep === 1) {
    card1Scale = 0.88;
  } else if (activeStep >= 2) {
    card1Scale = 0.76;
  }

  const card2Y = activeStep >= 1 ? '0%' : '16%';
  const card2Scale = activeStep >= 2 ? 0.88 : 1;

  const card3Y = activeStep >= 2 ? '0%' : '16%';
  const activeFeature = FEATURE_FOLDERS[Math.min(activeStep, FEATURE_FOLDERS.length - 1)];

  return (
    <section
      ref={containerRef}
      aria-label="채소집 기능 및 서비스 과정 소개"
      data-active-step={activeStep}
      data-process-scene={isProcessScene}
      className="relative h-[380vh] w-full"
    >
      {/* 뷰포트 고정 컨테이너 (배경색이 다크/라이트로 부드럽게 전환) */}
      <motion.div
        animate={{
          backgroundColor: isProcessScene ? '#1D1D20' : '#F4F4F5',
        }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className="px-016 sm:px-032 lg:top-072 sticky top-14 flex h-[calc(100dvh-56px)] w-full flex-col items-center justify-center overflow-hidden lg:h-[calc(100dvh-72px)]"
      >
        {/* ========================================================= */}
        {/* SCENE 1: 3단 폴더 기능 소개 무대 (activeStep 0 ~ 2)          */}
        {/* ========================================================= */}
        <motion.div
          data-testid="feature-scene"
          animate={{
            opacity: isProcessScene ? 0 : 1,
            transform: shouldReduceMotion ? 'none' : `scale(${isProcessScene ? 0.98 : 1})`,
            pointerEvents: isProcessScene ? 'none' : 'auto',
          }}
          transition={shouldReduceMotion ? REDUCED_MOTION_TRANSITION : SCENE_TRANSITION}
          className="px-016 sm:px-032 absolute inset-0 flex flex-col items-center justify-center lg:px-120"
        >
          {/* 모바일에서는 축소된 폴더 이미지의 UI를 가리지 않도록 카피를 무대 밖에 둔다. */}
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={activeFeature.id}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              data-testid="mobile-feature-copy"
              className="mb-[16px] flex w-full origin-top-left [zoom:0.82] flex-col items-start min-[375px]:[zoom:0.86] min-[430px]:[zoom:0.9] min-[500px]:[zoom:0.95] min-[580px]:[zoom:1] sm:hidden"
            >
              <span className="font-pre text-text-low text-[11px] leading-[1.3] font-semibold">
                {activeFeature.category}
              </span>
              <h3 className="font-pre text-text-highest mt-[4px] text-[20px] leading-[1.3] font-bold tracking-tight break-keep whitespace-pre-line">
                {activeFeature.title}
              </h3>
              <Button
                frame="button"
                tone="stroke"
                nativeButton={false}
                render={
                  <Link
                    href={activeFeature.buttonHref}
                    onClick={() => onFeatureClick(activeFeature.id)}
                  />
                }
                className="px-012 py-008 mt-[10px] h-9"
                rightIcon={<ArrowRight aria-hidden className="size-[14px]" />}
              >
                {activeFeature.buttonLabel}
              </Button>
            </motion.div>
          </AnimatePresence>

          {/*
            3단 계단식 스택 무대 (1200 x 762 비율).
            100.7874vh = 64vh * (1200 / 762). 높이만 제한해 비율이 깨지지 않도록
            뷰포트 높이 제한을 동일 비율의 최대 너비로 환산한다. lg의 추가 제한은
            72px 헤더와 3단 스택 오프셋까지 viewport 안에 남길 공간을 확보한다.
          */}
          <div className="[container-type:inline-size] relative aspect-[1200/762] w-full max-w-[min(1200px,100.7874vh)] lg:max-w-[min(1200px,100.7874vh,calc(122.7dvh-240px))]">
            {/* ================= 1번 폴더: 채널 추천 ================= */}
            <motion.div
              animate={{
                transform: shouldReduceMotion ? 'none' : `scale(${card1Scale})`,
              }}
              transition={shouldReduceMotion ? REDUCED_MOTION_TRANSITION : STACK_SPRING}
              style={{
                transformOrigin: 'top center',
                top: '0px',
                zIndex: 10,
              }}
              className="absolute inset-x-0 aspect-[1200/762] size-full overflow-hidden rounded-[24px] drop-shadow-[0_20px_40px_rgba(0,0,0,0.08)] select-none"
            >
              <Image
                src={FEATURE_FOLDERS[0].imageSrc}
                alt={FEATURE_FOLDERS[0].imageAlt}
                fill
                priority
                className="object-contain object-top"
                sizes="(max-width: 1200px) 100vw, 1200px"
              />

              <div
                className={`absolute top-[6.5%] left-[5%] z-10 hidden w-[340px] origin-top-left flex-col items-start sm:flex ${FEATURE_OVERLAY_SCALE_CLASS}`}
              >
                <span className="font-pre text-text-low text-[16px] leading-[24px] font-semibold">
                  {FEATURE_FOLDERS[0].category}
                </span>
                <h3 className="text-text-highest typo-display-sm mt-[10px] break-keep whitespace-pre-line">
                  {FEATURE_FOLDERS[0].title}
                </h3>
                <div className="mt-[20px]">
                  <Button
                    frame="button"
                    tone="stroke"
                    nativeButton={false}
                    render={
                      <Link
                        href={FEATURE_FOLDERS[0].buttonHref}
                        onClick={() => onFeatureClick(FEATURE_FOLDERS[0].id)}
                      />
                    }
                    rightIcon={<ArrowRight aria-hidden className="size-[16px]" />}
                  >
                    {FEATURE_FOLDERS[0].buttonLabel}
                  </Button>
                </div>
              </div>
            </motion.div>

            {/* ================= 2번 폴더: 채널 비교 ================= */}
            <motion.div
              animate={{
                transform: shouldReduceMotion
                  ? 'none'
                  : `translateY(${card2Y}) scale(${card2Scale})`,
                opacity: activeStep >= 1 ? 1 : 0,
              }}
              transition={shouldReduceMotion ? REDUCED_MOTION_TRANSITION : STACK_SPRING}
              style={{
                transformOrigin: 'top center',
                top: '7.0866%',
                zIndex: 20,
              }}
              className="absolute inset-x-0 aspect-[1200/762] size-full overflow-hidden rounded-[24px] drop-shadow-[0_24px_48px_rgba(0,0,0,0.12)] select-none"
            >
              <Image
                src={FEATURE_FOLDERS[1].imageSrc}
                alt={FEATURE_FOLDERS[1].imageAlt}
                fill
                priority
                className="object-contain object-top"
                sizes="(max-width: 1200px) 100vw, 1200px"
              />

              <div
                className={`absolute top-[6.5%] left-[5%] z-10 hidden w-[340px] origin-top-left flex-col items-start sm:flex ${FEATURE_OVERLAY_SCALE_CLASS}`}
              >
                <span className="font-pre text-text-low text-[16px] leading-[24px] font-semibold">
                  {FEATURE_FOLDERS[1].category}
                </span>
                <h3 className="text-text-highest typo-display-sm mt-[10px] break-keep whitespace-pre-line">
                  {FEATURE_FOLDERS[1].title}
                </h3>
                <div className="mt-[20px]">
                  <Button
                    frame="button"
                    tone="stroke"
                    nativeButton={false}
                    render={
                      <Link
                        href={FEATURE_FOLDERS[1].buttonHref}
                        onClick={() => onFeatureClick(FEATURE_FOLDERS[1].id)}
                      />
                    }
                    rightIcon={<ArrowRight aria-hidden className="size-[16px]" />}
                  >
                    {FEATURE_FOLDERS[1].buttonLabel}
                  </Button>
                </div>
              </div>
            </motion.div>

            {/* ================= 3번 폴더: 예산 시뮬레이션 ================= */}
            <motion.div
              animate={{
                transform: shouldReduceMotion ? 'none' : `translateY(${card3Y}) scale(1)`,
                opacity: activeStep >= 2 ? 1 : 0,
              }}
              transition={shouldReduceMotion ? REDUCED_MOTION_TRANSITION : STACK_SPRING}
              style={{
                transformOrigin: 'top center',
                top: '14.1732%',
                zIndex: 30,
              }}
              className="absolute inset-x-0 aspect-[1200/762] size-full overflow-hidden rounded-[24px] drop-shadow-[0_28px_56px_rgba(0,0,0,0.16)] select-none"
            >
              <Image
                src={FEATURE_FOLDERS[2].imageSrc}
                alt={FEATURE_FOLDERS[2].imageAlt}
                fill
                priority
                className="object-contain object-top"
                sizes="(max-width: 1200px) 100vw, 1200px"
              />

              <div
                className={`absolute top-[6.5%] left-[5%] z-10 hidden w-[340px] origin-top-left flex-col items-start sm:flex ${FEATURE_OVERLAY_SCALE_CLASS}`}
              >
                <span className="font-pre text-text-low text-[16px] leading-[24px] font-semibold">
                  {FEATURE_FOLDERS[2].category}
                </span>
                <h3 className="text-text-highest typo-display-sm mt-[10px] break-keep whitespace-pre-line">
                  {FEATURE_FOLDERS[2].title}
                </h3>
                <div className="mt-[20px]">
                  <Button
                    frame="button"
                    tone="stroke"
                    nativeButton={false}
                    render={
                      <Link
                        href={FEATURE_FOLDERS[2].buttonHref}
                        onClick={() => onFeatureClick(FEATURE_FOLDERS[2].id)}
                      />
                    }
                    rightIcon={<ArrowRight aria-hidden className="size-[16px]" />}
                  >
                    {FEATURE_FOLDERS[2].buttonLabel}
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>

        {/* ========================================================= */}
        {/* SCENE 2: The Process (그 자리에 배경 바뀌며 페이드인 등장) */}
        {/* ========================================================= */}
        <motion.div
          data-testid="process-scene"
          animate={{
            opacity: isProcessScene ? 1 : 0,
            transform: shouldReduceMotion ? 'none' : `scale(${isProcessScene ? 1 : 0.98})`,
            pointerEvents: isProcessScene ? 'auto' : 'none',
          }}
          transition={shouldReduceMotion ? REDUCED_MOTION_TRANSITION : SCENE_TRANSITION}
          className="px-016 sm:px-032 absolute inset-0 flex flex-col items-center justify-center lg:px-120"
        >
          <VStack className="mx-auto w-full max-w-[1200px] gap-[24px] sm:gap-[48px] lg:gap-[80px]">
            {/* 상단 헤더 (The Process & 서브타이틀) */}
            <VStack className="gap-[4px] text-center sm:gap-[6px]">
              <span className="text-surface-higher typo-subtitle-xxl sm:typo-heading-xl font-semibold">
                The Process
              </span>
              <h2 className="font-pre text-[20px] leading-[1.3] font-bold tracking-tight break-keep text-white sm:text-[30px] sm:leading-[44px] lg:text-[36px] lg:leading-[52px]">
                이 모든 기능을 채소집 안에서 한 번에!
              </h2>
            </VStack>

            {/* 4단계 카드 그리드 (모바일 2x2 반응형 배치) */}
            <Grid className="w-full grid-cols-2 gap-[10px] sm:grid-cols-2 sm:gap-[16px] lg:grid-cols-4 lg:gap-[20px]">
              {PROCESS_STEPS.map((item, index) => {
                const isHovered = hoveredProcessIndex === index;

                return (
                  <div
                    key={item.step}
                    data-testid={`process-card-${item.step}`}
                    data-hovered={isHovered}
                    onMouseEnter={() => setHoveredProcessIndex(index)}
                    onMouseLeave={() => setHoveredProcessIndex(null)}
                    style={
                      shouldReduceMotion
                        ? undefined
                        : {
                            transition:
                              'background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 180ms cubic-bezier(0.23, 1, 0.32, 1)',
                          }
                    }
                    className={`relative h-[148px] w-full cursor-pointer overflow-hidden rounded-[14px] select-none sm:h-[220px] sm:rounded-[16px] lg:h-[286px] ${
                      isHovered
                        ? 'bg-white shadow-[0_20px_40px_rgba(0,0,0,0.24)]'
                        : 'bg-[var(--color-primitive-gray-800,#3F3F45)]'
                    }`}
                  >
                    <AnimatePresence initial={false} mode="sync">
                      {isHovered ? (
                        <motion.div
                          key="hovered"
                          data-testid="process-card-hovered-content"
                          initial={shouldReduceMotion ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={
                            shouldReduceMotion ? { duration: 0 } : PROCESS_CARD_CROSSFADE_TRANSITION
                          }
                          className="absolute inset-0 flex flex-col justify-between p-[14px] sm:p-[20px] lg:px-[30px] lg:py-[24px]"
                        >
                          <h3 className="font-pre text-[14px] leading-[1.3] font-bold tracking-tight break-keep whitespace-pre-line text-[var(--color-primitive-gray-900,#2E2E33)] sm:text-[18px] sm:leading-[26px] lg:text-[20px] lg:leading-[32px]">
                            {item.title}
                          </h3>
                          <motion.p
                            data-testid="process-card-description"
                            data-initial-opacity={0.5}
                            data-opacity-duration-ms={150}
                            data-translate-duration-ms={280}
                            initial={
                              shouldReduceMotion
                                ? false
                                : { opacity: 0.5, transform: 'translateY(4px)' }
                            }
                            animate={{ opacity: 1, transform: 'translateY(0px)' }}
                            exit={{ opacity: 0.5, transform: 'translateY(2px)' }}
                            transition={
                              shouldReduceMotion
                                ? { duration: 0 }
                                : {
                                    opacity: {
                                      duration: 0.15,
                                      ease: [0.23, 1, 0.32, 1],
                                    },
                                    transform: {
                                      duration: 0.28,
                                      ease: [0.77, 0, 0.175, 1],
                                    },
                                  }
                            }
                            className="font-pre text-[11px] leading-[1.3] font-medium tracking-tight break-keep whitespace-pre-line text-[var(--color-primitive-gray-600,#6E6E76)] sm:text-[14px] sm:leading-[20px] lg:text-[15px] lg:leading-[24px]"
                          >
                            {item.description}
                          </motion.p>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="idle"
                          data-testid="process-card-idle-content"
                          initial={shouldReduceMotion ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={
                            shouldReduceMotion ? { duration: 0 } : PROCESS_CARD_CROSSFADE_TRANSITION
                          }
                          className="absolute inset-0 flex flex-col justify-between p-[14px] sm:p-[20px] lg:px-[30px] lg:py-[24px]"
                        >
                          <div className="relative size-[28px] shrink-0 sm:size-[36px] lg:size-[40px]">
                            <Image
                              src={item.iconSrc}
                              alt={item.iconAlt}
                              fill
                              className="object-contain"
                            />
                          </div>

                          <Stack className="gap-[2px] sm:gap-[6px]">
                            <h3 className="font-pre text-[13.5px] leading-[1.3] font-bold tracking-tight break-keep whitespace-pre-line text-white sm:text-[18px] sm:leading-[26px] lg:text-[20px] lg:leading-[32px]">
                              {item.title}
                            </h3>
                            <span className="text-text-low lg:typo-subtitle-xxl text-[11px] font-medium sm:text-[13px]">
                              {item.stepLabel}
                            </span>
                          </Stack>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </Grid>
          </VStack>
        </motion.div>
      </motion.div>
    </section>
  );
}
