type Tab = { id: string; label: string; badge?: number };

type TabsProps = { tabs: Tab[]; activeId: string; onChange?: (id: string) => void; ariaLabel: string };

export function Tabs({ tabs, activeId, onChange, ariaLabel }: TabsProps) {
  return (
    <div className="orbit-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map(tab => (
        <button key={tab.id} role="tab" aria-selected={tab.id === activeId} className={tab.id === activeId ? 'is-active' : ''} onClick={() => onChange?.(tab.id)}>
          {tab.label}
          {typeof tab.badge === 'number' && <span>{tab.badge}</span>}
        </button>
      ))}
    </div>
  );
}
