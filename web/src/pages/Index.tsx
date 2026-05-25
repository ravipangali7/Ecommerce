import { useIsCosmeticTheme } from "@/hooks/useStorefrontTheme";
import GeneralHomePage from "@/pages/home/GeneralHomePage";
import CosmeticHomePage from "@/pages/home/CosmeticHomePage";

const Index = () => {
  const isCosmetic = useIsCosmeticTheme();
  return isCosmetic ? <CosmeticHomePage /> : <GeneralHomePage />;
};

export default Index;
