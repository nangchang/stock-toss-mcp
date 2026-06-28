import axios, { AxiosError, AxiosRequestConfig } from "axios";
import { API_BASE_URL, AUTH_URL, TOKEN_REFRESH_BUFFER_SECONDS } from "../constants.js";

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

async function fetchAccessToken(): Promise<string> {
  const clientId = process.env.TOSS_CLIENT_ID;
  const clientSecret = process.env.TOSS_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("TOSS_CLIENT_ID and TOSS_CLIENT_SECRET environment variables are required");
  }

  const params = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await axios.post(AUTH_URL, params.toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 10000,
  });

  const { access_token, expires_in } = response.data as {
    access_token: string;
    token_type: string;
    expires_in: number;
  };

  tokenCache = {
    accessToken: access_token,
    expiresAt: Date.now() + (expires_in - TOKEN_REFRESH_BUFFER_SECONDS) * 1000,
  };

  return access_token;
}

async function getAccessToken(): Promise<string> {
  if (tokenCache && Date.now() < tokenCache.expiresAt) {
    return tokenCache.accessToken;
  }
  return fetchAccessToken();
}

export function handleApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    const status = error.response?.status;
    const data = error.response?.data as { error?: { code?: string; message?: string } } | undefined;
    const errorCode = data?.error?.code;
    const errorMsg = data?.error?.message;

    if (status === 401) {
      tokenCache = null;
      return "Error: 인증 실패. 액세스 토큰을 갱신하고 재시도합니다. (401 Unauthorized)";
    }
    if (status === 403) return `Error: 접근 권한 없음. (403 Forbidden)${errorCode ? ` [${errorCode}]` : ""}`;
    if (status === 404) return `Error: 리소스를 찾을 수 없습니다. 심볼 또는 주문 ID를 확인하세요. (404 Not Found)`;
    if (status === 422) return `Error: 처리 불가 요청. ${errorMsg ?? errorCode ?? ""}`;
    if (status === 429) return `Error: 요청 한도 초과. 잠시 후 재시도하세요. (429 Too Many Requests)`;
    if (status === 400) return `Error: 잘못된 요청. ${errorMsg ?? errorCode ?? "파라미터를 확인하세요."}`;
    if (error.code === "ECONNABORTED") return "Error: 요청 시간 초과. 재시도하세요.";
    return `Error: API 요청 실패. status=${status ?? "unknown"} ${errorMsg ?? ""}`;
  }
  return `Error: ${error instanceof Error ? error.message : String(error)}`;
}

export async function apiRequest<T>(
  endpoint: string,
  method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
  body?: unknown,
  params?: Record<string, unknown>,
  accountSeq?: number
): Promise<T> {
  const token = await getAccessToken();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (accountSeq !== undefined) {
    headers["X-Tossinvest-Account"] = String(accountSeq);
  }

  const config: AxiosRequestConfig = {
    method,
    url: `${API_BASE_URL}${endpoint}`,
    headers,
    params,
    data: body,
    timeout: 30000,
  };

  try {
    const response = await axios(config);
    return response.data as T;
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 401) {
      tokenCache = null;
      const retryToken = await getAccessToken();
      headers["Authorization"] = `Bearer ${retryToken}`;
      const retryResponse = await axios({ ...config, headers });
      return retryResponse.data as T;
    }
    throw error;
  }
}

export function truncateIfNeeded(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return text.slice(0, limit) + `\n...(응답이 잘렸습니다. 필터를 추가하거나 limit을 줄여서 재시도하세요.)`;
}
