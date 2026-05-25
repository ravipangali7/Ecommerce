export type ColumnCell =
  | "image"
  | "money"
  | "bool"
  | "status"
  | "payment"
  | "order"
  | "rating";

export type ColumnSpec = {
  key: string;
  label: string;
  cell?: ColumnCell;
  /** Maps to API `sortBy` for server-side sorting */
  sortBy?: string;
};

export type ListFilterSpec = {
  param: string;
  label: string;
  options: { value: string; label: string }[];
};

/** Backend `resource` for `/admin/slug-check/` plus the form field used for live slug generation. */
export type SlugFieldMeta = {
  resource:
    | "category"
    | "brand"
    | "product"
    | "page"
    | "blog_category"
    | "blog_post"
    | "sub_category"
    | "child_category";
  sourceKey: string;
};

export type FieldSpec =
  | { type: "text"; key: string; label: string; optional?: boolean }
  | { type: "textarea"; key: string; label: string; optional?: boolean }
  | { type: "richtext"; key: string; label: string; optional?: boolean }
  | { type: "number"; key: string; label: string; optional?: boolean }
  | { type: "money"; key: string; label: string; optional?: boolean }
  | { type: "checkbox"; key: string; label: string; defaultChecked?: boolean }
  | { type: "datetime"; key: string; label: string; optional?: boolean }
  | { type: "image"; key: string; label: string; requiredOnCreate?: boolean }
  | { type: "tags"; key: string; label: string }
  | { type: "select"; key: string; label: string; options: { value: string; label: string }[] }
  | {
      type: "fk";
      key: string;
      label: string;
      optionsPath: string;
      optionValue: string;
      optionLabel: string;
      optional?: boolean;
    }
  | {
      type: "fkMulti";
      key: string;
      label: string;
      optionsPath: string;
      optionValue: string;
      optionLabel: string;
      optional?: boolean;
    };

export type EntityConfig = {
  title: string;
  pathPrefix: string;
  listPath: string;
  itemPath: (id: number | string) => string;
  columns: ColumnSpec[];
  fields: FieldSpec[];
  deleteLabel?: string;
  slugFieldMeta?: SlugFieldMeta;
  /** Extra GET params for list (e.g. status filters) */
  listFilters?: ListFilterSpec[];
  /** Only list UI (no create/view/edit routes) — e.g. taxonomy rows without admin detail APIs */
  listOnly?: boolean;
};

export const brandConfig: EntityConfig = {
  title: "Brands",
  pathPrefix: "/admin/brands",
  listPath: "/admin/brands/",
  itemPath: id => `/admin/brands/${id}/`,
  slugFieldMeta: { resource: "brand", sourceKey: "name" },
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "name", label: "Name", sortBy: "name" },
    { key: "slug", label: "Slug", sortBy: "name" },
  ],
  fields: [
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "image", key: "image", label: "Image" },
  ],
};

export const categoryConfig: EntityConfig = {
  title: "Categories",
  pathPrefix: "/admin/categories",
  listPath: "/admin/categories/",
  itemPath: id => `/admin/categories/${id}/`,
  slugFieldMeta: { resource: "category", sourceKey: "name" },
  listFilters: [
    {
      param: "status",
      label: "Active",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Active" },
        { value: "false", label: "Inactive" },
      ],
    },
    {
      param: "featured",
      label: "Featured",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "name", label: "Name", sortBy: "name" },
    { key: "slug", label: "Slug", sortBy: "name" },
    { key: "productsCount", label: "Products", sortBy: "productsCount" },
    { key: "featured", label: "Featured", cell: "bool", sortBy: "featured" },
    { key: "status", label: "Active", cell: "bool", sortBy: "status" },
  ],
  fields: [
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "checkbox", key: "featured", label: "Featured (adds to header nav — order in Settings → Navigation)" },
    { type: "checkbox", key: "status", label: "Active" },
    { type: "image", key: "image", label: "Image" },
  ],
};

export const couponConfig: EntityConfig = {
  title: "Coupons",
  pathPrefix: "/admin/coupons",
  listPath: "/admin/coupons/",
  itemPath: id => `/admin/coupons/${id}/`,
  listFilters: [
    {
      param: "discountType",
      label: "Type",
      options: [
        { value: "", label: "All" },
        { value: "flat", label: "Flat" },
        { value: "percentage", label: "Percentage" },
      ],
    },
  ],
  columns: [
    { key: "code", label: "Code", sortBy: "code" },
    { key: "discountType", label: "Type", sortBy: "discountType" },
    { key: "discountValue", label: "Value", cell: "money", sortBy: "discountValue" },
    { key: "usedCount", label: "Used", sortBy: "usedCount" },
    { key: "usageLimit", label: "Limit", sortBy: "usageLimit" },
    { key: "currentlyValid", label: "Valid", cell: "bool" },
  ],
  fields: [
    { type: "text", key: "code", label: "Code" },
    { type: "textarea", key: "description", label: "Description", optional: true },
    {
      type: "select",
      key: "discountType",
      label: "Discount type",
      options: [
        { value: "flat", label: "Flat" },
        { value: "percentage", label: "Percentage" },
      ],
    },
    { type: "money", key: "discountValue", label: "Discount value" },
    { type: "datetime", key: "startDate", label: "Start (local)" },
    { type: "datetime", key: "endDate", label: "End (local)" },
    { type: "number", key: "usageLimit", label: "Usage limit (0 = unlimited)" },
  ],
};

