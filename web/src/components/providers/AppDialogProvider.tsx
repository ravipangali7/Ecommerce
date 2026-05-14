import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AppConfirmInput =
  | string
  | {
      title?: string;
      description: string;
      confirmLabel?: string;
      cancelLabel?: string;
      tone?: "default" | "destructive";
    };

export type AppAlertInput =
  | string
  | {
      title?: string;
      description: string;
      okLabel?: string;
    };

type ConfirmOpts = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: "default" | "destructive";
};

type AlertOpts = {
  title: string;
  description: string;
  okLabel: string;
};

type QueueEntry =
  | { kind: "confirm"; opts: ConfirmOpts; resolve: (v: boolean) => void }
  | { kind: "alert"; opts: AlertOpts; resolve: () => void };

function normalizeConfirm(input: AppConfirmInput): ConfirmOpts {
  if (typeof input === "string") {
    return {
      title: "Please confirm",
      description: input,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      tone: "destructive",
    };
  }
  return {
    title: input.title ?? "Please confirm",
    description: input.description,
    confirmLabel: input.confirmLabel ?? (input.tone === "default" ? "OK" : "Delete"),
    cancelLabel: input.cancelLabel ?? "Cancel",
    tone: input.tone ?? "destructive",
  };
}

function normalizeAlert(input: AppAlertInput): AlertOpts {
  if (typeof input === "string") {
    return { title: "Notice", description: input, okLabel: "OK" };
  }
  return {
    title: input.title ?? "Notice",
    description: input.description,
    okLabel: input.okLabel ?? "OK",
  };
}

type AppDialogContextValue = {
  confirm: (input: AppConfirmInput) => Promise<boolean>;
  alert: (input: AppAlertInput) => Promise<void>;
};

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

export function useAppDialogs(): AppDialogContextValue {
  const ctx = useContext(AppDialogContext);
  if (!ctx) {
    throw new Error("useAppDialogs must be used within AppDialogProvider");
  }
  return ctx;
}

export function AppDialogProvider({ children }: { children: ReactNode }) {
  const queueRef = useRef<QueueEntry[]>([]);
  const [, setVersion] = useState(0);
  const dismissedByPrimaryRef = useRef(false);

  const bump = useCallback(() => setVersion(v => v + 1), []);

  const head = queueRef.current[0];

  const confirm = useCallback(
    (input: AppConfirmInput): Promise<boolean> =>
      new Promise(resolve => {
        queueRef.current.push({ kind: "confirm", opts: normalizeConfirm(input), resolve });
        bump();
      }),
    [bump],
  );

  const alert = useCallback(
    (input: AppAlertInput): Promise<void> =>
      new Promise(resolve => {
        queueRef.current.push({ kind: "alert", opts: normalizeAlert(input), resolve });
        bump();
      }),
    [bump],
  );

  const shift = useCallback(() => {
    queueRef.current.shift();
    bump();
  }, [bump]);

  const handlePrimaryConfirm = useCallback(() => {
    dismissedByPrimaryRef.current = true;
    const e = queueRef.current[0];
    if (!e || e.kind !== "confirm") return;
    e.resolve(true);
    shift();
  }, [shift]);

  const handlePrimaryAlert = useCallback(() => {
    dismissedByPrimaryRef.current = true;
    const e = queueRef.current[0];
    if (!e || e.kind !== "alert") return;
    e.resolve();
    shift();
  }, [shift]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open) return;
      if (dismissedByPrimaryRef.current) {
        dismissedByPrimaryRef.current = false;
        return;
      }
      const e = queueRef.current[0];
      if (!e) return;
      if (e.kind === "confirm") e.resolve(false);
      else e.resolve();
      shift();
    },
    [shift],
  );

  const value = useMemo(() => ({ confirm, alert }), [confirm, alert]);

  return (
    <AppDialogContext.Provider value={value}>
      {children}
      <AlertDialog open={Boolean(head)} onOpenChange={handleOpenChange}>
        <AlertDialogContent
          className="sm:max-w-md border-border/60 shadow-xl"
          onPointerDownOutside={e => e.preventDefault()}
        >
          {head?.kind === "confirm" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle className="text-lg font-semibold tracking-tight">
                  {head.opts.title}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
                  {head.opts.description}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="gap-2 sm:gap-0">
                <AlertDialogCancel className="mt-0 sm:mt-0">{head.opts.cancelLabel}</AlertDialogCancel>
                <AlertDialogAction
                  className={cn(
                    buttonVariants({ variant: head.opts.tone === "destructive" ? "destructive" : "default" }),
                  )}
                  onClick={handlePrimaryConfirm}
                >
                  {head.opts.confirmLabel}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
          {head?.kind === "alert" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle className="text-lg font-semibold tracking-tight">
                  {head.opts.title}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-sm leading-relaxed text-muted-foreground">
                  {head.opts.description}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogAction className={cn(buttonVariants())} onClick={handlePrimaryAlert}>
                  {head.opts.okLabel}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </AppDialogContext.Provider>
  );
}
