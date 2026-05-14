import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getAccessToken, isAuthenticated, parseAccessTokenPayload } from "@/lib/auth";
import NotFound from "@/pages/NotFound";

type Props = { requireAdmin?: boolean };

const ProtectedRoute = ({ requireAdmin }: Props) => {
  const location = useLocation();
  if (!isAuthenticated()) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (requireAdmin) {
    const token = getAccessToken();
    if (!token) return <Navigate to="/login" replace />;
    const payload = parseAccessTokenPayload();
    if (payload?.role !== "admin") {
      return <NotFound />;
    }
  }
  return <Outlet />;
};

export default ProtectedRoute;
