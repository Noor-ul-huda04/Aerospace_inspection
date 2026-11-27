import React, { useState, useEffect } from 'react';
import { usePhysicalAi, NavigationTab } from '../context/AerospaceContext';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/aerospace';
import {
  Search,
  Bell,
  Sun,
  Moon,
  ShieldCheck,
  Check,
  ChevronDown,
  Sliders,
  LogIn,
  LogOut,
  OctagonAlert,
  Clock,
} from 'lucide-react';

const PAGE_TITLES: Record<NavigationTab, string> = {
  station: 'Station Dashboard',
  components: 'Components & BLE Tracking',
  ai_inspection: 'AI Inspection',
  events: 'Handling Events & History',
  alerts: 'System Alerts',
  settings: 'Settings',
  test: 'Fault-Injection Suite',
};

export const HeaderBar: React.FC = () => {
  const {
    activeTab,
    currentUserRole,
    setCurrentUserRole,
    alerts,
    acknowledgeAlert,
    dismissAlert,
    components,
    setActiveTab,
    setSelectedComponentForInspection,
    theme,
    setTheme,
    emergencyStopped,
    triggerEmergencyStop,
    resetStationSafety,
    operatingMode,
    setOperatingMode,
    isLiveConnected,
    liveConnectionDetails,
    esp32Controller,
  } = usePhysicalAi();

  const { user, signInWithGoogle, signOut, loading: authLoading } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [showAlertsPopover, setShowAlertsPopover] = useState(false);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleString());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowStr(new Date().toLocaleString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const unacknowledged = alerts.filter((a) => !a.acknowledged);
  const roles: UserRole[] = ['Operator', 'Quality Inspector', 'Administrator'];

  const searchResults = searchQuery.trim()
    ? components.filter(
        (c) =>
          c.partNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.serialNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.id.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const eStopDisabledInLive = operatingMode === 'live' && !esp32Controller.connected;
  const pageTitle = PAGE_TITLES[activeTab] || PAGE_TITLES.station;

  return (
    <header className="bg-white dark:bg-[#0a1120] border-b border-slate-200 dark:border-slate-800/80 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-40 font-sans transition-colors">
      {/* Left: Page Title */}
      <div className="min-w-0 max-w-md xl:max-w-lg">
        <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
          {pageTitle}
        </h1>
      </div>

      {/* Right Controls */}
      <div className="flex flex-wrap items-center gap-2 lg:gap-2.5 ml-auto">
        {/* Live Clock */}
        <div className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700/80 text-[11px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
          <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
          <span>{nowStr}</span>
        </div>

        {/* Search Input */}
        <div className="relative w-44 sm:w-56">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              aria-label="Search components"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500 transition"
            />
          </div>

          {searchQuery.trim() !== '' && (
            <div className="absolute top-full left-0 right-0 mt-1 w-72 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden z-50 text-xs">
              <div className="p-2 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 uppercase">
                Matching Components ({searchResults.length})
              </div>
              {searchResults.length === 0 ? (
                <div className="p-3 text-slate-500 text-center">
                  No matching components in {operatingMode === 'live' ? 'Live Mode' : 'Demo Mode'}.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedComponentForInspection(c);
                        setActiveTab('ai_inspection');
                        setSearchQuery('');
                      }}
                      className="p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {c.partNumber} - {c.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">
                          {c.id} &bull; SN: {c.serialNumber}
                        </div>
                      </div>
                      <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-semibold shrink-0">
                        Inspect &rarr;
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Operating Mode Switcher */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs select-none">
          <button
            onClick={() => setOperatingMode('demo')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition cursor-pointer text-[11px] ${
              operatingMode === 'demo'
                ? 'bg-sky-600 text-white font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
            }`}
          >
            <Sliders className="w-3 h-3" />
            <span className="font-mono">Demo</span>
          </button>
          <button
            onClick={() => setOperatingMode('live')}
            title={operatingMode === 'live' ? `Live Mode: ${liveConnectionDetails.gatewayStatus}` : 'Switch to Live Mode'}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition cursor-pointer text-[11px] ${
              operatingMode === 'live'
                ? liveConnectionDetails.gatewayStatus === 'ONLINE'
                  ? 'bg-emerald-600 text-white font-bold shadow-xs'
                  : liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA'
                  ? 'bg-amber-600 text-white font-bold shadow-xs'
                  : 'bg-rose-600 text-white font-bold shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                operatingMode === 'live'
                  ? isLiveConnected
                    ? 'bg-white animate-pulse'
                    : 'bg-rose-200'
                  : 'bg-emerald-500'
              }`}
            />
            <span className="font-mono">Live</span>
          </button>
        </div>

        {/* Safety E-Stop */}
        <button
          onClick={() => (emergencyStopped ? resetStationSafety() : triggerEmergencyStop())}
          disabled={eStopDisabledInLive}
          title={
            eStopDisabledInLive
              ? 'No physical ESP32 controller connected in Live Mode'
              : emergencyStopped
              ? 'Reset E-Stop Interlock'
              : 'Engage Emergency Stop'
          }
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition border ${
            eStopDisabledInLive
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed opacity-60'
              : emergencyStopped
              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse border-rose-600 shadow-sm cursor-pointer'
              : 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-rose-300 dark:border-rose-800/80 text-rose-700 dark:text-rose-400 cursor-pointer'
          }`}
        >
          <OctagonAlert className="w-3.5 h-3.5" />
          <span>{emergencyStopped ? 'RESET' : 'E-STOP'}</span>
        </button>

        {/* Role Switcher */}
        <div className="relative">
          <button
            onClick={() => setShowRoleDropdown(!showRoleDropdown)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-semibold cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span className="hidden md:inline">{currentUserRole}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {showRoleDropdown && (
            <div className="absolute right-0 mt-1 w-52 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 p-1.5 text-xs">
              <div className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase">Role</div>
              {roles.map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    setCurrentUserRole(r);
                    setShowRoleDropdown(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg font-medium cursor-pointer transition flex items-center justify-between ${
                    currentUserRole === r
                      ? 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 font-bold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{r}</span>
                  {currentUserRole === r && <Check className="w-3.5 h-3.5 text-cyan-500" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Auth Status */}
        {user ? (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700 text-xs">
            <div className="w-5 h-5 rounded-full bg-cyan-600 text-white flex items-center justify-center font-bold text-[10px] overflow-hidden">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" />
              ) : (
                (user.displayName || user.email || 'U')[0].toUpperCase()
              )}
            </div>
            <button
              onClick={signOut}
              className="p-0.5 hover:text-rose-500 text-slate-400 cursor-pointer transition"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={signInWithGoogle}
            disabled={authLoading}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer transition shadow-xs"
            title="Sign in with Google"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign In</span>
          </button>
        )}

        {/* Alerts Bell */}
        <div className="relative">
          <button
            onClick={() => setShowAlertsPopover(!showAlertsPopover)}
            className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
            title="System Alerts"
          >
            <Bell className="w-4 h-4" />
            {unacknowledged.length > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center tabular-nums">
                {unacknowledged.length}
              </span>
            )}
          </button>

          {showAlertsPopover && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">
                  Active Alerts ({unacknowledged.length} unread)
                </span>
                <button
                  onClick={() => setShowAlertsPopover(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2">
                {alerts.length === 0 ? (
                  <div className="p-4 text-center text-slate-500">
                    {operatingMode === 'live' ? 'No live data available.' : 'No active alerts.'}
                  </div>
                ) : (
                  alerts.map((a) => (
                    <div key={a.id} className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            a.severity === 'Critical' || a.severity === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : a.severity === 'Warning' || a.severity === 'WARNING'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                          }`}
                        >
                          {a.severity}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">{a.timestamp || '--'}</span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 font-medium leading-relaxed">{a.message}</p>
                      <div className="flex justify-end gap-2 pt-1">
                        {!a.acknowledged ? (
                          <button
                            onClick={() => acknowledgeAlert(a.id)}
                            className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded text-[10px] font-bold cursor-pointer"
                          >
                            Acknowledge
                          </button>
                        ) : (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">✓ Acknowledged</span>
                        )}
                        <button
                          onClick={() => dismissAlert(a.id)}
                          className="px-2 py-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-[10px] cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                <button
                  onClick={() => {
                    setActiveTab('alerts');
                    setShowAlertsPopover(false);
                  }}
                  className="w-full py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-[11px] cursor-pointer transition"
                >
                  Open Alerts &rarr;
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Light / Dark Toggle */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
          title="Toggle Light / Dark Theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>
      </div>
    </header>
  );
};
