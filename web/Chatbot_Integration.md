# ChatWithLead floating widget — integration guide

Reusable notes for embedding the **ChatWithLead** floating chat in a **Vite + React** application (shadcn/ui + Tailwind assumed). Paths below use **`<vite-root>`** as the folder that contains `vite.config.ts`; rename to match your repo (for example `web/`, `apps/site/`, or the repository root).

The guide covers **UI layout**, **design tokens**, **behavior**, **environment variables**, and a **dev/preview proxy**. It avoids project-specific branding or host names.

---

## 1. Overview

- **Purpose:** A bottom-right floating launcher opens a compact panel that talks to ChatWithLead at `POST https://api.chatwithlead.com/api/v1/chat/message`.
- **Security:** The browser should not receive `CHATWITHLEAD_API_KEY`. The client posts to a same-origin path **`/__cwl/chat/message`**, handled in **Vite dev** and **`vite preview`** by middleware that adds `Authorization`, `Origin`, and injects `clientId` on the server side.
- **Build flag:** Show/hide is compiled in as `__CHATWITHLEAD_WIDGET__` (see §5).

---

## 2. Typical file layout

Adjust names and folders if your codebase differs.

| Piece | Typical path |
|--------|----------------|
| Floating UI | `<vite-root>/src/components/chatbot/ChatWithLeadFloatingWidget.tsx` |
| Shared proxy route constant | `<vite-root>/src/lib/chatwithleadConstants.ts` → `CWL_MESSAGE_PATH = "/__cwl/chat/message"` |
| Dev/preview middleware | `<vite-root>/vite-plugins/chatwithleadProxy.ts` |
| Enable flag + proxy registration | `<vite-root>/vite.config.ts` |
| Globals / `import.meta` extensions | `<vite-root>/src/vite-env.d.ts` |

**Mount:** Lazy-load the widget from your router shell (e.g. root layout or `App.tsx`):

- Wrap in `<Suspense fallback={null}>` if using `React.lazy`.
- Mount **outside** the main `<Routes>` (or parallel to it) so the launcher appears on every public route where the widget is enabled (§4).

If you hide the widget on “staff only” URLs, encode that in the widget component (example in §4).

---

## 3. UI specification

### 3.1 Outer shell

- **Position:** `fixed`, `bottom-4`, `right-4`.
- **Stacking:** `z-[100]` (raise or lower if it conflicts with modals).
- **Pointer events:** Parent `pointer-events-none`; interactive children `pointer-events-auto`.
- **Layout:** `flex flex-col items-end gap-2` — panel sits above the FAB when open.

### 3.2 Floating launcher

- **Button:** Icon button, ~`h-14 w-14`, `rounded-full`, `shadow-lg`.
- **Icon:** Lucide `MessageCircle` (~`h-6 w-6`) or equivalent.
- **A11y:** `aria-expanded`, `aria-label` toggling *Open chat* / *Close chat*.

### 3.3 Panel (when open)

- **Width:** `min(100vw - 2rem, 22rem)` pattern keeps margins on small screens.
- **Surface:** `rounded-lg`, `border`, theme `bg-card` / `text-card-foreground`, `shadow-xl`, `overflow-hidden`.
- **Vertical structure:** Header → scrollable transcript → optional error → composer.

#### Header

- Bar: muted background, bottom border; title short label (default copy: `"Chat"`); ghost icon close with `aria-label`.

#### Message list

- Scroll region ~320px tall (`h-80` equivalent).
- **Empty state:** Short hint (example: *Ask us anything — we will reply here.*), `text-xs text-muted-foreground`.
- **User:** Right-aligned bubbles, theme primary foreground.
- **Assistant:** Left-aligned, `bg-muted`, same typography.
- **Loading:** Inline *Thinking…* style row; optionally auto-scroll bottom while open (`scrollIntoView` on a sentinel).

#### Error banner

- Destructive border/background tint, small text; show proxy/API message or sensible fallbacks.

#### Composer

- Border-top row: text field + icon send; disable send and field while loading; `autoComplete="off"` on input.

### 3.4 Design tokens

Prefer **shadcn/ui** `Button`, `Input`, `ScrollArea` plus **Tailwind** so colors track your theme (`primary`, `muted`, `destructive`, `card`).

---

## 4. Visibility and routing

The widget should **`return null`** when:

1. **`__CHATWITHLEAD_WIDGET__`** is false at build time (§5), and/or  
2. **Your policy** hides it on certain paths (example: **`pathname.startsWith("/admin")`** for a separate admin SPA). Replace with roles, feature flags, or route prefixes relevant to **your** app.

Otherwise show the launcher on public routes.

---

## 5. Build-time enable flag

In `vite.config.ts`, expose a boolean constant (often via `define`):

