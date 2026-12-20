import React from 'react';
import {
  AlertCircle,
  Briefcase,
  Camera,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import type { WorkspaceMode } from '../types/cleaning';

interface LoginScreenProps {
  selectedRole: WorkspaceMode;
  onSelectRole: (role: WorkspaceMode) => void;
  logoDataUrl: string | null;
  isSigningIn: boolean;
  authError: string | null;
  onSignInManager: () => void;
  onSignInCleaner: () => void;
}

const GoogleGlyph = () => (
  <svg
    className="w-4 h-4 shrink-0"
    viewBox="0 0 48 48"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({
  selectedRole,
  onSelectRole,
  logoDataUrl,
  isSigningIn,
  authError,
  onSignInManager,
  onSignInCleaner,
}) => {
  const isManager = selectedRole === 'manager';

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-8">
      <main className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 shadow-xs space-y-6">
        {/* Logo Spot — full width matching the toggle */}
        <div
          data-testid="login-logo-slot"
          className="w-full flex items-center justify-center"
        >
          {logoDataUrl ? (
            <img
              src={logoDataUrl}
              alt="Company logo"
              className="w-full h-auto max-h-48 object-contain"
            />
          ) : (
            <div className="w-full h-24 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
              <ImageIcon className="w-8 h-8" aria-hidden="true" />
              <span className="sr-only">Company logo</span>
            </div>
          )}
        </div>

        {/* Role Toggle */}
        <div
          role="tablist"
          aria-label="Choose account type"
          className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isManager}
            data-testid="login-role-cleaner"
            onClick={() => onSelectRole('cleaner')}
            className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              !isManager
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Team</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isManager}
            data-testid="login-role-manager"
            onClick={() => onSelectRole('manager')}
            className={`flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              isManager
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              <span className="sm:hidden">Manager</span>
              <span className="hidden sm:inline">Owner / Manager</span>
            </span>
          </button>
        </div>

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl"
          >
            <AlertCircle
              className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p>{authError}</p>
          </div>
        )}

        {/* Single Sign-In Button */}
        {isManager ? (
          <button
            type="button"
            disabled={isSigningIn}
            data-testid="manager-signin-button"
            onClick={onSignInManager}
            className="w-full inline-flex items-center justify-center gap-2.5 min-h-[48px] px-4 py-3 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isSigningIn ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white theme-keep-white shrink-0">
                <GoogleGlyph />
              </span>
            )}
            <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isSigningIn}
            data-testid="cleaner-signin-button"
            onClick={onSignInCleaner}
            className="w-full inline-flex items-center justify-center gap-2.5 min-h-[48px] px-4 py-3 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isSigningIn ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white theme-keep-white shrink-0">
                <GoogleGlyph />
              </span>
            )}
            <span>{isSigningIn ? 'Signing in...' : 'Sign in as Team Member'}</span>
          </button>
        )}
      </main>
    </div>
  );
};
