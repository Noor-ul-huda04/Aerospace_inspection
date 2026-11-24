import React, { useState } from 'react';
import { useAerospace, NavigationTab } from '../context/AerospaceContext';
import { ApertureLogo } from './ApertureLogo';
import {
  Activity,
  Boxes,
  ClipboardList,
  FileText,
  Cpu,
  FileSpreadsheet,
  ShieldAlert,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface NavSection {
  title: string;
  items: Array<{
    id: NavigationTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    badgeColor?: string;
  }>;
}

export const Sidebar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    quarantineLatched,
    handlingMonitorEvents,
    currentUserRole,
    emergencyStopped,
    stationState,
    operatingMode,
    isLiveConnected,
  } = useAerospace();

  const [isCollapsed, setIsCollapsed] = useState(false);

  const pendingQuarantines = quarantineLatched
    ? 1
    : handlingMonitorEvents.filter((e) => e.riskLevel === 'CRITICAL' && !e.clearedBy).length;

  const getStationBadge = () => {
    if (emergencyStopped) {
      return {
        text: 'E-STOP',
        color: 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800',
      };
    }
    if (
      stationState === 'QUARANTINED' ||
      stationState === 'INSPECTION_REQUIRED' ||
      stationState === 'REVIEW_REQUIRED' ||
      quarantineLatched
    ) {
      return {
        text: 'LOCK',
        color: 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800',
      };
    }
    if (operatingMode === 'demo') {
      return {
        text: 'DEMO',
        color: 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
      };
    }
    if (isLiveConnected) {
      return {
        text: 'LIVE',
        color: 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
      };
    }
    return {
      text: 'OFFLINE',
      color: 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800',
    };
  };

  const stationBadge = getStationBadge();

  const navSections: NavSection[] = [
    {
      title: 'Operations',
      items: [
        {
          id: 'station',
          label: 'Station Dashboard',
          icon: Activity,
          badge: stationBadge.text,
          badgeColor: stationBadge.color,
        },
        {
          id: 'components',
          label: 'Components',
          icon: Boxes,
        },
        {
          id: 'events',
          label: 'Events & Quarantine',
          icon: ClipboardList,
          badge: pendingQuarantines > 0 ? pendingQuarantines : undefined,
          badgeColor: 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800',
        },
        {
          id: 'work_orders',
          label: 'Work Orders',
          icon: FileText,
          badge: '4',
          badgeColor: 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
        },
      ],
    },
    {
      title: 'Inspection',
      items: [
        {
          id: 'ai_inspection',
          label: 'AI Inspection',
          icon: Cpu,
        },
        {
          id: 'audit_reports',
          label: 'Audit & Reports',
          icon: FileSpreadsheet,
        },
      ],
    },
    {
      title: 'Engineering',
      items: [
        {
          id: 'test',
          label: 'Fault Injection',
          icon: ShieldAlert,
          badge: '12',
          badgeColor: 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
        },
        {
          id: 'settings',
          label: 'Settings & Thresholds',
          icon: Settings,
        },
      ],
    },
  ];

  return (
    <aside
      className={`h-screen sticky top-0 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800/80 flex flex-col transition-all duration-300 z-30 select-none ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between px-3 shrink-0 bg-slate-50/80 dark:bg-slate-900/50">
        <div className="flex items-center gap-2 overflow-hidden">
          <ApertureLogo showText={!isCollapsed} className="w-8 h-8" />
        </div>

        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
        {navSections.map((section, idx) => (
          <div key={section.title} className="space-y-1">
            {!isCollapsed && (
              <div className="px-3 text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all group cursor-pointer ${
                    isActive
                      ? 'bg-sky-600 text-white border border-sky-600 font-bold shadow-xs'
                      : 'text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900/60'
                  }`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-800 dark:group-hover:text-slate-300'
                    }`}
                  />

                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between gap-2 truncate">
                      <span className={`truncate ${isActive ? 'text-white font-bold' : 'text-slate-800 dark:text-slate-300'}`}>
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold shrink-0 ${
                            isActive
                              ? 'bg-white/20 text-white border border-white/30'
                              : item.badgeColor || 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Role Indicator Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950 shrink-0 font-sans text-xs">
        {!isCollapsed ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Active Role:</span>
              <span className="text-sky-600 dark:text-sky-400 font-bold font-mono">{currentUserRole}</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {currentUserRole === 'Quality Inspector'
                ? 'Authorized to inspect & clear latch'
                : currentUserRole === 'Operator'
                ? 'Authorized for release requests'
                : 'Full station configuration access'}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-sky-500 dark:bg-sky-400" title={`Role: ${currentUserRole}`} />
          </div>
        )}
      </div>
    </aside>
  );
};
