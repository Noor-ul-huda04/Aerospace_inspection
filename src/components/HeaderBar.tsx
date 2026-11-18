import React, { useState, useEffect } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/aerospace';
import {
  Search,
  Bell,
  Settings,
  Sun,
  Moon,
  ShieldCheck,
  Check,
  ChevronDown,
  Sliders,
  Database,
  LogIn,
  LogOut,
  OctagonAlert,
  RefreshCw,
  ScanLine,
} from 'lucide-react';

interface DbStatusResponse {
  connected: boolean;
  engine: string;
  database: string;
  instance: string;
  region: string;
  tables: Record<string, number>;
}

export const HeaderBar: React.FC = () => {
  const {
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
    setIsNewScanModalOpen,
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
  const [showDbPopover, setShowDbPopover] = useState(false);

  const [dbStatus, setDbStatus] = useState<DbStatusResponse | null>(null);
  const [dbPing, setDbPing] = useState<number | null>(null);
  const [isPinging, setIsPinging] = useState(false);

  const fetchDbStatus = async () => {
    setIsPinging(true);
    const start = performance.now();
    try {
      const res = await fetch('/api/db/status');
      if (res.ok) {
        const data = await res.json();
        const dbInfo = data.db || data;
        setDbStatus({
          connected: Boolean(dbInfo.is_connected ?? dbInfo.connected ?? false),
          engine: dbInfo.database_type || dbInfo.engine || 'PostgreSQL 16',
          database: dbInfo.database_name || 'cloud_sql_development_database',
          instance: dbInfo.instance || 'ai-studio-71e8a3eb',
          region: dbInfo.region || 'asia-southeast1',
          tables: dbInfo.tables || {},
        });
        setDbPing(Math.round(performance.now() - start));
      } else {
        setDbStatus({
          connected: false,
          engine: 'PostgreSQL 16',
          database: 'cloud_sql_development_database',
          instance: 'ai-studio-71e8a3eb',
          region: 'asia-southeast1',
          tables: {},
        });
        setDbPing(null);
      }
    } catch {
      setDbStatus({
        connected: false,
        engine: 'PostgreSQL 16',
        database: 'cloud_sql_development_database',
        instance: 'ai-studio-71e8a3eb',
        region: 'asia-southeast1',
        tables: {},
      });
      setDbPing(null);
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    fetchDbStatus();
    const interval = setInterval(fetchDbStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const unacknowledged = alerts.filter((a) => !a.acknowledged);

  const roles: UserRole[] = ['Operator', 'Quality Inspector', 'Administrator'];

  const searchResults = searchQuery.trim()
    ? components.filter(
        (c) =>
          c.partNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.serialNumber.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const eStopDisabledInLive = operatingMode === 'live' && !esp32Controller.connected;

  const isOverallHealthy =
    operatingMode === 'demo'
      ? Boolean(dbStatus?.connected)
      : Boolean(dbStatus?.connected && isLiveConnected);

  return (
    <header className="h-16 bg-white dark:bg-[#0a1120] border-b border-slate-200 dark:border-slate-800/80 px-2 lg:px-4 flex items-center justify-between gap-2 sticky top-0 z-40 font-sans transition-colors">
      {/* Search Bar */}
      <div className="relative flex-1 max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search part number, serial, or material..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700/80 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-500 transition"
          />
        </div>

        {/* Search Results Dropdown */}
        {searchQuery.trim() !== '' && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden z-50 text-xs">
            <div className="p-2 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 uppercase">
              Matching Aerospace Parts ({searchResults.length})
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
                    className="p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {c.partNumber} - {c.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        SN: {c.serialNumber} | Status: {c.status}
                      </div>
                    </div>
                    <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-semibold">Inspect &rarr;</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5 lg:gap-3">
        {/* Operating Mode Switcher: Demo Mode vs Live Mode */}
        <div className="flex items-center bg-slate-900 p-0.5 rounded-xl border border-slate-700 text-xs select-none shadow-sm">
          <button
            onClick={() => setOperatingMode('demo')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer text-xs ${
              operatingMode === 'demo'
                ? 'bg-sky-600 text-white font-bold shadow-sm'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            title="Demo Mode: Uses sample data and simulated hardware telemetry"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="font-mono text-[11px]">Demo Mode</span>
          </button>
          <button
            onClick={() => setOperatingMode('live')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition cursor-pointer text-xs ${
              operatingMode === 'live'
                ? isLiveConnected
                  ? 'bg-emerald-600 text-white font-bold shadow-sm'
                  : 'bg-amber-600 text-white font-bold shadow-sm'
                : 'text-slate-300 hover:text-white font-medium'
            }`}
            title="Live Mode: Displays only genuine data received from connected hardware and APIs"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                operatingMode === 'live'
                  ? isLiveConnected
                    ? 'bg-white animate-pulse'
                    : 'bg-rose-200'
                  : 'bg-emerald-400'
              }`}
            ></span>
            <span className="font-mono text-[11px]">Live Mode</span>
          </button>
        </div>

        {/* AI Visual Scan Action */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-300 dark:border-slate-700">
          <button
            onClick={() => setIsNewScanModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer transition shadow-xs"
            title="Run AI Optical Defect Inspection"
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI Scan</span>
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
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
            eStopDisabledInLive
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed opacity-60'
              : emergencyStopped
              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse border-rose-600 shadow-md cursor-pointer'
              : 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-rose-300 dark:border-rose-800/80 text-rose-700 dark:text-rose-400 cursor-pointer'
          }`}
        >
          <OctagonAlert className="w-3.5 h-3.5" />
          <span>{emergencyStopped ? 'RESET' : 'E-STOP'}</span>
        </button>

        {/* System Status Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowDbPopover(!showDbPopover)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#11192d] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer transition"
            title="System, Database & Hardware Connection Status"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-500" />
            <span className="hidden xl:inline text-[11px]">System Status</span>
            <span
              className={`w-2 h-2 rounded-full ring-2 ${
                isOverallHealthy
                  ? 'bg-emerald-500 ring-emerald-500/20'
                  : 'bg-amber-500 ring-amber-500/20'
              }`}
            ></span>
          </button>

          {showDbPopover && (
            <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500" />
                  <span className="font-bold text-slate-900 dark:text-white">System &amp; Hardware Status</span>
                </div>
                <button
                  onClick={() => setShowDbPopover(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-3.5 space-y-3">
                <div
                  className={`flex items-center justify-between p-2.5 rounded-xl border ${
                    dbStatus?.connected
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        dbStatus?.connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                      }`}
                    ></span>
                    <div>
                      <div
                        className={`font-bold ${
                          dbStatus?.connected
                            ? 'text-emerald-900 dark:text-emerald-200'
                            : 'text-rose-900 dark:text-rose-200'
                        }`}
                      >
                        {dbStatus?.connected ? 'PostgreSQL Connected' : 'PostgreSQL Disconnected'}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                        {dbPing !== null ? `Ping: ${dbPing} ms` : 'AS9100 Rev D Storage'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={fetchDbStatus}
                    disabled={isPinging}
                    className="p-1 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded text-slate-700 dark:text-slate-300 cursor-pointer transition"
                    title="Refresh Database Status"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Operating Mode:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {operatingMode === 'live' ? 'LIVE MODE' : 'DEMO MODE'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Live BLE Gateway:</span>
                    <span
                      className={`font-mono font-bold ${
                        operatingMode === 'demo'
                          ? 'text-sky-600 dark:text-sky-400'
                          : liveConnectionDetails.gatewayConnected
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {operatingMode === 'demo'
                        ? 'Simulated'
                        : liveConnectionDetails.gatewayConnected
                        ? `Connected (${liveConnectionDetails.deviceCount} devices)`
                        : 'Disconnected'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">ESP32 Controller:</span>
                    <span
                      className={`font-mono font-bold ${
                        operatingMode === 'demo'
                          ? 'text-sky-600 dark:text-sky-400'
                          : esp32Controller.connected
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {operatingMode === 'demo'
                        ? 'Simulated'
                        : esp32Controller.connected
                        ? 'Connected'
                        : 'Not Connected'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setActiveTab('settings');
                    setShowDbPopover(false);
                  }}
                  className="w-full py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-lg text-center cursor-pointer transition text-[11px]"
                >
                  Open Mode &amp; Threshold Settings &rarr;
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Role Switcher */}
        <div className="relative">
          <button
            onClick={() => setShowRoleDropdown(!showRoleDropdown)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-semibold cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-cyan-500" />
            <span className="hidden md:inline">{currentUserRole}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {showRoleDropdown && (
            <div className="absolute right-0 mt-1 w-52 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 p-1.5 text-xs">
              <div className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase">Active Aerospace Role</div>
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

        {/* Google Authentication Status & Sign In */}
        {user ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700 text-xs">
            <div className="w-5 h-5 rounded-full bg-cyan-600 text-white flex items-center justify-center font-bold text-[10px] overflow-hidden">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" />
              ) : (
                (user.displayName || user.email || 'U')[0].toUpperCase()
              )}
            </div>
            <span className="hidden xl:inline text-slate-700 dark:text-slate-200 font-medium max-w-[120px] truncate text-[11px]">
              {user.displayName || user.email?.split('@')[0]}
            </span>
            <button
              onClick={signOut}
              className="p-1 hover:text-rose-500 text-slate-400 cursor-pointer transition"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={signInWithGoogle}
            disabled={authLoading}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer transition shadow-sm"
            title="Sign in with Google to authenticate inspections"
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
              <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {unacknowledged.length}
              </span>
            )}
          </button>

          {showAlertsPopover && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden text-xs">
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
                    {operatingMode === 'live' ? 'No live hardware alerts.' : 'No system alerts.'}
                  </div>
                ) : (
                  alerts.map((a) => (
                    <div key={a.id} className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            a.severity === 'Critical'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : a.severity === 'Warning' || a.severity === 'WARNING'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                          }`}
                        >
                          {a.severity}
                        </span>
                        <span className="text-[10px] text-slate-500">{a.timestamp}</span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 font-medium leading-relaxed">{a.message}</p>
                      {a.recommendedAction && (
                        <p className="text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold">{a.recommendedAction}</p>
                      )}
                      <div className="flex justify-end gap-2 pt-1">
                        {!a.acknowledged ? (
                          <button
                            onClick={() => acknowledgeAlert(a.id)}
                            className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded text-[10px] font-bold cursor-pointer"
                          >
                            Acknowledge
                          </button>
                        ) : (
                          <span className="text-[10px] text-emerald-500 font-bold">✓ Acknowledged</span>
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
            </div>
          )}
        </div>

        {/* Settings Button */}
        <button
          onClick={() => setActiveTab('settings')}
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
          title="Mode & Threshold Settings"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* Dark / Light Toggle */}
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
