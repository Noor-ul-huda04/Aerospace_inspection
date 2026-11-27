import React, { useState } from 'react';
import { useAerospace, NavigationTab } from '../context/AerospaceContext';
import { useAuth } from '../context/AuthContext';
import { ApertureLogo } from './ApertureLogo';
import {
  LayoutDashboard,
  Boxes,
  ScanEye,
  Activity,
  BellRing,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface NavItem {
  id: NavigationTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeTone?: 'danger' | 'warn' | 'info' | 'ok';
}

export const Sidebar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    quarantineLatched,
    handlingMonitorEvents,
    alerts,
    currentUserRole,
    emergencyStopped,
    stationState,
    operatingMode,
    isLiveConnected,
    liveConnectionDetails,
    stationId,
  } = useAerospace();
  const { user } = useAuth();

  const [isCollapsed, setIsCollapsed] = useState(false);

  const unreadAlerts = alerts.filter((a) => !a.acknowledged).length;
  const pendingEvents = quarantineLatched
    ? Math.max(1, handlingMonitorEvents.filter((e) => e.riskLevel === 'CRITICAL' && !e.clearedBy).length)
    : handlingMonitorEvents.filter((e) => e.riskLevel === 'CRITICAL' && !e.clearedBy).length;

  const navGroups: Array<{ label: string; items: NavItem[] }> = [
    {
      label: 'Operations',
      items: [
        {
          id: 'station',
          label: 'Dashboard',
          icon: LayoutDashboard,
          badge: emergencyStopped
            ? 'E-STOP'
            : quarantineLatched || stationState === 'INSPECTION_REQUIRED'
            ? 'LOCK'
            : undefined,
          badgeTone: 'danger',
        },
        {
          id: 'components',
          label: 'Components & BLE',
          icon: Boxes,
        },
        {
          id: 'ai_inspection',
          label: 'AI Inspection',
          icon: ScanEye,
        },
      ],
    },
    {
      label: 'Telemetry & Station',
      items: [
        {
          id: 'events',
          label: 'Handling & History',
          icon: Activity,
          badge: pendingEvents > 0 ? pendingEvents : undefined,
          badgeTone: 'warn',
        },
        {
          id: 'alerts',
          label: 'System Alerts',
          icon: BellRing,
          badge: unreadAlerts > 0 ? unreadAlerts : undefined,
          badgeTone: 'danger',
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
        },
      ],
    },
  ];

  const getBadgeStyle = (tone: NavItem['badgeTone'], isActive: boolean) => {
    if (isActive) return 'bg-white/20 text-white border border-white/30';
    switch (tone) {
      case 'danger':
        return 'bg-rose-500/20 text-rose-200 border border-rose-400/40';
      case 'warn':
        return 'bg-amber-500/20 text-amber-200 border border-amber-400/40';
      case 'ok':
        return 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40';
      default:
        return 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40';
    }
  };

  const connectionLabel =
    operatingMode === 'demo' ? 'DEMO SIM' : liveConnectionDetails.gatewayStatus;

  const connectionDot =
    operatingMode === 'demo'
      ? 'bg-sky-400'
      : isLiveConnected && liveConnectionDetails.gatewayStatus === 'ONLINE'
      ? 'bg-emerald-400 animate-pulse'
      : liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA'
      ? 'bg-amber-400'
      : 'bg-rose-400';

  return (
    <aside
      className={`d2-sidebar-navy h-screen sticky top-0 border-r border-slate-800 flex flex-col transition-all duration-200 z-30 select-none shrink-0 ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 border-b border-white/10 flex items-center justify-between px-3.5 shrink-0">
        <div className="flex items-center gap-2 overflow-hidden min-w-0">
          <ApertureLogo showText={!isCollapsed} variant="dark" className="w-8 h-8" />
        </div>

        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Station Status Chip */}
      <div className="px-3 py-2.5 border-b border-white/10">
        {!isCollapsed ? (
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${connectionDot}`} />
              <span className="font-mono font-semibold text-white truncate">{stationId}</span>
            </div>
            <span className="font-mono text-[10px] font-bold text-cyan-300 shrink-0">{connectionLabel}</span>
          </div>
        ) : (
          <div className="flex justify-center" title={`${stationId} (${connectionLabel})`}>
            <span className={`w-2.5 h-2.5 rounded-full ${connectionDot}`} />
          </div>
        )}
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!isCollapsed && (
              <div className="px-2.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold mb-1">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id || (item.id === 'settings' && activeTab === 'test');

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-600 to-sky-600 text-white font-semibold shadow-sm border border-cyan-400/40'
                      : 'text-slate-300 hover:text-white hover:bg-white/10 font-medium border border-transparent'
                  }`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-white' : 'text-slate-300'
                    }`}
                  />

                  {!isCollapsed && (
                    <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
                      <span className="truncate text-left">{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold shrink-0 tabular-nums ${getBadgeStyle(
                            item.badgeTone,
                            isActive
                          )}`}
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
      </nav>

      {/* User Profile & Role Footer */}
      <div className="p-3 border-t border-white/10 bg-black/20 shrink-0 text-xs">
        {!isCollapsed ? (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-600/80 border border-cyan-400/40 text-white flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
              {user?.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" />
              ) : (
                (user?.displayName || currentUserRole || 'D2')[0].toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {user?.displayName || user?.email?.split('@')[0] || 'D2 Station Operator'}
              </div>
              <div className="text-[10px] font-mono text-cyan-300 truncate">{currentUserRole}</div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center" title={currentUserRole}>
            <div className="w-7 h-7 rounded-lg bg-cyan-600/80 text-white flex items-center justify-center font-bold text-xs">
              {(user?.displayName || currentUserRole || 'D')[0].toUpperCase()}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
