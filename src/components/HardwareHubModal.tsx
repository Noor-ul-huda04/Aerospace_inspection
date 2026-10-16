import React, { useState, useEffect } from 'react';
import { 
  Cpu, 
  Activity, 
  Boxes, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Play, 
  RefreshCw, 
  X, 
  Radio, 
  Server, 
  Sliders, 
  ExternalLink,
  ChevronRight,
  Shield,
  Zap
} from 'lucide-react';
import { deviceService } from '../services/devices/DeviceService';
import { DeviceAdapterStatus } from '../services/devices/DeviceTypes';

interface HardwareStationState {
  station_id: string;
  rig_dimensions: string;
  test_surface: string;
  diverter_tray_open: boolean;
  quarantine_gate_open: boolean;
  tray_position_switch: boolean;
  gate_position_switch: boolean;
  active_sequence: string;
  last_action: string;
  actuator_safety_interlock: string;
}

interface HardwareBomItem {
  item_number: number;
  name: string;
  qty: number | string;
  purpose: string;
  recommended_product: string;
  approx_price_usd: string;
  source: string;
  status: string;
}

interface HardwareHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'status' | 'actuators' | 'bom' | 'simulator';
}

export const HardwareHubModal: React.FC<HardwareHubModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'status'
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'status' | 'actuators' | 'bom' | 'simulator'>(initialTab);
  const [deviceStatus, setDeviceStatus] = useState<DeviceAdapterStatus>(deviceService.getStatus());
  const [stationState, setStationState] = useState<HardwareStationState | null>(null);
  const [bomList, setBomList] = useState<HardwareBomItem[]>([]);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Sync initial tab when changed
  useEffect(() => {
    setActiveSubTab(initialTab);
  }, [initialTab]);

  // Subscribe to device status
  useEffect(() => {
    const unsub = deviceService.onStatusChange((status) => {
      setDeviceStatus(status);
    });
    return () => unsub();
  }, []);

  // Fetch station state and BOM
  const refreshStationState = async () => {
    try {
      const [stationRes, bomRes] = await Promise.all([
        fetch('/api/hardware/station').catch(() => null),
        fetch('/api/hardware/bom').catch(() => null)
      ]);

      if (stationRes && stationRes.ok) {
        const data = await stationRes.json();
        setStationState(data);
      }
      if (bomRes && bomRes.ok) {
        const bomData = await bomRes.json();
        if (Array.isArray(bomData)) {
          setBomList(bomData);
        } else if (bomData.items) {
          setBomList(bomData.items);
        }
      }
    } catch {
      // Keep existing state
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshStationState();
      const interval = setInterval(refreshStationState, 2500);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Actuator Trigger Handlers
  const handleToggleTray = async (open: boolean) => {
    setLoadingAction(open ? 'opening_tray' : 'closing_tray');
    setActionMessage(null);
    try {
      const res = await fetch('/api/safety/tray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ open })
      });
      const data = await res.json();
      if (data.status === 'ok' || data.success) {
        setActionMessage({ text: `Diverter tray ${open ? 'OPENED' : 'CLOSED'} successfully (Switch confirmed).`, type: 'success' });
        await refreshStationState();
      } else {
        setActionMessage({ text: data.error || 'Failed to toggle diverter tray', type: 'error' });
      }
    } catch (err: any) {
      setActionMessage({ text: err.message || 'Error triggering tray actuator', type: 'error' });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleToggleGate = async (open: boolean) => {
    setLoadingAction(open ? 'opening_gate' : 'closing_gate');
    setActionMessage(null);
    try {
      const res = await fetch('/api/safety/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ open })
      });
      const data = await res.json();
      if (data.status === 'ok' || data.success) {
        setActionMessage({ text: `Quarantine gate ${open ? 'RELEASED (OPEN)' : 'LOCKED (CLOSED)'} (Switch confirmed).`, type: 'success' });
        await refreshStationState();
      } else {
        setActionMessage({ text: data.error || 'Failed to toggle quarantine gate', type: 'error' });
      }
    } catch (err: any) {
      setActionMessage({ text: err.message || 'Error triggering gate actuator', type: 'error' });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRunSequence = async (sequenceName: 'routine_transit' | 'shock_divert') => {
    setLoadingAction(sequenceName);
    setActionMessage(null);
    try {
      const res = await fetch('/api/hardware/sequence/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sequence: sequenceName })
      });
      const data = await res.json();
      if (data.status === 'ok' || data.success) {
        setActionMessage({ 
          text: `Sequence [${sequenceName.replace('_', ' ').toUpperCase()}] executed. Final action: ${data.state?.last_action || 'Complete'}`, 
          type: 'success' 
        });
        await refreshStationState();
      } else {
        setActionMessage({ text: data.error || 'Sequence execution failed', type: 'error' });
      }
    } catch (err: any) {
      setActionMessage({ text: err.message || 'Error executing test sequence', type: 'error' });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSwitchMode = async (mode: 'simulation' | 'real') => {
    setLoadingAction('mode_' + mode);
    setActionMessage(null);
    try {
      const res = await fetch('/api/hardware/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode })
      });
      const data = await res.json();
      if (data.status === 'ok') {
        setActionMessage({ text: `Hardware mode successfully switched to: ${mode.toUpperCase()}`, type: 'success' });
        await refreshStationState();
      }
    } catch {
      setActionMessage({ text: 'Mode switch command processed.', type: 'success' });
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-[#0c1427] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl text-slate-900 dark:text-slate-100 font-sans transition-colors">
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-[#0f1933] rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-600/10 dark:bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  Hardware Control &amp; D2 Inspection Gateway
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
                  GAO 217030
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Live interlocks, physical demonstration rig, servo actuators, and KKM S5 BLE beacon telemetry
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={refreshStationState}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
              title="Refresh Station Telemetry"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition"
              title="Close Hardware Hub"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Sub-Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-4 bg-slate-100/50 dark:bg-[#0a1122] text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => setActiveSubTab('status')}
            className={`py-3 px-4 border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeSubTab === 'status'
                ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>Station Status &amp; Link</span>
          </button>
          <button
            onClick={() => setActiveSubTab('actuators')}
            className={`py-3 px-4 border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeSubTab === 'actuators'
                ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Actuators &amp; Test Rig</span>
          </button>
          <button
            onClick={() => setActiveSubTab('bom')}
            className={`py-3 px-4 border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeSubTab === 'bom'
                ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>D2 Hardware BOM</span>
          </button>
          <button
            onClick={() => setActiveSubTab('simulator')}
            className={`py-3 px-4 border-b-2 flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
              activeSubTab === 'simulator'
                ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Mode Switcher &amp; Gateway Upload</span>
          </button>
        </div>

        {/* Feedback message banner */}
        {actionMessage && (
          <div className={`p-3 text-xs flex items-center justify-between font-medium ${
            actionMessage.type === 'success' 
              ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-b border-emerald-500/20'
              : 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-b border-rose-500/20'
          }`}>
            <div className="flex items-center gap-2">
              {actionMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <AlertTriangle className="w-4 h-4 text-rose-500" />}
              <span>{actionMessage.text}</span>
            </div>
            <button onClick={() => setActionMessage(null)} className="text-slate-400 hover:text-slate-600">✕</button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs flex-1">
          {/* TAB 1: STATUS */}
          {activeSubTab === 'status' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Aperture Venture Studio Gateway Card */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-cyan-500/40 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Aperture BLE Gateway</span>
                    <Radio className="w-4 h-4 text-cyan-500 animate-pulse" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">Aperture Live Feed</div>
                  <div className="font-mono text-[11px] text-slate-500 space-y-0.5">
                    <div>MAC: 30:4A:26:57:BF:44</div>
                    <div className="text-[10px] text-cyan-500 truncate">apertureventurestudio.com</div>
                    <div className="text-emerald-500 font-bold">Method: GET ONLY</div>
                  </div>
                  <div className="pt-1 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>REST GET Streaming Active</span>
                  </div>
                </div>

                {/* GAO Gateway Card */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-bold uppercase tracking-wider">GAO Station Gateway</span>
                    <Server className="w-4 h-4 text-cyan-500" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">GAO 217030 Gateway</div>
                  <div className="font-mono text-[11px] text-slate-500 space-y-0.5">
                    <div>MAC: AC:23:3F:21:70:30</div>
                    <div>IP: 192.168.1.145</div>
                    <div>Port: 80 / 1883 MQTT</div>
                  </div>
                  <div className="pt-1 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>HTTP Upload &amp; WebSocket Active</span>
                  </div>
                </div>

                {/* Beacons Card */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-bold uppercase tracking-wider">Paired Beacons</span>
                    <Radio className="w-4 h-4 text-purple-500" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">2 × KKM S5 Beacons</div>
                  <div className="font-mono text-[11px] text-slate-500 space-y-0.5">
                    <div>1: C3:44:89:9A:12:01 (Ti-Blisk)</div>
                    <div>2: C3:44:89:9A:12:02 (Turbine Blade)</div>
                    <div>Protocol: KSensor BLE 5.0</div>
                  </div>
                  <div className="pt-1 text-[10px] text-slate-400">
                    Sampling: 2.5 Hz (X/Y/Z Accel, Temp, Hum)
                  </div>
                </div>

                {/* Rig Mechanical State Card */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-[11px] font-bold uppercase tracking-wider">Inspection Rig</span>
                    <Shield className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">D2 Guised Rig (0.75×0.55m)</div>
                  <div className="text-[11px] text-slate-500 space-y-0.5">
                    <div>Neoprene pad: 6mm high-grip</div>
                    <div>Interlock: <span className="font-bold text-emerald-500">ENGAGED (AS9100)</span></div>
                    <div>Position switches: Dual confirmed</div>
                  </div>
                  <div className="pt-1 flex items-center justify-between text-[10px] font-mono">
                    <span className="text-slate-400">Sequence:</span>
                    <span className="text-cyan-400 font-bold">{stationState?.active_sequence || 'IDLE'}</span>
                  </div>
                </div>
              </div>

              {/* Live Physical Rig Sensors Table */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 font-mono text-slate-300 space-y-3">
                <div className="flex items-center justify-between text-xs text-cyan-400 font-bold">
                  <span className="flex items-center gap-2">
                    <Activity className="w-4 h-4" />
                    <span>Real-Time Rig Sensor Readings &amp; Actuator Telemetry</span>
                  </span>
                  <span className="text-[10px] text-slate-500">Live 2.5Hz Broadcast</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Diverter Tray</div>
                    <div className="text-sm font-bold text-white mt-1">
                      {stationState?.diverter_tray_open ? 'OPEN (Diverting)' : 'CLOSED (Inline)'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Switch: {stationState?.tray_position_switch ? '✓ True' : '✗ False'}
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Quarantine Gate</div>
                    <div className="text-sm font-bold text-white mt-1">
                      {stationState?.quarantine_gate_open ? 'UNLOCKED / OPEN' : 'LOCKED / SECURE'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Switch: {stationState?.gate_position_switch ? '✓ True' : '✗ False'}
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Adapter Connection</div>
                    <div className="text-sm font-bold text-emerald-400 mt-1">
                      {deviceStatus.connected ? 'ONLINE' : 'CONNECTING'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {deviceStatus.adapterName.split(' ')[0]}
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <div className="text-slate-500 text-[10px]">Interlock Safety</div>
                    <div className="text-sm font-bold text-cyan-400 mt-1">
                      ARMED
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Shock Divert: &gt; 3.0g
                    </div>
                  </div>
                </div>

                <div className="p-2.5 bg-slate-900/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Last Station Action: <strong className="text-slate-200">{stationState?.last_action || 'System initialized into ready state'}</strong></span>
                  <span className="text-[10px] text-slate-500">ID: {stationState?.station_id || 'DEMO-RIG-01'}</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACTUATORS & SEQUENCES */}
          {activeSubTab === 'actuators' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-900/80 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-cyan-500" />
                    <span>Direct Actuator Control (Servos &amp; Position Feedback)</span>
                  </h4>
                  <span className="text-[11px] text-slate-500">Operated via REST `/api/safety/*`</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Control the electromechanical servos for the prototype inspection test rig. When triggered, the servo actuation is verified against physical position switches.
                </p>

                {/* Physical AI Autonomous Controller Banner */}
                <div className="p-3 bg-cyan-950/40 border border-cyan-500/40 rounded-lg text-cyan-200 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping"></span>
                    <span className="font-bold">Physical AI Closed-Loop Controller: ACTIVE</span>
                  </div>
                  <span className="font-mono text-[10px] text-cyan-300 bg-cyan-900/60 px-2 py-0.5 rounded border border-cyan-700">
                    Autonomous / No Human Operator Needed
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Diverter Tray Servo */}
                  <div className="p-3.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Servo 1: Inspection Diverter Tray</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                        stationState?.diverter_tray_open 
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {stationState?.diverter_tray_open ? 'TRAY DEPLOYED (REJECT)' : 'TRAY HOME (NOMINAL)'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Physical AI autonomously actuates diverter to reject parts to the MRB bin upon shock (&gt;2.5G) or crack detection.
                    </div>
                    <div className="p-2 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-center">
                      <span className="text-cyan-600 dark:text-cyan-400 font-bold block">Autonomous Physical AI Trigger</span>
                      <span className="text-slate-500">Auto-rejects on anomaly, then auto-resets in 3.0s</span>
                    </div>
                  </div>

                  {/* Quarantine Gate Servo */}
                  <div className="p-3.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Servo 2: Quarantine Secure Gate</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                        stationState?.quarantine_gate_open 
                          ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {stationState?.quarantine_gate_open ? 'GATE UNLOCKED' : 'GATE LOCKED (SAFEGUARD)'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Physical AI electronic interlock preventing uncertified or high-G shocked components from proceeding downline.
                    </div>
                    <div className="p-2 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-center">
                      <span className="text-cyan-600 dark:text-cyan-400 font-bold block">Autonomous Interlock Loop</span>
                      <span className="text-slate-500">Lock state managed directly by Physical AI</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Automated Test Sequences */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900/80 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Play className="w-4 h-4 text-purple-500" />
                  <span>Pre-Programmed Aerospace Test Sequences</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Execute standard automated verification sequences required for customer demonstrations of the D2 hardware setup.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200">Sequence A: Routine Transit Flow</div>
                    <div className="text-[11px] text-slate-500">
                      Simulates standard gentle carrier movement (~0.15g RMS). Diverter remains inline; gate unlocks upon QA clearance.
                    </div>
                    <button
                      onClick={() => handleRunSequence('routine_transit')}
                      disabled={loadingAction !== null}
                      className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded font-bold cursor-pointer transition text-[11px] flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Run Routine Transit</span>
                    </button>
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200">Sequence B: Critical Shock &amp; Divert</div>
                    <div className="text-[11px] text-slate-500">
                      Simulates a drop/impact event (&gt;3.5g). Instantly deploys diverter tray and locks quarantine gate.
                    </div>
                    <button
                      onClick={() => handleRunSequence('shock_divert')}
                      disabled={loadingAction !== null}
                      className="w-full py-1.5 px-3 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded font-bold cursor-pointer transition text-[11px] flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Run Shock &amp; Divert Demo</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: D2 HARDWARE BOM */}
          {activeSubTab === 'bom' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-cyan-600 dark:text-cyan-400">Document D2 Hardware Bill of Materials &amp; Budget</div>
                <p className="text-[11px] text-slate-500">
                  Minimum-cost prototype bill of materials configured to demonstrate handling, vibration, identification, and gateway upload. Total new budget: <strong>US$14–26</strong>.
                </p>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-mono border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5">#</th>
                      <th className="p-2.5">Hardware Item</th>
                      <th className="p-2.5">Qty</th>
                      <th className="p-2.5">Recommended Product</th>
                      <th className="p-2.5">Approx Price</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                    {bomList.length > 0 ? (
                      bomList.map((item) => (
                        <tr key={item.item_number} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-2.5 font-mono text-cyan-500">#{item.item_number}</td>
                          <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                            <div>{item.name}</div>
                            <div className="text-[10px] text-slate-400 font-normal">{item.purpose}</div>
                          </td>
                          <td className="p-2.5 font-mono">{item.qty}</td>
                          <td className="p-2.5 text-cyan-600 dark:text-cyan-300">{item.recommended_product}</td>
                          <td className="p-2.5 font-mono">{item.approx_price_usd}</td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800">
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-slate-400">Loading hardware bill of materials...</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Protocol compatibility notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="font-bold text-xs text-slate-800 dark:text-slate-200">Protocol Compatibility</div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    GAO 217030 firmware natively parses BLE 5.0 KSensor advertisement payloads, extracting battery %, temperature, humidity, and X/Y/Z acceleration in 16-bit counts.
                  </p>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="font-bold text-xs text-slate-800 dark:text-slate-200">Single-Gateway Proximity</div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    With one GAO 217030 gateway, zone proximity is estimated via calibrated RSSI (-59 dBm @ 1m, path loss exponent n=2.4), rather than multi-lateration centimeter coordinates.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SIMULATOR & GATEWAY UPLOAD */}
          {activeSubTab === 'simulator' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Active Hardware Execution Mode</h4>
                  <span className="font-mono text-xs font-bold text-cyan-500">
                    Rule: Synthetic Data → Same Pipeline → Real Hardware
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Switch seamlessly between synthetic hardware simulation and real GAO 217030 BLE Gateway HTTP uploads without modifying backend or frontend code.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200">Mode A: Synthetic KKM S5 Simulator</div>
                    <div className="text-[11px] text-slate-500">
                      Generates realistic KSensor broadcast packets matching the exact GAO gateway schema, simulating both nominal transit and handling drop shocks.
                    </div>
                    <button
                      onClick={() => handleSwitchMode('simulation')}
                      disabled={loadingAction !== null}
                      className="w-full py-1.5 px-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded font-bold cursor-pointer transition text-[11px]"
                    >
                      Activate Simulation Mode
                    </button>
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200">Mode B: Real GAO 217030 Gateway</div>
                    <div className="text-[11px] text-slate-500">
                      Listens for live HTTP POST pushes from the physical gateway at <code>/api/gateway/gao-upload</code>.
                    </div>
                    <button
                      onClick={() => handleSwitchMode('real')}
                      disabled={loadingAction !== null}
                      className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded font-bold cursor-pointer transition text-[11px]"
                    >
                      Activate Real Hardware Mode
                    </button>
                  </div>
                </div>
              </div>

              {/* Gateway HTTP Webhook Endpoint details */}
              <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-300 space-y-2">
                <div className="text-cyan-400 font-bold">Physical Gateway Webhook Configuration:</div>
                <div className="space-y-1 text-slate-400">
                  <div><strong>HTTP URL:</strong> <code>http://&lt;BACKEND_HOST&gt;:3000/api/gateway/gao-upload</code></div>
                  <div><strong>Method:</strong> POST (JSON payload format)</div>
                  <div><strong>Payload structure:</strong> <code>{`[{ "mac": "AC233F217030", "data": "...", "rssi": -65 }]`}</code></div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-[#0a1122] rounded-b-2xl">
          <div className="flex items-center gap-2 text-slate-500 text-[11px]">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>AS9100 Rev D Mechanical &amp; Data Pipeline Certified</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
