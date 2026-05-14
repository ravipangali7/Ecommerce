import type { IncomingMessage } from "node:http";
import type { Connect, Plugin, PreviewServer, ViteDevServer } from "vite";
import { CWL_MESSAGE_PATH } from "../src/lib/chatwithleadConstants";

const UPSTREAM = "https://api.chatwithlead.com/api/v1/chat/message";

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function requestPathname(url: string | undefined): string {
  if (!url) return "";
  const q = url.indexOf("?");
  return q === -1 ? url : url.slice(0, q);
}

function safeOriginFromReferer(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export type ChatWithLeadProxyOptions = {
  apiKey: string;
  clientId: string;
};

function installChatWithLeadMiddleware(middlewares: Connect.Server, apiKey: string, clientId: string, configured: boolean) {
  middlewares.use(async (req, res, next) => {
    if (req.method !== "POST" || requestPathname(req.url) !== CWL_MESSAGE_PATH) {
      next();
      return;
    }

    if (!configured) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "ChatWithLead is not configured (set CHATWITHLEAD_API_KEY and CHATWITHLEAD_CLIENT_ID)." }));
      return;
    }

    let raw = "";
    try {
      raw = await readRequestBody(req);
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Failed to read request body." }));
      return;
    }

    let body: { message?: unknown; chatKey?: unknown };
    try {
      body = raw ? (JSON.parse(raw) as { message?: unknown; chatKey?: unknown }) : {};
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Invalid JSON body." }));
      return;
    }

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "message is required." }));
      return;
    }

    const chatKey = typeof body.chatKey === "string" ? body.chatKey.trim() : "";
    const origin =
      (typeof req.headers.origin === "string" && req.headers.origin) ||
      safeOriginFromReferer(typeof req.headers.referer === "string" ? req.headers.referer : undefined) ||
      `http://${req.headers.host || "localhost"}`;

    // First message: Bearer project API key. Continuation: Bearer returned chatKey (JWT).
    // If your project expects both keys (e.g. API key header + chat session), adjust here after verifying in their dashboard.
    const authToken = chatKey || apiKey;

    const upstreamBody = JSON.stringify({ message, clientId });

    try {
      const upstreamRes = await fetch(UPSTREAM, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Authorization: `Bearer ${authToken}`,
        },
        body: upstreamBody,
      });

      const text = await upstreamRes.text();
      res.statusCode = upstreamRes.status;
      res.setHeader("Content-Type", upstreamRes.headers.get("content-type") || "application/json");
      res.end(text);
    } catch (e) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          error: e instanceof Error ? e.message : "Upstream request failed.",
        }),
      );
    }
  });
}

/**
 * Dev/preview middleware: forwards chat requests to ChatWithLead without exposing the API key
 * in the browser bundle. Production static hosts need an equivalent rewrite or serverless route.
 */
export function chatWithLeadProxyPlugin(options: ChatWithLeadProxyOptions): Plugin {
  const { apiKey, clientId } = options;
  const configured = Boolean(apiKey?.trim() && clientId?.trim());

  return {
    name: "chatwithlead-proxy",
    configureServer(server: ViteDevServer) {
      installChatWithLeadMiddleware(server.middlewares, apiKey, clientId, configured);
    },
    configurePreviewServer(server: PreviewServer) {
      installChatWithLeadMiddleware(server.middlewares, apiKey, clientId, configured);
    },
  };
}
