#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerMarketDataTools } from "./tools/market-data.js";
import { registerStockInfoTools } from "./tools/stock-info.js";
import { registerMarketInfoTools } from "./tools/market-info.js";
import { registerAccountTools } from "./tools/account.js";
import { registerOrderTools } from "./tools/order.js";

const server = new McpServer({
  name: "toss-invest-mcp-server",
  version: "1.0.0",
});

registerMarketDataTools(server);
registerStockInfoTools(server);
registerMarketInfoTools(server);
registerAccountTools(server);
registerOrderTools(server);

async function main(): Promise<void> {
  if (!process.env.TOSS_CLIENT_ID || !process.env.TOSS_CLIENT_SECRET) {
    console.error("ERROR: TOSS_CLIENT_ID and TOSS_CLIENT_SECRET environment variables are required.");
    console.error("토스증권 WTS에서 client_id와 client_secret을 발급받아 환경변수로 설정하세요.");
    process.exit(1);
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Toss Invest MCP server running via stdio");
}

main().catch((error: unknown) => {
  console.error("Server error:", error);
  process.exit(1);
});
