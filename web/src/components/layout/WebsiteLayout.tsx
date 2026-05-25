import { Topbar, Header } from './Header';
import Footer from './Footer';
import MobileBottomNav from './MobileBottomNav';
import WhatsAppButton from '@/components/shared/WhatsAppButton';
import colors from '@/constants/colors';
import { useIsCosmeticTheme } from '@/hooks/useStorefrontTheme';
import { cn } from '@/lib/utils';

const WebsiteLayout = ({ children }: { children?: React.ReactNode }) => {
  const isCosmetic = useIsCosmeticTheme();

  return (
    <div
      className={cn('min-h-screen flex flex-col', isCosmetic && 'storefront-cosmetic')}
      style={{ backgroundColor: colors.bgPage }}
    >
      <Topbar />
      <Header />
      <main className="flex-1 pb-20 md:pb-0">{children}</main>
      <Footer />
      <MobileBottomNav />
      <WhatsAppButton />
    </div>
  );
};

export default WebsiteLayout;
