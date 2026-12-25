import { NavLink } from 'react-router-dom';
import { SEARCH_SUB_LINKS } from '../../utils/searchHelpers.js';

export default function SearchSubNav() {
  return (
    <nav
      aria-label="Search navigation"
      className="flex items-center gap-1.5 overflow-x-auto pb-1"
    >
      {SEARCH_SUB_LINKS.map((link) => (
        <NavLink
          key={link.id}
          to={link.path}
          end={link.path === '/search'}
          className={({ isActive }) =>
            `shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              isActive
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`
          }
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
