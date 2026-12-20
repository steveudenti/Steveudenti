import React from 'react';
import { Image as ImageIcon, LogOut } from 'lucide-react';
import type { AuthenticatedRole } from '../types/cleaning';

interface TopBarProps {
  role: AuthenticatedRole;
  roleLabel?: string;
  userEmail: string | null;
  logoDataUrl: string | null;
  needsWorkspaceReconnect?: boolean;
  isSigningIn?: boolean;
  onReconnect?: () => void;
  onSignOut: () => void;
}

const ROLE_LABELS: Record<AuthenticatedRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  cleaner: 'Team',
};

export const TopBar: React.FC<TopBarProps> = ({
  role,
  roleLabel: roleLabelOverride,
  userEmail,
  logoDataUrl,
  needsWorkspaceReconnect = false,
  isSigningIn = false,
  onReconnect,
  onSignOut,
}) => {
  const roleLabel = roleLabelOverride?.trim() || ROLE_LABELS[role];

  return (
    <header className="sticky top-0 z-30 h-16 sm:h-20 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <a
            href="#top"
            aria-label="Home"
            className="inline-flex items-center shrink-0"
          >
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt="Company logo"
                data-testid="topbar-company-logo"
                className="h-12 sm:h-16 max-w-[200px] sm:max-w-[300px] w-auto object-contain"
              />
            ) : (
              <span className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500">
                <ImageIcon className="w-5 h-5" aria-hidden="true" />
              </span>
            )}
          </a>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span
            data-testid="active-role-label"
            className="text-xs sm:text-sm font-medium text-teal-800 whitespace-nowrap shrink-0"
          >
            {roleLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {userEmail && (
            <span className="hidden md:inline-block text-xs text-slate-600 max-w-[220px] truncate">
              {userEmail}
            </span>
          )}

          {needsWorkspaceReconnect && onReconnect && (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onReconnect}
              className="inline-flex items-center gap-1 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isSigningIn ? 'Connecting...' : 'Pair Drive'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            aria-label={`Sign out${userEmail ? ` ${userEmail}` : ''}`}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
};
