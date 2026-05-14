import { Outlet } from 'react-router-dom';
import { Topbar, Header } from './Header';
import Footer from './Footer';
import MobileBottomNav from './MobileBottomNav';
import WhatsAppButton from '@/components/shared/WhatsAppButton';
import colors from '@/constants/colors';

const WebsiteLayout = ({ children }: { children?: React.ReactNode }) => (
  <div className="min-h-screen flex flex-col" style={{ backgroundColor: colors.bgPage }}>
    <Topbar />
    <Header />
    <main className="flex-1 pb-20 md:pb-0">
      {children}
    </main>
    <Footer />
    <MobileBottomNav />
    <WhatsAppButton />
  </div>
);

export default WebsiteLayout;