export const customerConfig: EntityConfig = {
  title: "Customers",
  pathPrefix: "/admin/customers",
  listPath: "/admin/customers/",
  itemPath: id => `/admin/customers/${id}/`,
  deleteLabel: "Deactivate account",
  listFilters: [
    {
      param: "isActive",
      label: "Account",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Active" },
        { value: "false", label: "Inactive" },
      ],
    },
  ],
  columns: [
    { key: "name", label: "Name", sortBy: "email" },
    { key: "email", label: "Email", sortBy: "email" },
    { key: "totalOrders", label: "Orders" },
    { key: "totalSpent", label: "Spent", cell: "money" },
    { key: "points", label: "Points" },
    { key: "isActive", label: "Active", cell: "bool" },
  ],
  fields: [
    { type: "text", key: "email", label: "Email" },
    { type: "text", key: "firstName", label: "First name", optional: true },
    { type: "text", key: "lastName", label: "Last name", optional: true },
    { type: "text", key: "phone", label: "Phone", optional: true },
    { type: "number", key: "points", label: "Points" },
    { type: "checkbox", key: "isActive", label: "Active" },
    { type: "image", key: "profilePhoto", label: "Profile photo" },
  ],
};

export const pageConfig: EntityConfig = {
  title: "Pages",
  pathPrefix: "/admin/pages",
  listPath: "/admin/pages/",
  itemPath: id => `/admin/pages/${id}/`,
  slugFieldMeta: { resource: "page", sourceKey: "title" },
  listFilters: [
    {
      param: "status",
      label: "Published",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Active" },
        { value: "false", label: "Hidden" },
      ],
    },
  ],
  columns: [
    { key: "title", label: "Title", sortBy: "title" },
    { key: "slug", label: "Slug", sortBy: "title" },
    { key: "position", label: "Pos", sortBy: "position" },
    { key: "status", label: "Active", cell: "bool", sortBy: "position" },
    { key: "inFooter", label: "Footer", cell: "bool", sortBy: "position" },
  ],
  fields: [
    { type: "text", key: "title", label: "Title" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "textarea", key: "excerpt", label: "Excerpt", optional: true },
    { type: "richtext", key: "content", label: "Content" },
    { type: "text", key: "metaTitle", label: "Meta title", optional: true },
    { type: "textarea", key: "metaDescription", label: "Meta description", optional: true },
    { type: "text", key: "metaKeywords", label: "Meta keywords", optional: true },
    { type: "number", key: "position", label: "Position" },
    { type: "checkbox", key: "status", label: "Published / active" },
    { type: "checkbox", key: "inFooter", label: "Show in footer" },
    { type: "checkbox", key: "inHeader", label: "Show in header (order in Settings → Navigation)" },
    { type: "checkbox", key: "isProductSection", label: "Show product section" },
    {
      type: "fkMulti",
      key: "products",
      label: "Products",
      optionsPath: "/admin/products/",
      optionValue: "id",
      optionLabel: "name",
      optional: true,
    },
    { type: "text", key: "template", label: "Template", optional: true },
    { type: "datetime", key: "publishedAt", label: "Published at", optional: true },
    { type: "image", key: "featuredImage", label: "Featured image" },
  ],
};

export const blogCategoryConfig: EntityConfig = {
  title: "Blog categories",
  pathPrefix: "/admin/blog/categories",
  listPath: "/admin/blog-categories/",
  itemPath: id => `/admin/blog-categories/${id}/`,
  slugFieldMeta: { resource: "blog_category", sourceKey: "name" },
  listFilters: [
    {
      param: "status",
      label: "Active",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "name", label: "Name", sortBy: "name" },
    { key: "slug", label: "Slug", sortBy: "name" },
    { key: "position", label: "Pos", sortBy: "position" },
    { key: "status", label: "Active", cell: "bool", sortBy: "status" },
  ],
  fields: [
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "textarea", key: "description", label: "Description", optional: true },
    { type: "text", key: "metaTitle", label: "Meta title", optional: true },
    { type: "textarea", key: "metaDescription", label: "Meta description", optional: true },
    { type: "text", key: "metaKeywords", label: "Meta keywords", optional: true },
    { type: "number", key: "position", label: "Position" },
    { type: "checkbox", key: "status", label: "Active" },
    {
      type: "fk",
      key: "parentId",
      label: "Parent category",
      optionsPath: "/admin/blog-categories/",
      optionValue: "id",
      optionLabel: "name",
      optional: true,
    },
    { type: "image", key: "image", label: "Image" },
  ],
};

