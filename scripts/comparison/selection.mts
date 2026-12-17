import type { Page } from 'playwright';
import { channels, onboardingId } from './fixture.mts';

export const entryPaths = {
  compare: '/compare',
  recommend: `/recommend/${onboardingId}`,
  saved: '/recommend/saved/saved-sample',
};

export type Entry = keyof typeof entryPaths;
export type Choice = { id: string; name: string };

export function labChoices(entry: Entry) {
  return entry === 'recommend' ? channels.slice(2, 5) : channels.slice(0, 3);
}

export function compareButton(page: Page, entry: Entry) {
  return page.getByRole('button', {
    name: entry === 'compare' ? /선택한 채널 비교하기/ : /추천받은 채널로 비교하기/,
  });
}

export async function selectChannels(
  page: Page,
  entry: Entry,
  choices: Choice[] = labChoices(entry),
) {
  const button = compareButton(page, entry);
  await button.waitFor({ timeout: 15000 });
  if (await button.isDisabled()) {
    for (const [index, { name }] of choices.entries()) {
      if (entry === 'recommend' && index === 2) {
        await page.getByRole('button', { name: '다음 추천 채널 보기' }).click();
      }
      if (entry === 'compare') {
        await page.getByText(name, { exact: true }).click({ timeout: 8000 });
      } else {
        await page
          .getByRole('checkbox', { name: `${name} 비교 목록 선택`, exact: true })
          .click({ timeout: 8000 });
      }
    }
  }
  await button.and(page.locator(':enabled')).waitFor({ timeout: 8000 });
  return button;
}
