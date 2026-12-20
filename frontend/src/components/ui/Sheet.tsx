import { createContext, use, useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface SheetContextValue {
  onClose: () => void;
}

const SheetContext = createContext<SheetContextValue | null>(null);

interface SheetRootProps {
  open: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}

function SheetRoot({
  open,
  onClose,
  maxWidthClass = "max-w-lg",
  children,
}: SheetRootProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <SheetContext value={{ onClose }}>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 backdrop-blur-[2px] sm:items-center sm:p-4 animate-[jp-fade-in_0.16s_ease-out]"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className={`flex max-h-[92dvh] w-full ${maxWidthClass} flex-col rounded-t-2xl border border-border bg-surface shadow-[var(--shadow-drawer)] sm:rounded-2xl animate-[jp-slide-up_0.22s_cubic-bezier(0.16,1,0.3,1)]`}
        >
          {children}
        </div>
      </div>
    </SheetContext>
  );
}

interface SheetHeaderProps {
  title: string;
  subtitle?: string;
}

function SheetHeader({ title, subtitle }: SheetHeaderProps) {
  const ctx = use(SheetContext);
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-foreground leading-tight">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-sm text-foreground-muted">{subtitle}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={ctx?.onClose}
        aria-label="Cerrar ventana"
        className="rounded-full p-1.5 text-foreground-muted transition-colors hover:bg-surface-blush hover:text-foreground"
      >
        <X className="h-5 w-5" strokeWidth={1.7} />
      </button>
    </div>
  );
}

function SheetBody({ children }: { children: ReactNode }) {
  return <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>;
}

function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-3 border-t border-border bg-background/60 px-5 py-3.5 sm:px-6 pb-safe">
      {children}
    </div>
  );
}

export const Sheet = {
  Root: SheetRoot,
  Header: SheetHeader,
  Body: SheetBody,
  Footer: SheetFooter,
};
