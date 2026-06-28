import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiRequest, handleApiError } from "../services/api-client.js";

export function registerMarketInfoTools(server: McpServer): void {
  server.registerTool(
    "toss_get_exchange_rate",
    {
      title: "환율 조회",
      description: `KRW ↔ USD 환율 정보를 조회합니다.

Args:
  - baseCurrency (string, 필수): 기준 통화. "KRW" 또는 "USD"
  - quoteCurrency (string, 필수): 상대 통화. "KRW" 또는 "USD" (baseCurrency와 달라야 함)
  - dateTime (string, 선택): 조회 기준 시간 (ISO 8601). 생략 시 현재 시간 기준

Returns:
  - baseCurrency: 기준 통화
  - quoteCurrency: 상대 통화
  - rate: 환율
  - midRate: 중간 환율
  - basisPoint: 환율 변동 basis point
  - rateChangeType: 변동 유형
  - validFrom: 유효 시작 시간 (ISO 8601)
  - validUntil: 유효 종료 시간 (ISO 8601)`,
      inputSchema: z.object({
        baseCurrency: z.enum(["KRW", "USD"]).describe("기준 통화. \"KRW\" 또는 \"USD\""),
        quoteCurrency: z.enum(["KRW", "USD"]).describe("상대 통화. \"KRW\" 또는 \"USD\" (baseCurrency와 달라야 함)"),
        dateTime: z
          .string()
          .optional()
          .describe("조회 기준 시간 (ISO 8601). 생략 시 현재 시간 기준. 예: \"2026-06-28T09:00:00+09:00\""),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ baseCurrency, quoteCurrency, dateTime }) => {
      try {
        const params: Record<string, unknown> = { baseCurrency, quoteCurrency };
        if (dateTime) params["dateTime"] = dateTime;
        const data = await apiRequest<unknown>("/api/v1/exchange-rate", "GET", undefined, params);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_kr_market_calendar",
    {
      title: "국내 장 운영 정보 조회",
      description: `국내(KRX) 주식 시장의 장 운영 시간 정보를 조회합니다.
특정 날짜의 프리마켓/정규장/애프터마켓 시간과 전/다음 영업일 정보를 반환합니다.

Args:
  - date (string, 선택): 조회 기준 날짜 (YYYY-MM-DD). 생략 시 오늘

Returns:
  - today.date: 기준 날짜
  - today.integrated: 통합장 시간 (preMarket, regularMarket, afterMarket)
  - previousBusinessDay: 전 영업일 정보
  - nextBusinessDay: 다음 영업일 정보`,
      inputSchema: z.object({
        date: z
          .string()
          .optional()
          .describe("조회 기준 날짜 (YYYY-MM-DD). 생략 시 오늘. 예: \"2026-06-28\""),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ date }) => {
      try {
        const params: Record<string, unknown> = {};
        if (date) params["date"] = date;
        const data = await apiRequest<unknown>("/api/v1/market-calendar/KR", "GET", undefined, params);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_us_market_calendar",
    {
      title: "미국 장 운영 정보 조회",
      description: `미국 주식 시장의 장 운영 시간 정보를 조회합니다.
특정 날짜의 프리마켓/정규장/애프터마켓 시간과 전/다음 영업일 정보를 반환합니다.

Args:
  - date (string, 선택): 조회 기준 날짜 (YYYY-MM-DD, 미국 현지 날짜). 생략 시 오늘

Returns:
  - today.date: 기준 날짜 (미국 현지)
  - today.dayMarket: 데이마켓 시간
  - today.preMarket: 프리마켓 시간 (null이면 미운영)
  - today.regularMarket: 정규장 시간 (null이면 휴장)
  - today.afterMarket: 애프터마켓 시간 (null이면 미운영)
  - previousBusinessDay: 전 영업일 정보
  - nextBusinessDay: 다음 영업일 정보`,
      inputSchema: z.object({
        date: z
          .string()
          .optional()
          .describe("조회 기준 날짜 (YYYY-MM-DD, 미국 현지 날짜). 생략 시 오늘. 예: \"2026-06-28\""),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ date }) => {
      try {
        const params: Record<string, unknown> = {};
        if (date) params["date"] = date;
        const data = await apiRequest<unknown>("/api/v1/market-calendar/US", "GET", undefined, params);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );
}
