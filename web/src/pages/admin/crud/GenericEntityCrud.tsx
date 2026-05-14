import { useEffect, useLayoutEffect, useMemo, useState, useCallback, type FormEvent, type ReactNode } from "react";
import { AdminRichTextEditor } from "@/components/admin/AdminRichTextEditor";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppDialogs } from "@/components/providers/AppDialogProvider";
import AdminLayout from "@/components/layout/AdminLayout";
import { AdminFormToggle } from "@/components/admin/AdminFormToggle";
import { AdminSlugField } from "@/components/admin/AdminSlugField";
import { AdminEntityDetailDashboard } from "@/components/admin/AdminEntityDetailDashboard";
import { AdminListCell } from "@/components/admin/AdminListCell";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { AdminListRowActions } from "@/components/admin/AdminListRowActions";
import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminSearchableSelect } from "@/components/admin/AdminSearchableSelect";
import { ImageUploadPreview } from "@/components/admin/ImageUploadPreview";
import { StringListEditor, normalizeStringList } from "@/components/admin/StringListEditor";
import colors from "@/constants/colors";
import { apiDelete, apiGet, apiPatch, apiPatchForm, apiPost, apiPostForm } from "@/lib/api";
import type { AdminListResponse } from "@/lib/adminList";
import { unwrapAdminList } from "@/lib/adminList";
import type { ColumnSpec, EntityConfig, FieldSpec } from "./entityConfigs";
import { Search, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";

function EntityList({ config }: { config: EntityConfig }) {
  const { confirm } = useAppDialogs();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [filterState, setFilterState] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sortBy, sortDir, filterState, config.listPath]);

  const listQuery = useMemo(() => {
    const q: Record<string, string | number> = {
      page,
      limit: 25,
    };
    if (debouncedSearch) q.search = debouncedSearch;
    if (sortBy) {
      q.sortBy = sortBy;
      q.sortDir = sortDir;
    }
    for (const [k, v] of Object.entries(filterState)) {
      if (v) q[k] = v;
    }
    return q;
  }, [page, debouncedSearch, sortBy, sortDir, filterState]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", config.listPath, listQuery],
    queryFn: () =>
      apiGet<AdminListResponse<Record<string, unknown>> | Record<string, unknown>[]>(config.listPath, {
        query: listQuery,
      }),
  });

  const rows = useMemo(() => (data ? unwrapAdminList(data as AdminListResponse<Record<string, unknown>>) : []), [data]);
  const meta = useMemo(() => {
    if (data && !Array.isArray(data)) {
      const d = data as AdminListResponse<Record<string, unknown>>;
      return {
        count: d.count,
        totalPages: d.totalPages,
        limit: d.limit,
        page: d.page,
      };
    }
    return { count: rows.length, totalPages: 1, limit: 25, page: 1 };
  }, [data, rows.length]);

  const del = useMutation({
    mutationFn: (id: number) => apiDelete(config.itemPath(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", config.listPath] }),
  });

  const onDelete = async (id: number, label: string) => {
    const msg = config.deleteLabel
      ? `${config.deleteLabel}?`
      : `Delete “${label}”? This cannot be undone.`;
    if (
      !(await confirm({
        title: config.deleteLabel ? "Deactivate?" : "Delete item?",
        description: msg,
        confirmLabel: config.deleteLabel ? "Deactivate" : "Delete",
      }))
    )
      return;
    del.mutate(id);
  };

  const onHeaderSort = useCallback(
    (col: ColumnSpec) => {
      const key = col.sortBy;
      if (!key) return;
      if (sortBy === key) {
        setSortDir(d => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortBy(key);
        setSortDir("desc");
      }
    },
    [sortBy],
  );

  const sortIcon = (col: ColumnSpec) => {
    if (!col.sortBy) return null;
    if (sortBy !== col.sortBy) return <ArrowUpDown size={14} className="opacity-40" aria-hidden />;
    return sortDir === "asc" ? <ArrowUp size={14} aria-hidden /> : <ArrowDown size={14} aria-hidden />;
  };

  const toolbarExtra = (
    <div className="flex flex-1 min-w-[200px] flex-wrap gap-2 items-center">
      <div className="relative flex-1 min-w-[180px] max-w-md">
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
      {(config.listFilters ?? []).map(f => (
        <AdminSearchableSelect
          key={f.param}
          className="h-10 rounded-lg text-sm min-w-[160px]"
          value={filterState[f.param] ?? ""}
          onChange={value => setFilterState(prev => ({ ...prev, [f.param]: value }))}
          options={f.options.map(o => ({
            value: o.value,
            label: o.value === "" ? `${f.label}: ${o.label}` : o.label,
          }))}
          placeholder={`${f.label}: All`}
          searchPlaceholder={`Search ${f.label.toLowerCase()}...`}
        />
      ))}
    </div>
  );

  return (
    <AdminLayout>
      <AdminListToolbar
        title={config.title}
        count={meta.count}
        newTo={config.listOnly ? undefined : `${config.pathPrefix}/new`}
        extra={toolbarExtra}
      />
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      <div className="rounded-xl overflow-hidden hidden md:block" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ backgroundColor: colors.gray50 }}>
              {config.columns.map(c => (
                <th key={c.key} className="text-left px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
                  {c.sortBy ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:opacity-80"
                      style={{ color: colors.gray700 }}
                      onClick={() => onHeaderSort(c)}
                    >
                      {c.label}
                      {sortIcon(c)}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
              {!config.listOnly && (
                <th className="text-right px-4 py-3 text-xs uppercase font-semibold" style={{ color: colors.gray700 }}>
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const id = Number(row.id);
              const label = String(row.name ?? row.title ?? row.question ?? row.code ?? row.place ?? id);
              return (
                <tr key={id} style={{ borderBottom: `1px solid ${colors.border}` }}>
                  {config.columns.map(c => (
                    <td key={c.key} className="px-4 py-2">
                      <AdminListCell row={row} col={c} />
                    </td>
                  ))}
                  {!config.listOnly && (
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <AdminListRowActions
                        className="justify-end"
                        viewTo={`${config.pathPrefix}/${id}`}
                        editTo={`${config.pathPrefix}/${id}/edit`}
                        onDestructive={() => void onDelete(id, label)}
                        destructiveMode={config.deleteLabel ? "deactivate" : "delete"}
                      />
                    </td>
                  )}
                </tr>
              );
            })}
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
      <div className="md:hidden space-y-2">
        {rows.map(row => {
          const id = Number(row.id);
          const label = String(row.name ?? row.title ?? row.question ?? row.code ?? row.place ?? id);
          return (
            <div key={id} className="rounded-xl p-3 text-sm" style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}>
              <p className="font-medium">{label}</p>
              {!config.listOnly && (
                <div className="flex items-center gap-0.5 mt-2">
                  <AdminListRowActions
                    viewTo={`${config.pathPrefix}/${id}`}
                    editTo={`${config.pathPrefix}/${id}/edit`}
                    onDestructive={() => void onDelete(id, label)}
                    destructiveMode={config.deleteLabel ? "deactivate" : "delete"}
                  />
                </div>
              )}
            </div>
          );
        })}
        <div className="md:hidden">
          <AdminListPagination
            page={meta.page}
            totalPages={meta.totalPages}
            count={meta.count}
            limit={meta.limit}
            onPageChange={setPage}
          />
        </div>
      </div>
    </AdminLayout>
  );
}

function EntityView({ config }: { config: EntityConfig }) {
  const { id } = useParams();
  const pid = Number(id);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", config.itemPath(pid)],
    queryFn: () => apiGet<Record<string, unknown>>(config.itemPath(pid)),
    enabled: Number.isFinite(pid),
  });

  return (
    <AdminLayout>
      <div className="mb-4">
        <Link to={config.pathPrefix} className="text-sm font-medium" style={{ color: colors.primary }}>← Back to list</Link>
      </div>
      {error && <p className="text-sm mb-4" style={{ color: colors.error }}>{(error as Error).message}</p>}
      {isLoading && <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>}
      {data && <AdminEntityDetailDashboard config={config} data={data} pid={pid} />}
    </AdminLayout>
  );
}

