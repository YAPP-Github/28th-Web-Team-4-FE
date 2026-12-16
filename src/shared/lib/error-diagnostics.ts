/** 도메인과 API가 공유하는 진단용 타입. 전송 여부는 보고 정책에서 결정한다. */

/** 각 도메인의 Error 하위 클래스가 구현할 속성. code와 stage는 해당 도메인에서 좁힌다. */
export type DomainError = Error & {
  readonly domain: string;
  readonly code: string;
  readonly operation: string;
  readonly stage?: string;
};

/** 실제 URL이나 입력값 대신 요청 템플릿과 검증 코드·경로만 사용한다. */
export type ApiDiagnostic = {
  readonly kind: 'http' | 'response_validation' | 'request_validation' | 'request';
  readonly method: string;
  readonly endpoint: string;
  readonly status?: number;
  readonly issueCount?: number;
  readonly issues?: readonly string[];
};
