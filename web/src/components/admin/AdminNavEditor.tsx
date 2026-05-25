import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2, CornerDownRight } from "lucide-react";
import { AdminFormToggle } from "@/components/admin/AdminFormToggle";
import colors from "@/constants/colors";
import {
  cloneNavTree,
  createCustomNavItem,
  moveNavItem,
  navDisplayLabel,
  navTypeBadge,
  removeNavItem,
  updateNavItem,
  type NavItem,
} from "@/lib/navConfig";

type AdminNavEditorProps = {
  value: NavItem[];
  onChange: (items: NavItem[]) => void;
};

type SortableRowProps = {
  item: NavItem;
  depth: number;
  onToggleActive: (id: string, active: boolean) => void;
  onRemove: (id: string) => void;
  isNestTarget?: boolean;
};

function SortableNavRow({ item, depth, onToggleActive, onRemove, isNestTarget }: SortableRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        marginLeft: depth * 20,
        border: `1px solid ${isNestTarget ? colors.primary : colors.border}`,
        backgroundColor: isNestTarget ? colors.primaryLight : colors.white,
      }}
      className="rounded-lg mb-2 p-2 flex items-center gap-2"
    >
      <button
        type="button"
        className="p-1 rounded cursor-grab active:cursor-grabbing shrink-0"
        style={{ color: colors.textMuted }}
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
      >
        <GripVertical size={16} />
      </button>
      <span
        className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded shrink-0"
        style={{ backgroundColor: colors.gray100, color: colors.textSecondary }}
      >
        {navTypeBadge(item)}
      </span>
      <span className="text-sm font-medium flex-1 min-w-0 truncate" style={{ color: colors.textPrimary }}>
        {navDisplayLabel(item)}
      </span>
      <AdminFormToggle
        checked={item.active}
        onCheckedChange={checked => onToggleActive(item.id, checked)}
        label="Active"
        className="shrink-0 gap-2"
      />
      <button
        type="button"
        className="p-1.5 rounded-lg shrink-0 transition-colors hover:bg-red-50"
        style={{ color: colors.error }}
        onClick={() => onRemove(item.id)}
        aria-label="Remove from navigation"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}

function NavRowPreview({ item, depth }: { item: NavItem; depth: number }) {
  return (
    <div
      className="rounded-lg mb-2 p-2 flex items-center gap-2 shadow-md"
      style={{
        marginLeft: depth * 20,
        border: `1px solid ${colors.primary}`,
        backgroundColor: colors.white,
      }}
    >
      <GripVertical size={16} style={{ color: colors.textMuted }} />
      <span className="text-sm font-medium truncate" style={{ color: colors.textPrimary }}>
        {navDisplayLabel(item)}
      </span>
    </div>
  );
}

function flattenForSort(items: NavItem[], depth = 0): Array<{ item: NavItem; depth: number }> {
  const out: Array<{ item: NavItem; depth: number }> = [];
  for (const item of items) {
    out.push({ item, depth });
    if (item.children?.length) {
      out.push(...flattenForSort(item.children, depth + 1));
    }
  }
  return out;
}

function findDepth(items: NavItem[], id: string, depth = 0): number {
  for (const item of items) {
    if (item.id === id) return depth;
    const nested = findDepth(item.children || [], id, depth + 1);
    if (nested >= 0) return nested;
  }
  return -1;
}

function findItemById(items: NavItem[], id: string): NavItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const nested = findItemById(item.children || [], id);
    if (nested) return nested;
  }
  return null;
}