export const blogConfig: EntityConfig = {
  title: "Blog posts",
  pathPrefix: "/admin/blog/posts",
  listPath: "/admin/blog-posts/",
  itemPath: id => `/admin/blog-posts/${id}/`,
  slugFieldMeta: { resource: "blog_post", sourceKey: "title" },
  listFilters: [
    {
      param: "published",
      label: "Published",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
    {
      param: "isFeatured",
      label: "Featured",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "featuredImage", label: "", cell: "image" },
    { key: "title", label: "Title", sortBy: "title" },
    { key: "categoryName", label: "Category", sortBy: "categoryName" },
    { key: "published", label: "Pub.", cell: "bool", sortBy: "published" },
    { key: "isFeatured", label: "Feat.", cell: "bool", sortBy: "isFeatured" },
  ],
  fields: [
    { type: "text", key: "title", label: "Title" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "textarea", key: "excerpt", label: "Excerpt", optional: true },
    { type: "richtext", key: "content", label: "Content" },
    {
      type: "fk",
      key: "categoryId",
      label: "Category",
      optionsPath: "/admin/blog-categories/",
      optionValue: "id",
      optionLabel: "name",
      optional: true,
    },
    { type: "tags", key: "tags", label: "Tags" },
    { type: "checkbox", key: "published", label: "Published" },
    { type: "checkbox", key: "isFeatured", label: "Featured" },
    { type: "datetime", key: "publishedAt", label: "Published at", optional: true },
    { type: "text", key: "metaTitle", label: "Meta title", optional: true },
    { type: "textarea", key: "metaDescription", label: "Meta description", optional: true },
    { type: "text", key: "metaKeywords", label: "Meta keywords", optional: true },
    { type: "image", key: "featuredImage", label: "Featured image" },
    { type: "text", key: "featuredImageAlt", label: "Featured image alt", optional: true },
  ],
};

const BOOKING_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
  { value: "completed", label: "Completed" },
] as const;

export const bookingTypeConfig: EntityConfig = {
  title: "Booking types",
  pathPrefix: "/admin/booking-types",
  listPath: "/admin/booking-types/",
  itemPath: id => `/admin/booking-types/${id}/`,
  columns: [{ key: "name", label: "Name", sortBy: "name" }],
  fields: [{ type: "text", key: "name", label: "Name" }],
};

export const bookingConfig: EntityConfig = {
  title: "Bookings",
  pathPrefix: "/admin/bookings",
  listPath: "/admin/bookings/",
  itemPath: id => `/admin/bookings/${id}/`,
  listFilters: [
    {
      param: "status",
      label: "Status",
      options: [{ value: "", label: "All" }, ...BOOKING_STATUS_OPTIONS],
    },
  ],
  columns: [
    { key: "name", label: "Name", sortBy: "name" },
    { key: "email", label: "Email" },
    { key: "bookingTypeName", label: "Type" },
    { key: "date", label: "Date", sortBy: "date" },
    { key: "time", label: "Time" },
    { key: "status", label: "Status", cell: "status", sortBy: "status" },
  ],
  fields: [
    {
      type: "fk",
      key: "userId",
      label: "Customer (optional)",
      optionsPath: "/admin/customers/",
      optionValue: "id",
      optionLabel: "email",
      optional: true,
    },
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "email", label: "Email" },
    { type: "text", key: "date", label: "Date (YYYY-MM-DD)" },
    { type: "text", key: "time", label: "Time (HH:MM)" },
    { type: "select", key: "status", label: "Status", options: [...BOOKING_STATUS_OPTIONS] },
    {
      type: "fk",
      key: "bookingTypeId",
      label: "Booking type",
      optionsPath: "/admin/booking-types/",
      optionValue: "id",
      optionLabel: "name",
    },
    { type: "textarea", key: "rejectReason", label: "Reject reason", optional: true },
  ],
};

