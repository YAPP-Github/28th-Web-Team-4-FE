'use client';

import { useEffect } from 'react';

import { Analytics } from '@/shared/lib/analytics/analytics';
import { useAuthSession } from '@/features/auth/session';

import { GoogleLinkSuccessToast } from './google-link-success-toast';
import { Footer } from './footer';
import { HomeChannelBanner } from './home-channel-banner';
import { HomeFaq } from './home-faq';
import { HomeFinalCta } from './home-final-cta';
import { HomeFolderFeatures } from './home-folder-features';
import { HomeHero } from './home-hero';
import { HomeQuestion } from './home-question';
import { HomeServiceFinder } from './home-service-finder';
import { Stack } from '@/shared/ui/layout/stack';

function PublicHomeContent() {
  // 뒤로가기(BFCache 등)로 진입하거나 새로고침/재진입 시 스크롤 위치가 애매하게 남아
  // 인트로와 스크롤 리빌 영역이 겹치지 않도록 스크롤을 맨 처음(0, 0)으로 초기화한다.
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    const resetScroll = () => {
      if (typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    };

    resetScroll();

    const handlePageShow = () => {
      resetScroll();
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  return (
    <>
      <HomeHero />
      <HomeQuestion />
      <HomeChannelBanner />
      <HomeFolderFeatures />
      <HomeFaq />
      <HomeFinalCta />
    </>
  );
}

function AuthenticatedHomeContent() {
  return (
    <>
      <HomeServiceFinder />
      <HomeFaq />
      <HomeFinalCta />
    </>
  );
}

export function HomePage() {
  const { data, isAuthenticated } = useAuthSession();

  return (
    <Stack className="bg-surface-lowest flex-1 font-sans">
      <GoogleLinkSuccessToast />
      <Stack as="main">
        <Analytics.Screen name="home" isLoggedIn={data?.authenticated}>
          {isAuthenticated ? <AuthenticatedHomeContent /> : <PublicHomeContent />}
        </Analytics.Screen>
      </Stack>
      <Footer />
    </Stack>
  );
}
