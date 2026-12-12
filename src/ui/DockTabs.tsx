/** Compact segmented tab bar used inside the unified Controls panel so multi-section exhibits stay clean & navigable. */
export function DockTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (next: T) => void;
  tabs: readonly { id: T; label: string }[];
}) {
  return (
    <div className="dock-tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className="dock-tabs__btn"
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
