import { Link } from "react-router-dom";
import colors from "@/constants/colors";

type Props = {
  customerId: number;
  accountName: string;
  accountEmail: string;
  accountPhone?: string;
  className?: string;
};

const AdminCustomerInline = ({ customerId, accountName, accountEmail, accountPhone, className = "" }: Props) => {
  return (
    <div
      className={`rounded-xl p-4 space-y-1 text-sm ${className}`}
      style={{ backgroundColor: colors.gray50, border: `1px solid ${colors.border}` }}
    >
      <p style={{ color: colors.textPrimary }}>
        <span className="font-semibold">Customer:</span> {accountName || "—"}
      </p>
      <p style={{ color: colors.textPrimary }}>
        <span className="font-semibold">Email:</span> {accountEmail || "—"}
      </p>
      {accountPhone ? (
        <p style={{ color: colors.textPrimary }}>
          <span className="font-semibold">Phone:</span> {accountPhone}
        </p>
      ) : null}
      <p className="pt-1">
        <Link
          to={`/admin/customers/${customerId}`}
          className="text-xs font-semibold hover:underline"
          style={{ color: colors.primary }}
        >
          Open customer record #{customerId}
        </Link>
      </p>
    </div>
  );
};

export default AdminCustomerInline;
