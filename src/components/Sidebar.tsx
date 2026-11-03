import React, { useState } from 'react';
import { useAerospace, NavigationTab } from '../context/AerospaceContext';
import { ApertureLogo } from './ApertureLogo';
import { 
  Activity,
  Boxes,
  ClipboardList,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
  Settings,
  Radio,
  Lock,
  Cpu
} from 'lucide-react';
import { HardwareHubModal } from './HardwareHubModal';

export const Sidebar: React.FC = () => {
  const { 
    activeTab, 
    setActiveTab, 
    quarantineLatched,
    handlingMonitorEvents,
    currentUserRole,
    components,
    emergencyStopped,
    stationState
  } = useAerospace();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showHardwareModal, setShowHardwareModal] = useState(false);

  const pendingQuarantines = quarantineLatched ? 1 : handlingMonitorEvents.filter((e: any) => e.riskLevel === 'CRITICAL' && !e.clearedBy).length;

  const navItems = [
    { 
      id: 'station' as NavigationTab, 
      label: 'Station (Live Rig)', 
      icon: Activity,
      badge: emergencyStopped ? 'E-STOP' : stationState === 'QUARANTINED' ? 'LOCK' : 'LIVE',
      badgeColor: emergencyStopped 
        ? 'bg-rose-950 text-rose-300 border border-rose-800' 
        : quarantineLatched
        ? 'bg-rose-950 text-rose-300 border border-rose-800'
        : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
    },
    { 
      id: 'components' as NavigationTab, 
      label: 'Components', 
      icon: Boxes,
      badge: components.length,
      badgeColor: 'bg-slate-800 text-slate-300'
    },
    { 
      id: 'events_quarantine' as NavigationTab, 
      label: 'Events & Quarantine', 
      icon: Lock,
      badge: pendingQuarantines > 0 ? pendingQuarantines : undefined,
      badgeColor: 'bg-rose-950 text-rose-300 border border-rose-800'
    },
    { 
      id: 'work_orders' as NavigationTab, 
      label: 'Work Orders', 
      icon: ClipboardList 
    },
    { 
      id: 'reports' as NavigationTab, 
      label: 'Audit & Reports', 
      icon: FileCheck2 
    },
    { 
      id: 'settings' as NavigationTab, 
      label: 'Settings & Rig', 
      icon: Settings 
    },
  ];

  return (
    <aside 
      className={`h-screen sticky top-0 bg-slate-950 border-r border-slate-800/80 flex flex-col transition-all duration-300 z-30 select-none ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 border-b border-slate-800/80 flex items-center justify-between px-3 shrink-0 bg-slate-900/50">
        <div className="flex items-center gap-2 overflow-hidden">
          <ApertureLogo showText={!isCollapsed} className="w-8 h-8" />
        </div>

        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition cursor-pointer"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation List - 6 Streamlined Tabs */}
      <div className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          // Match tab directly or through alias
          const isActive = activeTab === item.id || 
            (item.id === 'station' && (activeTab === 'dashboard' || activeTab === 'handling_monitor')) ||
            (item.id === 'events_quarantine' && (activeTab === 'quality_review' || activeTab === 'alerts')) ||
            (item.id === 'reports' && activeTab === 'audit_reports');

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group cursor-pointer ${
                isActive 
                  ? 'bg-sky-950/70 text-sky-300 border border-sky-800 font-bold shadow-sm' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
              }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon className={`w-4 h-4 shrink-0 transition-colors ${
                isActive ? 'text-sky-400' : 'text-slate-400 group-hover:text-slate-300'
              }`} />
              
              {!isCollapsed && (
                <div className="flex-1 flex items-center justify-between truncate">
                  <span className="truncate">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${item.badgeColor || 'bg-slate-800 text-slate-300'}`}>
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Hardware Hub Quick Diagnostic Link */}
      <div className="px-2 pb-2">
        <button
          onClick={() => setShowHardwareModal(true)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] font-medium transition text-emerald-400 hover:bg-emerald-950/40 border border-emerald-500/20"
          title="Hardware Hub & Test Rig"
        >
          <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
          {!isCollapsed && (
            <div className="flex-1 flex items-center justify-between">
              <span>Hardware Diagnostic</span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                217030
              </span>
            </div>
          )}
        </button>
      </div>

      {/* Role Indicator Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950 shrink-0 font-sans text-xs">
        {!isCollapsed ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Active Role:</span>
              <span className="text-sky-400 font-bold font-mono">{currentUserRole}</span>
            </div>
            <div className="text-[10px] text-slate-500">
              {currentUserRole === 'Quality Inspector' 
                ? 'Authorized for AS9100 QA sign-off' 
                : currentUserRole === 'Operator'
                ? 'Authorized for release requests'
                : 'Full station configuration access'}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-sky-400" title={`Role: ${currentUserRole}`} />
          </div>
        )}
      </div>

      <HardwareHubModal
        isOpen={showHardwareModal}
        onClose={() => setShowHardwareModal(false)}
        initialTab="status"
      />
    </aside>
  );
};
