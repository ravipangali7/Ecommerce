import { useEffect, useMemo, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import AdminLayout from "@/components/layout/AdminLayout";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminListCell } from "@/components/admin/AdminListCell";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import colors from "@/constants/colors";
import { apiGet } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";
import type { ColumnSpec } from "@/pages/admin/crud/entityConfigs";

type Props = { title: string; resource?: string; noLayout?: boolean; hideTitle?: boolean };

const MAX_COLUMNS = 8;

const toHeading = (value: string) =>
  value
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, s => s.toUpperCase());

const isLikelyDateString = (value: string) => {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && (/[T:]/.test(value) && value.includes("-"));
};

const guessCell = (key: string, sample: unknown): ColumnSpec["cell"] => {
  if (typeof sample === "boolean") return "bool";
  if (key === "isRead" && typeof sample === "boolean") return "bool";
  return undefined;
};

const AdminGenericPage = ({ title, resource, noLayout, hideTitle }: Props) => {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [readFilter, setReadFilter] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sortBy, sortDir, readFilter, resource]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = { page, limit: 25 };
    if (debouncedSearch) q.search = debouncedSearch;
    if (sortBy) {
      q.sortBy = sortBy;
      q.sortDir = sortDir;
    }
    if (resource === "contact-messages" && readFilter) q.isRead = readFilter;
    return q;
  }, [page, debouncedSearch, sortBy, sortDir, readFilter, resource]);

  const path = resource ? `/admin/${resource}/` : "";
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", resource || title, listQuery],
    queryFn: () => apiGet<AdminListResponse<Record<string, unknown>>>(path, { query: listQuery }),
    enabled: !!resource,
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      return { count: data.count, totalPages: data.totalPages, limit: data.limit, page: data.page };
    }
    return { count: 0, totalPages: 1, limit: 25, page: 1 };
  }, [data]);

  const columns: ColumnSpec[] = useMemo(() => {
    if (!rows.length) return [];
    const keys: string[] = [];
    rows.forEach(row => {
      Object.keys(row).forEach(k => {
        if (!keys.includes(k)) keys.push(k);
      });
    });
    const preferred = ["id", "name", "email", "subject", "phone", "status", "createdAt", "isRead"];
    const ordered = [...preferred.filter(k => keys.includes(k)), ...keys.filter(k => !preferred.includes(k))].slice(
      0,
      MAX_COLUMNS,
    );
    return ordered.map(key => ({
      key,
      label: toHeading(key),
      cell: guessCell(key, rows[0]?.[key]),
      sortBy: ["id", "email", "createdAt", "status", "rating"].includes(key) ? key : undefined,
    }));
  }, [rows]);

  const onSort = useCallback(
    (col: ColumnSpec) => {
      if (!col.sortBy) return;
      if (sortBy === col.sortBy) setSortDir(d => (d === "asc" ? "desc" : "asc"));
      else {
        setSortBy(col.sortBy);
        setSortDir(col.sortBy === "createdAt" || col.sortBy === "id" || col.sortBy === "rating" ? "desc" : "asc");
      }
    },
    [sortBy],
  );

  const renderCell = (row: Record<string, unknown>, col: ColumnSpec) => {
    const v = row[col.key];
    if (col.cell) return <AdminListCell row={row} col={col} />;
    if (v === null || v === undefined || v === "") return <span style={{ color: colors.textMuted }}>—</span>;
    if (typeof v === "boolean") return <AdminListCell row={row} col={{ ...col, cell: "bool" }} />;
    if (typeof v === "number") return v.toLocaleString();
    if (typeof v === "string") {
      return isLikelyDateString(v) ? new Date(v).toLocaleString() : v;
    }
    if (Array.isArray(v)) return v.length ? `${v.length} items` : "—";
    return "—";
  };

  const body = (
    <>
      {!hideTitle ? (
        <h1 className="text-xl font-bold mb-4" style={{ color: colors.textPrimary }}>{title}</h1>
      ) : null}
      {!resource && (
        <div className="rounded-xl p-8 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm" style={{ color: colors.textMuted }}>This section is ready for implementation.</p>
        </div>
      )}
      {resource && (
        <div className="flex flex-wrap gap-2 mb-4 items-center">
          <div className="flex-1 min-w-[200px] max-w-md relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: colors.textMuted }} />
            <input
              type="search"
              placeholder="Search…"
              className="w-full h-10 pl-9 pr-3 rounded-lg text-sm"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white }}
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
            />
          </div>
          {resource === "contact-messages" ? (
            <AdminSearchableSelect
              className="h-10 rounded-lg text-sm min-w-[160px]"
              value={readFilter}
              onChange={setReadFilter}
              options={[
                { value: "", label: "Read: All" },
                { value: "false", label: "Unread" },
                { value: "true", label: "Read" },
              ]}
              placeholder="Read: All"
              searchPlaceholder="Search read filter..."
            />
          ) : null}
        </div>
      )}

      {resource && isLoading && <p style={{ color: colors.textMuted }}>Loading…</p>}
      {resource && error && <p style={{ color: colors.error }}>{(error as Error).message}</p>}
      {resource && !isLoading && !error && !rows.length && (
        <div className="rounded-xl p-8 text-center" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
          <p className="text-sm" style={{ color: colors.textMuted }}>No records found.</p>
        </div>
      )}
      {resource && rows.length > 0 && (
        <div className="space-y-3">
          <div className="hidden md:block rounded-xl overflow-hidden" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
            <table className="w-full">
              <thead>
                <tr style={{ backgroundColor: colors.gray50 }}>
                  {columns.map(column => (
                    <th key={column.key} className="text-left text-xs uppercase font-semibold px-4 py-3" style={{ color: colors.gray700 }}>
                      {column.sortBy ? (
                        <button type="button" className="inline-flex items-center gap-1" onClick={() => onSort(column)}>
                          {column.label}
                          {sortBy === column.sortBy ? (
                            sortDir === "asc" ? (
                              <ArrowUp size={14} aria-hidden />
                            ) : (
                              <ArrowDown size={14} aria-hidden />
                            )
                          ) : (
                            <ArrowUpDown size={14} className="opacity-40" aria-hidden />
                          )}
                        </button>
                      ) : (
                        column.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={String(row.id ?? index)} className="hover:bg-gray-50" style={{ borderBottom: `1px solid ${colors.border}` }}>
                    {columns.map(column => (
                      <td key={`${String(row.id ?? index)}-${column.key}`} className="px-4 py-3 text-sm align-top" style={{ color: colors.textPrimary }}>
                        {renderCell(row, column)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <AdminListPagination
              page={meta.page}
              totalPages={meta.totalPages}
              count={meta.count}
              limit={meta.limit}
              onPageChange={setPage}
            />
          </div>
          <div className="md:hidden space-y-3">
            {rows.map((row, index) => (
              <div key={String(row.id ?? index)} className="rounded-xl p-4" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
                {columns.map(column => (
                  <div key={`${String(row.id ?? index)}-${column.key}`} className="mb-2 last:mb-0">
                    <p className="text-xs uppercase font-medium mb-1" style={{ color: colors.textMuted }}>
                      {column.label}
                    </p>
                    <div className="text-sm break-words" style={{ color: colors.textPrimary }}>
                      {renderCell(row, column)}
                    </div>
                  </div>
                ))}
              </div>
            ))}
            <AdminListPagination
              page={meta.page}
              totalPages={meta.totalPages}
              count={meta.count}
              limit={meta.limit}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}
    </>
  );

  if (noLayout) return body;
  return <AdminLayout>{body}</AdminLayout>;
};

export default AdminGenericPage;
