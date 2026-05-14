import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { CWL_MESSAGE_PATH } from "@/lib/chatwithleadConstants";

type ChatRole = "user" | "assistant";

type ChatEntry = {
  id: string;
  role: ChatRole;
  content: string;
};

type ProxySuccessPayload = {
  success?: boolean;
  data?: {
    chatKey?: string;
    message?: {
      role?: string;
      content?: unknown;
    };
  };
  error?: string;
};

function extractAssistantText(message: { content?: unknown } | undefined | null): string {
  if (!message || typeof message !== "object") return "";
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) return String((part as { text?: unknown }).text ?? "");
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

export default function ChatWithLeadFloatingWidget() {
  const location = useLocation();
  const enabled = __CHATWITHLEAD_WIDGET__ && !location.pathname.startsWith("/admin");
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const chatKeyRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [open, messages, loading]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setError(null);
    setLoading(true);
    const userEntry: ChatEntry = { id: newId(), role: "user", content: text };
    setMessages((prev) => [...prev, userEntry]);

    try {
      const res = await fetch(CWL_MESSAGE_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          ...(chatKeyRef.current ? { chatKey: chatKeyRef.current } : {}),
        }),
      });

      const raw = await res.text();
      let json: ProxySuccessPayload | Record<string, unknown> | null = null;
      try {
        json = raw ? (JSON.parse(raw) as ProxySuccessPayload) : null;
      } catch {
        json = null;
      }

      if (!res.ok) {
        const errMsg =
          (json && typeof json === "object" && "error" in json && typeof (json as { error?: unknown }).error === "string"
            ? (json as { error: string }).error
            : null) || raw || `Request failed (${res.status})`;
        setError(errMsg);
        setLoading(false);
        return;
      }

      const payload = json as ProxySuccessPayload;
      if (payload?.success === false) {
        setError(typeof payload.error === "string" ? payload.error : "Chat request was not successful.");
        setLoading(false);
        return;
      }

      const nextKey = typeof payload.data?.chatKey === "string" ? payload.data.chatKey : null;
      if (nextKey) {
        chatKeyRef.current = nextKey;
      }

      const assistantText = extractAssistantText(payload.data?.message);
      if (assistantText) {
        setMessages((prev) => [...prev, { id: newId(), role: "assistant", content: assistantText }]);
      } else {
        setError("No assistant reply in response.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setLoading(false);
    }
  }, [input, loading]);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col items-end gap-2">
      {open && (
        <div
          className={cn(
            "pointer-events-auto flex w-[min(100vw-2rem,22rem)] flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-xl",
          )}
        >
          <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-2">
            <span className="text-sm font-semibold">Chat</span>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setOpen(false)} aria-label="Close chat">
              <X className="h-4 w-4" />
            </Button>
          </div>

          <ScrollArea className="h-80 px-3 py-2">
            <div className="flex flex-col gap-2 pr-2">
              {messages.length === 0 && !loading && (
                <p className="text-xs text-muted-foreground">Ask us anything — we will reply here.</p>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "max-w-[90%] rounded-lg px-3 py-2 text-sm leading-snug",
                    m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "mr-auto bg-muted",
                  )}
                >
                  {m.content}
                </div>
              ))}
              {loading && (
                <div className="mr-auto rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Thinking…</div>
              )}
              <div ref={listEndRef} />
            </div>
          </ScrollArea>

          {error && <div className="mx-3 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-xs text-destructive">{error}</div>}

          <form
            className="flex gap-2 border-t p-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a message…"
              disabled={loading}
              className="text-sm"
              autoComplete="off"
            />
            <Button type="submit" size="icon" disabled={loading || !input.trim()} aria-label="Send message">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}

      <Button
        type="button"
        size="icon"
        className={cn("pointer-events-auto h-14 w-14 rounded-full shadow-lg")}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close chat" : "Open chat"}
      >
        <MessageCircle className="h-6 w-6" />
      </Button>
    </div>
  );
}
