import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiRequest, handleApiError, truncateIfNeeded } from "../services/api-client.js";
import { CHARACTER_LIMIT } from "../constants.js";

export function registerOrderTools(server: McpServer): void {
  server.registerTool(
    "toss_get_orders",
    {
      title: "주문 목록 조회",
      description: `특정 계좌의 주문 목록을 조회합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값
  - status (string, 필수): 주문 상태 필터.
    - "OPEN": 미체결 주문 (PENDING, PARTIAL_FILLED, PENDING_CANCEL, PENDING_REPLACE)
    - "CLOSED": 체결/취소/거부된 주문 (FILLED, CANCELED, REJECTED, REPLACED 등)
  - symbol (string, 선택): 종목 심볼 필터
  - from (string, 선택): 조회 시작일 (YYYY-MM-DD). 주문 생성 시간 기준
  - to (string, 선택): 조회 종료일 (YYYY-MM-DD)
  - cursor (string, 선택): 페이지네이션 cursor. 이전 응답의 nextCursor 값 (CLOSED만)
  - limit (number, 선택): 조회 건수. 기본값 20, 최대 100 (CLOSED만)

Returns:
  - orders[]: 주문 목록
    - orderId, symbol, side (BUY/SELL), orderType (LIMIT/MARKET)
    - timeInForce, status, price, quantity, orderAmount, currency
    - orderedAt, canceledAt
    - execution: 체결 정보 (filledQuantity, averageFilledPrice, filledAmount, commission, tax, filledAt, settlementDate)
  - nextCursor: 다음 페이지 cursor (CLOSED, hasNext=true일 때)
  - hasNext: 다음 페이지 존재 여부`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        status: z.enum(["OPEN", "CLOSED"]).describe("주문 상태 필터. \"OPEN\" (미체결) 또는 \"CLOSED\" (완결)"),
        symbol: z.string().optional().describe("종목 심볼 필터 (선택)"),
        from: z.string().optional().describe("조회 시작일 (YYYY-MM-DD, 선택)"),
        to: z.string().optional().describe("조회 종료일 (YYYY-MM-DD, 선택)"),
        cursor: z.string().optional().describe("페이지네이션 cursor. 이전 응답의 nextCursor 값 (CLOSED만, 선택)"),
        limit: z.number().int().min(1).max(100).default(20).describe("조회 건수. 기본값 20, 최대 100 (CLOSED만)"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ accountSeq, status, symbol, from, to, cursor, limit }) => {
      try {
        const params: Record<string, unknown> = { status, limit };
        if (symbol) params["symbol"] = symbol;
        if (from) params["from"] = from;
        if (to) params["to"] = to;
        if (cursor) params["cursor"] = cursor;

        const data = await apiRequest<unknown>("/api/v1/orders", "GET", undefined, params, accountSeq);
        const text = JSON.stringify(data, null, 2);
        return { content: [{ type: "text", text: truncateIfNeeded(text, CHARACTER_LIMIT) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  server.registerTool(
    "toss_get_order",
    {
      title: "주문 상세 조회",
      description: `특정 주문의 상세 정보를 조회합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값
  - orderId (string, 필수): 주문 식별자. toss_create_order 또는 toss_get_orders 응답의 orderId 값

Returns:
  - orderId, symbol, side (BUY/SELL), orderType (LIMIT/MARKET)
  - timeInForce, status, price, quantity, orderAmount, currency
  - orderedAt, canceledAt
  - execution: 체결 정보 (filledQuantity, averageFilledPrice, filledAmount, commission, tax, filledAt, settlementDate)`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        orderId: z.string().describe("주문 식별자. toss_create_order 또는 toss_get_orders 응답의 orderId 값"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ accountSeq, orderId }) => {
      try {
        const data = await apiRequest<unknown>(
          `/api/v1/orders/${encodeURIComponent(orderId)}`,
          "GET",
          undefined,
          undefined,
          accountSeq
        );
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  // ⚠️ 실제 거래가 발생하는 도구입니다. destructiveHint: true
  server.registerTool(
    "toss_create_order",
    {
      title: "주문 생성 (실거래 주의)",
      description: `⚠️ 경고: 이 도구는 실제 주식 주문을 생성합니다. 실제 자금이 사용됩니다.

주문을 생성합니다. 수량 기반 또는 금액 기반(US 시장가 매수만) 주문을 지원합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값
  - symbol (string, 필수): 종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)
  - side (string, 필수): 주문 방향. "BUY" (매수) 또는 "SELL" (매도)
  - orderType (string, 필수): 호가 유형. "LIMIT" (지정가) 또는 "MARKET" (시장가)
  - quantity (string, 선택): 주문 수량. quantity 또는 orderAmount 중 하나 필수
    - KR: 양의 정수 (예: "10")
    - US MARKET SELL: 소수점 허용 (예: "0.5")
  - orderAmount (string, 선택): 주문 금액 (USD). US 시장가 매수(MARKET BUY)만 사용 가능 (예: "100.5")
  - price (string, 선택): 주문 가격. orderType=LIMIT일 때 필수
    - KR: 정수 원화 (예: "70000")
    - US: 소수점 달러 (예: "185.50")
  - timeInForce (string, 선택): 주문 유효 조건. "DAY" (기본, 당일 유효) 또는 "CLS" (장마감, US LIMIT만)
  - clientOrderId (string, 선택): 클라이언트 주문 ID. 최대 36자, 영숫자/-/_. 멱등성 키로 사용 (10분간 유효)
  - confirmHighValueOrder (boolean, 선택): 고액 주문 확인 플래그. 1억원 이상 주문 시 true 필수

Returns:
  - orderId: 서버 생성 주문 식별자 (정정/취소 시 사용)
  - clientOrderId: 요청한 clientOrderId (미전달 시 null)`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        symbol: z.string().describe("종목 심볼. KRX: 6자리 숫자 (예: 005930), US: 영문 티커 (예: AAPL)"),
        side: z.enum(["BUY", "SELL"]).describe("주문 방향. \"BUY\" (매수) 또는 \"SELL\" (매도)"),
        orderType: z.enum(["LIMIT", "MARKET"]).describe("호가 유형. \"LIMIT\" (지정가) 또는 \"MARKET\" (시장가)"),
        quantity: z
          .string()
          .optional()
          .describe("주문 수량. quantity 또는 orderAmount 중 하나 필수. KR: 정수, US MARKET SELL: 소수점 허용"),
        orderAmount: z
          .string()
          .optional()
          .describe("주문 금액 (USD). US 시장가 매수(MARKET BUY)만 사용 가능 (예: \"100.5\")"),
        price: z
          .string()
          .optional()
          .describe("주문 가격. LIMIT 주문 시 필수. KR: 원화 정수 (예: \"70000\"), US: 달러 소수점 (예: \"185.50\")"),
        timeInForce: z
          .enum(["DAY", "CLS"])
          .default("DAY")
          .describe("주문 유효 조건. \"DAY\" (기본, 당일 유효) 또는 \"CLS\" (장마감, US LIMIT만 지원)"),
        clientOrderId: z
          .string()
          .max(36)
          .optional()
          .describe("클라이언트 주문 ID. 최대 36자, 영숫자/-/_. 멱등성 키 (10분 유효)"),
        confirmHighValueOrder: z
          .boolean()
          .default(false)
          .describe("고액 주문 확인 플래그. 1억원 이상 주문 시 true 필수"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ accountSeq, symbol, side, orderType, quantity, orderAmount, price, timeInForce, clientOrderId, confirmHighValueOrder }) => {
      try {
        const body: Record<string, unknown> = { symbol, side, orderType, timeInForce };
        if (quantity !== undefined) body["quantity"] = quantity;
        if (orderAmount !== undefined) body["orderAmount"] = orderAmount;
        if (price !== undefined) body["price"] = price;
        if (clientOrderId !== undefined) body["clientOrderId"] = clientOrderId;
        if (confirmHighValueOrder) body["confirmHighValueOrder"] = confirmHighValueOrder;

        const data = await apiRequest<unknown>("/api/v1/orders", "POST", body, undefined, accountSeq);
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  // ⚠️ 실제 주문을 정정합니다.
  server.registerTool(
    "toss_modify_order",
    {
      title: "주문 정정 (실거래 주의)",
      description: `⚠️ 경고: 이 도구는 실제 주식 주문을 정정합니다.

미체결(PENDING/PARTIAL_FILLED) 상태의 주문을 정정합니다.
KR 주식: 수량과 가격 변경 가능. US 주식: 가격만 변경 가능 (수량 변경 불가).

Args:
  - accountSeq (number, 필수): 계좌 시퀀스
  - orderId (string, 필수): 정정할 주문의 orderId
  - orderType (string, 필수): 변경할 호가 유형. "LIMIT" 또는 "MARKET"
  - quantity (string, 선택): 변경할 수량. KR 주식 필수, US 주식 불가 (양의 정수만)
  - price (string, 선택): 변경할 가격. orderType=LIMIT일 때 필수
  - confirmHighValueOrder (boolean, 선택): 고액 주문 확인 플래그. 1억원 이상 시 true 필수

Returns:
  - orderId: 정정된 주문의 식별자`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        orderId: z.string().describe("정정할 주문의 orderId"),
        orderType: z.enum(["LIMIT", "MARKET"]).describe("변경할 호가 유형. \"LIMIT\" 또는 \"MARKET\""),
        quantity: z
          .string()
          .optional()
          .describe("변경할 수량. KR 주식 필수, US 주식 불가. 양의 정수만 허용 (예: \"15\")"),
        price: z
          .string()
          .optional()
          .describe("변경할 가격. orderType=LIMIT일 때 필수. KR: 정수, US: 소수점 (예: \"71000\")"),
        confirmHighValueOrder: z
          .boolean()
          .default(false)
          .describe("고액 주문 확인 플래그. 1억원 이상 주문 시 true 필수"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ accountSeq, orderId, orderType, quantity, price, confirmHighValueOrder }) => {
      try {
        const body: Record<string, unknown> = { orderType };
        if (quantity !== undefined) body["quantity"] = quantity;
        if (price !== undefined) body["price"] = price;
        if (confirmHighValueOrder) body["confirmHighValueOrder"] = confirmHighValueOrder;

        const data = await apiRequest<unknown>(
          `/api/v1/orders/${encodeURIComponent(orderId)}/modify`,
          "POST",
          body,
          undefined,
          accountSeq
        );
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );

  // ⚠️ 실제 주문을 취소합니다.
  server.registerTool(
    "toss_cancel_order",
    {
      title: "주문 취소 (실거래 주의)",
      description: `⚠️ 경고: 이 도구는 실제 주식 주문을 취소합니다.

미체결(PENDING/PARTIAL_FILLED) 상태의 주문을 취소합니다.

Args:
  - accountSeq (number, 필수): 계좌 시퀀스
  - orderId (string, 필수): 취소할 주문의 orderId

Returns:
  - orderId: 취소된 주문의 식별자`,
      inputSchema: z.object({
        accountSeq: z.number().int().describe("계좌 시퀀스. toss_get_accounts 응답의 accountSeq 값"),
        orderId: z.string().describe("취소할 주문의 orderId"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ accountSeq, orderId }) => {
      try {
        const data = await apiRequest<unknown>(
          `/api/v1/orders/${encodeURIComponent(orderId)}/cancel`,
          "POST",
          {},
          undefined,
          accountSeq
        );
        return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return { content: [{ type: "text", text: handleApiError(error) }] };
      }
    }
  );
}
