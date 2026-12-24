import type { UserProfileResponse } from '@/shared/api/generated/types.gen';
import { entries } from '@/shared/lib/object';

/** 회원가입과 마이페이지가 함께 쓰는 직무 표시 이름. 선언 순서가 선택지 순서다. */
export const OCCUPATION_LABELS = {
  DEVELOPMENT: '개발',
  DESIGN: '디자인',
  MARKETING: '마케팅',
  PLANNING: '기획',
  SALES: '영업',
  DATA: '데이터',
  MANAGEMENT: '인사',
  ETC: '기타',
} as const satisfies Record<UserProfileResponse['occupation'], string>;

export const OCCUPATION_OPTIONS = entries(OCCUPATION_LABELS).map(([value, label]) => ({
  value,
  label,
}));