function NestDropZone({ itemId, isActive, depth }: { itemId: string; isActive: boolean; depth: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${itemId}:nest` });

  return (
    <div
      ref={setNodeRef}
      className="flex items-center gap-1 mb-1 text-[11px] rounded px-2 py-1 transition-colors"
      style={{
        marginLeft: depth * 20 + 28,
        color: isActive || isOver ? colors.primary : colors.textMuted,
        backgroundColor: isActive || isOver ? colors.primaryLight : "transparent",
      }}
    >
      <CornerDownRight size={12} />
      Drop here to nest under this item
    </div>
  );
}

export function AdminNavEditor({ value, onChange }: AdminNavEditorProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [nestTargetId, setNestTargetId] = useState<string | null>(null);
  const [customLabel, setCustomLabel] = useState("");
  const [customHref, setCustomHref] = useState("");

  const items = value?.length ? value : [];
  const flatRows = useMemo(() => flattenForSort(items), [items]);
  const sortableIds = useMemo(() => flatRows.map(row => row.item.id), [flatRows]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleToggleActive = (id: string, active: boolean) => {
    onChange(updateNavItem(cloneNavTree(items), id, { active }));
  };

  const handleRemove = (id: string) => {
    onChange(removeNavItem(cloneNavTree(items), id));
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
    setNestTargetId(null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const overId = event.over ? String(event.over.id) : null;
    if (overId?.endsWith(":nest")) {
      setNestTargetId(overId.replace(":nest", ""));
    } else {
      setNestTargetId(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    setNestTargetId(null);
    if (!over) return;

    const activeItemId = String(active.id);
    const overRaw = String(over.id);

    if (overRaw.endsWith(":nest")) {
      const parentId = overRaw.replace(":nest", "");
      if (activeItemId !== parentId) {
        onChange(moveNavItem(cloneNavTree(items), activeItemId, parentId, "nest"));
      }
      return;
    }

    if (activeItemId !== overRaw) {
      onChange(moveNavItem(cloneNavTree(items), activeItemId, overRaw, "reorder"));
    }
  };

  const activeItem = activeId ? findItemById(items, activeId) : null;
  const activeDepth = activeId ? findDepth(items, activeId) : 0;

  const addCustomLink = () => {
    const href = customHref.trim();
    if (!href) return;
    onChange([...cloneNavTree(items), createCustomNavItem(customLabel, href)]);
    setCustomLabel("");
    setCustomHref("");
  };

  return (
    <div className="space-y-4">
      <p className="text-xs" style={{ color: colors.textMuted }}>
        Drag items to reorder. Drop onto the nest zone (
        <CornerDownRight size={12} className="inline" />) on a row to make it a submenu. Toggle inactive to hide on the
        storefront without removing.
      </p>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
          {flatRows.map(({ item, depth }) => (
            <div key={item.id}>
              <SortableNavRow
                item={item}
                depth={depth}
                onToggleActive={handleToggleActive}
                onRemove={handleRemove}
                isNestTarget={nestTargetId === item.id}
              />
              <NestDropZone itemId={item.id} isActive={nestTargetId === item.id} depth={depth} />
            </div>
          ))}
        </SortableContext>
        <DragOverlay>
          {activeItem ? <NavRowPreview item={activeItem} depth={activeDepth} /> : null}
        </DragOverlay>
      </DndContext>

      <div className="pt-4 mt-4" style={{ borderTop: `1px solid ${colors.border}` }}>
        <p className="text-xs font-medium mb-2" style={{ color: colors.textPrimary }}>
          Add custom link
        </p>
        <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
          <input
            type="text"
            placeholder="Label"
            className="h-10 px-3 rounded-lg text-sm flex-1"
            style={{ border: `1px solid ${colors.border}` }}
            value={customLabel}
            onChange={e => setCustomLabel(e.target.value)}
          />
          <input
            type="text"
            placeholder="URL (e.g. /about or https://...)"
            className="h-10 px-3 rounded-lg text-sm flex-[2]"
            style={{ border: `1px solid ${colors.border}` }}
            value={customHref}
            onChange={e => setCustomHref(e.target.value)}
          />
          <button
            type="button"
            className="h-10 px-4 rounded-lg text-sm font-medium shrink-0"
            style={{ backgroundColor: colors.primary, color: colors.white }}
            onClick={addCustomLink}
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
