import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";

/** Public API shape — matches `location_dict` on the server */
export type StoreLocation = {
  id: number;
  name: string;
  location: string;
  contact: string;
  time: string;
  image: string | null;
  map: string;
  videoUrl: string;
  inValley: boolean;
};

const googleMapsSearchUrl = (name: string, address: string) => {
  const q = encodeURIComponent(`${name}, ${address}`.trim());
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
};

export const openMapHref = (loc: StoreLocation) => {
  const m = (loc.map || "").trim();
  if (m) return m;
  return googleMapsSearchUrl(loc.name, loc.location);
};

const LocationsPage = () => {
  const { data: locations = [], isLoading } = useQuery({
    queryKey: ["locations"],
    queryFn: () => apiGet<StoreLocation[]>("/locations/"),
    staleTime: 120_000,
    retry: false,
  });

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-6 md:py-10">
        <h1 className="text-2xl md:text-3xl font-bold mb-2" style={{ color: colors.textPrimary }}>
          Store locations
        </h1>
        <p className="text-sm md:text-base mb-8 max-w-2xl" style={{ color: colors.textSecondary }}>
          Visit us in person. Open directions in Maps or watch a short video guide for each branch.
        </p>

        {isLoading ? (
          <p className="text-sm" style={{ color: colors.textMuted }}>
            Loading locations…
          </p>
        ) : locations.length === 0 ? (
          <p className="text-sm" style={{ color: colors.textMuted }}>
            No store locations are listed yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
            {locations.map(loc => {
              const mapHref = openMapHref(loc);
              const video = (loc.videoUrl || "").trim();
              return (
                <article
                  key={loc.id}
                  className="rounded-2xl overflow-hidden shadow-premium flex flex-col"
                  style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
                >
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    {loc.image ? (
                      <img src={loc.image} alt="" className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-sm" style={{ color: colors.textMuted }}>
                        No photo
                      </div>
                    )}
                  </div>
                  <div className="p-5 md:p-6 flex-1 flex flex-col">
                    <h2 className="text-lg font-bold mb-3 flex items-center gap-2" style={{ color: colors.textPrimary }}>
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: colors.success }} aria-hidden />
                      {loc.name}
                    </h2>
                    <p className="text-sm flex items-start gap-2 mb-3" style={{ color: colors.textSecondary }}>
                      <MapPin size={16} className="flex-shrink-0 mt-0.5" style={{ color: colors.primary }} />
                      {loc.location}
                    </p>
                    {loc.contact ? (
                      <p className="text-sm mb-2" style={{ color: colors.textSecondary }}>
                        <span className="font-medium" style={{ color: colors.textPrimary }}>
                          Contact:{" "}
                        </span>
                        {loc.contact}
                      </p>
                    ) : null}
                    {loc.time ? (
                      <p className="text-sm mb-5" style={{ color: colors.textSecondary }}>
                        <span className="font-medium" style={{ color: colors.textPrimary }}>
                          Hours:{" "}
                        </span>
                        {loc.time}
                      </p>
                    ) : (
                      <div className="mb-5" />
                    )}
                    <div className="mt-auto flex flex-col sm:flex-row gap-3">
                      <a
                        href={mapHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center h-11 px-5 rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
                        style={{ backgroundColor: colors.success, color: colors.white }}
                      >
                        Open Map
                      </a>
                      {video ? (
                        <a
                          href={video}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center h-11 px-5 rounded-xl text-sm font-semibold transition-colors hover:bg-red-50"
                          style={{
                            backgroundColor: colors.white,
                            color: colors.error,
                            border: `2px solid ${colors.error}`,
                          }}
                        >
                          Video Guide
                        </a>
                      ) : (
                        <span
                          className="inline-flex items-center justify-center h-11 px-5 rounded-xl text-sm font-medium cursor-not-allowed"
                          style={{
                            backgroundColor: colors.gray100,
                            color: colors.textMuted,
                            border: `1px solid ${colors.border}`,
                          }}
                          title="No video link for this location yet"
                        >
                          Video Guide
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </WebsiteLayout>
  );
};

export default LocationsPage;
