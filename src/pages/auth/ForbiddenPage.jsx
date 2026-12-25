import { Link, useLocation } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { ROLE_LABELS } from '../../utils/authHelpers.js';

export default function ForbiddenPage() {
  const location = useLocation();
  const requiredRole = location.state?.requiredRole;

  return (
    <AuthLayout
      title="Access denied"
      subtitle="You do not have sufficient permissions to view this resource."
    >
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldOff className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-sm text-slate-600">
          {requiredRole
            ? `This page requires ${ROLE_LABELS[requiredRole] || requiredRole} access or higher.`
            : 'Contact your organization administrator if you believe you should have access.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Link
            to="/"
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
