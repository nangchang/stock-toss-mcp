import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiRequest, handleApiError, truncateIfNeeded } from "../services/api-client.js";
import { CHARACTER_LIMIT } from "../constants.js";

export function registerMarketDataTools(server: McpServer): void {
  server.registerTool(
    "toss_get_orderbook",
    {
      title: "호가 조회",
      description: `특정 종목의 현재 호가(매수/매도 잔량) 정보를 조회합니다.

Args:
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)

Returns:
  - timestamp: 호가 기준 시간 (ISO 8601)
  - currency: 통화 코드 (KRW/USD)
  - asks[]: 매도 호가 목록 (price, volume)
  - bids[]: 매수 호가 목록 (price, volume)

예시: 삼성전자(005930) 호가 조회, 애플(AAPL) 호가 조회`,
      inputSchema: z.object({
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbol }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/orderbook", "GET", undefined, { symbol });
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_prices",
    {
      title: "현재가 조회",
      description: `여러 종목의 현재가를 한번에 조회합니다. 최대 200개 심볼 지원.

Args:
  - symbols (string, 필수): 콤마로 구분된 종목 심볼 목록 (최대 200개). 예: "005930,000660" 또는 "AAPL,TSLA,NVDA"

Returns:
  각 종목별 배열:
  - symbol: 종목 심볼
  - timestamp: 기준 시간 (ISO 8601)
  - lastPrice: 현재가 (decimal string)
  - currency: 통화 코드 (KRW/USD)`,
      inputSchema: z.object({
        symbols: z
          .string()
          .describe("콤마로 구분된 종목 심볼 목록 (최대 200개). 예: \"005930,000660\" 또는 \"AAPL,TSLA\""),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbols }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/prices", "GET", undefined, { symbols });
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_trades",
    {
      title: "최근 체결 내역 조회",
      description: `특정 종목의 최근 체결 내역을 조회합니다.

Args:
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자, US: 영문 티커
  - count (number, 선택): 조회 건수. 기본값 50, 최대 50

Returns:
  각 체결 내역:
  - price: 체결 가격 (decimal string)
  - volume: 체결 수량 (decimal string)
  - timestamp: 체결 시간 (ISO 8601)
  - currency: 통화 코드 (KRW/USD)`,
      inputSchema: z.object({
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)"),
        count: z.number().int().min(1).max(50).default(50).describe("조회 건수. 기본값 50, 최대 50"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbol, count }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/trades", "GET", undefined, { symbol, count });
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_price_limits",
    {
      title: "상/하한가 조회",
      description: `특정 종목의 상한가/하한가를 조회합니다. (국내 KRX 종목에 적용)

Args:
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자 (예: 005930)

Returns:
  - timestamp: 기준 시간 (ISO 8601)
  - upperLimitPrice: 상한가 (decimal string)
  - lowerLimitPrice: 하한가 (decimal string)
  - currency: 통화 코드`,
      inputSchema: z.object({
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbol }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/price-limits", "GET", undefined, { symbol });
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_candles",
    {
      title: "캔들 차트 조회",
      description: `특정 종목의 캔들 차트 데이터를 조회합니다.

Args:
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자, US: 영문 티커
  - interval (string, 필수): 캔들 간격. "1m" (1분봉) 또는 "1d" (일봉)
  - count (number, 선택): 조회 건수. 기본값 100, 최대 200
  - before (string, 선택): 페이지네이션 상한 (ISO 8601). 이 시간 이전 캔들을 반환
  - adjusted (boolean, 선택): 수정주가 적용 여부. 기본값 true

Returns:
  - candles[]: 캔들 목록 (timestamp, openPrice, highPrice, lowPrice, closePrice, volume, currency)
  - nextBefore: 다음 페이지 조회용 cursor (더 이전 데이터가 없으면 null)`,
      inputSchema: z.object({
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)"),
        interval: z.enum(["1m", "1d"]).describe("캔들 간격. \"1m\" (1분봉) 또는 \"1d\" (일봉)"),
        count: z.number().int().min(1).max(200).default(100).describe("조회 건수. 기본값 100, 최대 200"),
        before: z
          .string()
          .optional()
          .describe("페이지네이션 상한 (ISO 8601). 이 시간 이전의 캔들을 반환. 이전 응답의 nextBefore 값 사용"),
        adjusted: z.boolean().default(true).describe("수정주가 적용 여부. 기본값 true"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbol, interval, count, before, adjusted }) => {
      try {
        const params: Record<string, unknown> = { symbol, interval, count, adjusted };
        if (before) params["before"] = before;

        const data = await apiRequest<unknown>("/api/v1/candles", "GET", undefined, params);
        const text = JSON.stringify(data, null, 2);
        return { content: [{ type: "text", text: truncateIfNeeded(text, CHARACTER_LIMIT) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );
}
