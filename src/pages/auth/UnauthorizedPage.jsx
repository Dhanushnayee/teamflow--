import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout.jsx';

export default function UnauthorizedPage() {
  return (
    <AuthLayout
      title="Authentication required"
      subtitle="Please sign in with your TeamFlow account to access this page."
    >
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-sm text-slate-600">
          Your session may have expired or you are not currently signed in.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Link
            to="/login"
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Sign in
          </Link>
          <Link
            to="/signup"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Create account
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
