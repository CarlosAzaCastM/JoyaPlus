import { createContext, use, type ReactNode } from "react";

interface TabsContextValue {
  activeValue: string;
  onChange: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

interface TabsRootProps {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}

function TabsRoot({ value, onValueChange, children }: TabsRootProps) {
  return (
    <TabsContext value={{ activeValue: value, onChange: onValueChange }}>
      <div>{children}</div>
    </TabsContext>
  );
}

function TabsList({ children }: { children: ReactNode }) {
  return (
    <div
      role="tablist"
      className="flex gap-1 overflow-x-auto border-b border-border pb-px"
    >
      {children}
    </div>
  );
}

interface TabsTriggerProps {
  value: string;
  count?: number;
  children: ReactNode;
}

function TabsTrigger({ value, count, children }: TabsTriggerProps) {
  const ctx = use(TabsContext);
  if (!ctx) throw new Error("Tabs.Trigger debe usarse dentro de Tabs.Root");
  const isActive = ctx.activeValue === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      onClick={() => ctx.onChange(value)}
      className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-medium transition-colors ${
        isActive
          ? "text-primary"
          : "text-foreground-muted hover:text-foreground"
      }`}
    >
      <span>{children}</span>
      {typeof count === "number" ? (
        <span
          className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
            isActive
              ? "bg-primary-soft text-primary"
              : "bg-surface-subtle text-foreground-muted"
          }`}
        >
          {count}
        </span>
      ) : null}
      {isActive ? (
        <span
          className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary"
          aria-hidden="true"
        />
      ) : null}
    </button>
  );
}

interface TabsPanelProps {
  value: string;
  children: ReactNode;
}

function TabsPanel({ value, children }: TabsPanelProps) {
  const ctx = use(TabsContext);
  if (!ctx || ctx.activeValue !== value) return null;
  return (
    <div role="tabpanel" className="pt-5 animate-[jp-fade-in_0.18s_ease-out]">
      {children}
    </div>
  );
}

export const Tabs = {
  Root: TabsRoot,
  List: TabsList,
  Trigger: TabsTrigger,
  Panel: TabsPanel,
};
