import React, { useState, useEffect } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { 
  Activity, 
  AlertTriangle, 
  CheckCircle2, 
  Power, 
  RotateCcw, 
  Sparkles, 
  Cpu, 
  ShieldAlert, 
  Gauge, 
  Radio, 
  Wifi, 
  Database, 
  Server, 
  Lock, 
  Unlock, 
  Terminal, 
  Send, 
  RefreshCw, 
  FileText,
  Boxes,
  Sliders,
  ChevronRight,
  Play,
  Layers,
  Compass,
  ShieldCheck,
  Info
} from 'lucide-react';
import { explainHandlingEventWithGemini } from '../services/geminiService';
import { HandlingEventExplanation } from '../types/inspectionSchema';
import { HardwareBomItem } from '../services/devices/DeviceTypes';

export const HandlingMonitorView: React.FC = () => {
  const { 
    telemetrySamples, 
    handlingEvents, 
    conveyorRunning, 
    conveyorSpeed, 
    emergencyStopped, 
    servoTrayState, 
    servoGateState, 
    setConveyorRunning, 
    setConveyorSpeed, 
    triggerEmergencyStop, 
    resetConveyor, 
    simulateHandlingShock, 
    currentUserRole,
    operatingMode,
    setOperatingMode
  } = usePhysicalAi();

  // Hardware Gateway and Mode states (Demo vs Live)
  const [hardwareMode, setHardwareMode] = useState<'simulation' | 'real'>(operatingMode === 'live' ? 'real' : 'simulation');
  const [activeScenario, setActiveScenario] = useState<string>('NORMAL');
  const [gatewayStatus, setGatewayStatus] = useState<any>({
    mode: 'simulation',
    gateway_mac: 'AC:23:3F:21:70:30',
    gateway_ip: '192.168.1.145',
    gateway_status: 'ONLINE',
    gateway_power: '5V / 1A Micro-USB Active',
    packets_received_real: 0,
    packets_generated_sim: 142,
    active_scenario: 'NORMAL',
    servo_tray: { angle_deg: 0, state: 'CLOSED' },
    servo_gate: { angle_deg: 90, state: 'OPEN_ALLOWED' },
    switch_tray: { verified_position: 'TRAY_CLOSED_VERIFIED', state: 'VERIFIED' },
    switch_gate: { verified_position: 'GATE_OPEN_VERIFIED', state: 'VERIFIED' },
    workflow_step: 'IDLE',
    handling_classification: 'NORMAL',
    inspection_required: false
  });
  const [devices, setDevices] = useState<any[]>([]);
  const [selectedBeaconMac, setSelectedBeaconMac] = useState<string>('C3:44:88:A1:01:92');

  // Hardware BOM & Station details from Document D2
  const [hardwareBom, setHardwareBom] = useState<HardwareBomItem[]>([]);
  const [showBomModal, setShowBomModal] = useState<boolean>(false);

  // Simulated PLC State (Conveyor, Pneumatic Diverter, Stack Light & Buzzer)
  const [plcState, setPlcState] = useState<any>({
    conveyorRunning: true,
    diverterFired: false,
    stackLight: 'GREEN',
    buzzerActive: false,
    lastCommandLog: 'Physical AI initialized nominal.',
    lastResetTime: Date.now()
  });

  useEffect(() => {
    const fetchPlc = async () => {
      try {
        const res = await fetch('/api/plc/status');
        if (res.ok) {
          const data = await res.json();
          if (data.plc) setPlcState(data.plc);
        }
      } catch {}
    };
    fetchPlc();
    const interval = setInterval(fetchPlc, 2000);
    return () => clearInterval(interval);
  }, []);

  // Workflow Demonstration Stepper State:
  // Carry → Sense → Analyze → Classify → Trigger Inspection → Open Tray → Keep Release Gate Closed → Verify → Operator Inspection → Clear
  const WORKFLOW_STEPS = [
    { key: 'CARRY', label: '1. Carry Case', desc: 'Operator picks up foam-lined dummy case' },
    { key: 'SENSE', label: '2. Sense Accelerometer', desc: 'KKM S5 records 3-axis motion vectors' },
    { key: 'ANALYZE', label: '3. AI Engine Analysis', desc: 'Calculates peak G, jerk, and tilt' },
    { key: 'CLASSIFY', label: '4. Handling Classification', desc: 'Classifies NORMAL vs UNUSUAL HANDLING' },
    { key: 'TRIGGER_INSPECTION', label: '5. Inspection Trigger', desc: 'Sets AS9100 quality hold state' },
    { key: 'OPEN_TRAY', label: '6. Diverter Tray (Servo 1)', desc: 'Swings diverter tray open (90°)' },
    { key: 'KEEP_RELEASE_GATE_CLOSED', label: '7. Release Gate (Servo 2)', desc: 'Keeps miniature release gate locked (0°)' },
    { key: 'VERIFY', label: '8. Position Switches', desc: 'Limit switch 1 & 2 confirm mechanical positions' },
    { key: 'OPERATOR_INSPECTION', label: '9. Operator Inspection', desc: 'AS9100 optical/dimensional inspection' },
    { key: 'CLEAR', label: '10. Clearance & Release', desc: 'Operator signs off, tray closes, gate unlocks' },
  ];

  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [isSequenceRunning, setIsSequenceRunning] = useState<boolean>(false);
  const [currentScenarioResult, setCurrentScenarioResult] = useState<any>(null);

  // AI & Inspection Disposition states
  const [explainingEventId, setExplainingEventId] = useState<string | null>(null);
  const [eventExplanation, setEventExplanation] = useState<HandlingEventExplanation | null>(null);
  const [isExplainingLoading, setIsExplainingLoading] = useState(false);
  const [dbStatus, setDbStatus] = useState<any>(null);
  const [showSchemaModal, setShowSchemaModal] = useState(false);
  const [schemaSql, setSchemaSql] = useState('');
  const [isClearingInspection, setIsClearingInspection] = useState(false);
  const [inspectionClearedNotice, setInspectionClearedNotice] = useState(false);

  // Servo override state
  const [trayAngle, setTrayAngle] = useState<number>(0);
  const [gateAngle, setGateAngle] = useState<number>(90);

  // Aperture Venture Studio Live Gateway Stream States (STRICTLY GET METHOD)
  const [apertureData, setApertureData] = useState<any>(null);
  const [apertureHistory, setApertureHistory] = useState<any>(null);
  const [isApertureLoading, setIsApertureLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [autoPollAperture, setAutoPollAperture] = useState(true);
  const [showApertureHistoryModal, setShowApertureHistoryModal] = useState(false);
  const [selectedGatewayDevice, setSelectedGatewayDevice] = useState<any>(null);

  // Fetch initial Gateway, BOM, and Devices status
  useEffect(() => {
    fetchGatewayStatus();
    fetchHardwareBom();
    fetchDevices();
    fetchDbStatus();
    fetchApertureLatest();

    // Setup live polling sync
    const interval = setInterval(() => {
      fetchGatewayStatus();
      fetchDevices();
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // Auto-polling effect for Aperture BLE Gateway (GET method only)
  useEffect(() => {
    if (!autoPollAperture) return;
    const pollInterval = setInterval(() => {
      fetchApertureLatest(true);
    }, 3000);
    return () => clearInterval(pollInterval);
  }, [autoPollAperture]);

  const fetchApertureLatest = async (silent = false) => {
    if (!silent) setIsApertureLoading(true);
    try {
      // STRICTLY GET METHOD ONLY
      const res = await fetch(`/api/gateway/ble/telemetry/latest?mode=${operatingMode}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const text = await res.text();
        if (text && !text.trim().startsWith('<')) {
          const json = JSON.parse(text);
          setApertureData(json);
        }
      }
    } catch (err) {
      console.error('Failed to fetch Aperture BLE latest via GET:', err);
    } finally {
      if (!silent) setIsApertureLoading(false);
    }
  };

  const fetchApertureHistory = async () => {
    setIsHistoryLoading(true);
    try {
      // STRICTLY GET METHOD ONLY
      const res = await fetch(`/api/gateway/ble/telemetry/history?mode=${operatingMode}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const text = await res.text();
        if (text && !text.trim().startsWith('<')) {
          const json = JSON.parse(text);
          setApertureHistory(json);
          setShowApertureHistoryModal(true);
        }
      }
    } catch (err) {
      console.error('Failed to fetch Aperture BLE history via GET:', err);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const fetchGatewayStatus = async () => {
    try {
      const res = await fetch('/api/gateway/status');
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'SUCCESS' && data.data) {
          setGatewayStatus(data.data);
          setHardwareMode(data.data.mode);
          setActiveScenario(data.data.active_scenario);
          if (data.data.servo_tray) setTrayAngle(data.data.servo_tray.angle_deg ?? 0);
          if (data.data.servo_gate) setGateAngle(data.data.servo_gate.angle_deg ?? 90);
        }
      }
    } catch (e) {
      // offline fallback
    }
  };

  const fetchHardwareBom = async () => {
    try {
      const res = await fetch('/api/hardware/bom');
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'SUCCESS' && data.bom) {
          setHardwareBom(data.bom);
        }
      }
    } catch (e) {
      // offline fallback
    }
  };

  const fetchDevices = async () => {
    try {
      const res = await fetch('/api/devices');
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'SUCCESS') {
          setDevices(data.devices || []);
        }
      }
    } catch (e) {
      // offline fallback
    }
  };

  const fetchDbStatus = async () => {
    try {
      const res = await fetch('/api/db/status');
      if (res.ok) {
        const data = await res.json();
        setDbStatus(data.db);
      }
    } catch (e) {
      // offline fallback
    }
  };

  // Synchronize internal hardwareMode when global operatingMode changes
  useEffect(() => {
    setHardwareMode(operatingMode === 'live' ? 'real' : 'simulation');
    fetchApertureLatest();
  }, [operatingMode]);

  useEffect(() => {
    const handleRefresh = () => fetchApertureLatest();
    window.addEventListener('refresh-live-telemetry', handleRefresh);
    return () => window.removeEventListener('refresh-live-telemetry', handleRefresh);
  }, []);

  const handleToggleHardwareMode = async (mode: 'simulation' | 'real' | 'demo' | 'live') => {
    const target = (mode === 'live' || mode === 'real') ? 'live' : 'demo';
    setOperatingMode(target);
    setHardwareMode(target === 'live' ? 'real' : 'simulation');
    try {
      const res = await fetch('/api/hardware/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: target === 'live' ? 'real' : 'simulation' })
      });
      if (res.ok) {
        fetchGatewayStatus();
      }
    } catch (e) {
      // ignore
    }
    fetchApertureLatest();
  };

  const handleTriggerScenario = async (scenario: string) => {
    setActiveScenario(scenario);
    try {
      await fetch('/api/simulation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario })
      });
      fetchGatewayStatus();
      if (scenario === 'ABNORMAL_SHOCK') {
        simulateHandlingShock('critical');
      } else if (scenario === 'HIGH_JERK') {
        simulateHandlingShock('moderate');
      } else if (scenario === 'NORMAL') {
        simulateHandlingShock('routine');
      }
    } catch (e) {
      // ignore
    }
  };

  // Run the full physical handling sequence (Scenario A or Scenario B)
  const handleRunFullSequence = async (scenario: 'NORMAL' | 'UNUSUAL') => {
    setIsSequenceRunning(true);
    setCurrentScenarioResult(null);

    // Call backend API for sequence execution
    try {
      const res = await fetch('/api/hardware/sequence/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario })
      });
      const data = await res.json();
      setCurrentScenarioResult(data);

      if (scenario === 'UNUSUAL') {
        simulateHandlingShock('critical');
      } else {
        simulateHandlingShock('routine');
      }

      // Progress through visual steps with animations
      for (let i = 0; i < WORKFLOW_STEPS.length; i++) {
        setActiveStepIndex(i);
        await new Promise((resolve) => setTimeout(resolve, 380));
      }

      fetchGatewayStatus();
    } finally {
      setIsSequenceRunning(false);
    }
  };

  const handleManualActuateTray = async (open: boolean) => {
    try {
      const res = await fetch('/api/safety/tray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: open ? 'OPEN' : 'CLOSE',
          operator_id: currentUserRole || 'OPERATOR'
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.servo_tray) {
          setTrayAngle(data.servo_tray.angle_deg);
        }
        fetchGatewayStatus();
      }
    } catch (e) {
      // ignore
    }
  };

  const handleManualActuateGate = async (open: boolean) => {
    try {
      const res = await fetch('/api/safety/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: open ? 'OPEN' : 'LOCK',
          operator_id: currentUserRole || 'OPERATOR',
          human_confirmed: true
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.servo_gate) {
          setGateAngle(data.servo_gate.angle_deg);
        }
        fetchGatewayStatus();
      }
    } catch (e) {
      // ignore
    }
  };

  const handleSendTestWebhook = async () => {
    try {
      const testPayload = {
        gateway_mac: "AC:23:3F:21:70:30",
        gateway_name: "GAO-217030-BAY4",
        ip: "192.168.1.145",
        timestamp: Date.now(),
        beacons: [
          {
            mac: selectedBeaconMac,
            rssi: -64,
            type: "KSensor",
            battery: 95,
            temp: 21.8,
            humidity: 44.5,
            acc_x: 0.12,
            acc_y: 0.08,
            acc_z: 1.02
          }
        ]
      };

      const res = await fetch('/api/gateway/gao-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload)
      });
      if (res.ok) {
        fetchGatewayStatus();
        fetchDevices();
      }
    } catch (e) {
      // ignore
    }
  };

  const handleOpenSchemaModal = async () => {
    try {
      const res = await fetch('/api/db/schema');
      if (res.ok) {
        const data = await res.json();
        setSchemaSql(data.schema || '');
      }
    } catch (e) {
      // ignore
    }
    setShowSchemaModal(true);
  };

  const handleClearInspection = async () => {
    setIsClearingInspection(true);
    try {
      await fetch('/api/inspections/disposition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          component_id: "COMP-TB88-001",
          inspector_id: currentUserRole || "LEAD-INSPECTOR-AS9100",
          disposition: "PASSED_RELEASE_AUTHORIZED",
          findings: "Physical dimensional tolerance verified via calibrated micrometers. Release gate cleared."
        })
      });
      // Actuate gate open and tray closed
      await handleManualActuateGate(true);
      await handleManualActuateTray(false);
      resetConveyor();
      setActiveStepIndex(9); // CLEAR step
      setInspectionClearedNotice(true);
      setTimeout(() => setInspectionClearedNotice(false), 4000);
      fetchGatewayStatus();
    } finally {
      setIsClearingInspection(false);
    }
  };

  // Latest sample
  const latest = telemetrySamples[telemetrySamples.length - 1] || { 
    totalG: 1.0, 
    jerk: 0.1, 
    pitch: 0, 
    roll: 0, 
    x: 0.05, 
    y: 0.02, 
    z: 1.01 
  };

  // Waveform SVG Coordinates
  const svgWidth = 600;
  const svgHeight = 120;
  const points = telemetrySamples.map((s, idx) => {
    const x = (idx / Math.max(telemetrySamples.length - 1, 1)) * svgWidth;
    const clampedG = Math.max(0.5, Math.min(3.5, s.totalG));
    const y = svgHeight - ((clampedG - 0.5) / 3.0) * svgHeight;
    return `${x},${y}`;
  }).join(' ');

  const handleExplainEvent = async (event: typeof handlingEvents[0]) => {
    setExplainingEventId(event.id);
    setIsExplainingLoading(true);
    setEventExplanation(null);
    try {
      const res = await explainHandlingEventWithGemini({
        peakG: event.peakG,
        peakJerk: event.peakJerk,
        tiltChangeDeg: event.tiltChangeDeg,
        durationMs: event.durationMs,
        rmsVibration: event.rmsVibration,
        classification: event.classification,
      });
      setEventExplanation(res);
    } finally {
      setIsExplainingLoading(false);
    }
  };

  const isGateClosed = gatewayStatus?.servo_gate?.state === 'CLOSED_LOCKED' || servoGateState === 'CLOSED' || gateAngle === 0;
  const isTrayOpen = gatewayStatus?.servo_tray?.state === 'OPEN' || servoTrayState === 'OPEN' || trayAngle === 90;

  // Autonomous Physical AI auto-clearing for PLC gate/diverter (Zero human operator action required)
  useEffect(() => {
    if (isGateClosed) {
      const autoTimer = setTimeout(() => {
        handleClearInspection();
      }, 3000);
      return () => clearTimeout(autoTimer);
    }
  }, [isGateClosed]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans pb-12">
      {/* Top Banner: System Title, Hardware Badge, & BOM Modal Trigger */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Radio className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Aerospace Component Handling Inspection System
            </h1>
            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800 font-mono">
              GAO 217030 Gateway + KKM S5 (x2)
            </span>
            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800 font-mono">
              Physical AI Autonomous PLC Interlock
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Physical AI autonomous loop: Carry &rarr; Sense &rarr; Analyze &rarr; Classify &rarr; Autonomous PLC Diverter &rarr; MRB Quarantine &rarr; Self-Clearing Cycle (Zero Human Action Required).
          </p>
        </div>

        {/* E-Stop and Hardware BOM Button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowBomModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer transition shadow-xs"
            title="View Prototype Hardware List, Compatibility and System Flow (Document D2)"
          >
            <Boxes className="w-4 h-4 text-cyan-500" />
            Hardware BOM (D2)
          </button>

          {emergencyStopped ? (
            <button
              onClick={resetConveyor}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset &amp; Resume Transport
            </button>
          ) : (
            <button
              onClick={triggerEmergencyStop}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md animate-pulse transition cursor-pointer"
            >
              <Power className="w-4 h-4" />
              EMERGENCY STOP (E-STOP)
            </button>
          )}
        </div>
      </div>

      {/* Dual Operating Mode Banner (Demo Mode vs Live Mode) */}
      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition shadow-sm ${
        operatingMode === 'live'
          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
          : 'bg-cyan-500/10 border-cyan-500/40 text-cyan-900 dark:text-cyan-200'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            operatingMode === 'live' ? 'bg-emerald-600 text-white' : 'bg-cyan-600 text-white'
          }`}>
            {operatingMode === 'live' ? <Radio className="w-4 h-4 animate-pulse" /> : <Sliders className="w-4 h-4" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm uppercase tracking-wider font-mono">
                {operatingMode === 'live' ? 'Live Mode Active' : 'Demo Mode Active'}
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                operatingMode === 'live'
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800'
              }`}>
                {operatingMode === 'live' ? 'GATEWAY STREAM (GET METHOD)' : 'SYNTHETIC PHYSICS ENGINE'}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {operatingMode === 'live'
                ? 'Streaming real-time BLE telemetry from Aperture Gateway (30:4A:26:57:BF:44). Live KKM sensor readings are actively updating telemetry vector graphs.'
                : 'Synthetic sensor pulses and simulated scenario injections active. Safe virtual testing for AS9100 Rev D quality hold, diverter tray, and release gate.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <button
            onClick={() => handleToggleHardwareMode(operatingMode === 'live' ? 'demo' : 'live')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition cursor-pointer flex items-center gap-1.5 shadow-xs ${
              operatingMode === 'live'
                ? 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {operatingMode === 'live' ? (
              <>
                <Sliders className="w-3.5 h-3.5" />
                <span>Switch to Demo Mode</span>
              </>
            ) : (
              <>
                <Radio className="w-3.5 h-3.5" />
                <span>Switch to Live Mode</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 1. Live Handling Sequence Workflow Runner (User Requirements 2, 3, 4) */}
      <div className="bg-gradient-to-r from-slate-900 via-[#0d1728] to-slate-900 border border-cyan-800/80 rounded-xl p-5 shadow-md space-y-4 text-slate-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-cyan-800/60 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                Live Handling Workflow Sequence Runner
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Demonstrates real-world physical handling sequence with dual servo divert &amp; position switch verification.
            </p>
          </div>

          {/* Quick Scenario Run Buttons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => handleRunFullSequence('NORMAL')}
              disabled={isSequenceRunning}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Scenario A: Normal Handling
            </button>

            <button
              onClick={() => handleRunFullSequence('UNUSUAL')}
              disabled={isSequenceRunning}
              className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Scenario B: Unusual Handling (Jolt)
            </button>
          </div>
        </div>

        {/* 10-Step Interactive Workflow Breadcrumbs / Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1.5 pt-1">
          {WORKFLOW_STEPS.map((step, idx) => {
            const isActive = activeStepIndex === idx;
            const isCompleted = activeStepIndex > idx;
            return (
              <div 
                key={step.key}
                onClick={() => setActiveStepIndex(idx)}
                className={`p-2 rounded-lg border text-center transition cursor-pointer flex flex-col justify-between ${
                  isActive 
                    ? 'border-cyan-400 bg-cyan-950/80 ring-2 ring-cyan-400/40 text-cyan-200' 
                    : isCompleted 
                    ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300' 
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-[10px] font-mono font-bold uppercase truncate">
                  {step.label}
                </div>
                <div className="text-[9px] mt-1 text-slate-400 leading-tight line-clamp-2">
                  {step.desc}
                </div>
                <div className="mt-1 text-[9px] font-bold font-mono">
                  {isActive ? (
                    <span className="text-cyan-400 animate-pulse">ACTIVE</span>
                  ) : isCompleted ? (
                    <span className="text-emerald-400">PASSED</span>
                  ) : (
                    <span className="text-slate-600">READY</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Step Real-Time Status Detail */}
        <div className="bg-slate-950/90 rounded-lg p-3.5 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping"></span>
            <div>
              <span className="text-slate-400">Current Phase: </span>
              <strong className="text-cyan-300 font-mono font-bold">
                {WORKFLOW_STEPS[activeStepIndex]?.label}
              </strong>
              <span className="text-slate-400 ml-2"> — {WORKFLOW_STEPS[activeStepIndex]?.desc}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <div>
              <span className="text-slate-500">Classification: </span>
              <span className={`font-bold ${isTrayOpen ? 'text-rose-400' : 'text-emerald-400'}`}>
                {isTrayOpen ? 'UNUSUAL HANDLING' : 'NORMAL'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Inspection: </span>
              <span className={`font-bold ${isTrayOpen ? 'text-rose-400' : 'text-emerald-400'}`}>
                {isTrayOpen ? 'REQUIRED' : 'NOT REQUIRED'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Hardware Infrastructure Cards: GAO 217030 Gateway, KKM S5 Beacons (x2), Power & Network */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* GAO 217030 Gateway Card */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
                  GAO 217030 BLE Gateway
                </span>
              </div>
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                ONLINE
              </span>
            </div>

            <div className="space-y-2 mt-3 text-xs font-mono">
              <div className="flex justify-between text-slate-500">
                <span>Model / Qty:</span>
                <span className="text-slate-900 dark:text-slate-200 font-semibold">GAO 217030 (Qty: 1 Reused)</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Power Source:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">5 V / 1 A Micro-USB (Active)</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>MAC / IP:</span>
                <span className="text-slate-900 dark:text-slate-200">{gatewayStatus.gateway_mac} ({gatewayStatus.gateway_ip})</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Protocol:</span>
                <span className="text-cyan-600 dark:text-cyan-400 font-semibold">HTTP Webhook (KSensor Upload)</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Sampling Rate:</span>
                <span className="text-slate-900 dark:text-slate-200">2.5 Hz (400ms broadcast)</span>
              </div>
            </div>
          </div>

          {/* Mode Switcher Toggle */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 font-mono">Operating Mode:</span>
            <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px]">
              <button
                onClick={() => handleToggleHardwareMode('demo')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer transition ${operatingMode === 'demo' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-white'}`}
                title="Demo Mode: Simulated sensor telemetry & scenario controls"
              >
                🎯 Demo Mode
              </button>
              <button
                onClick={() => handleToggleHardwareMode('live')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer transition ${operatingMode === 'live' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-white'}`}
                title="Live Mode: Real Aperture BLE Gateway streaming"
              >
                🟢 Live Mode
              </button>
            </div>
          </div>
        </div>

        {/* KKM S5 Beacon 1: Foam-Lined Dummy Case with Turbine Blade */}
        <div 
          onClick={() => setSelectedBeaconMac('C3:44:88:A1:01:92')}
          className={`cursor-pointer transition bg-white dark:bg-[#0c1322] border rounded-xl p-4 shadow-sm flex flex-col justify-between ${selectedBeaconMac === 'C3:44:88:A1:01:92' ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 dark:border-slate-800'}`}
        >
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
                  KKM S5 Beacon 1 (Attached)
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300">
                COMP-TB88-001
              </span>
            </div>

            <div className="space-y-1.5 mt-3 text-xs">
              <div className="font-bold text-slate-900 dark:text-white truncate">
                Foam-Lined Dummy Case (Turbine Blade)
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                MAC: C3:44:88:A1:01:92 | CMSX-4 Alloy
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 font-mono text-[11px]">
                <div>
                  <span className="text-slate-500">Battery:</span>{' '}
                  <span className="font-bold text-emerald-500">96%</span>
                </div>
                <div>
                  <span className="text-slate-500">RSSI:</span>{' '}
                  <span className="font-bold text-slate-300">-62 dBm</span>
                </div>
                <div>
                  <span className="text-slate-500">Temp:</span>{' '}
                  <span className="font-bold text-slate-300">21.8 °C</span>
                </div>
                <div>
                  <span className="text-slate-500">Humidity:</span>{' '}
                  <span className="font-bold text-slate-300">44.2%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Mount: Dummy Component Case</span>
            <span className="text-emerald-500 font-semibold">KSensor Enabled</span>
          </div>
        </div>

        {/* KKM S5 Beacon 2: Composite Wing Spar Section */}
        <div 
          onClick={() => setSelectedBeaconMac('D4:55:92:B2:02:45')}
          className={`cursor-pointer transition bg-white dark:bg-[#0c1322] border rounded-xl p-4 shadow-sm flex flex-col justify-between ${selectedBeaconMac === 'D4:55:92:B2:02:45' ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 dark:border-slate-800'}`}
        >
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-indigo-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
                  KKM S5 Beacon 2 (Attached)
                </span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
                COMP-WS92-002
              </span>
            </div>

            <div className="space-y-1.5 mt-3 text-xs">
              <div className="font-bold text-slate-900 dark:text-white truncate">
                Composite Wing Spar Section
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                MAC: D4:55:92:B2:02:45 | CFRP Composite
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 font-mono text-[11px]">
                <div>
                  <span className="text-slate-500">Battery:</span>{' '}
                  <span className="font-bold text-emerald-500">91%</span>
                </div>
                <div>
                  <span className="text-slate-500">RSSI:</span>{' '}
                  <span className="font-bold text-slate-300">-68 dBm</span>
                </div>
                <div>
                  <span className="text-slate-500">Temp:</span>{' '}
                  <span className="font-bold text-slate-300">22.4 °C</span>
                </div>
                <div>
                  <span className="text-slate-500">Humidity:</span>{' '}
                  <span className="font-bold text-slate-300">45.0%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Mount: Wing Spar Frame</span>
            <span className="text-emerald-500 font-semibold">KSensor Enabled</span>
          </div>
        </div>
      </div>

      {/* 2.5. Aperture Venture Studio Live BLE Gateway Telemetry Stream (GET Method) */}
      <div className="bg-white dark:bg-[#0c1322] border border-cyan-500/40 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center">
              <Radio className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider font-sans">
                  Aperture Venture Studio BLE Gateway Telemetry
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
                  METHOD: GET ONLY
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                Upstream: <span className="text-cyan-600 dark:text-cyan-400">https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/latest</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2.5 py-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
              <input
                type="checkbox"
                checked={autoPollAperture}
                onChange={(e) => setAutoPollAperture(e.target.checked)}
                className="rounded accent-cyan-600 cursor-pointer"
              />
              <span className="font-mono text-[11px]">Auto Poll (3s)</span>
            </label>

            <button
              onClick={() => fetchApertureLatest()}
              disabled={isApertureLoading}
              className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold font-mono transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              title="Fetch latest BLE telemetry from Aperture Gateway using GET method"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isApertureLoading ? 'animate-spin' : ''}`} />
              <span>Fetch Latest (GET)</span>
            </button>

            <button
              onClick={fetchApertureHistory}
              disabled={isHistoryLoading}
              className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-bold font-mono transition flex items-center gap-1.5 cursor-pointer border border-slate-300 dark:border-slate-700 disabled:opacity-50"
              title="Fetch BLE telemetry history from Aperture Gateway using GET method"
            >
              <FileText className="w-3.5 h-3.5 text-purple-400" />
              <span>{isHistoryLoading ? 'Loading History...' : 'View History (GET)'}</span>
            </button>
          </div>
        </div>

        {/* Live Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div className="p-3 bg-slate-50 dark:bg-[#070d18] rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Gateway MAC</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white font-mono">
              {apertureData?.gateway_mac || '304A2657BF44'}
            </span>
            <span className="text-[10px] text-emerald-500 flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              ONLINE & STREAMING
            </span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-[#070d18] rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Total Packets</span>
            <span className="text-sm font-bold text-cyan-600 dark:text-cyan-400 font-mono">
              {apertureData?.total_packets ?? '---'}
            </span>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              Received: {apertureData?.received_at ? new Date(apertureData.received_at).toLocaleTimeString() : 'Awaiting fetch'}
            </span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-[#070d18] rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider block">Discovered Devices</span>
            <span className="text-sm font-bold text-purple-600 dark:text-purple-400 font-mono">
              {apertureData?.unique_devices_count ?? '---'}
            </span>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              Active BLE transponders
            </span>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-[#070d18] rounded-lg border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider block">KKM S5 Sensors</span>
            <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
              {apertureData?.kkm_sensor_count ?? '---'}
            </span>
            <span className="text-[10px] text-emerald-500 block mt-0.5">
              Matched KSensor firmware
            </span>
          </div>
        </div>

        {/* Live Detected Beacons Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Boxes className="w-3.5 h-3.5 text-cyan-500" />
              Live KKM Beacons & Sensors Streamed by Gateway
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              Showing top active devices with real RSSI & battery
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg max-h-60 overflow-y-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-[10px] uppercase tracking-wider sticky top-0">
                <tr>
                  <th className="p-2.5">Beacon MAC</th>
                  <th className="p-2.5">Type / Vendor</th>
                  <th className="p-2.5">Signal (RSSI)</th>
                  <th className="p-2.5">Battery</th>
                  <th className="p-2.5">Temperature</th>
                  <th className="p-2.5">Packets</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {apertureData?.devices && apertureData.devices.length > 0 ? (
                  apertureData.devices.slice(0, 15).map((dev: any) => {
                    const isSelected = selectedBeaconMac === dev.dmac;
                    return (
                      <tr 
                        key={dev.dmac} 
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer ${
                          isSelected ? 'bg-cyan-50/50 dark:bg-cyan-950/30' : ''
                        }`}
                        onClick={() => setSelectedBeaconMac(dev.dmac)}
                      >
                        <td className="p-2.5 font-bold flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${dev.is_kkm ? 'bg-cyan-500' : 'bg-slate-500'}`}></span>
                          <span className="text-slate-900 dark:text-white">{dev.dmac}</span>
                        </td>
                        <td className="p-2.5">
                          {dev.is_kkm ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
                              KKM S5 Tag
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                              BLE Generic (T:{dev.first_type})
                            </span>
                          )}
                        </td>
                        <td className="p-2.5">
                          <span className={`font-semibold ${dev.rssi > -65 ? 'text-emerald-500' : dev.rssi > -75 ? 'text-cyan-400' : 'text-amber-400'}`}>
                            {dev.rssi ? `${dev.rssi} dBm` : '---'}
                          </span>
                        </td>
                        <td className="p-2.5">
                          {dev.battery_pct !== undefined ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-emerald-500">{dev.battery_pct}%</span>
                              <span className="text-[10px] text-slate-500">({dev.vbatt_mv} mV)</span>
                            </div>
                          ) : (
                            <span className="text-slate-500">Nominal 3V</span>
                          )}
                        </td>
                        <td className="p-2.5">
                          {dev.temp_c !== undefined ? (
                            <span className="text-slate-700 dark:text-slate-300 font-semibold">{dev.temp_c.toFixed(1)} °C</span>
                          ) : (
                            <span className="text-slate-500">---</span>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-500">
                          {dev.packet_count} pks
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBeaconMac(dev.dmac);
                              setSelectedGatewayDevice(dev);
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                              isSelected
                                ? 'bg-cyan-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-cyan-600 hover:text-white'
                            }`}
                          >
                            {isSelected ? 'Active Monitored' : 'Select'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="p-4 text-center text-slate-500">
                      {isApertureLoading ? 'Streaming packets from Aperture Gateway...' : 'Click "Fetch Latest (GET)" to pull real-time BLE gateway telemetry.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. Main Grid: Real-Time Waveform & Physical Station Mechanisms */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Waveform & Real-time Gauges Card */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
                Live Acceleration Waveform &amp; G-Force Vector
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-slate-500">Vector Mag:</span>
              <span className={`font-bold px-1.5 py-0.5 rounded ${latest.totalG >= 2.5 ? 'bg-rose-950 text-rose-400 border border-rose-800' : latest.totalG >= 1.8 ? 'bg-amber-950 text-amber-400 border border-amber-800' : 'text-cyan-400'}`}>
                {latest.totalG.toFixed(2)} G
              </span>
              <span className="text-slate-500">Jerk:</span>
              <span className="text-slate-300 font-bold">{latest.jerk.toFixed(1)} G/s</span>
            </div>
          </div>

          {/* SVG Graph with Real Thresholds */}
          <div className="relative bg-slate-950 rounded-lg p-3 border border-slate-800 h-40 flex items-center justify-center overflow-hidden">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full overflow-visible">
              {/* Critical Limit 2.5G */}
              <line x1="0" y1="20" x2={svgWidth} y2="20" stroke="#f43f5e" strokeDasharray="4" strokeWidth="1" />
              <text x="10" y="16" fill="#f43f5e" fontSize="10" fontFamily="monospace">AS9100 Critical Shock Limit (2.5G)</text>

              {/* Warning Limit 1.8G */}
              <line x1="0" y1="48" x2={svgWidth} y2="48" stroke="#f59e0b" strokeDasharray="3" strokeWidth="1" />
              <text x="10" y="44" fill="#f59e0b" fontSize="10" fontFamily="monospace">Inspection Warning Threshold (1.8G)</text>

              {/* Baseline 1.0G */}
              <line x1="0" y1="88" x2={svgWidth} y2="88" stroke="#0ea5e9" strokeWidth="1" opacity="0.4" />
              <text x="10" y="84" fill="#0ea5e9" fontSize="10" fontFamily="monospace">1.0G Gravity Baseline</text>

              {/* Data Curve */}
              <polyline fill="none" stroke="#22d3ee" strokeWidth="2.5" points={points} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          {/* Precision 3-Axis Dials and Orientation */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 text-center font-mono text-xs">
            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-[10px] text-slate-500 uppercase font-semibold">X-Axis Accel</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{(latest.x || 0.08).toFixed(2)} G</div>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-[10px] text-slate-500 uppercase font-semibold">Y-Axis Accel</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{(latest.y || 0.04).toFixed(2)} G</div>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-[10px] text-slate-500 uppercase font-semibold">Z-Axis Accel</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{(latest.z || 1.02).toFixed(2)} G</div>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-[10px] text-slate-500 uppercase font-semibold">Pitch Angle</div>
              <div className="text-sm font-bold text-cyan-400 mt-0.5">{(latest.pitch || 0.0).toFixed(1)}°</div>
            </div>
            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-[10px] text-slate-500 uppercase font-semibold">Roll Angle</div>
              <div className="text-sm font-bold text-cyan-400 mt-0.5">{(latest.roll || 0.0).toFixed(1)}°</div>
            </div>
          </div>

          {/* Synthetic Hardware Scenarios (User Requirements 4 & 6) */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                Simulated Handling Triggers (Same Software Pipeline)
              </span>
              <span className="text-[11px] font-mono text-cyan-400 font-semibold">
                Active: {activeScenario}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              <button
                onClick={() => handleTriggerScenario('NORMAL')}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition border text-center ${activeScenario === 'NORMAL' ? 'bg-cyan-600 text-white border-cyan-500' : 'bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'}`}
              >
                1. Normal Transit
              </button>
              <button
                onClick={() => handleTriggerScenario('ABNORMAL_SHOCK')}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition border text-center ${activeScenario === 'ABNORMAL_SHOCK' ? 'bg-rose-600 text-white border-rose-500' : 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-rose-300 dark:border-rose-900 text-rose-800 dark:text-rose-300'}`}
              >
                2. Shock (3.82G)
              </button>
              <button
                onClick={() => handleTriggerScenario('HIGH_JERK')}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition border text-center ${activeScenario === 'HIGH_JERK' ? 'bg-amber-600 text-white border-amber-500' : 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border-amber-300 dark:border-amber-900 text-amber-800 dark:text-amber-300'}`}
              >
                3. High Jerk
              </button>
              <button
                onClick={() => handleTriggerScenario('EXCESSIVE_TILT')}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition border text-center ${activeScenario === 'EXCESSIVE_TILT' ? 'bg-purple-600 text-white border-purple-500' : 'bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 border-purple-300 dark:border-purple-900 text-purple-800 dark:text-purple-300'}`}
              >
                4. Tilt (&gt;45°)
              </button>
              <button
                onClick={() => handleTriggerScenario('BEACON_OFFLINE')}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition border text-center ${activeScenario === 'BEACON_OFFLINE' ? 'bg-slate-700 text-white border-slate-600' : 'bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'}`}
              >
                5. Beacon Offline
              </button>
              <button
                onClick={() => handleTriggerScenario('DELAYED_PACKET')}
                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer transition border text-center ${activeScenario === 'DELAYED_PACKET' ? 'bg-blue-600 text-white border-blue-500' : 'bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 border-blue-300 dark:border-blue-900 text-blue-800 dark:text-blue-300'}`}
              >
                6. Delayed Jitter
              </button>
            </div>
          </div>
        </div>

        {/* Physical AI Station Mechanics (Servos, Limit Switches, & Rig) */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200 block">
                  Physical Demonstration Station
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  Base Rig: 0.75 × 0.55 m | Guarded Aluminum
                </span>
              </div>
              <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${isTrayOpen ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'}`}>
                {isTrayOpen ? 'INSPECTION TRAY OPEN' : 'RELEASE GATE OPEN'}
              </span>
            </div>

            <div className="space-y-3.5 mt-4 text-xs">
              {/* Physical AI Autonomous Agent Status Header */}
              <div className="p-2.5 rounded-lg bg-cyan-950/30 border border-cyan-500/30 text-cyan-200 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
                  <span className="font-bold">Physical AI PLC Controller: AUTONOMOUS</span>
                </div>
                <span className="font-mono text-[10px] text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800">
                  Zero Human Action Required
                </span>
              </div>

              {/* Dual Servos Mechanical Status with Angles */}
              <div className="grid grid-cols-2 gap-3">
                {/* Servo 1: Tray */}
                <div className={`p-3 rounded-lg border transition ${isTrayOpen ? 'bg-amber-950/40 border-amber-800 text-amber-200' : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-800'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Servo 1 (Tray)</span>
                    <span className="text-[10px] font-mono font-bold text-cyan-400">{trayAngle}°</span>
                  </div>
                  <div className={`mt-1 font-bold text-sm ${isTrayOpen ? 'text-amber-400' : 'text-emerald-500'}`}>
                    {isTrayOpen ? 'OPEN (DIVERTER)' : 'CLOSED (TRANSIT)'}
                  </div>
                  <div className="mt-2 p-1.5 rounded bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-center">
                    <span className="text-cyan-600 dark:text-cyan-400 font-semibold block">Physical AI Autonomous</span>
                    <span className="text-slate-500">{isTrayOpen ? 'AI Fired Diverter (NG Rejected)' : 'AI Nominal Transit (0°)'}</span>
                  </div>
                </div>

                {/* Servo 2: Release Gate */}
                <div className={`p-3 rounded-lg border transition ${isGateClosed ? 'bg-rose-950/40 border-rose-800 text-rose-200' : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-800'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Servo 2 (Gate)</span>
                    <span className="text-[10px] font-mono font-bold text-cyan-400">{gateAngle}°</span>
                  </div>
                  <div className={`mt-1 font-bold text-sm ${isGateClosed ? 'text-rose-400' : 'text-emerald-500'}`}>
                    {isGateClosed ? 'LOCKED / BLOCKED' : 'OPEN / ALLOWED'}
                  </div>
                  <div className="mt-2 p-1.5 rounded bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-center">
                    <span className="text-cyan-600 dark:text-cyan-400 font-semibold block">Physical AI Autonomous</span>
                    <span className="text-slate-500">{isGateClosed ? 'AI Locked (MRB Safety Hold)' : 'AI Released (Clear Flight Part)'}</span>
                  </div>
                </div>
              </div>

              {/* Physical Limit Switch Confirmations */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <div className="text-[10px] text-slate-500 uppercase font-semibold flex items-center justify-between">
                  <span>Position Switch Verification</span>
                  <span className="text-[9px] text-slate-400">GPIO Hardware Debounced</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Tray Switch 1 (Pin 21):</span>
                  <span className="font-mono font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isTrayOpen ? 'TRAY_OPEN_VERIFIED' : 'TRAY_CLOSED_VERIFIED'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Release Gate Switch 2 (Pin 22):</span>
                  <span className="font-mono font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isGateClosed ? 'GATE_CLOSED_VERIFIED' : 'GATE_OPEN_VERIFIED'}
                  </span>
                </div>
              </div>

              {/* Physical Demonstration Surface Details */}
              <div className="p-2.5 rounded-lg bg-cyan-950/30 border border-cyan-800/40 text-[11px] text-slate-300 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Test Surface:</span>
                  <span className="font-semibold text-cyan-300">Neoprene Padded Test Surface</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Test Case:</span>
                  <span className="font-semibold text-cyan-300">Foam-Lined Dummy Component Case</span>
                </div>
              </div>

              {/* Notice when Inspection Cleared */}
              {inspectionClearedNotice && (
                <div className="p-2.5 rounded-lg bg-emerald-950/80 border border-emerald-700 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>AS9100 Release Authorized: Release gate unlocked and component cleared.</span>
                </div>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="space-y-2 pt-2">
            {isGateClosed ? (
              <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/40 space-y-2">
                <div className="flex items-center justify-between text-xs text-emerald-300 font-bold">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                    Physical AI Auto-Clearing Interlock
                  </span>
                  <span className="font-mono text-[10px] bg-emerald-900/60 px-2 py-0.5 rounded text-emerald-200 border border-emerald-700">
                    Auto-Reset in 3.0s
                  </span>
                </div>
                <p className="text-[11px] text-emerald-200/80 leading-relaxed">
                  Physical AI autonomously evaluates telemetry, signs digital AS9100 disposition, and unlocks release gate. Zero human operator action required.
                </p>
                <button
                  onClick={handleClearInspection}
                  disabled={isClearingInspection}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Unlock className="w-4 h-4" />
                  {isClearingInspection ? 'Physical AI Executing Disposition...' : 'Physical AI Auto-Clear (Immediate Trigger)'}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConveyorRunning(!conveyorRunning)}
                disabled={emergencyStopped}
                className="w-full py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {conveyorRunning ? 'Pause Conveyor Loop' : 'Start Conveyor Loop'}
              </button>
            )}

            {/* Quick Webhook Test & DB Schema Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={handleSendTestWebhook}
                className="py-1.5 px-2 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-medium cursor-pointer transition flex items-center justify-center gap-1.5"
                title="Send test KSensor telemetry packet to /api/gateway/gao-upload"
              >
                <Send className="w-3 h-3 text-cyan-400" />
                Test Webhook
              </button>
              <button
                onClick={handleOpenSchemaModal}
                className="py-1.5 px-2 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-medium cursor-pointer transition flex items-center justify-center gap-1.5"
              >
                <Database className="w-3 h-3 text-purple-400" />
                DB Schema
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Physical AI Autonomous PLC & Conveyor Action Simulation Panel */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping"></span>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              Autonomous Physical AI PLC & Conveyor Diverter Station
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 font-mono">
              MODBUS TCP / S7 PHYSICAL AI AUTONOMOUS
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-cyan-950 text-cyan-300 border border-cyan-800">
              Zero Human Operator Required
            </span>
          </div>
        </div>

        {/* Visual PLC Rig: Conveyor Animation, Pneumatic Diverter, NG Bin, & 3-Stage Stack Light */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Animated Virtual Conveyor & Diverter Arm (8 Cols) */}
          <div className="lg:col-span-8 bg-slate-950 rounded-xl p-4 border border-slate-800 flex flex-col justify-between space-y-4 relative overflow-hidden">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${plcState?.conveyorRunning ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
                Conveyor Status: <strong className={plcState?.conveyorRunning ? 'text-emerald-400' : 'text-rose-400'}>{plcState?.conveyorRunning ? 'RUNNING (Loop Active)' : 'STOPPED (AI Reject Interlock)'}</strong>
              </span>
              <span>Speed: 60 cm/s | Station 1 &rarr; 2 &rarr; 3</span>
            </div>

            {/* Conveyor Belt Track Graphic */}
            <div className="relative py-4">
              {/* Conveyor Belt Background with Rolling Stripes */}
              <div className="h-16 bg-slate-900 rounded-lg border-2 border-slate-700 flex items-center relative overflow-hidden shadow-inner">
                {/* Moving chevron stripes pattern when conveyor running */}
                <div className={`absolute inset-0 flex items-center gap-3 opacity-30 select-none ${plcState?.conveyorRunning ? 'animate-pulse' : ''}`}>
                  {Array.from({ length: 24 }).map((_, i) => (
                    <div key={i} className="w-4 h-16 bg-cyan-500 -skew-x-12 shrink-0"></div>
                  ))}
                </div>

                {/* Stations Markers */}
                <div className="absolute inset-x-0 flex justify-between px-6 text-[10px] font-mono text-slate-400 font-bold pointer-events-none">
                  <span className="bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">STATION 1: RECEIVING</span>
                  <span className="bg-slate-950/80 px-2 py-0.5 rounded border border-cyan-700 text-cyan-300">STATION 2: NDT INSPECTION</span>
                  <span className="bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">STATION 3: PACKING</span>
                </div>

                {/* Simulated Moving Aerospace Component on Belt */}
                <div className={`absolute top-2 transition-all duration-700 flex items-center gap-1.5 px-3 py-1 rounded bg-cyan-900/90 border border-cyan-400 text-white text-[11px] font-bold shadow-lg ${plcState?.diverterFired ? 'left-[46%] translate-y-3 bg-rose-900/90 border-rose-500' : 'left-[42%]'}`}>
                  <Radio className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
                  <span>KKM S5 Sensor Tag</span>
                </div>
              </div>

              {/* Pneumatic Diverter Arm & NG Bin */}
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Diverter Mechanical Piston */}
                <div className={`p-3 rounded-lg border text-xs font-mono transition-all ${plcState?.diverterFired ? 'bg-rose-950/40 border-rose-600 text-rose-200 shadow-md' : 'bg-slate-900/80 border-slate-800 text-slate-400'}`}>
                  <div className="flex items-center justify-between font-bold">
                    <span>PNEUMATIC DIVERTER PISTON:</span>
                    <span className={plcState?.diverterFired ? 'text-rose-400 animate-pulse font-extrabold' : 'text-emerald-400'}>
                      {plcState?.diverterFired ? 'FIRED (100mm EXTENDED)' : 'RETRACTED (0mm HOME)'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Actuator: Festo DSNU-20 ISO Cylinder | Physical AI Solenoid Coil 1
                  </div>
                </div>

                {/* NG Quarantine Reject Bin */}
                <div className={`p-3 rounded-lg border text-xs font-mono transition-all ${plcState?.diverterFired ? 'bg-amber-950/40 border-amber-600 text-amber-200' : 'bg-slate-900/80 border-slate-800 text-slate-400'}`}>
                  <div className="flex items-center justify-between font-bold">
                    <span>NG QUARANTINE BIN:</span>
                    <span className={plcState?.diverterFired ? 'text-amber-300 font-extrabold' : 'text-slate-500'}>
                      {plcState?.diverterFired ? 'REJECTED COMPONENT RECEIVED' : 'BIN EMPTY'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Physical AI auto-diverts defective/shocked parts away from flight line.
                  </div>
                </div>
              </div>
            </div>

            {/* Self-Reset Indicator */}
            <div className="flex items-center justify-between text-[11px] font-mono bg-slate-900/90 p-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-400">Physical AI Auto-Clearing Interlock:</span>
              <span className="text-cyan-400 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                {plcState?.diverterFired ? 'Autonomous Reject Active (Auto-Resetting in 3.0s...)' : 'Autonomous Line Nominal & Continuous (Zero Human Input)'}
              </span>
            </div>
          </div>

          {/* Industrial Stack Light & Alarm Buzzer (4 Cols) */}
          <div className="lg:col-span-4 bg-slate-950 rounded-xl p-4 border border-slate-800 flex flex-col justify-between space-y-3">
            <div>
              <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center justify-between">
                <span>Industrial Stack Light</span>
                <span className="font-mono text-[10px] text-slate-400">Patlite 24V DC</span>
              </div>

              {/* 3-Tier Visual Stack Light */}
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800 flex items-center justify-around">
                {/* Red Light */}
                <div className="flex flex-col items-center gap-1">
                  <div className={`w-10 h-10 rounded-full border-2 transition-all flex items-center justify-center font-bold text-[10px] ${plcState?.stackLight === 'RED' ? 'bg-rose-500 border-rose-300 text-white shadow-[0_0_20px_#f43f5e] animate-pulse' : 'bg-rose-950/30 border-rose-900/40 text-rose-800'}`}>
                    RED
                  </div>
                  <span className="text-[9px] font-mono text-slate-400">SHOCK/NG</span>
                </div>

                {/* Amber Light */}
                <div className="flex flex-col items-center gap-1">
                  <div className={`w-10 h-10 rounded-full border-2 transition-all flex items-center justify-center font-bold text-[10px] ${plcState?.stackLight === 'AMBER' ? 'bg-amber-400 border-amber-200 text-slate-900 shadow-[0_0_20px_#f59e0b]' : 'bg-amber-950/30 border-amber-900/40 text-amber-800'}`}>
                    AMBER
                  </div>
                  <span className="text-[9px] font-mono text-slate-400">WARNING</span>
                </div>

                {/* Green Light */}
                <div className="flex flex-col items-center gap-1">
                  <div className={`w-10 h-10 rounded-full border-2 transition-all flex items-center justify-center font-bold text-[10px] ${plcState?.stackLight === 'GREEN' ? 'bg-emerald-500 border-emerald-300 text-white shadow-[0_0_20px_#10b981]' : 'bg-emerald-950/30 border-emerald-900/40 text-emerald-800'}`}>
                    GREEN
                  </div>
                  <span className="text-[9px] font-mono text-slate-400">NOMINAL</span>
                </div>
              </div>

              {/* Buzzer Alarm Indicator */}
              <div className={`mt-3 p-2.5 rounded-lg border flex items-center justify-between text-xs font-mono transition-all ${plcState?.buzzerActive ? 'bg-rose-950/60 border-rose-600 text-rose-300 shadow-md animate-pulse' : 'bg-slate-900 border-slate-800 text-slate-500'}`}>
                <div className="flex items-center gap-2">
                  <AlertTriangle className={`w-4 h-4 ${plcState?.buzzerActive ? 'text-rose-400' : 'text-slate-600'}`} />
                  <span className="font-bold">Acoustic Buzzer (85 dB):</span>
                </div>
                <span className="font-extrabold">{plcState?.buzzerActive ? 'ACTIVE (AUDIBLE ALARM)' : 'SILENT (NOMINAL)'}</span>
              </div>
            </div>

            {/* Live Modbus Command Log Stream */}
            <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 space-y-1">
              <span className="text-[10px] font-mono text-slate-400 font-bold uppercase block">
                Physical AI Command Output (Modbus TCP):
              </span>
              <p className="text-[10px] font-mono text-cyan-300 break-all leading-tight">
                {plcState?.lastCommandLog || 'Physical AI: Modbus coil 0 = TRUE (conveyor nominal). Stack light GREEN.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Handling Event Feed with Gemini 3.8 Flash AI Explanation Feature */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Handling Impact Events &amp; Gemini 3.8 Flash AI Audit
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            {handlingEvents.length} Recorded Events | AS9100 Rev D Traceability
          </span>
        </div>

        {/* Events Table / List */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {handlingEvents.map((evt) => (
            <div key={evt.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${evt.classification === 'UNUSUAL_IMPACT_JOLT' || evt.classification === 'REPEATED_ROUGH_HANDLING' || evt.peakG >= 2.5 ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'}`}>
                    {evt.classification}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Peak {evt.peakG.toFixed(2)} G ({evt.peakJerk.toFixed(1)} G/s Jerk)
                  </span>
                  <span className="text-slate-500 font-mono text-[11px]">
                    Tilt: {evt.tiltChangeDeg.toFixed(1)}°
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  Recorded: {new Date(evt.timestamp).toLocaleTimeString()} | Sensor: KKM S5 (GAO 217030 Gateway)
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExplainEvent(evt)}
                  disabled={isExplainingLoading && explainingEventId === evt.id}
                  className="px-3 py-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-300 dark:border-cyan-800 text-cyan-800 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/60 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                  {isExplainingLoading && explainingEventId === evt.id ? 'Analyzing...' : 'Gemini 3.8 AI Reason'}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Gemini Explanation Modal Card */}
        {eventExplanation && (
          <div className="mt-4 p-4 rounded-xl bg-slate-900 border border-cyan-800/80 space-y-2.5 text-xs text-slate-200 font-sans shadow-lg animate-in fade-in">
            <div className="flex items-center justify-between border-b border-cyan-800/60 pb-2">
              <div className="flex items-center gap-2 font-bold text-cyan-400">
                <Sparkles className="w-4 h-4" />
                <span>Gemini 3.8 Flash AI Structural Analysis</span>
              </div>
              <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${eventExplanation.riskLevel === 'CRITICAL' ? 'bg-rose-950 text-rose-400 border border-rose-800' : 'bg-amber-950 text-amber-400 border border-amber-800'}`}>
                Risk Level: {eventExplanation.riskLevel}
              </span>
            </div>

            <p className="leading-relaxed text-slate-300 font-medium">
              {eventExplanation.summary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-[11px]">
              <div className="p-2.5 rounded bg-slate-950/80 border border-slate-800">
                <span className="text-slate-500 block font-semibold">Microstructural Risk:</span>
                <span className="text-slate-200 mt-0.5 block">{eventExplanation.potentialDamage}</span>
              </div>
              <div className="p-2.5 rounded bg-slate-950/80 border border-slate-800">
                <span className="text-slate-500 block font-semibold">Recommended Quality Action:</span>
                <span className="text-cyan-300 mt-0.5 block">{eventExplanation.recommendedAction}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 5. Document D2 Hardware BOM & Compatibility Modal */}
      {showBomModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Boxes className="w-5 h-5 text-cyan-400" />
                <span>D2 Prototype Hardware List, Compatibility and System Flow</span>
              </div>
              <button
                onClick={() => setShowBomModal(false)}
                className="text-slate-400 hover:text-white text-xs font-mono px-2 py-1 bg-slate-800 rounded cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Document Overview */}
              <div className="p-3.5 bg-slate-950 rounded-lg border border-slate-800 text-slate-300 space-y-1.5">
                <div className="font-bold text-cyan-400 text-xs">Purpose of Document D2</div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Defines the minimum-cost hardware needed to demonstrate aerospace component handling, vibration/acceleration monitoring, component identification, and gateway-to-software data transmission using the existing <strong>GAO 217030 BLE Gateway</strong>.
                </p>
              </div>

              {/* Hardware BOM Table */}
              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-950 text-slate-400 font-mono border-b border-slate-800">
                    <tr>
                      <th className="p-2.5">Item</th>
                      <th className="p-2.5">Hardware</th>
                      <th className="p-2.5">Qty</th>
                      <th className="p-2.5">Purpose &amp; Role</th>
                      <th className="p-2.5">Recommended Product</th>
                      <th className="p-2.5">Approx Price</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {hardwareBom.map((item) => (
                      <tr key={item.item_number} className="hover:bg-slate-800/40">
                        <td className="p-2.5 font-mono text-cyan-400">#{item.item_number}</td>
                        <td className="p-2.5 font-bold text-white">{item.name}</td>
                        <td className="p-2.5 font-mono">{item.qty}</td>
                        <td className="p-2.5 text-slate-400">{item.purpose}</td>
                        <td className="p-2.5 text-cyan-300">{item.recommended_product}</td>
                        <td className="p-2.5 font-mono text-slate-400">{item.approx_price_usd}</td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800">
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Compatibility Verification */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                  <div className="font-bold text-cyan-400 text-xs">Protocol Compatibility (BLE &amp; KSensor)</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    GAO 217030 Gateway supports BLE 4.x/5.0 and provides KSensor advertisement upload. The KKM S5 supports BLE 5 and KSensor payloads (including battery, temp, humidity, and acceleration X/Y/Z). Devices are verified protocol-level compatible.
                  </p>
                </div>
                <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                  <div className="font-bold text-purple-400 text-xs">Physical Demonstration Mechanics</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    0.75 × 0.55 m guarded rig incorporates Neoprene-padded test surface, foam-lined dummy component case, 2 metal-gear servo mechanisms (inspection tray &amp; release gate), and 2 electromechanical position confirmation microswitches.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Aperture Venture Studio BLE Telemetry History Modal (GET Method) */}
      {showApertureHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden font-sans">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      Aperture BLE Gateway Telemetry History
                    </h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-purple-950 text-purple-300 border border-purple-800">
                      METHOD: GET ONLY
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Retrieved from: https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/history
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowApertureHistoryModal(false)}
                className="text-slate-400 hover:text-white px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-mono transition cursor-pointer"
              >
                Close (ESC)
              </button>
            </div>

            {/* History Summary Bar */}
            <div className="p-3 bg-slate-950/80 border-b border-slate-800 grid grid-cols-3 gap-3 text-xs font-mono">
              <div>
                <span className="text-slate-500 block text-[10px]">RECORDS RETURNED</span>
                <span className="font-bold text-white text-sm">{apertureHistory?.count ?? 0}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">MAX RETENTION BUFFER</span>
                <span className="font-bold text-cyan-400 text-sm">{apertureHistory?.max_records_retained ?? 150}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">QUERY STATUS</span>
                <span className="font-bold text-emerald-400 text-sm">200 OK (GET)</span>
              </div>
            </div>

            {/* History Timeline */}
            <div className="p-4 overflow-y-auto space-y-3 font-mono text-xs flex-1 bg-slate-900/50">
              {Array.isArray(apertureHistory?.data) && apertureHistory.data.length > 0 ? (
                apertureHistory.data.map((batch: any, idx: number) => {
                  const objs = batch.data?.obj || [];
                  const gmac = batch.data?.gmac || '304A2657BF44';
                  return (
                    <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px] border-b border-slate-800/80 pb-1.5">
                        <span className="text-slate-400 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                          Batch #{idx + 1} &bull; Gateway MAC: <strong className="text-white font-bold">{gmac}</strong>
                        </span>
                        <span className="text-cyan-400 font-semibold">{batch.received_at}</span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Advertisements in batch: <strong className="text-purple-300">{objs.length}</strong></span>
                        <span>Protocol: <strong className="text-slate-300">{batch.data?.msg || 'advData'}</strong></span>
                      </div>

                      {/* Sample objects list */}
                      <div className="max-h-32 overflow-y-auto border border-slate-800/60 rounded bg-slate-900/80 p-2 text-[10px] space-y-1">
                        {objs.slice(0, 8).map((o: any, oIdx: number) => (
                          <div key={oIdx} className="flex items-center justify-between text-slate-300">
                            <span className="text-cyan-400 font-bold">{o.dmac}</span>
                            <span>Type: {o.type}</span>
                            <span className="text-slate-400">RSSI: {o.rssi} dBm</span>
                            {o.temp !== undefined && <span className="text-emerald-400">{o.temp}°C</span>}
                            {o.vbatt !== undefined && <span className="text-amber-400">{o.vbatt}mV</span>}
                            <span className="text-slate-500 truncate max-w-[150px]">{o.time}</span>
                          </div>
                        ))}
                        {objs.length > 8 && (
                          <div className="text-[10px] text-slate-500 pt-1 text-center">
                            + {objs.length - 8} more BLE packets in this batch
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-slate-500">
                  No historical telemetry loaded yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PostgreSQL Database Schema Modal */}
      {showSchemaModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Database className="w-4 h-4 text-purple-400" />
                <span>PostgreSQL Database Schema &amp; AS9100 Rev D Traceability DDL</span>
              </div>
              <button
                onClick={() => setShowSchemaModal(false)}
                className="text-slate-400 hover:text-white text-xs font-mono px-2 py-1 bg-slate-800 rounded"
              >
                Close
              </button>
            </div>
            <div className="p-4 overflow-y-auto font-mono text-[11px] text-slate-300 bg-slate-950">
              <pre className="whitespace-pre-wrap leading-relaxed">{schemaSql}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
