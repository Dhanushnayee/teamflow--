import { memo } from 'react';
import { ChevronDown } from 'lucide-react';
import SidebarItem from './SidebarItem.jsx';

function SidebarGroup({
  group,
  isOpen,
  isCollapsed,
  onToggleGroup,
  onNavigate,
  isFirst,
}) {
  const visibleItems = Array.isArray(group?.items) ? group.items : [];
  const listId = `sidebar-group-${group.id}`;

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <div className={isFirst ? '' : isCollapsed ? 'mt-3 pt-3 border-t border-slate-800/80' : 'mt-4'}>
      {!isCollapsed ? (
        <button
          type="button"
          onClick={() => onToggleGroup(group.id)}
          aria-expanded={isOpen}
          aria-controls={listId}
          className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-left text-[11px] font-semibold tracking-wider text-slate-400 hover:text-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span className="truncate">{group.label}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-200 ${
              isOpen ? 'rotate-0' : '-rotate-90'
            }`}
            aria-hidden="true"
          />
        </button>
      ) : null}

      <div
        id={listId}
        className={
          isCollapsed || isOpen
            ? 'mt-1 flex flex-col gap-0.5'
            : 'hidden'
        }
      >
        {visibleItems.map((item) => (
          <SidebarItem
            key={item.id}
            item={item}
            isCollapsed={isCollapsed}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </div>
  );
}

export default memo(SidebarGroup);
