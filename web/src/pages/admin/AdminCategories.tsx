import { GenericEntityCrud } from "./crud/GenericEntityCrud";
import { categoryConfig } from "./crud/entityConfigs";

export default function AdminCategories() {
  return <GenericEntityCrud config={categoryConfig} />;
}
