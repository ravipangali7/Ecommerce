import { GenericEntityCrud } from "./crud/GenericEntityCrud";
import { couponConfig } from "./crud/entityConfigs";

export default function AdminCoupons() {
  return <GenericEntityCrud config={couponConfig} />;
}