| Client env override | Suggested semantics |
|--------------------|---------------------|
| `VITE_CHATWITHLEAD_WIDGET === "0"` | Force **off** |
| `VITE_CHATWITHLEAD_WIDGET === "1"` | Force **on** |
| Unset | **On** only if both server-side `CHATWITHLEAD_API_KEY` and `CHATWITHLEAD_CLIENT_ID` are non-empty (`loadEnv` at config time). |

Restart the dev server after changing `.env`; Vite reads config at startup.

---

## 6. Client send flow

1. Append outgoing text as **user** in local state (stable ids via `crypto.randomUUID()` where available).
2. **POST** same-origin **`CWL_MESSAGE_PATH`** (`/__cwl/chat/message`) with JSON:
   - `message` (string, required).
   - `chatKey` on later turns once returned by the API (omit on first message).
3. On success: persist `data.chatKey` in memory (`useRef`/store); append assistant reply from `data.message.content` (support string **or** array-shaped content if your API returns parts).
4. On failure: surface message in the error strip.
5. **Upstream body:** ChatWithLead expects **`message` + `clientId`** only; **`chatKey` must not be sent in upstream JSON**. The proxy should map `chatKey` to **`Authorization: Bearer`** for continuation turns.

---

## 7. Proxy (dev / `vite preview`)

Implement a Connect middleware plugin that:

1. Matches **POST** and pathname **`/__cwl/chat/message`** (keep in sync with `CWL_MESSAGE_PATH`).
2. If secrets missing: respond **503** with JSON error.
3. Forward to **`https://api.chatwithlead.com/api/v1/chat/message`** with:
   - **Body:** `{ "message": "<trimmed>", "clientId": "<from env>" }`.
   - **Headers:** `Content-Type: application/json`, **`Origin`** (request `Origin`, else parse `Referer`, else synthesize from `Host` — ChatWithLead often requires Origin).
   - **`Authorization`:** Bearer **chatKey** when the client sends a session JWT; otherwise Bearer **API key**.
4. Return upstream status and body verbatim (or normalized JSON).

**Hosting:** Serving **`dist/`** as static files **does not** run Vite middleware. Production needs the same forwarding (reverse proxy, edge function, small backend route) without exposing **`CHATWITHLEAD_API_KEY`** to browsers.

---

## 8. Environment variables

Put these in **`<vite-root>/.env`** (or CI secrets). Do **not** prefix **`CHATWITHLEAD_*`** with `VITE_`.

| Variable | Role |
|----------|------|
| `CHATWITHLEAD_API_KEY` | Project API key; first-message Bearer token. |
| `CHATWITHLEAD_CLIENT_ID` | Client UUID appended to upstream body by proxy. |
| `VITE_CHATWITHLEAD_WIDGET` | Optional **"1"** / **"0"** overrides (§5). |

---

## 9. Local testing

1. Set `CHATWITHLEAD_API_KEY` and `CHATWITHLEAD_CLIENT_ID`; optionally set `VITE_CHATWITHLEAD_WIDGET`.
2. From `<vite-root>`: **`npm run dev`** (dev URL/port come from **`vite.config.ts`**).
3. On a route where the widget is shown, send a message and a follow-up to confirm **`chatKey`** continuation.

Verify **`npm run build && npm run preview`** if you rely on the preview server’s middleware.

---

## 10. Customizing the UI

Centralize tweaks in **`ChatWithLeadFloatingWidget.tsx`** (or your renamed component): FAB position/z-index, panel size, copy, bubble colors. Keep **`CWL_MESSAGE_PATH`** aligned with **`chatwithleadProxy.ts`** (or your server route).

---

## 11. Coexisting with other widgets

If you ship **another** chat or support script (commercial widget, CRM bubble, etc.):

- Decide **which** launcher is visible, or stagger **z-index** and corner offsets so FABs don’t overlap.
- Use env flags per vendor so integrations can be enabled independently without code churn.

---

## 12. Example tree (rename `<vite-root>`)

```
<vite-root>/
├── Chatbot_Integration.md        ← optional; copy this guide into any repo
├── vite.config.ts
├── vite-plugins/
│   └── chatwithleadProxy.ts
└── src/
    ├── App.tsx                   ← or layout: mount lazy widget alongside routes
    ├── lib/chatwithleadConstants.ts
    ├── components/chatbot/
    │   └── ChatWithLeadFloatingWidget.tsx
    └── vite-env.d.ts
```

---

## 13. Reuse checklist

Copy or adapt files from your reference implementation, then verify:

- [ ] `vite.config.ts` uses `loadEnv`, registers proxy plugin, and `define`s `__CHATWITHLEAD_WIDGET__`.
- [ ] `tsconfig`/Node config includes **`vite-plugins`** if you typecheck plugins separately.
- [ ] Widget `fetch` target matches **`CWL_MESSAGE_PATH`**.
- [ ] Production has a **`/__cwl/chat/message`** (or renamed) backend equivalent.

