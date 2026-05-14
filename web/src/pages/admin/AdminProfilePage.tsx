import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import AdminLayout from "@/components/layout/AdminLayout";
import colors from "@/constants/colors";
import { apiGet, apiPatch, apiPatchForm } from "@/lib/api";

type Me = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  username: string;
  profilePhoto: string | null;
};

const AdminProfilePage = () => {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: me, isLoading } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<Me>("/auth/me/"),
  });
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!me) return;
    setForm({
      firstName: me.firstName || "",
      lastName: me.lastName || "",
      phone: me.phone || "",
    });
    setPendingPhoto(null);
    setPhotoPreview(null);
  }, [me]);

  useEffect(() => {
    return () => {
      if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const save = useMutation({
    mutationFn: async () => {
      if (pendingPhoto) {
        const fd = new FormData();
        fd.append("firstName", form.firstName);
        fd.append("lastName", form.lastName);
        fd.append("phone", form.phone);
        fd.append("profilePhoto", pendingPhoto);
        return apiPatchForm<Me>("/auth/me/", fd);
      }
      return apiPatch<Me>("/auth/me/", {
        firstName: form.firstName,
        lastName: form.lastName,
        phone: form.phone,
      });
    },
    onSuccess: () => {
      if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
      setPhotoPreview(null);
      setPendingPhoto(null);
      void qc.invalidateQueries({ queryKey: ["auth", "me"] });
    },
  });

  const avatarSrc = photoPreview || me?.profilePhoto || null;
  const initial = (me?.firstName || me?.email || "A").charAt(0).toUpperCase();

  return (
    <AdminLayout>
      <div className="max-w-3xl rounded-xl p-4 md:p-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <h1 className="text-lg font-semibold mb-6" style={{ color: colors.textPrimary }}>
          Edit Profile
        </h1>

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={e => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
            setPendingPhoto(f);
            setPhotoPreview(URL.createObjectURL(f));
          }}
        />

        <div className="flex justify-center mb-6">
          <div className="relative">
            {avatarSrc ? (
              <img src={avatarSrc} alt="" className="w-24 h-24 rounded-full object-cover" loading="lazy" />
            ) : (
              <div
                className="w-24 h-24 rounded-full flex items-center justify-center text-3xl font-bold"
                style={{ backgroundColor: colors.primaryLight, color: colors.primary }}
              >
                {initial}
              </div>
            )}
            <button
              type="button"
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full flex items-center justify-center"
              style={{ backgroundColor: colors.primary, color: colors.white }}
              onClick={() => fileRef.current?.click()}
              aria-label="Change profile photo"
            >
              <Camera size={14} />
            </button>
          </div>
        </div>

        {isLoading && <p className="text-sm mb-3" style={{ color: colors.textMuted }}>Loading…</p>}
        {save.isError && <p className="text-sm mb-3" style={{ color: colors.error }}>{(save.error as Error).message}</p>}
        {save.isSuccess && <p className="text-sm mb-3" style={{ color: colors.success }}>Profile updated.</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              First Name
            </label>
            <input
              type="text"
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.firstName}
              onChange={e => setForm({ ...form, firstName: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Last Name
            </label>
            <input
              type="text"
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.lastName}
              onChange={e => setForm({ ...form, lastName: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Email
            </label>
            <input
              type="email"
              disabled
              className="w-full h-10 px-3 rounded-lg text-sm disabled:opacity-50"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.gray50 }}
              value={me?.email || ""}
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Phone
            </label>
            <input
              type="text"
              className="w-full h-10 px-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}` }}
              value={form.phone}
              onChange={e => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
              Username
            </label>
            <input
              type="text"
              disabled
              className="w-full h-10 px-3 rounded-lg text-sm disabled:opacity-50"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.gray50 }}
              value={me?.username || ""}
            />
          </div>
        </div>

        <button
          type="button"
          className="h-11 px-8 rounded-lg text-sm font-medium disabled:opacity-50"
          style={{ backgroundColor: colors.primary, color: colors.white }}
          disabled={save.isPending}
          onClick={() => {
            save.reset();
            save.mutate();
          }}
        >
          {save.isPending ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </AdminLayout>
  );
};

export default AdminProfilePage;
