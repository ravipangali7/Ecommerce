import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import CustomerPortalLayout from "@/components/layout/CustomerPortalLayout";
import colors from "@/constants/colors";
import { apiGet, apiPatch } from "@/lib/api";

type Addr = {
  fullName?: string;
  phone?: string;
  line1?: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
};

const empty: Addr = { fullName: "", phone: "", line1: "", city: "", state: "", postalCode: "", country: "Nepal" };

const AddressesPage = () => {
  const qc = useQueryClient();
  const { data: me } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => apiGet<{ shippingAddress: Addr }>("/auth/me/"),
  });
  const [ship, setShip] = useState<Addr>(empty);

  useEffect(() => {
    const s = me?.shippingAddress;
    if (s && typeof s === "object") setShip({ ...empty, ...s });
  }, [me]);

  const save = useMutation({
    mutationFn: () => apiPatch("/auth/me/", { shippingAddress: ship }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auth", "me"] }),
  });

  return (
    <CustomerPortalLayout>
      <h2 className="font-semibold mb-4" style={{ color: colors.textPrimary }}>
        Shipping address
      </h2>
      <p className="text-xs mb-4" style={{ color: colors.textMuted }}>
        Stored on your profile for checkout defaults.
      </p>

      <div className="rounded-xl p-4 md:p-6" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <div className="flex items-start gap-3 mb-4">
          <MapPin size={18} className="mt-0.5 flex-shrink-0" style={{ color: colors.primary }} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
            {(
              [
                ["fullName", "Full name"],
                ["phone", "Phone"],
                ["line1", "Street / line 1"],
                ["city", "City"],
                ["state", "State"],
                ["postalCode", "Postal code"],
                ["country", "Country"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className={k === "line1" ? "md:col-span-2" : ""}>
                <label className="text-xs font-medium mb-1 block" style={{ color: colors.textPrimary }}>
                  {label}
                </label>
                <input
                  type="text"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={String(ship[k] ?? "")}
                  onChange={e => setShip({ ...ship, [k]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </div>
        {save.isError && <p className="text-sm mb-2" style={{ color: colors.error }}>{(save.error as Error).message}</p>}
        {save.isSuccess && <p className="text-sm mb-2" style={{ color: colors.success }}>Saved.</p>}
        <button
          type="button"
          className="h-10 px-6 rounded-lg text-sm font-medium"
          style={{ backgroundColor: colors.primary, color: colors.white }}
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving…" : "Save address"}
        </button>
      </div>
    </CustomerPortalLayout>
  );
};

export default AddressesPage;
