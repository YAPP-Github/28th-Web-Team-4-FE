/** 추천 또는 저장 추천에서 상세를 연 경우만 선택적으로 전달한다. */
export type DetailAnalytics = {
  entryPoint: 'recommendation' | 'saved_result';
  rank: number;
  isLoggedIn: boolean;
};
