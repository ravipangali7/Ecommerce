import { GenericEntityCrud } from "./crud/GenericEntityCrud";
import { customerConfig } from "./crud/entityConfigs";

export default function AdminCustomers() {
  return <GenericEntityCrud config={customerConfig} />;
}
