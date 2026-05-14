import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Send, Users } from "lucide-react";
import { AdminRichTextEditor } from "@/components/admin/AdminRichTextEditor";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminGenericPage from "@/pages/admin/AdminGenericPage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";

type SendResponse = { sentCount: number; failedCount?: number; message?: string };

function newsletterEditorHasContent(html: string): boolean {
  if (typeof document === "undefined") {
    return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim().length > 0;
  }
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
  return text.trim().length > 0;
}

const AdminNewsletterPage = () => {
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sendFeedback, setSendFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const { data: subMeta } = useQuery({
    queryKey: ["admin", "subscribers", "count-preview"],
    queryFn: () =>
      apiGet<{ count?: number }>("/admin/subscribers/", { query: { page: 1, limit: 1 } }),
    staleTime: 60_000,
  });
  const approxCount = typeof subMeta?.count === "number" ? subMeta.count : undefined;

  const sendMutation = useMutation({
    mutationFn: (body: { subject: string; message: string }) =>
      apiPost<SendResponse>("/admin/newsletter/send/", body),
    onSuccess: data => {
      setSendFeedback({
        type: "ok",
        text:
          data.failedCount && data.failedCount > 0
            ? `${data.message ?? "Done."} (${data.sentCount} sent, ${data.failedCount} failed)`
            : data.message ?? `Sent to ${data.sentCount} subscriber(s).`,
      });
      setSubject("");
      setMessage("");
      void queryClient.invalidateQueries({ queryKey: ["admin", "subscribers"] });
    },
    onError: (e: Error) => {
      setSendFeedback({ type: "err", text: e.message || "Could not send newsletter." });
    },
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSendFeedback(null);
    const s = subject.trim();
    const m = message.trim();
    if (!s || !newsletterEditorHasContent(m)) {
      setSendFeedback({ type: "err", text: "Subject and message are required." });
      return;
    }
    sendMutation.mutate({ subject: s, message: m });
  };

  return (
    <AdminLayout>
      <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>
        Newsletter
      </h1>

      <Tabs defaultValue="send" className="w-full">
        <TabsList
          className="mb-4 h-auto flex-wrap justify-start gap-1 rounded-xl p-1"
          style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
        >
          <TabsTrigger value="send" className="gap-2 rounded-lg data-[state=active]:shadow-sm">
            <Send size={16} aria-hidden />
            Send newsletter
          </TabsTrigger>
          <TabsTrigger value="subscribers" className="gap-2 rounded-lg data-[state=active]:shadow-sm">
            <Users size={16} aria-hidden />
            Subscribers
          </TabsTrigger>
        </TabsList>

        <TabsContent value="send" className="mt-0 outline-none">
          <div
            className="rounded-xl p-6 max-w-4xl"
            style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          >
            <p className="text-sm mb-4 flex items-center gap-2" style={{ color: colors.textMuted }}>
              <Mail size={16} aria-hidden />
              Email goes to every active subscriber (same as site signup list). Configure SMTP under Settings if
              sending fails.
              {approxCount !== undefined ? (
                <span className="font-medium" style={{ color: colors.textPrimary }}>
                  {" "}
                  ({approxCount} active)
                </span>
              ) : null}
            </p>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label htmlFor="nl-subject" className="block text-sm font-medium mb-1" style={{ color: colors.textPrimary }}>
                  Subject
                </label>
                <input
                  id="nl-subject"
                  type="text"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
                  placeholder="April deals"
                  maxLength={255}
                />
              </div>
              <AdminRichTextEditor
                label="Message"
                value={message}
                onChange={setMessage}
                placeholder="Write your newsletter…"
                minHeightPx={260}
              />
              {sendFeedback ? (
                <p className="text-sm" style={{ color: sendFeedback.type === "ok" ? colors.success : colors.error }}>
                  {sendFeedback.text}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={sendMutation.isPending}
                className="h-10 px-5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                style={{ backgroundColor: colors.primary, color: colors.white }}
              >
                <Send size={16} aria-hidden />
                {sendMutation.isPending ? "Sending…" : "Send to all subscribers"}
              </button>
            </form>
          </div>
        </TabsContent>

        <TabsContent value="subscribers" className="mt-0 outline-none">
          <AdminGenericPage title="Subscribers" resource="subscribers" noLayout hideTitle />
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
};

export default AdminNewsletterPage;
