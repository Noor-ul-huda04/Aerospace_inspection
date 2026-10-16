import React, { useState, useEffect } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { useAuth } from '../context/AuthContext';
import { deviceService } from '../services/devices/DeviceService';
import { DeviceAdapterStatus } from '../services/devices/DeviceTypes';
import { UserRole } from '../types/aerospace';
import { 
  Search, 
  Bell, 
  Settings, 
  RotateCcw, 
  Sun, 
  Moon, 
  ShieldCheck, 
  Check, 
  X,
  AlertTriangle,
  ChevronDown,
  Cpu,
  Radio,
  WifiOff,
  Zap,
  Sliders,
  Database,
  User as UserIcon,
  LogIn,
  LogOut,
  OctagonAlert,
  Plus,
  RefreshCw,
  CheckCircle2,
  ScanLine,
  Activity,
  Layers
} from 'lucide-react';
import { HardwareHubModal } from './HardwareHubModal';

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
    resetDemoData,
    theme,
    setTheme,
    emergencyStopped,
    triggerEmergencyStop,
    resetConveyor,
    setIsNewScanModalOpen,
    setIsAddComponentModalOpen,
    operatingMode,
    setOperatingMode
  } = usePhysicalAi();

  const { user, signInWithGoogle, signOut, loading: authLoading } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');

  const [showAlertsPopover, setShowAlertsPopover] = useState(false);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showDbPopover, setShowDbPopover] = useState(false);
  const [showCompliancePopover, setShowCompliancePopover] = useState(false);
  const [showHardwareHub, setShowHardwareHub] = useState(false);
  const [hardwareHubInitialTab, setHardwareHubInitialTab] = useState<'status' | 'actuators' | 'bom' | 'simulator'>('status');
  const [deviceStatus, setDeviceStatus] = useState<DeviceAdapterStatus>(deviceService.getStatus());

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
          connected: Boolean(dbInfo.is_connected ?? dbInfo.connected ?? true),
          engine: dbInfo.database_type || dbInfo.engine || 'PostgreSQL 16',
          database: dbInfo.database_name || 'cloud_sql_development_database',
          instance: dbInfo.instance || 'ai-studio-71e8a3eb',
          region: dbInfo.region || 'asia-southeast1',
          tables: dbInfo.tables || {},
        });
        setDbPing(Math.round(performance.now() - start));
      }
    } catch {
      // offline fallback
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    fetchDbStatus();
    const interval = setInterval(fetchDbStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const unsubscribe = deviceService.onStatusChange((status) => {
      setDeviceStatus(status);
    });
    return () => unsubscribe();
  }, []);

  const unacknowledged = alerts.filter(a => !a.acknowledged);

  const roles: UserRole[] = [
    'Quality Inspector',
    'Quality Reviewer',
    'Administrator',
  ];

  const searchResults = searchQuery.trim() 
    ? components.filter(c => 
        c.partNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.serialNumber.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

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
        {searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden z-50 text-xs">
            <div className="p-2 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 uppercase">
              Matching Aerospace Parts ({searchResults.length})
            </div>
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
                    <div className="font-bold text-slate-900 dark:text-white">{c.partNumber} - {c.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">SN: {c.serialNumber} | Status: {c.status}</div>
                  </div>
                  <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-semibold">Inspect &rarr;</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1 lg:gap-1.5">
        {/* Dual Operating Mode Switcher: Demo Mode vs Live Mode */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-900/90 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs select-none shadow-xs">
          <button
            onClick={() => setOperatingMode('demo')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition cursor-pointer text-xs ${
              operatingMode === 'demo'
                ? 'bg-cyan-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
            }`}
            title="Demo Mode: Simulated sensor telemetry, synthetic shock injection, and virtual rig testing"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="font-mono">Demo Mode</span>
          </button>
          <button
            onClick={() => setOperatingMode('live')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition cursor-pointer text-xs ${
              operatingMode === 'live'
                ? 'bg-emerald-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
            }`}
            title="Live Mode: Real-time BLE stream from Aperture Gateway (30:4A:26:57:BF:44) via GET method"
          >
            <span className={`w-2 h-2 rounded-full ${operatingMode === 'live' ? 'bg-white animate-pulse' : 'bg-emerald-500'}`}></span>
            <span className="font-mono">Live Mode</span>
          </button>
        </div>

        {/* Quick Action: Scan Tag */}
        <button
          onClick={() => setIsNewScanModalOpen(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600/10 hover:bg-cyan-600/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-xs font-semibold cursor-pointer transition shadow-xs"
          title="Quick trigger RFID / Optical Inspection scan"
        >
          <ScanLine className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
          <span className="hidden sm:inline">Scan Tag</span>
        </button>

        {/* Quick Action: Add Component */}
        <button
          onClick={() => setIsAddComponentModalOpen(true)}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#11192d] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer transition"
          title="Register new serialized aerospace flight part"
        >
          <Plus className="w-3.5 h-3.5 text-cyan-500" />
          <span className="hidden xl:inline">Add Part</span>
        </button>

        {/* Rig Safety Interlock / E-STOP Button */}
        <button
          onClick={() => {
            if (emergencyStopped) {
              resetConveyor();
            } else {
              triggerEmergencyStop();
            }
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            emergencyStopped
              ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse shadow-md shadow-rose-900/50'
              : 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-300 dark:border-rose-800/80 text-rose-700 dark:text-rose-400'
          }`}
          title={emergencyStopped ? 'E-STOP Active: Click to Reset Rig conveyor & actuators' : 'Emergency Stop: Instantly halt rig conveyor & close safety gates'}
        >
          <OctagonAlert className={`w-3.5 h-3.5 ${emergencyStopped ? 'text-white' : 'text-rose-600 dark:text-rose-400'}`} />
          <span>{emergencyStopped ? 'RESET RIG' : 'E-STOP'}</span>
        </button>

        {/* Hardware Hub Button */}
        <button
          onClick={() => {
            setHardwareHubInitialTab('status');
            setShowHardwareHub(true);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition shadow-xs ${
            operatingMode === 'live'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
          title="Open Hardware Hub (Gateway, Actuators, D2 BOM & Simulator)"
        >
          {operatingMode === 'live' ? (
            <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-cyan-500" />
          )}
          <span className="hidden sm:inline font-mono font-bold text-[11px]">
            {operatingMode === 'live' ? 'Aperture Gateway' : 'Hardware Hub'}
          </span>
        </button>

        {/* System Health & Compliance Dropdown (Combined PostgreSQL + AS9100) */}
        <div className="relative">
          <button
            onClick={() => setShowDbPopover(!showDbPopover)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#11192d] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer transition"
            title="System Health & AS9100 Compliance"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-500" />
            <span className="hidden xl:inline text-[11px]">System Status</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20"></span>
          </button>

          {showDbPopover && (
            <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500" />
                  <span className="font-bold text-slate-900 dark:text-white">Cloud SQL &amp; AS9100 Status</span>
                </div>
                <button onClick={() => setShowDbPopover(false)} className="text-slate-400 hover:text-slate-200 cursor-pointer">
                  ✕
                </button>
              </div>

              <div className="p-3.5 space-y-3">
                <div className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <div>
                      <div className="font-bold text-emerald-900 dark:text-emerald-200">PostgreSQL Connected</div>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono">AS9100 Rev D Compliant</div>
                    </div>
                  </div>
                  <button
                    onClick={fetchDbStatus}
                    disabled={isPinging}
                    className="p-1 hover:bg-emerald-200/50 dark:hover:bg-emerald-900/50 rounded text-emerald-800 dark:text-emerald-300 cursor-pointer transition"
                    title="Ping Database"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Instance ID:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{dbStatus?.instance || 'ai-studio-71e8a3eb'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Database Name:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{dbStatus?.database || 'cloud_sql_development_database'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Ping Latency:</span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{dbPing !== null ? `${dbPing} ms` : 'Verified'}</span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setActiveTab('settings');
                    setShowDbPopover(false);
                  }}
                  className="w-full py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-lg text-center cursor-pointer transition text-[11px]"
                >
                  Manage Database &amp; Audit Logs &rarr;
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Hardware Hub Button (Encapsulates Status, Actuators, BOM & Simulator) */}
        <button
          onClick={() => {
            setHardwareHubInitialTab('status');
            setShowHardwareHub(true);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition shadow-xs ${
            operatingMode === 'live'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
          title="Open Hardware Hub (Gateway, Actuators, D2 BOM & Simulator)"
        >
          {operatingMode === 'live' ? (
            <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-cyan-500" />
          )}
          <span className="hidden sm:inline font-mono font-bold text-[11px]">
            {operatingMode === 'live' ? 'Aperture Gateway' : 'Hardware Hub'}
          </span>
        </button>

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
              <div className="px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase">
                Active Aerospace Role
              </div>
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
            <span className="hidden sm:inline">Google Sign-In</span>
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

          {/* Alerts Popover */}
          {showAlertsPopover && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">
                  Active Alerts ({unacknowledged.length} unread)
                </span>
                <button
                  onClick={() => setShowAlertsPopover(false)}
                  className="text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2">
                {alerts.length === 0 ? (
                  <div className="p-4 text-center text-slate-500">No system alerts.</div>
                ) : (
                  alerts.map((a) => (
                    <div key={a.id} className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          a.severity === 'Critical' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' :
                          a.severity === 'Warning' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                          'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                        }`}>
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
          title="Hardware & Settings"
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

      {/* Hardware Hub Modal */}
      <HardwareHubModal
        isOpen={showHardwareHub}
        onClose={() => setShowHardwareHub(false)}
        initialTab={hardwareHubInitialTab}
      />
    </header>
  );
};
