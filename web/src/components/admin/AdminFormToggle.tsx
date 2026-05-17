import { useId, type ReactNode } from "react";
import { Switch } from "@/components/ui/switch";
import colors from "@/constants/colors";
import { cn } from "@/lib/utils";

type AdminFormToggleProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  /** Associate label + switch; auto-generated when omitted */
  id?: string;
  /** Full-width row with label on the left and switch on the right */
  alignEnd?: boolean;
  className?: string;
};

export function AdminFormToggle({
  checked,
  onCheckedChange,
  label,
  id,
  alignEnd,
  className,
}: AdminFormToggleProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <div
      className={cn(
        "flex items-center gap-3 min-h-9",
        alignEnd && "justify-between w-full gap-4",
        className,
      )}
    >
      <label
        htmlFor={fieldId}
        className={cn("text-sm cursor-pointer select-none", alignEnd && "min-w-0 flex-1")}
        style={{ color: colors.textPrimary }}
      >
        {label}
      </label>
      <Switch
        id={fieldId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="shrink-0 data-[state=checked]:bg-pink-500 data-[state=checked]:border-pink-500"
      />
    </div>
  );
}
