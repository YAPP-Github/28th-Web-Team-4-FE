/** 직접 fetch 호출의 HTTP 실패와 성공 응답 파싱 실패를 구분한다. */
import { ApiError, markApiClientError } from './api-error';

/** 오류 응답은 JSON을 읽을 수 없더라도 HTTP 상태를 보존한다. */
export async function ensureResponseOk(response: Response): Promise<void> {
  if (!response.ok) {
    const body: unknown = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) {
        return undefined;
      }
      // 본문을 읽던 중의 취소·연결 오류는 요청자가 원래 예외로 처리한다.
      throw error;
    });
    throw new ApiError(response, body);
  }
}

/** 성공 응답의 JSON 파싱 실패는 실제 상태를 연결한 원본 예외로 전달한다. */
export async function parseJsonResponse<T>(response: Response): Promise<T> {
  await ensureResponseOk(response);
  try {
    return (await response.json()) as T;
  } catch (error) {
    throw markApiClientError(error, response);
  }
}