function defaultForField(f: FieldSpec): unknown {
  if (f.type === "checkbox") return f.defaultChecked ?? false;
  if (f.type === "number" || f.type === "money") return "";
  if (f.type === "tags") return [] as string[];
  if (f.type === "fkMulti") return [] as number[];
  if (f.type === "select" && f.options.length) return f.options[0].value;
  if (f.type === "richtext") return "";
  return "";
}

function EntityForm({ config, mode }: { config: EntityConfig; mode: "create" | "edit" }) {
  const { alert } = useAppDialogs();
  const { id } = useParams();
  const pid = mode === "edit" ? Number(id) : NaN;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: existing, isPending, isError, error } = useQuery({
    queryKey: ["admin", config.itemPath(pid)],
    queryFn: () => apiGet<Record<string, unknown>>(config.itemPath(pid)),
    enabled: mode === "edit" && Number.isFinite(pid),
  });

  const [form, setForm] = useState<Record<string, unknown>>({});
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [fkOptions, setFkOptions] = useState<Record<string, { value: string; label: string }[]>>({});
  const [fkMultiSearch, setFkMultiSearch] = useState<Record<string, string>>({});
  const [slugTaken, setSlugTaken] = useState(false);

  useEffect(() => {
    if (mode === "create") {
      const init: Record<string, unknown> = {};
      for (const f of config.fields) {
        init[f.key] = defaultForField(f);
      }
      setForm(init);
      setFiles({});
      setSlugTaken(false);
    }
  }, [mode, config]);

  useLayoutEffect(() => {
    if (mode === "edit" && existing) {
      const next: Record<string, unknown> = {};
      for (const f of config.fields) {
        if (f.type === "tags") {
          const t = existing[f.key];
          next[f.key] = Array.isArray(t) ? t.map(String) : [];
        } else if (f.type === "fkMulti") {
          const raw = existing[f.key];
          next[f.key] = Array.isArray(raw)
            ? raw
                .map(item => {
                  if (typeof item === "number") return item;
                  if (typeof item === "string") return Number(item);
                  if (item && typeof item === "object" && "id" in item) return Number((item as { id: unknown }).id);
                  return NaN;
                })
                .filter(v => Number.isFinite(v))
            : [];
        } else if (f.type === "datetime" && existing[f.key]) {
          const s = String(existing[f.key]);
          next[f.key] = s.slice(0, 16);
        } else if (f.type === "checkbox") {
          next[f.key] = Boolean(existing[f.key]);
        } else {
          next[f.key] = existing[f.key] ?? "";
        }
      }
      setForm(next);
      setFiles({});
      setSlugTaken(false);
    }
  }, [mode, existing, config]);

  useEffect(() => {
    const loaders = config.fields.filter((f): f is FieldSpec & { type: "fk" | "fkMulti" } => f.type === "fk" || f.type === "fkMulti");
    for (const f of loaders) {
      void apiGet<AdminListResponse<Record<string, unknown>> | Record<string, unknown>[]>(f.optionsPath, {
        query: { limit: 200, page: 1 },
      }).then(raw => {
        const rows = unwrapAdminList(raw as AdminListResponse<Record<string, unknown>>);
        setFkOptions(prev => ({
          ...prev,
          [f.key]: rows.map(r => ({
            value: String(r[f.optionValue]),
            label: String(r[f.optionLabel] ?? r[f.optionValue]),
          })),
        }));
      });
    }
  }, [config]);

  const hasFile = useMemo(() => Object.values(files).some(Boolean), [files]);
  const hasRichText = useMemo(() => config.fields.some(f => f.type === "richtext"), [config.fields]);

  const save = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {};
      for (const f of config.fields) {
        if (f.type === "image") continue;
        if (f.type === "tags") {
          payload[f.key] = normalizeStringList((form[f.key] as string[]) || []);
          continue;
        }
        if (f.type === "fk") {
          const v = form[f.key];
          payload[f.key] = v === "" || v == null ? null : Number(v);
          continue;
        }
        if (f.type === "fkMulti") {
          const values = Array.isArray(form[f.key]) ? form[f.key] : [];
          payload[f.key] = values.map(v => Number(v)).filter(v => Number.isFinite(v));
          continue;
        }
        if (f.type === "datetime") {
          const raw = String(form[f.key] ?? "").trim();
          if (!raw) {
            payload[f.key] = null;
          } else {
            payload[f.key] = raw.length === 16 ? `${raw}:00` : raw;
          }
          continue;
        }
        if (f.type === "money") {
          const raw = form[f.key];
          payload[f.key] = raw === "" || raw == null ? null : String(raw);
          continue;
        }
        if (f.type === "number") {
          const raw = form[f.key];
          if (raw === "" || raw == null) {
            payload[f.key] = f.key === "usageLimit" ? 0 : null;
          } else {
            payload[f.key] = Number(raw);
          }
          continue;
        }
        if (f.type === "checkbox") {
          payload[f.key] = Boolean(form[f.key]);
          continue;
        }
        payload[f.key] = form[f.key];
      }

      if (hasFile || (mode === "create" && config.fields.some(f => f.type === "image" && "requiredOnCreate" in f && f.requiredOnCreate))) {
        const fd = new FormData();
        for (const [k, v] of Object.entries(payload)) {
          if (v == null) fd.append(k, "");
          else if (typeof v === "boolean") fd.append(k, v ? "true" : "false");
          else if (typeof v === "number") fd.append(k, String(v));
          else if (Array.isArray(v)) fd.append(k, JSON.stringify(v));
          else fd.append(k, String(v));
        }
        for (const [k, file] of Object.entries(files)) {
          if (file) fd.append(k, file);
        }
        if (mode === "create") return apiPostForm<Record<string, unknown>>(config.listPath, fd);
        return apiPatchForm<Record<string, unknown>>(config.itemPath(pid), fd);
      }
      if (mode === "create") return apiPost<Record<string, unknown>>(config.listPath, payload);
      return apiPatch<Record<string, unknown>>(config.itemPath(pid), payload);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", config.listPath] });
      navigate(config.pathPrefix);
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (config.slugFieldMeta && slugTaken) {
      void alert({
        title: "Slug already in use",
        description: "Pick a different slug before saving.",
      });
      return;
    }
    if (mode === "create" && config.title === "Banners") {
      const imgF = config.fields.find(f => f.type === "image" && f.key === "image") as Extract<FieldSpec, { type: "image" }> | undefined;
      if (imgF?.requiredOnCreate && !files.image) {
        void alert({
          title: "Banner image required",
          description: "Please choose an image file before saving a new banner.",
        });
        return;
      }
    }
    save.mutate();
  };

  const setField = (key: string, v: unknown) => setForm(prev => ({ ...prev, [key]: v }));

  if (mode === "edit" && Number.isFinite(pid) && isPending) {
    return (
      <AdminLayout>
        <p className="text-sm" style={{ color: colors.textMuted }}>Loading…</p>
      </AdminLayout>
    );
  }

  if (mode === "edit" && Number.isFinite(pid) && isError) {
    return (
      <AdminLayout>
        <div className="mb-4">
          <Link to={config.pathPrefix} className="text-sm font-medium" style={{ color: colors.primary }}>← Back to list</Link>
        </div>
        <p className="text-sm" style={{ color: colors.error }}>{(error as Error).message}</p>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="mb-4">
        <Link to={config.pathPrefix} className="text-sm font-medium" style={{ color: colors.primary }}>← Back to list</Link>
      </div>
      <form
        onSubmit={onSubmit}
        className={`rounded-xl p-6 space-y-4 ${hasRichText ? "max-w-4xl" : "max-w-xl"}`}
        style={{ backgroundColor: colors.bgCard, border: `1px solid ${colors.border}` }}
      >
        <h1 className="text-xl font-bold" style={{ color: colors.textPrimary }}>{mode === "create" ? "Add" : "Edit"}</h1>
        {save.isError && (
          <p className="text-sm" style={{ color: colors.error }}>{(save.error as Error).message}</p>
        )}
        {config.fields.map(f => {
          if (f.type === "textarea") {
            return (
              <label key={f.key} className="block text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>{f.label}</span>
                <textarea
                  className="w-full min-h-[100px] px-3 py-2 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={String(form[f.key] ?? "")}
                  onChange={e => setField(f.key, e.target.value)}
                />
              </label>
            );
          }
          if (f.type === "richtext") {
            return (
              <AdminRichTextEditor
                key={f.key}
                label={f.label}
                value={String(form[f.key] ?? "")}
                onChange={v => setField(f.key, v)}
                placeholder={`${f.label}…`}
                minHeightPx={260}
              />
            );
          }
          if (f.type === "checkbox") {
            return (
              <AdminFormToggle
                key={f.key}
                id={`entity-${config.pathPrefix.replace(/\//g, "-")}-${f.key}`}
                alignEnd
                checked={Boolean(form[f.key])}
                onCheckedChange={v => setField(f.key, v)}
                label={f.label}
              />
            );
          }
          if (f.type === "tags") {
            return (
              <StringListEditor
                key={f.key}
                label={f.label}
                values={(form[f.key] as string[]) || []}
                onChange={v => setField(f.key, v)}
              />
            );
          }
          if (f.type === "select") {
            return (
              <label key={f.key} className="block text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>{f.label}</span>
                <AdminSearchableSelect
                  className="h-10 rounded-lg text-sm"
                  value={String(form[f.key] ?? "")}
                  onChange={value => setField(f.key, value)}
                  options={f.options.map(o => ({ value: o.value, label: o.label }))}
                  placeholder={`Select ${f.label.toLowerCase()}`}
                  searchPlaceholder={`Search ${f.label.toLowerCase()}...`}
                />
              </label>
            );
          }
          if (f.type === "fk") {
            const opts = fkOptions[f.key] || [];
            return (
              <label key={f.key} className="block text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>{f.label}</span>
                <AdminSearchableSelect
                  className="h-10 rounded-lg text-sm"
                  value={form[f.key] == null || form[f.key] === "" ? "" : String(form[f.key])}
                  onChange={value => setField(f.key, value === "" ? "" : Number(value))}
                  options={[{ value: "", label: "—" }, ...opts.map(o => ({ value: o.value, label: o.label }))]}
                  placeholder={`Select ${f.label.toLowerCase()}`}
                  searchPlaceholder={`Search ${f.label.toLowerCase()}...`}
                />
              </label>
            );
          }
          if (f.type === "fkMulti") {
            const opts = fkOptions[f.key] || [];
            const selected = new Set(
              (Array.isArray(form[f.key]) ? form[f.key] : [])
                .map(v => Number(v))
                .filter(v => Number.isFinite(v)),
            );
            const term = (fkMultiSearch[f.key] || "").trim().toLowerCase();
            const filtered = term ? opts.filter(o => o.label.toLowerCase().includes(term)) : opts;
            return (
              <label key={f.key} className="block text-sm space-y-2">
                <span style={{ color: colors.textSecondary }}>{f.label}</span>
                <input
                  type="text"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  placeholder={`Search ${f.label.toLowerCase()}...`}
                  value={fkMultiSearch[f.key] || ""}
                  onChange={e => setFkMultiSearch(prev => ({ ...prev, [f.key]: e.target.value }))}
                />
                <div className="max-h-56 overflow-y-auto rounded-lg p-2 space-y-1" style={{ border: `1px solid ${colors.border}` }}>
                  {filtered.map(o => {
                    const idNum = Number(o.value);
                    const checked = selected.has(idNum);
                    return (
                      <label key={o.value} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selected);
                            if (checked) next.delete(idNum);
                            else next.add(idNum);
                            setField(f.key, Array.from(next));
                          }}
                        />
                        <span>{o.label}</span>
                      </label>
                    );
                  })}
                  {filtered.length === 0 && (
                    <p className="text-xs px-1 py-2" style={{ color: colors.textMuted }}>
                      No products found.
                    </p>
                  )}
                </div>
              </label>
            );
          }
          if (f.type === "image") {
            const existing =
              mode === "edit" && typeof form[f.key] === "string" && String(form[f.key]).trim()
                ? String(form[f.key])
                : undefined;
            return (
              <ImageUploadPreview
                key={f.key}
                label={f.label}
                selectedFile={files[f.key]}
                onFileChange={file => setFiles(prev => ({ ...prev, [f.key]: file }))}
                existingUrl={existing}
              />
            );
          }
          if (f.type === "datetime") {
            return (
              <label key={f.key} className="block text-sm space-y-1">
                <span style={{ color: colors.textSecondary }}>{f.label}</span>
                <input
                  type="datetime-local"
                  className="w-full h-10 px-3 rounded-lg text-sm"
                  style={{ border: `1px solid ${colors.border}` }}
                  value={String(form[f.key] ?? "")}
                  onChange={e => setField(f.key, e.target.value)}
                />
              </label>
            );
          }
          if (f.type === "text" && f.key === "slug" && config.slugFieldMeta) {
            const meta = config.slugFieldMeta;
            return (
              <AdminSlugField
                key={f.key}
                label={f.label}
                value={String(form[f.key] ?? "")}
                onChange={v => setField(f.key, v)}
                resource={meta.resource}
                excludeId={mode === "edit" && Number.isFinite(pid) ? pid : undefined}
                mode={mode}
                sourceValue={String(form[meta.sourceKey] ?? "")}
                autoFromSource={mode === "create"}
                onAvailabilityChange={({ status }) => {
                  if (status === "taken") setSlugTaken(true);
                  else if (status === "available" || status === "idle" || status === "error") setSlugTaken(false);
                }}
              />
            );
          }
          return (
            <label key={f.key} className="block text-sm space-y-1">
              <span style={{ color: colors.textSecondary }}>{f.label}</span>
              <input
                type={f.type === "number" || f.type === "money" ? "number" : "text"}
                step={f.type === "money" ? "0.01" : undefined}
                className="w-full h-10 px-3 rounded-lg text-sm"
                style={{ border: `1px solid ${colors.border}` }}
                value={form[f.key] === null || form[f.key] === undefined ? "" : String(form[f.key])}
                onChange={e => setField(f.key, f.type === "number" || f.type === "money" ? e.target.value : e.target.value)}
              />
            </label>
          );
        })}
        <div className="flex gap-2 pt-2">
          <button
            type="submit"
            disabled={save.isPending || (Boolean(config.slugFieldMeta) && slugTaken)}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ backgroundColor: colors.primary }}
          >
            {save.isPending ? "Saving…" : "Save"}
          </button>
          <Link to={config.pathPrefix} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${colors.border}` }}>
            Cancel
          </Link>
        </div>
      </form>
    </AdminLayout>
  );
}

export function GenericEntityCrud({ config }: { config: EntityConfig }) {
  if (config.listOnly) {
    return (
      <Routes>
        <Route index element={<EntityList config={config} />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route index element={<EntityList config={config} />} />
      <Route path="new" element={<EntityForm config={config} mode="create" />} />
      <Route path=":id" element={<EntityView config={config} />} />
      <Route path=":id/edit" element={<EntityForm config={config} mode="edit" />} />
    </Routes>
  );
}
