import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiRequest, handleApiError, truncateIfNeeded } from "../services/api-client.js";
import { CHARACTER_LIMIT } from "../constants.js";

export function registerStockInfoTools(server: McpServer): void {
  server.registerTool(
    "toss_get_stocks",
    {
      title: "종목 기본 정보 조회",
      description: `여러 종목의 기본 정보를 조회합니다. 최대 200개 심볼 지원.

Args:
  - symbols (string, 필수): 콤마로 구분된 종목 심볼 목록 (최대 200개). 예: "005930,000660" 또는 "AAPL,TSLA"

Returns:
  각 종목별:
  - symbol: 종목 심볼
  - name: 종목명 (한글)
  - englishName: 종목명 (영문)
  - isinCode: ISIN 코드
  - market: 시장 (KOSPI, KOSDAQ, NASDAQ 등)
  - securityType: 증권 유형
  - isCommonShare: 보통주 여부
  - status: 거래 상태
  - currency: 통화 코드 (KRW/USD)
  - listDate: 상장일
  - delistDate: 상장폐지일 (null이면 상장 중)
  - sharesOutstanding: 발행주식수
  - leverageFactor: 레버리지 배수 (null이면 일반주)
  - koreanMarketDetail: 국내 주식 추가 정보 (null이면 해외주)`,
      inputSchema: z.object({
        symbols: z
          .string()
          .describe("콤마로 구분된 종목 심볼 목록 (최대 200개). 예: \"005930,000660\" 또는 \"AAPL,TSLA\""),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbols }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/stocks", "GET", undefined, { symbols });
        const text = JSON.stringify(data, null, 2);
        return { content: [{ type: "text", text: truncateIfNeeded(text, CHARACTER_LIMIT) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_stock_warnings",
    {
      title: "종목 매수 유의사항 조회",
      description: `특정 종목의 투자 유의사항 및 경고 정보를 조회합니다.

Args:
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)

Returns:
  경고 목록 (없으면 빈 배열):
  - warningType: 경고 유형
    - LIQUIDATION_TRADING: 정리매매
    - OVERHEATED: 과열종목
    - INVESTMENT_WARNING: 투자경고
    - INVESTMENT_RISK: 투자위험
    - VI_STATIC: 정적 VI (변동성완화장치)
    - VI_DYNAMIC: 동적 VI
    - VI_STATIC_AND_DYNAMIC: 정적+동적 VI
    - STOCK_WARRANTS: 신주인수권증권
  - exchange: 거래소
  - startDate: 유의 시작일
  - endDate: 유의 종료일 (null이면 종료일 미정)`,
      inputSchema: z.object({
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ symbol }) => {
      try {
        const data = await apiRequest<unknown>(`/api/v1/stocks/${encodeURIComponent(symbol)}/warnings`);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );
}
