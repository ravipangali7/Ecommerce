import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiGet, apiPost } from "@/lib/api";
import { featureIsActive, featureLabel, useFeatureSettings } from "@/lib/featureSettings";

type BookingTypeRow = { id: number; name: string };
type Me = { firstName: string; lastName: string; email: string };

const BookingPage = () => {
  const navigate = useNavigate();
  const { map: featureMap } = useFeatureSettings();
  const bookingActive = featureIsActive(featureMap, "booking");
  const pageTitle = featureLabel(featureMap, "booking", "Book appointment");

  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<Me>("/auth/me/"),
  });

  const { data: types = [], isLoading: typesLoading } = useQuery({
    queryKey: ["account", "booking-types"],
    queryFn: () => apiGet<BookingTypeRow[]>("/account/bookings/types/"),
    enabled: bookingActive,
  });

  const [form, setForm] = useState({
    name: "",
    email: "",
    bookingTypeId: "",
    date: "",
    time: "",
  });
  const [err, setErr] = useState("");
  const [doneId, setDoneId] = useState<number | null>(null);

  useEffect(() => {
    if (!me) return;
    const full = [me.firstName, me.lastName].filter(Boolean).join(" ").trim();
    setForm(prev => ({
      ...prev,
      name: prev.name || full,
      email: prev.email || me.email || "",
    }));
  }, [me]);

  const submit = useMutation({
    mutationFn: () =>
      apiPost<{ id: number }>("/account/bookings/", {
        name: form.name.trim(),
        email: form.email.trim(),
        bookingTypeId: Number(form.bookingTypeId),
        date: form.date,
        time: form.time,
      }),
    onSuccess: data => {
      setDoneId(data.id);
      setErr("");
    },
    onError: e => setErr((e as Error).message || "Could not submit booking"),
  });

  if (!bookingActive) {
    return (
      <WebsiteLayout>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <p className="text-sm" style={{ color: colors.textMuted }}>
            Appointments are not available at the moment.
          </p>
          <Link to="/" className="inline-block mt-4 text-sm font-medium" style={{ color: colors.primary }}>
            Back to home
          </Link>
        </div>
      </WebsiteLayout>
    );
  }

  if (doneId != null) {
    return (
      <WebsiteLayout>
        <div className="max-w-lg mx-auto px-4 py-12 text-center">
          <p className="text-lg font-semibold mb-2" style={{ color: colors.success }}>
            Booking submitted
          </p>
          <p className="text-sm mb-6" style={{ color: colors.textSecondary }}>
            Reference #{doneId}. We will review your request and update the status in your account.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to={`/account/bookings/${doneId}`}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold"
              style={{ backgroundColor: colors.primary, color: colors.white }}
            >
              View status
            </Link>
            <Link
              to="/account/bookings"
              className="px-5 py-2.5 rounded-xl text-sm font-medium"
              style={{ border: `1px solid ${colors.border}`, color: colors.textPrimary }}
            >
              All bookings
            </Link>
          </div>
        </div>
      </WebsiteLayout>
    );
  }

  return (
    <WebsiteLayout>
      <div className="max-w-[640px] mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: colors.primaryLight }}
          >
            <CalendarDays size={24} style={{ color: colors.primary }} />
          </div>
          <div>
            <h1 className="text-2xl font-bold" style={{ color: colors.textPrimary }}>
              {pageTitle}
            </h1>
            <p className="text-sm mt-0.5" style={{ color: colors.textMuted }}>
              Signed in as {me?.email ?? "…"}. All fields are required.
            </p>
          </div>
        </div>

        <form
          className="rounded-2xl p-6 space-y-4"
          style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
          onSubmit={e => {
            e.preventDefault();
            setErr("");
            if (!form.bookingTypeId) {
              setErr("Please select a booking type.");
              return;
            }
            submit.mutate();
          }}
        >
          {err && (
            <p className="text-sm rounded-lg px-3 py-2" style={{ backgroundColor: colors.errorLight, color: colors.error }}>
              {err}
            </p>
          )}

          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Booking type
            </label>
            <select
              className="w-full h-11 px-3 rounded-xl text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.bookingTypeId}
              onChange={e => setForm({ ...form, bookingTypeId: e.target.value })}
              disabled={typesLoading || submit.isPending}
              required
            >
              <option value="">{typesLoading ? "Loading…" : "Select type"}</option>
              {types.map(t => (
                <option key={t.id} value={String(t.id)}>
                  {t.name}
                </option>
              ))}
            </select>
            {!typesLoading && types.length === 0 && (
              <p className="text-xs mt-1" style={{ color: colors.textMuted }}>
                No booking types configured yet. Please contact the store.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Your name
              </label>
              <input
                type="text"
                className="w-full h-11 px-3 rounded-xl text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                required
                disabled={submit.isPending}
              />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Email
              </label>
              <input
                type="email"
                className="w-full h-11 px-3 rounded-xl text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                required
                disabled={submit.isPending}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Date
              </label>
              <input
                type="date"
                className="w-full h-11 px-3 rounded-xl text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.date}
                onChange={e => setForm({ ...form, date: e.target.value })}
                required
                disabled={submit.isPending}
              />
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                Time
              </label>
              <input
                type="time"
                className="w-full h-11 px-3 rounded-xl text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form.time}
                onChange={e => setForm({ ...form, time: e.target.value })}
                required
                disabled={submit.isPending}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
              style={{ backgroundColor: colors.primary, color: colors.white }}
              disabled={submit.isPending || types.length === 0}
            >
              {submit.isPending ? "Submitting…" : "Submit booking"}
            </button>
            <button
              type="button"
              className="px-4 py-2.5 rounded-xl text-sm"
              style={{ color: colors.textSecondary }}
              onClick={() => navigate("/account/bookings")}
            >
              My bookings
            </button>
          </div>
        </form>
      </div>
    </WebsiteLayout>
  );
};

export default BookingPage;
