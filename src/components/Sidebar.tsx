import React, { useState } from 'react';
import { usePhysicalAi, NavigationTab } from '../context/AerospaceContext';
import { ApertureLogo } from './ApertureLogo';
import { 
  LayoutDashboard,
  Boxes,
  ScanSearch,
  Activity,
  Ban,
  ClipboardList,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Compass,
  Settings,
  Radio,
  Bell
} from 'lucide-react';
import { HardwareHubModal } from './HardwareHubModal';

export const Sidebar: React.FC = () => {
  const { 
    activeTab, 
    setActiveTab, 
    quarantineRecords,
    currentUserRole,
    components,
    alerts
  } = usePhysicalAi();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showHardwareModal, setShowHardwareModal] = useState(false);

  const pendingQuarantines = quarantineRecords.filter(q => q.status === 'Quarantined').length;
  const inInspectionCount = components.filter(c => c.status === 'In Inspection').length;
  const unreadAlertsCount = alerts.filter(a => !a.acknowledged).length;

  const navItems = [
    { id: 'dashboard' as NavigationTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'components' as NavigationTab, label: 'Components', icon: Boxes },
    { 
      id: 'ai_inspection' as NavigationTab, 
      label: 'Inspect (AI)', 
      icon: ScanSearch,
      badge: inInspectionCount > 0 ? inInspectionCount : undefined,
      badgeColor: 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800'
    },
    { id: 'handling_monitor' as NavigationTab, label: 'Handling Monitor', icon: Activity },
    { 
      id: 'quality_review' as NavigationTab, 
      label: 'Quality Review', 
      icon: Ban,
      badge: pendingQuarantines > 0 ? pendingQuarantines : undefined,
      badgeColor: 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
    },
    { id: 'spatial_tracking' as NavigationTab, label: 'Spatial Tracking', icon: Compass },
    { id: 'work_orders' as NavigationTab, label: 'Work Orders', icon: ClipboardList },
    { id: 'audit_reports' as NavigationTab, label: 'Audit & Reports', icon: FileCheck2 },
    { 
      id: 'alerts' as NavigationTab, 
      label: 'System Alerts', 
      icon: Bell,
      badge: unreadAlertsCount > 0 ? unreadAlertsCount : undefined,
      badgeColor: 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
    },
    { id: 'settings' as NavigationTab, label: 'Settings & Hardware', icon: Settings },
  ];

  return (
    <aside 
      className={`h-screen sticky top-0 bg-white dark:bg-[#0a1120] border-r border-slate-200 dark:border-slate-800/80 flex flex-col transition-all duration-300 z-30 select-none ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between px-3 shrink-0 bg-white dark:bg-[#0d1629]">
        <div className="flex items-center gap-2 overflow-hidden">
          <ApertureLogo showText={!isCollapsed} className="w-8 h-8" />
        </div>

        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation List - 7 Focused Items Max */}
      <div className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group cursor-pointer ${
                isActive 
                  ? 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800/80 font-bold shadow-sm' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50'
              }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon className={`w-4 h-4 shrink-0 transition-colors ${
                isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300'
              }`} />
              
              {!isCollapsed && (
                <div className="flex-1 flex items-center justify-between truncate">
                  <span className="truncate">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${item.badgeColor || 'bg-slate-200 dark:bg-slate-800'}`}>
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Hardware Rig Quick Launcher */}
      <div className="px-2 pb-1">
        <button
          onClick={() => setShowHardwareModal(true)}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] font-medium transition text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-500/20"
          title="Hardware Hub & Test Rig"
        >
          <Radio className="w-4 h-4 text-emerald-500 shrink-0" />
          {!isCollapsed && (
            <div className="flex-1 flex items-center justify-between">
              <span>Hardware Hub</span>
              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                217030
              </span>
            </div>
          )}
        </button>
      </div>

      {/* Spatial 2D Map Quick Link */}
      <div className="px-2 pb-2">
        <button
          onClick={() => setActiveTab('spatial_tracking')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] font-medium transition ${
            activeTab === 'spatial_tracking'
              ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-bold'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900'
          }`}
          title="Cleanroom Spatial Map"
        >
          <Compass className="w-4 h-4 text-purple-500 shrink-0" />
          {!isCollapsed && <span>Floor Map (Spatial)</span>}
        </button>
      </div>

      {/* Role Indicator Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080d1a] shrink-0 font-sans text-xs">
        {!isCollapsed ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Active Role:</span>
              <span className="text-cyan-700 dark:text-cyan-400 font-bold font-mono">{currentUserRole}</span>
            </div>
            <div className="text-[10px] text-slate-400">
              {currentUserRole === 'Inspector' ? 'Visual check & data entry' : 'Authorized for QA disposition'}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-cyan-500" title={`Role: ${currentUserRole}`} />
          </div>
        )}
      </div>

      {/* Hardware Hub Modal in Sidebar */}
      <HardwareHubModal
        isOpen={showHardwareModal}
        onClose={() => setShowHardwareModal(false)}
        initialTab="status"
      />
    </aside>
  );
};
