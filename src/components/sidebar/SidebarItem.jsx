import { memo, useCallback, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { getNavIcon } from './navIcons.js';

function SidebarItem({ item, isCollapsed, onNavigate }) {
  const Icon = getNavIcon(item.icon);
  const linkRef = useRef(null);
  const [tooltipPos, setTooltipPos] = useState(null);

  const showTooltip = useCallback(() => {
    if (!isCollapsed || !linkRef.current) {
      return;
    }
    const rect = linkRef.current.getBoundingClientRect();
    setTooltipPos({
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  }, [isCollapsed]);

  const hideTooltip = useCallback(() => {
    setTooltipPos(null);
  }, []);

  return (
    <div className="relative">
      <NavLink
        ref={linkRef}
        to={item.path}
        end
        onClick={() => {
          hideTooltip();
          if (onNavigate) {
            onNavigate();
          }
        }}
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={hideTooltip}
        aria-label={isCollapsed ? item.label : undefined}
        className={({ isActive }) =>
          [
            'group flex items-center rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900',
            isCollapsed
              ? 'mx-auto h-10 w-10 justify-center'
              : 'h-9 gap-3 px-3',
            isActive
              ? 'bg-gradient-to-r from-blue-600/25 to-indigo-500/15 text-white ring-1 ring-inset ring-blue-400/30'
              : 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
          ].join(' ')
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                isActive
                  ? 'text-blue-400'
                  : 'text-slate-400 group-hover:text-slate-200'
              }`}
              aria-hidden="true"
            />
            {!isCollapsed ? (
              <span className="min-w-0 truncate whitespace-nowrap">{item.label}</span>
            ) : null}
          </>
        )}
      </NavLink>

      {isCollapsed && tooltipPos ? (
        <div
          role="tooltip"
          style={{ top: `${tooltipPos.top}px`, left: `${tooltipPos.left}px` }}
          className="pointer-events-none fixed z-[70] -translate-y-1/2 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
        >
          {item.label}
        </div>
      ) : null}
    </div>
  );
}

export default memo(SidebarItem);