export const faqConfig: EntityConfig = {
  title: "FAQs",
  pathPrefix: "/admin/faqs",
  listPath: "/admin/faqs/",
  itemPath: id => `/admin/faqs/${id}/`,
  listFilters: [
    {
      param: "isActive",
      label: "Visible",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "question", label: "Question", sortBy: "question" },
    { key: "position", label: "Order", sortBy: "position" },
    { key: "isActive", label: "Active", cell: "bool", sortBy: "position" },
  ],
  fields: [
    { type: "text", key: "question", label: "Question" },
    { type: "textarea", key: "answer", label: "Answer" },
    { type: "number", key: "position", label: "Display order (lower first)", optional: true },
    { type: "checkbox", key: "isActive", label: "Show on website", defaultChecked: true },
  ],
};

export const bannerConfig: EntityConfig = {
  title: "Banners",
  pathPrefix: "/admin/banners",
  listPath: "/admin/banners/",
  itemPath: id => `/admin/banners/${id}/`,
  listFilters: [
    {
      param: "isActive",
      label: "Active",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "title", label: "Title", sortBy: "title" },
    { key: "position", label: "Position", sortBy: "id" },
    { key: "isActive", label: "Active", cell: "bool", sortBy: "id" },
  ],
  fields: [
    { type: "text", key: "title", label: "Title" },
    { type: "text", key: "linkUrl", label: "Link URL", optional: true },
    { type: "text", key: "position", label: "Position key", optional: true },
    { type: "checkbox", key: "isActive", label: "Active" },
    { type: "image", key: "image", label: "Image", requiredOnCreate: true },
  ],
};

export const locationConfig: EntityConfig = {
  title: "Locations",
  pathPrefix: "/admin/locations",
  listPath: "/admin/locations/",
  itemPath: id => `/admin/locations/${id}/`,
  listFilters: [
    {
      param: "inValley",
      label: "In valley",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "name", label: "Name", sortBy: "name" },
    { key: "location", label: "Address", sortBy: "name" },
    { key: "inValley", label: "In valley", cell: "bool", sortBy: "name" },
  ],
  fields: [
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "location", label: "Location / address" },
    { type: "text", key: "contact", label: "Contact", optional: true },
    { type: "text", key: "time", label: "Hours", optional: true },
    { type: "text", key: "map", label: "Map URL", optional: true },
    { type: "text", key: "videoUrl", label: "Video URL", optional: true },
    { type: "checkbox", key: "inValley", label: "In valley" },
    { type: "image", key: "image", label: "Image" },
  ],
};

export const shippingConfig: EntityConfig = {
  title: "Shipping places",
  pathPrefix: "/admin/shipping",
  listPath: "/admin/shipping-places/",
  itemPath: id => `/admin/shipping-places/${id}/`,
  listFilters: [
    {
      param: "status",
      label: "Active",
      options: [
        { value: "", label: "All" },
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
    },
  ],
  columns: [
    { key: "place", label: "Place", sortBy: "place" },
    { key: "price", label: "Price", cell: "money", sortBy: "price" },
    { key: "status", label: "Active", cell: "bool", sortBy: "price" },
  ],
  fields: [
    { type: "text", key: "place", label: "Place name" },
    { type: "money", key: "price", label: "Shipping price" },
    { type: "checkbox", key: "status", label: "Active" },
  ],
};

export const subcategoryConfig: EntityConfig = {
  title: "Sub categories",
  pathPrefix: "/admin/subcategories",
  listPath: "/admin/subcategories/",
  itemPath: id => `/admin/subcategories/${id}/`,
  slugFieldMeta: { resource: "sub_category", sourceKey: "name" },
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "name", label: "Name", sortBy: "name" },
    { key: "slug", label: "Slug", sortBy: "name" },
    { key: "categoryName", label: "Category" },
  ],
  fields: [
    {
      type: "fk",
      key: "categoryId",
      label: "Parent category",
      optionsPath: "/admin/categories/",
      optionValue: "id",
      optionLabel: "name",
    },
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "image", key: "image", label: "Image" },
  ],
};

export const childCategoryConfig: EntityConfig = {
  title: "Child categories",
  pathPrefix: "/admin/child-categories",
  listPath: "/admin/child-categories/",
  itemPath: id => `/admin/child-categories/${id}/`,
  slugFieldMeta: { resource: "child_category", sourceKey: "name" },
  columns: [
    { key: "image", label: "", cell: "image" },
    { key: "name", label: "Name", sortBy: "name" },
    { key: "slug", label: "Slug", sortBy: "name" },
    { key: "subcategoryName", label: "Sub category" },
    { key: "categoryName", label: "Category" },
  ],
  fields: [
    {
      type: "fk",
      key: "subcategoryId",
      label: "Parent sub category",
      optionsPath: "/admin/subcategories/",
      optionValue: "id",
      optionLabel: "name",
    },
    { type: "text", key: "name", label: "Name" },
    { type: "text", key: "slug", label: "Slug", optional: true },
    { type: "image", key: "image", label: "Image" },
  ],
};
