import React from 'react';
import { Camera, FolderCheck, Images } from 'lucide-react';
import type { AppView } from '../types/cleaning';

interface MobileBottomNavProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  pendingUploads: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  onSelectView,
  pendingUploads,
}) => {
  const items: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'photos', label: 'Photos', icon: Images },
    { id: 'capture', label: 'Capture', icon: Camera },
    { id: 'summary', label: 'Cloud & Email', icon: FolderCheck },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200"
    >
      <div className="grid grid-cols-3 h-full max-w-md mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                isActive ? 'text-teal-800' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                {item.label}
                {item.id === 'summary' && pendingUploads > 0 ? ` (${pendingUploads})` : ''}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
