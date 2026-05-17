import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppDialogProvider } from "@/components/providers/AppDialogProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import ScrollToTop from "@/components/ScrollToTop";
import TrackingScripts from "@/components/analytics/TrackingScripts";
import { RouteMetaTagLoader } from "@/components/seo/MetaTagLoader";
import {
  bannerConfig,
  blogCategoryConfig,
  blogConfig,
  childCategoryConfig,
  faqConfig,
  bookingConfig,
  bookingTypeConfig,
  brandConfig,
  locationConfig,
  pageConfig,
  shippingConfig,
  subcategoryConfig,
} from "./pages/admin/crud/entityConfigs";

const queryClient = new QueryClient();
const Index = lazy(() => import("./pages/Index"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const ProductListing = lazy(() => import("./pages/ProductListing"));
const CartPage = lazy(() => import("./pages/CartPage"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const BlogPage = lazy(() => import("./pages/BlogPage"));
const BlogPostPage = lazy(() => import("./pages/BlogPostPage"));
const CmsPage = lazy(() => import("./pages/CmsPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const LocationsPage = lazy(() => import("./pages/LocationsPage"));
const FlashDealsPage = lazy(() => import("./pages/FlashDealsPage"));
const EmiCalculatorPage = lazy(() => import("./pages/EmiCalculatorPage"));
const BrandsPage = lazy(() => import("./pages/BrandsPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const OtpVerificationPage = lazy(() => import("./pages/OtpVerificationPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const AccountDashboard = lazy(() => import("./pages/account/AccountDashboard"));
const ProfilePage = lazy(() => import("./pages/account/ProfilePage"));
const OrdersPage = lazy(() => import("./pages/account/OrdersPage"));
const OrderDetailPage = lazy(() => import("./pages/account/OrderDetailPage"));
const WishlistPage = lazy(() => import("./pages/account/WishlistPage"));
const RecentlyViewedPage = lazy(() => import("./pages/account/RecentlyViewedPage"));
const AddressesPage = lazy(() => import("./pages/account/AddressesPage"));
const EMIPage = lazy(() => import("./pages/account/EMIPage"));
const EMIDetailPage = lazy(() => import("./pages/account/EMIDetailPage"));
const PointsPage = lazy(() => import("./pages/account/PointsPage"));
const RedeemPage = lazy(() => import("./pages/account/RedeemPage"));
const ReferralsPage = lazy(() => import("./pages/account/ReferralsPage"));
const PreBookingsPage = lazy(() => import("./pages/account/PreBookingsPage"));
const PreBookingDetailPage = lazy(() => import("./pages/account/PreBookingDetailPage"));
const BookingPage = lazy(() => import("./pages/BookingPage"));
const BookingsPage = lazy(() => import("./pages/account/BookingsPage"));
const BookingDetailPage = lazy(() => import("./pages/account/BookingDetailPage"));
const RefundsPage = lazy(() => import("./pages/account/RefundsPage"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminProducts = lazy(() => import("./pages/admin/AdminProducts"));
const AdminOrders = lazy(() => import("./pages/admin/AdminOrders"));
const AdminPosPage = lazy(() => import("./pages/admin/AdminPosPage"));
const AdminOrderDetailPage = lazy(() => import("./pages/admin/AdminOrderDetailPage"));
const AdminCustomers = lazy(() => import("./pages/admin/AdminCustomers"));
const AdminCategories = lazy(() => import("./pages/admin/AdminCategories"));
const AdminCoupons = lazy(() => import("./pages/admin/AdminCoupons"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const AdminColorsPage = lazy(() => import("./pages/admin/AdminColorsPage"));
const AdminReviews = lazy(() => import("./pages/admin/AdminReviews"));
const AdminProductInquiries = lazy(() => import("./pages/admin/AdminProductInquiries"));
const AdminGenericPage = lazy(() => import("./pages/admin/AdminGenericPage"));
const AdminNewsletterPage = lazy(() => import("./pages/admin/AdminNewsletterPage"));
const AdminPushNotifications = lazy(() => import("./pages/admin/AdminPushNotifications"));
const AdminRefundsPage = lazy(() => import("./pages/admin/AdminRefundsPage"));
const AdminEmiPage = lazy(() => import("./pages/admin/AdminEmiPage"));
const AdminEmiDetailPage = lazy(() => import("./pages/admin/AdminEmiDetailPage"));
const AdminPreBookingsPage = lazy(() => import("./pages/admin/AdminPreBookingsPage"));
const AdminPreBookingDetailPage = lazy(() => import("./pages/admin/AdminPreBookingDetailPage"));
const AdminPartialPayments = lazy(() => import("./pages/admin/AdminPartialPayments"));
const AdminProfilePage = lazy(() => import("./pages/admin/AdminProfilePage"));
const AdminChangePasswordPage = lazy(() => import("./pages/admin/AdminChangePasswordPage"));
const GenericEntityCrud = lazy(() =>
  import("./pages/admin/crud/GenericEntityCrud").then((module) => ({ default: module.GenericEntityCrud })),
);
const FlashDealCrud = lazy(() => import("./pages/admin/crud/FlashDealCrud"));
const StorefrontChatbot = lazy(() => import("./components/chatbot/StorefrontChatbot"));
const ChatWithLeadFloatingWidget = lazy(() => import("./components/chatbot/ChatWithLeadFloatingWidget"));
const LazyFallback = (
  <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
    Loading page...
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
    <BrowserRouter>
      <RouteMetaTagLoader />
      <ScrollToTop />
      <Suspense fallback={null}>
        <StorefrontChatbot />
        <ChatWithLeadFloatingWidget />
      </Suspense>
      <TrackingScripts />
      <AppDialogProvider>
        <TooltipProvider>
          <Sonner />
          <Suspense fallback={LazyFallback}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/product/:slug" element={<ProductDetail />} />
              <Route path="/category/:slug" element={<ProductListing />} />
              <Route path="/brands" element={<BrandsPage />} />
              <Route path="/brand" element={<BrandsPage />} />
              <Route path="/brand/:brand" element={<ProductListing />} />
              <Route path="/search" element={<ProductListing />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:slug" element={<BlogPostPage />} />
              <Route path="/page/:slug" element={<CmsPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/locations" element={<LocationsPage />} />
              <Route path="/flash-deals" element={<FlashDealsPage />} />
              <Route path="/emi-calculator" element={<EmiCalculatorPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/verify-otp" element={<OtpVerificationPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/booking" element={<BookingPage />} />
                <Route path="/account" element={<AccountDashboard />} />
                <Route path="/account/profile" element={<ProfilePage />} />
                <Route path="/account/orders" element={<OrdersPage />} />
                <Route path="/account/orders/:id" element={<OrderDetailPage />} />
                <Route path="/account/wishlist" element={<WishlistPage />} />
                <Route path="/account/recently-viewed" element={<RecentlyViewedPage />} />
                <Route path="/account/addresses" element={<AddressesPage />} />
                <Route path="/account/emi" element={<EMIPage />} />
                <Route path="/account/emi/:id" element={<EMIDetailPage />} />
                <Route path="/account/points" element={<PointsPage />} />
                <Route path="/account/redeem" element={<RedeemPage />} />
                <Route path="/account/referrals" element={<ReferralsPage />} />
                <Route path="/account/prebookings" element={<PreBookingsPage />} />
                <Route path="/account/prebookings/:id" element={<PreBookingDetailPage />} />
                <Route path="/account/bookings" element={<BookingsPage />} />
                <Route path="/account/bookings/:id" element={<BookingDetailPage />} />
                <Route path="/account/refunds" element={<RefundsPage />} />
              </Route>

              <Route element={<ProtectedRoute requireAdmin />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/products/*" element={<AdminProducts />} />
                <Route path="/admin/orders" element={<AdminOrders />} />
                <Route path="/admin/pickup-orders" element={<AdminOrders />} />
                <Route path="/admin/pos" element={<AdminPosPage />} />
                <Route path="/admin/orders/:id" element={<AdminOrderDetailPage />} />
                <Route path="/admin/customers/*" element={<AdminCustomers />} />
                <Route path="/admin/categories/*" element={<AdminCategories />} />
                <Route path="/admin/subcategories/*" element={<GenericEntityCrud config={subcategoryConfig} />} />
                <Route path="/admin/child-categories/*" element={<GenericEntityCrud config={childCategoryConfig} />} />
                <Route path="/admin/coupons/*" element={<AdminCoupons />} />
                <Route path="/admin/settings" element={<AdminSettings />} />
                <Route path="/admin/colors" element={<AdminColorsPage />} />
                <Route path="/admin/reviews" element={<AdminReviews />} />
                <Route path="/admin/product-inquiries" element={<AdminProductInquiries />} />
                <Route path="/admin/brands/*" element={<GenericEntityCrud config={brandConfig} />} />
                <Route path="/admin/partial-payments" element={<AdminPartialPayments />} />
                <Route path="/admin/profile" element={<AdminProfilePage />} />
                <Route path="/admin/change-password" element={<AdminChangePasswordPage />} />
                <Route path="/admin/refunds" element={<AdminRefundsPage />} />
                <Route path="/admin/prebookings" element={<AdminPreBookingsPage />} />
                <Route path="/admin/prebookings/:id" element={<AdminPreBookingDetailPage />} />
                <Route path="/admin/flash-deals/*" element={<FlashDealCrud />} />
                <Route path="/admin/emi" element={<AdminEmiPage />} />
                <Route path="/admin/emi/:id" element={<AdminEmiDetailPage />} />
                <Route path="/admin/transactions" element={<AdminGenericPage title="Transactions" />} />
                <Route path="/admin/pages/*" element={<GenericEntityCrud config={pageConfig} />} />
                <Route path="/admin/blog" element={<Navigate to="/admin/blog/posts" replace />} />
                <Route path="/admin/blog/categories/*" element={<GenericEntityCrud config={blogCategoryConfig} />} />
                <Route path="/admin/blog/posts/*" element={<GenericEntityCrud config={blogConfig} />} />
                <Route path="/admin/booking-types/*" element={<GenericEntityCrud config={bookingTypeConfig} />} />
                <Route path="/admin/bookings/*" element={<GenericEntityCrud config={bookingConfig} />} />
                <Route path="/admin/faqs/*" element={<GenericEntityCrud config={faqConfig} />} />
                <Route path="/admin/banners/*" element={<GenericEntityCrud config={bannerConfig} />} />
                <Route path="/admin/newsletter" element={<AdminNewsletterPage />} />
                <Route path="/admin/push-notifications" element={<AdminPushNotifications />} />
                <Route path="/admin/contact-messages" element={<AdminGenericPage title="Contact Messages" resource="contact-messages" />} />
                <Route path="/admin/locations/*" element={<GenericEntityCrud config={locationConfig} />} />
                <Route path="/admin/shipping/*" element={<GenericEntityCrud config={shippingConfig} />} />
              </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </TooltipProvider>
      </AppDialogProvider>
    </BrowserRouter>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
