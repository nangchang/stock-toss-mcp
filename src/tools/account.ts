import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiRequest, handleApiError, truncateIfNeeded } from "../services/api-client.js";
import { CHARACTER_LIMIT } from "../constants.js";

export function registerAccountTools(server: McpServer): void {
  server.registerTool(
    "toss_get_accounts",
    {
      title: "계좌 목록 조회",
      description: `토스증권 계좌 목록을 조회합니다.
반환된 accountSeq 값은 계좌/자산/주문 관련 API 호출 시 필요합니다.

Returns:
  배열:
  - accountNo: 계좌번호
  - accountSeq: 계좌 시퀀스 (다른 API에서 X-Tossinvest-Account 헤더로 사용)
  - accountType: 계좌 유형 (현재 "BROKERAGE"만 지원)`,
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const data = await apiRequest<unknown>("/api/v1/accounts");
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_holdings",
    {
      title: "보유 주식 조회",
      description: `특정 계좌의 보유 주식 현황을 조회합니다.
계좌 시퀀스(accountSeq)는 toss_get_accounts로 조회할 수 있습니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값
  - symbol (string, 선택): 종목 심볼 필터. 특정 종목만 조회 시 사용

Returns:
  - totalPurchaseAmount: 총 매수 금액 (krw, usd)
  - marketValue: 평가 금액 (amount, amountAfterCost - 수수료 차감)
  - profitLoss: 평가 손익 (amount, amountAfterCost, rate, rateAfterCost)
  - dailyProfitLoss: 일간 손익 (amount, rate)
  - items[]: 보유 종목 목록
    - symbol, name, marketCountry, currency
    - quantity: 보유 수량
    - lastPrice: 현재가
    - averagePurchasePrice: 평균 매수가
    - marketValue: 평가 금액
    - profitLoss: 손익
    - dailyProfitLoss: 일간 손익
    - cost: 수수료/세금 정보`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        symbol: z
          .string()
          .optional()
          .describe("종목 심볼 필터 (선택). 특정 종목만 조회 시 사용. 예: \"005930\" 또는 \"AAPL\""),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ accountSeq, symbol }) => {
      try {
        const params: Record<string, unknown> = {};
        if (symbol) params["symbol"] = symbol;
        const data = await apiRequest<unknown>("/api/v1/holdings", "GET", undefined, params, accountSeq);
        const text = JSON.stringify(data, null, 2);
        return { content: [{ type: "text", text: truncateIfNeeded(text, CHARACTER_LIMIT) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_buying_power",
    {
      title: "매수 가능 금액 조회",
      description: `특정 계좌의 매수 가능 금액(현금 기준)을 조회합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값
  - currency (string, 필수): 통화 코드. "KRW" (국내 주식 매수 가능 금액) 또는 "USD" (해외 주식 매수 가능 금액)

Returns:
  - currency: 통화 코드 (KRW/USD)
  - cashBuyingPower: 현금 기반 매수 가능 금액 (미수 미발생 기준, decimal string)`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        currency: z.enum(["KRW", "USD"]).describe("통화 코드. \"KRW\" (국내) 또는 \"USD\" (해외)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ accountSeq, currency }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/buying-power", "GET", undefined, { currency }, accountSeq);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_sellable_quantity",
    {
      title: "판매 가능 수량 조회",
      description: `특정 계좌에서 특정 종목의 판매 가능 수량을 조회합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)

Returns:
  - sellableQuantity: 판매 가능 수량 (decimal string). KR: 정수, US: 소수점 포함 가능`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ accountSeq, symbol }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/sellable-quantity", "GET", undefined, { symbol }, accountSeq);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_commissions",
    {
      title: "매매 수수료 조회",
      description: `특정 계좌의 매매 수수료 정보를 조회합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값

Returns:
  수수료 정보 (API 응답 그대로 반환)`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ accountSeq }) => {
      try {
        const data = await apiRequest<unknown>("/api/v1/commissions", "GET", undefined, undefined, accountSeq);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );
}
