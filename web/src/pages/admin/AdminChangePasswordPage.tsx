import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import AdminLayout from "@/components/layout/AdminLayout";
import colors from "@/constants/colors";
import { apiPatch } from "@/lib/api";

const AdminChangePasswordPage = () => {
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [localError, setLocalError] = useState("");

  const changePassword = useMutation({
    mutationFn: () =>
      apiPatch("/auth/me/", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      }),
    onSuccess: () => {
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setLocalError("");
    },
  });

  const submit = () => {
    setLocalError("");
    if (!form.currentPassword || !form.newPassword || !form.confirmPassword) {
      setLocalError("Please fill all fields.");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setLocalError("New password and confirm password must match.");
      return;
    }
    changePassword.reset();
    changePassword.mutate();
  };

  return (
    <AdminLayout>
      <div className="max-w-xl rounded-xl p-4 md:p-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <h1 className="text-lg font-semibold mb-6" style={{ color: colors.textPrimary }}>
          Change Password
        </h1>

        {localError ? <p className="text-sm mb-3" style={{ color: colors.error }}>{localError}</p> : null}
        {changePassword.isError ? (
          <p className="text-sm mb-3" style={{ color: colors.error }}>
            {(changePassword.error as Error).message}
          </p>
        ) : null}
        {changePassword.isSuccess ? (
          <p className="text-sm mb-3" style={{ color: colors.success }}>
            Password changed successfully.
          </p>
        ) : null}

        <div className="space-y-4 mb-6">
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Current Password
            </label>
            <input
              type="password"
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.currentPassword}
              onChange={e => setForm({ ...form, currentPassword: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              New Password
            </label>
            <input
              type="password"
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.newPassword}
              onChange={e => setForm({ ...form, newPassword: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Confirm New Password
            </label>
            <input
              type="password"
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.confirmPassword}
              onChange={e => setForm({ ...form, confirmPassword: e.target.value })}
            />
          </div>
        </div>

        <button
          type="button"
          className="h-11 px-8 rounded-lg text-sm font-medium disabled:opacity-50"
          style={{ backgroundColor: colors.primary, color: colors.white }}
          disabled={changePassword.isPending}
          onClick={submit}
        >
          {changePassword.isPending ? "Updating..." : "Update Password"}
        </button>
      </div>
    </AdminLayout>
  );
};

export default AdminChangePasswordPage;
