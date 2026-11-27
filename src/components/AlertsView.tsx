import React, { useState, useMemo } from 'react';
import { useAerospace } from '../context/AerospaceContext';
import { SystemAlert } from '../types/aerospace';
import {
  Search,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Check,
  Info,
} from 'lucide-react';

export const AlertsView: React.FC = () => {
  const {
    alerts,
    acknowledgeAlert,
    resolveAlert,
    operatingMode,
    isLiveConnected,
    liveConnectionDetails,
    esp32Controller,
    cameraStatus,
    isStale,
    packetAgeSec,
    quarantineLatched,
    quarantineEventId,
    quarantineReason,
    emergencyStopped,
    stationId,
  } = useAerospace();

  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'INFO'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ACKNOWLEDGED'>('ALL');

  // Derive real runtime hardware/safety alerts strictly from current verified station state
  const derivedRuntimeAlerts: Array<SystemAlert & { isDerived?: boolean; statusLabel: string }> = useMemo(() => {
    const out: Array<SystemAlert & { isDerived?: boolean; statusLabel: string }> = [];
    const lastTs = operatingMode === 'live' ? liveConnectionDetails.lastReceivedAt || '' : '';

    if (emergencyStopped) {
      out.push({
        id: 'RUNTIME-ESTOP',
        severity: 'CRITICAL',
        category: 'Security / Movement',
        title: 'Latching E-Stop Engaged',
        type: 'E_STOP',
        message: 'Station actuators are hardware-locked by the latching E-Stop circuit.',
        timestamp: lastTs,
        componentId: stationId,
        acknowledged: false,
        statusLabel: 'Active',
        isDerived: true,
      });
    }

    if (quarantineLatched) {
      out.push({
        id: 'RUNTIME-QUARANTINE',
        severity: 'CRITICAL',
        category: 'Workflow Anomaly',
        title: 'Quarantine Interlock Latched',
        type: 'QUARANTINE_LATCH',
        message: quarantineReason || 'Release gate locked pending Quality Inspector clearance.',
        timestamp: lastTs,
        componentId: quarantineEventId || stationId,
        acknowledged: false,
        statusLabel: 'Active',
        isDerived: true,
      });
    }

    if (operatingMode === 'live' && !liveConnectionDetails.gatewayConfigured) {
      out.push({
        id: 'RUNTIME-BLE-UNCONFIGURED',
        severity: 'WARNING',
        category: 'BLE Telemetry / Hardware',
        title: 'GAO 217030 BLE Gateway NOT CONFIGURED',
        type: 'NOT CONFIGURED',
        message: 'Configure the GAO 217030 gateway URL or webhook endpoint in Settings.',
        timestamp: '',
        componentId: 'GAO-217030',
        acknowledged: false,
        statusLabel: 'NOT CONFIGURED',
        isDerived: true,
      });
    } else if (operatingMode === 'live' && liveConnectionDetails.gatewayStatus === 'OFFLINE') {
      out.push({
        id: 'RUNTIME-BLE-OFFLINE',
        severity: 'CRITICAL',
        category: 'BLE Telemetry / Hardware',
        title: 'GAO 217030 BLE Gateway OFFLINE',
        type: 'OFFLINE',
        message: liveConnectionDetails.error || 'Configured GAO 217030 gateway is unreachable.',
        timestamp: lastTs,
        componentId: 'GAO-217030',
        acknowledged: false,
        statusLabel: 'OFFLINE',
        isDerived: true,
      });
    } else if (operatingMode === 'live' && liveConnectionDetails.gatewayStatus === 'WAITING FOR DATA') {
      out.push({
        id: 'RUNTIME-BLE-WAITING',
        severity: 'WARNING',
        category: 'BLE Telemetry / Hardware',
        title: 'GAO 217030 BLE Gateway WAITING FOR DATA',
        type: 'WAITING FOR DATA',
        message: 'Gateway connected, waiting for incoming KKM S5 beacon packets.',
        timestamp: lastTs,
        componentId: 'GAO-217030',
        acknowledged: false,
        statusLabel: 'WAITING FOR DATA',
        isDerived: true,
      });
    }

    if (operatingMode === 'live' && !liveConnectionDetails.controllerConfigured) {
      out.push({
        id: 'RUNTIME-ESP32-UNCONFIGURED',
        severity: 'WARNING',
        category: 'BLE Telemetry / Hardware',
        title: 'ESP32-WROOM-32 Controller NOT CONFIGURED',
        type: 'NOT CONFIGURED',
        message: 'Configure the ESP32 controller URL in Settings.',
        timestamp: '',
        componentId: esp32Controller.controllerId || 'ESP32-WROOM-32',
        acknowledged: false,
        statusLabel: 'NOT CONFIGURED',
        isDerived: true,
      });
    } else if (operatingMode === 'live' && !esp32Controller.connected) {
      out.push({
        id: 'RUNTIME-ESP32-OFFLINE',
        severity: 'WARNING',
        category: 'BLE Telemetry / Hardware',
        title: 'ESP32-WROOM-32 Controller OFFLINE',
        type: 'OFFLINE',
        message: 'Configured ESP32 servo/limit-switch controller is unreachable.',
        timestamp: lastTs,
        componentId: esp32Controller.controllerId || 'ESP32-WROOM-32',
        acknowledged: false,
        statusLabel: 'OFFLINE',
        isDerived: true,
      });
    }

    if ((operatingMode === 'demo' || isLiveConnected) && isStale && packetAgeSec > 0) {
      out.push({
        id: 'RUNTIME-STALE-TELEMETRY',
        severity: 'WARNING',
        category: 'BLE Telemetry / Hardware',
        title: 'Stale BLE Telemetry Exceeded Watchdog Limit',
        type: 'STALE_TELEMETRY',
        message: `Latest beacon packet age is ${packetAgeSec.toFixed(1)}s (>5.0s threshold).`,
        timestamp: lastTs,
        componentId: 'KKM-S5',
        acknowledged: false,
        statusLabel: 'Active',
        isDerived: true,
      });
    }

    if (operatingMode === 'live' && cameraStatus && (cameraStatus.configured === false || cameraStatus.source === 'NOT_CONFIGURED')) {
      out.push({
        id: 'RUNTIME-CAM-UNCONFIGURED',
<<<<<<< HEAD
        severity: 'INFORMATION',
=======
        severity: 'Info',
>>>>>>> 26e3122468d5f768239b216c5e327a589063da57
        category: 'AI Defect Detection',
        title: 'Inspection Camera NOT CONFIGURED',
        type: 'NOT CONFIGURED',
        message: 'Configure a USB or IP inspection camera in Settings.',
        timestamp: '',
        componentId: 'CAMERA',
        acknowledged: false,
        statusLabel: 'NOT CONFIGURED',
        isDerived: true,
      });
    } else if (cameraStatus && cameraStatus.camera_online === false) {
      out.push({
        id: 'RUNTIME-CAM-OFFLINE',
        severity: 'WARNING',
        category: 'AI Defect Detection',
        title: 'Visual Inspection Camera OFFLINE',
        type: 'OFFLINE',
        message: 'Configured inspection camera reported OFFLINE status.',
        timestamp: lastTs,
        componentId: 'CAMERA',
        acknowledged: false,
        statusLabel: 'OFFLINE',
        isDerived: true,
      });
    }

    return out;
  }, [
    emergencyStopped,
    quarantineLatched,
    quarantineReason,
    quarantineEventId,
    stationId,
    operatingMode,
    liveConnectionDetails.gatewayConfigured,
    liveConnectionDetails.gatewayStatus,
    liveConnectionDetails.controllerConfigured,
    liveConnectionDetails.lastReceivedAt,
    liveConnectionDetails.error,
    esp32Controller.connected,
    esp32Controller.controllerId,
    isLiveConnected,
    isStale,
    packetAgeSec,
    cameraStatus,
  ]);

  const combinedAlerts = useMemo(() => {
    const stored = alerts.map((a) => ({
      ...a,
      isDerived: false,
      statusLabel: a.acknowledged ? 'Acknowledged' : 'Active',
    }));
    return [...derivedRuntimeAlerts, ...stored];
  }, [derivedRuntimeAlerts, alerts]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedAlerts.filter((a) => {
      const sev = String(a.severity || '').toUpperCase();
      if (severityFilter === 'CRITICAL' && sev !== 'CRITICAL') return false;
      if (severityFilter === 'WARNING' && sev !== 'WARNING') return false;
      if (severityFilter === 'INFO' && sev !== 'INFO' && sev !== 'INFORMATION') return false;

      if (statusFilter === 'ACTIVE' && a.acknowledged) return false;
      if (statusFilter === 'ACKNOWLEDGED' && !a.acknowledged) return false;

      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        (a.title || '').toLowerCase().includes(q) ||
        (a.message || '').toLowerCase().includes(q) ||
        (a.componentId || '').toLowerCase().includes(q) ||
        (a.type || a.category || '').toLowerCase().includes(q)
      );
    });
  }, [combinedAlerts, searchQuery, severityFilter, statusFilter]);

  return (
    <div className="space-y-6 pb-10">
      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search alerts..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono shrink-0">
            <span className="px-2.5 py-1 rounded bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 font-bold">
              Active: {combinedAlerts.filter((a) => !a.acknowledged).length}
            </span>
            <span className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
              Total: {combinedAlerts.length}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {(['ALL', 'CRITICAL', 'WARNING', 'INFO'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                severityFilter === sev
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {sev}
            </button>
          ))}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">Status: All</option>
            <option value="ACTIVE">Active Only</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
          </select>
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-3">Alert ID</th>
                <th className="py-3 px-3">Severity</th>
                <th className="py-3 px-3">Alert Type</th>
                <th className="py-3 px-3">Component / Device</th>
                <th className="py-3 px-3">Timestamp</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {operatingMode === 'live' ? 'No live data available.' : 'No alerts.'}
                  </td>
                </tr>
              ) : (
                filtered.map((alt) => {
                  const sevUpper = String(alt.severity || 'INFO').toUpperCase();
                  const isCrit = sevUpper === 'CRITICAL';
                  const isWarn = sevUpper === 'WARNING';
                  return (
                    <tr key={alt.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3 px-3 font-mono font-bold text-cyan-700 dark:text-cyan-400 whitespace-nowrap">
                        {alt.id}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            isCrit
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : isWarn
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          }`}
                        >
                          {isCrit ? (
                            <ShieldAlert className="w-3 h-3" />
                          ) : isWarn ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <Info className="w-3 h-3" />
                          )}
                          {sevUpper}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {alt.type || alt.category || 'System Alert'}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {alt.componentId || stationId}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {alt.timestamp ? new Date(alt.timestamp).toLocaleTimeString() : '--'}
                      </td>
                      <td className="py-3 px-3 max-w-md">
                        {alt.title && <div className="font-bold text-slate-900 dark:text-white">{alt.title}</div>}
                        <div className="text-slate-600 dark:text-slate-400 text-[11px] leading-snug">{alt.message}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            alt.acknowledged
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {alt.statusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {alt.isDerived ? (
                          <span className="text-[10px] font-mono text-slate-400">Live Interlock</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {!alt.acknowledged && (
                              <button
                                type="button"
                                onClick={() => acknowledgeAlert(alt.id)}
                                className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3 text-cyan-600" />
                                Ack
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => resolveAlert(alt.id, 'Resolved via System Alerts console')}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Resolve
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
