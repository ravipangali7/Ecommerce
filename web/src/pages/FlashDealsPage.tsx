import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import WebsiteLayout from "@/components/layout/WebsiteLayout";
import ProductCard from "@/components/shared/ProductCard";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";

type Flash = {
  id: number;
  title: string;
  endTime: string;
  products: Parameters<typeof ProductCard>[0]["product"][];
};

const FlashDealsPage = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["flash-deals"],
    queryFn: () => apiGet<Flash | null>("/flash-deals/active/"),
  });

  return (
    <WebsiteLayout>
      <div className="max-w-[1280px] mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-2" style={{ color: colors.textPrimary }}>Flash Deals</h1>
        {isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
        {error && <p style={{ color: colors.error }}>{(error as Error).message}</p>}
        {!isLoading && !data?.products?.length && (
          <p style={{ color: colors.textSecondary }}>No active flash sale right now. <Link to="/" style={{ color: colors.primary }}>Back home</Link></p>
        )}
        {data?.products && data.products.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            {data.products.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </WebsiteLayout>
  );
};

export default FlashDealsPage;
