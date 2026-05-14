/** Normalized admin list API envelope (Django admin_list_response). */
export type AdminListResponse<T> = {
  results: T[];
  count: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export function isAdminListResponse<T>(data: unknown): data is AdminListResponse<T> {
  return (
    typeof data === "object" &&
    data !== null &&
    "results" in data &&
    Array.isArray((data as AdminListResponse<T>).results)
  );
}

/** Supports legacy plain arrays and new paged payloads. */
export function unwrapAdminList<T>(data: T[] | AdminListResponse<T>): T[] {
  if (Array.isArray(data)) return data;
  return data.results ?? [];
}
