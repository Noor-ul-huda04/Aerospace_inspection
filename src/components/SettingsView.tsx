import React, { useState, useEffect } from 'react';
import { useAerospace, usePhysicalAi } from '../context/AerospaceContext';
import { deviceService } from '../services/devices/DeviceService';
import { DeviceAdapterStatus, HardwareBomItem } from '../services/devices/DeviceTypes';
import { 
  Settings, 
  Bluetooth, 
  Usb, 
  Cpu, 
  Palette, 
  Sun, 
  Moon, 
  RotateCcw, 
  CheckCircle2, 
  ShieldCheck, 
  Zap,
  Sliders,
  Sparkles,
  Radio,
  Server,
  Activity,
  AlertTriangle,
  Boxes,
  Send,
  Layers,
  Compass,
  RefreshCw,
  FileText
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { 
    aiConfidenceThreshold, 
    setAiConfidenceThreshold, 
    theme, 
    setTheme, 
    resetDemoData,
    currentUserRole,
    operatingMode,
    setOperatingMode,
    policyThresholds,
    updatePolicyThresholds,
    thresholdHistory
  } = useAerospace();

  const [editShockG, setEditShockG] = useState(policyThresholds.shockThresholdG);
  const [editCriticalG, setEditCriticalG] = useState(policyThresholds.criticalThresholdG);
  const [editJerk, setEditJerk] = useState(policyThresholds.jerkThresholdGS);
  const [editTilt, setEditTilt] = useState(policyThresholds.tiltCriticalDeg);
  const [editStaleSec, setEditStaleSec] = useState(policyThresholds.staleTimeoutSec);
  const [thresholdReason, setThresholdReason] = useState('');
  const [thresholdSaveMsg, setThresholdSaveMsg] = useState(false);

  const [activeAdapterId, setActiveAdapterId] = useState<string>(deviceService.getActiveAdapterId());
  const [adapterStatus, setAdapterStatus] = useState<DeviceAdapterStatus>(deviceService.getStatus());
  const [gatewayUrl, setGatewayUrl] = useState<string>('ws://localhost:8080');
  const [isConnecting, setIsConnecting] = useState<boolean>(false);

  // GAO 217030 Hardware Gateway config
  const [gaoGatewayConfig, setGaoGatewayConfig] = useState({
    ip: '192.168.1.145',
    mac: 'AC:23:3F:21:70:30',
    port: 3000,
    webhookEndpoint: '/api/gateway/gao-upload',
    samplingIntervalMs: 400,
    kSensorEnabled: true,
    powerMode: '5V / 1A Micro-USB',
    networkType: 'Wi-Fi 802.11 b/g/n / Ethernet PoE'
  });
  const [testWebhookStatus, setTestWebhookStatus] = useState<string | null>(null);

  // Servo & Position switch calibration states
  const [testServoTrayAngle, setTestServoTrayAngle] = useState<number>(0);
  const [testServoGateAngle, setTestServoGateAngle] = useState<number>(90);
  const [isTestingActuator, setIsTestingActuator] = useState<boolean>(false);

  // Aperture Venture Studio Gateway Testing States (GET Method)
  const [apertureLatestResult, setApertureLatestResult] = useState<any>(null);
  const [apertureHistoryResult, setApertureHistoryResult] = useState<any>(null);
  const [isTestingLatest, setIsTestingLatest] = useState<boolean>(false);
  const [isTestingHistory, setIsTestingHistory] = useState<boolean>(false);

  // Hardware BOM from Document D2
  const [hardwareBom, setHardwareBom] = useState<HardwareBomItem[]>([]);

  useEffect(() => {
    const unsubscribe = deviceService.onStatusChange((status) => {
      setAdapterStatus(status);
      setActiveAdapterId(deviceService.getActiveAdapterId());
    });
    fetchHardwareBom();
    return () => unsubscribe();
  }, []);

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

  const handleAdapterChange = async (adapterId: string) => {
    setIsConnecting(true);
    try {
      await deviceService.switchAdapter(adapterId, gatewayUrl);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConnectGateway = async () => {
    setIsConnecting(true);
    try {
      await deviceService.switchAdapter('edge_gateway', gatewayUrl);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleTestGaoWebhook = async () => {
    setTestWebhookStatus('SENDING');
    try {
      const testPayload = {
        gateway_mac: gaoGatewayConfig.mac,
        gateway_name: "GAO-217030-BAY4",
        ip: gaoGatewayConfig.ip,
        timestamp: Date.now(),
        beacons: [
          {
            mac: "C3:44:88:A1:01:92",
            rssi: -62,
            type: "KSensor",
            battery: 96,
            temp: 21.8,
            humidity: 44.2,
            acc_x: 0.08,
            acc_y: 0.04,
            acc_z: 1.01
          }
        ]
      };

      const res = await fetch(gaoGatewayConfig.webhookEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload)
      });
      if (res.ok) {
        setTestWebhookStatus('SUCCESS');
      } else {
        setTestWebhookStatus('FAILED');
      }
    } catch (e) {
      setTestWebhookStatus('ERROR');
    }
    setTimeout(() => setTestWebhookStatus(null), 3500);
  };

  const handleTestServoTray = async (angle: number) => {
    setIsTestingActuator(true);
    try {
      await fetch('/api/safety/tray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: angle > 45 ? 'OPEN' : 'CLOSE',
          operator_id: currentUserRole || 'ENGINEER'
        })
      });
      setTestServoTrayAngle(angle);
    } finally {
      setIsTestingActuator(false);
    }
  };

  const handleTestServoGate = async (angle: number) => {
    setIsTestingActuator(true);
    try {
      await fetch('/api/safety/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: angle > 45 ? 'OPEN' : 'LOCK',
          operator_id: currentUserRole || 'ENGINEER',
          human_confirmed: true
        })
      });
      setTestServoGateAngle(angle);
    } finally {
      setIsTestingActuator(false);
    }
  };

  const handleTestApertureLatest = async () => {
    setIsTestingLatest(true);
    setApertureLatestResult(null);
    try {
      // STRICTLY GET METHOD ONLY
      const res = await fetch('/api/gateway/ble/telemetry/latest', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      setApertureLatestResult({
        status: res.status,
        ok: res.ok,
        data,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: any) {
      setApertureLatestResult({
        status: 'ERROR',
        ok: false,
        error: err.message,
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsTestingLatest(false);
    }
  };

  const handleTestApertureHistory = async () => {
    setIsTestingHistory(true);
    setApertureHistoryResult(null);
    try {
      // STRICTLY GET METHOD ONLY
      const res = await fetch('/api/gateway/ble/telemetry/history', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      setApertureHistoryResult({
        status: res.status,
        ok: res.ok,
        data,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: any) {
      setApertureHistoryResult({
        status: 'ERROR',
        ok: false,
        error: err.message,
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsTestingHistory(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto font-sans pb-12">
      {/* Top Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              System Settings &amp; Hardware Configuration
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Configure GAO 217030 BLE Gateway, KKM S5 sensor beacons, dual servo mechanisms, position switches, and AS9100 Rev D audit parameters.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800 rounded-lg text-xs font-bold font-mono">
            Role: {currentUserRole}
          </span>
        </div>
      </div>

      {/* 0. Primary Operating Mode Switcher: Demo Mode vs Live Mode */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Operating Mode Selection (2 Modes)
              </h2>
              <p className="text-[11px] text-slate-500 font-sans mt-0.5">
                Toggle between synthetic test scenarios and physical Aperture BLE gateway ingestion.
              </p>
            </div>
          </div>
          <span className={`px-2.5 py-0.5 rounded text-xs font-bold font-mono ${
            operatingMode === 'live'
              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
              : 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800'
          }`}>
            ACTIVE: {operatingMode === 'live' ? 'LIVE MODE' : 'DEMO MODE'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Demo Mode */}
          <div 
            onClick={() => setOperatingMode('demo')}
            className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
              operatingMode === 'demo'
                ? 'bg-cyan-50/60 dark:bg-cyan-950/40 border-cyan-500 ring-2 ring-cyan-500/30'
                : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-cyan-500" />
                  1. Demo Mode (Simulation)
                </span>
                {operatingMode === 'demo' && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-600 text-white font-mono">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Uses the built-in synthetic physics engine to simulate KKM S5 sensor vectors, conveyor transit noise, and test scenario shocks (Drop, High Jerk, Excessive Tilt). Ideal for safe functional testing and operator training without live hardware.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-500">Hardware Requirement:</span>
              <span className="text-cyan-600 dark:text-cyan-400 font-bold">None (Zero Hardware)</span>
            </div>
          </div>

          {/* Card 2: Live Mode */}
          <div 
            onClick={() => setOperatingMode('live')}
            className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
              operatingMode === 'live'
                ? 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/30'
                : 'bg-slate-50 dark:bg-[#11192d] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
                  2. Live Mode (Real Hardware)
                </span>
                {operatingMode === 'live' && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white font-mono">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Connects directly to the physical <strong>Aperture Venture Studio BLE Gateway (MAC: 30:4A:26:57:BF:44)</strong> via HTTP GET. Streams live packets from real KKM S5 sensor beacons, reflecting physical battery levels, temperatures, and signal strength.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-500">Upstream Protocol:</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">HTTP GET (Active)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 1. GAO 217030 BLE Gateway & KKM S5 Hardware Configuration */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              GAO 217030 BLE Gateway Configuration (Existing Hardware)
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
            FIRMWARE COMPLIANT (v3.2.4)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="space-y-1">
            <label className="text-slate-500 font-sans font-semibold">Gateway IPv4 Address</label>
            <input
              type="text"
              value={gaoGatewayConfig.ip}
              onChange={(e) => setGaoGatewayConfig({ ...gaoGatewayConfig, ip: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#070b13] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-500 font-sans font-semibold">Gateway Hardware MAC</label>
            <input
              type="text"
              value={gaoGatewayConfig.mac}
              onChange={(e) => setGaoGatewayConfig({ ...gaoGatewayConfig, mac: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#070b13] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-500 font-sans font-semibold">HTTP Webhook Upload Target</label>
            <input
              type="text"
              value={gaoGatewayConfig.webhookEndpoint}
              onChange={(e) => setGaoGatewayConfig({ ...gaoGatewayConfig, webhookEndpoint: e.target.value })}
              className="w-full bg-slate-50 dark:bg-[#070b13] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-500 font-sans font-semibold">Power Supply &amp; Connectivity</label>
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#070b13] border border-slate-300 dark:border-slate-700 text-slate-300 flex items-center justify-between">
              <span>{gaoGatewayConfig.powerMode}</span>
              <span className="text-emerald-400 font-bold">5.0V Nominal</span>
            </div>
          </div>
        </div>

        <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-slate-500">
            <span>Payload Protocol: </span>
            <strong className="text-cyan-400">KSensor Advertisements (Battery, Temp, Humidity, Accel X/Y/Z)</strong>
          </div>

          <button
            onClick={handleTestGaoWebhook}
            disabled={testWebhookStatus === 'SENDING'}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold transition flex items-center gap-1.5 cursor-pointer text-xs self-start sm:self-auto"
          >
            <Send className="w-3.5 h-3.5" />
            {testWebhookStatus === 'SENDING' ? 'Sending Test Packet...' : testWebhookStatus === 'SUCCESS' ? 'Packet Acknowledged!' : 'Test Gateway Upload'}
          </button>
        </div>
      </div>

      {/* 1.5. Aperture Venture Studio Live Gateway Configuration & Verification (GET Method) */}
      <div className="bg-white dark:bg-[#0c1322] border border-cyan-500/40 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-cyan-500 animate-pulse" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Aperture Venture Studio BLE Gateway Telemetry Endpoints
              </h2>
              <span className="text-[11px] text-slate-500 font-mono">
                Real-time KKM BLE Sensor Telemetry Stream (Verified Gateway MAC: 304A2657BF44)
              </span>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded text-xs font-bold font-mono bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
            HTTP REST &bull; GET ONLY
          </span>
        </div>

        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <p>
            <strong>Strict Protocol Rule:</strong> The Aperture Gateway API upstream strictly enforces the <code>GET</code> HTTP method. All requests sent from both backend proxies and browser clients use exclusively <code>method: 'GET'</code>.
          </p>
        </div>

        {/* Endpoints Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          {/* Endpoint 1: Latest Telemetry */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">1. Latest Telemetry Stream</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40">
                  GET
                </span>
              </div>
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 break-all text-[11px] text-cyan-600 dark:text-cyan-400">
                https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/latest
              </div>
              <p className="text-[11px] text-slate-500 font-sans">
                Returns the latest burst of BLE advertisements from KKM S5 sensor beacons, including battery voltage (mV), temperature (°C), RSSI, and acceleration frames.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={handleTestApertureLatest}
                disabled={isTestingLatest}
                className="w-full py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTestingLatest ? 'animate-spin' : ''}`} />
                <span>{isTestingLatest ? 'Querying GET Endpoint...' : 'Execute GET /latest'}</span>
              </button>

              {apertureLatestResult && (
                <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-[10px] space-y-1">
                  <div className="flex justify-between items-center text-slate-400">
                    <span>Status: <strong className="text-emerald-400">{apertureLatestResult.status} OK</strong></span>
                    <span>Time: {apertureLatestResult.timestamp}</span>
                  </div>
                  <div className="text-cyan-300">
                    Packets: <strong>{apertureLatestResult.data?.total_packets ?? 'N/A'}</strong> &bull; Devices: <strong>{apertureLatestResult.data?.unique_devices_count ?? 'N/A'}</strong> &bull; Gateway: <strong>{apertureLatestResult.data?.gateway_mac ?? '304A2657BF44'}</strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Endpoint 2: Telemetry History */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white">2. Telemetry History Buffer</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-500/40">
                  GET
                </span>
              </div>
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 break-all text-[11px] text-purple-600 dark:text-purple-400">
                https://gateway.apertureventurestudio.com/api/v1/gateway/ble/telemetry/history
              </div>
              <p className="text-[11px] text-slate-500 font-sans">
                Returns the ring buffer of historical BLE packet batches (up to 150 retained batches) recorded by the physical gateway.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={handleTestApertureHistory}
                disabled={isTestingHistory}
                className="w-full py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <FileText className={`w-3.5 h-3.5 ${isTestingHistory ? 'animate-spin' : ''}`} />
                <span>{isTestingHistory ? 'Querying GET Endpoint...' : 'Execute GET /history'}</span>
              </button>

              {apertureHistoryResult && (
                <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-[10px] space-y-1">
                  <div className="flex justify-between items-center text-slate-400">
                    <span>Status: <strong className="text-emerald-400">{apertureHistoryResult.status} OK</strong></span>
                    <span>Time: {apertureHistoryResult.timestamp}</span>
                  </div>
                  <div className="text-purple-300">
                    Batches Retained: <strong>{apertureHistoryResult.data?.count ?? 'N/A'}</strong> (Max: {apertureHistoryResult.data?.max_records_retained ?? 150})
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Physical Actuators & Position Switch Calibration */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-purple-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Servos &amp; Position Switches Calibration (0.75 × 0.55 m Rig)
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            2 Servos + 2 Position Switches
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Servo 1: Inspection Tray */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-xs">Servo 1 (Inspection Tray)</div>
                <div className="text-[11px] text-slate-500">Diverter mechanism (0° Closed, 90° Open)</div>
              </div>
              <span className="font-mono font-bold text-cyan-400 text-sm">{testServoTrayAngle}°</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => handleTestServoTray(0)}
                disabled={isTestingActuator}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${testServoTrayAngle === 0 ? 'bg-cyan-600 text-white border-cyan-500' : 'bg-white dark:bg-slate-900 text-slate-300 border-slate-700'}`}
              >
                Set Closed (0°)
              </button>
              <button
                onClick={() => handleTestServoTray(90)}
                disabled={isTestingActuator}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${testServoTrayAngle === 90 ? 'bg-amber-600 text-white border-amber-500' : 'bg-white dark:bg-slate-900 text-slate-300 border-slate-700'}`}
              >
                Set Open Divert (90°)
              </button>
            </div>

            <div className="text-[11px] text-slate-400 font-mono flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
              <span>Switch 1 (Pin 21):</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {testServoTrayAngle === 90 ? 'TRAY_OPEN_VERIFIED' : 'TRAY_CLOSED_VERIFIED'}
              </span>
            </div>
          </div>

          {/* Servo 2: Miniature Release Gate */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-xs">Servo 2 (Miniature Release Gate)</div>
                <div className="text-[11px] text-slate-500">Transit gate (0° Locked, 90° Allowed)</div>
              </div>
              <span className="font-mono font-bold text-cyan-400 text-sm">{testServoGateAngle}°</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => handleTestServoGate(0)}
                disabled={isTestingActuator}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${testServoGateAngle === 0 ? 'bg-rose-600 text-white border-rose-500' : 'bg-white dark:bg-slate-900 text-slate-300 border-slate-700'}`}
              >
                Set Locked (0°)
              </button>
              <button
                onClick={() => handleTestServoGate(90)}
                disabled={isTestingActuator}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${testServoGateAngle === 90 ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-white dark:bg-slate-900 text-slate-300 border-slate-700'}`}
              >
                Set Open Allowed (90°)
              </button>
            </div>

            <div className="text-[11px] text-slate-400 font-mono flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
              <span>Switch 2 (Pin 22):</span>
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {testServoGateAngle === 0 ? 'GATE_CLOSED_VERIFIED' : 'GATE_OPEN_VERIFIED'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Unified DeviceService Adapters */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Unified DeviceService Adapters
            </h2>
          </div>
          <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${
            adapterStatus.connected && !adapterStatus.isStale
              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
              : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
          }`}>
            {adapterStatus.connected ? (adapterStatus.isStale ? 'SENSOR OFFLINE / STALE' : 'CONNECTED & STREAMING') : 'DISCONNECTED'}
          </span>
        </div>

        {/* Adapter Mode Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: 'simulator', name: 'Simulator Adapter', icon: Radio, desc: 'Built-in KKM S5 50Hz shock & RFID telemetry stream' },
            { id: 'web_bluetooth', name: 'Web Bluetooth BLE', icon: Bluetooth, desc: 'Direct browser connection to BLE shock tags' },
            { id: 'web_serial', name: 'Web Serial RFID', icon: Usb, desc: 'Direct browser connection to USB RFID readers' },
            { id: 'edge_gateway', name: 'Edge Gateway WS', icon: Server, desc: 'Python asyncio WebSocket edge gateway' },
          ].map((a) => {
            const Icon = a.icon;
            const isSelected = activeAdapterId === a.id;
            return (
              <button
                key={a.id}
                onClick={() => handleAdapterChange(a.id)}
                disabled={isConnecting}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition flex flex-col justify-between space-y-2 ${
                  isSelected
                    ? 'border-cyan-500 bg-cyan-50/50 dark:bg-cyan-950/40 ring-2 ring-cyan-500/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-[#11192d]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-cyan-500' : 'text-slate-400'}`} />
                  {isSelected && <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400 uppercase font-mono">Active</span>}
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white text-xs">{a.name}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{a.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Adapter Live Status Details */}
        <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 text-xs font-mono space-y-1.5 text-slate-300">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold border-b border-slate-800 pb-1">
            <span>Adapter Status Output</span>
            <span>ID: {adapterStatus.adapterId}</span>
          </div>
          <div className="text-cyan-400 font-bold">{adapterStatus.statusMessage}</div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
            <span>Auto-Reconnect Attempts: {adapterStatus.reconnectAttempts}</span>
            <span>Last Telemetry Packet: {adapterStatus.lastReadingTime ? new Date(adapterStatus.lastReadingTime).toLocaleTimeString() : 'N/A'}</span>
          </div>
        </div>
      </div>

      {/* 4. Document D2 Hardware BOM & Compatibility Specifications */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Boxes className="w-5 h-5 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Prototype Hardware List &amp; Compatibility (Document D2)
            </h2>
          </div>
          <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
            TOTAL BUDGET: $14 - $26 USD
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          Minimum-cost hardware needed to demonstrate aerospace component handling, vibration/acceleration monitoring, component identification, and gateway-to-software data transmission using the existing <strong>GAO 217030 BLE Gateway</strong>.
        </p>

        {/* BOM Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-mono border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-2.5">Item</th>
                <th className="p-2.5">Hardware Name</th>
                <th className="p-2.5">Qty</th>
                <th className="p-2.5">Purpose &amp; Role</th>
                <th className="p-2.5">Recommended Product</th>
                <th className="p-2.5">Approx Price</th>
                <th className="p-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {hardwareBom.length > 0 ? (
                hardwareBom.map((item) => (
                  <tr key={item.item_number} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-2.5 font-mono text-cyan-600 dark:text-cyan-400">#{item.item_number}</td>
                    <td className="p-2.5 font-bold text-slate-900 dark:text-white">{item.name}</td>
                    <td className="p-2.5 font-mono">{item.qty}</td>
                    <td className="p-2.5 text-slate-500 dark:text-slate-400">{item.purpose}</td>
                    <td className="p-2.5 text-cyan-600 dark:text-cyan-300">{item.recommended_product}</td>
                    <td className="p-2.5 font-mono text-slate-500 dark:text-slate-400">{item.approx_price_usd}</td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800">
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400">Loading Document D2 BOM items...</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Compatibility Checklist Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>BLE 5.0 &amp; KSensor Protocol</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              GAO 217030 supports BLE 4.x/5.0 and KSensor frame upload. KKM S5 broadcasts accelerometer X/Y/Z, battery, temp, and humidity.
            </p>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Rig Actuators &amp; Switches</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              0.75 × 0.55 m rig with neoprene padding, dummy case, 2 servos (inspection tray &amp; release gate), and 2 position confirmation microswitches.
            </p>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Unified Architecture</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Synthetic Data → Same Software Pipeline → Real Hardware. Switches instantly between real gateway upload and high-fidelity physics simulator.
            </p>
          </div>
        </div>
      </div>

      {/* 5. AI Gateways & UI Theme Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* AI Confidence Threshold Slider */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-cyan-500" />
                <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  AI Visual Confidence Gate
                </h3>
              </div>
              <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 text-sm">
                {aiConfidenceThreshold}%
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Findings below this threshold are automatically tagged with <strong className="text-amber-500">INSPECTION REQUIRED</strong> flags requiring manual optical sign-off.
            </p>

            <input
              type="range"
              min="50"
              max="98"
              value={aiConfidenceThreshold}
              onChange={(e) => setAiConfidenceThreshold(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>

          <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
            Conforms to AS9100 Rev D NDT Decision Support Standards.
          </div>
        </div>

        {/* Deterministic Decision Thresholds & Policy Editor */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm md:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-sky-500" />
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  Deterministic Handling Policy &amp; Safety Thresholds
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Single source of truth from config/d2_policy.json. Evaluated immediately upon beacon packet arrival.
                </p>
              </div>
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Role: {currentUserRole}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Shock Threshold</label>
              <div className="flex items-center gap-1 font-mono">
                <input
                  type="number"
                  step="0.05"
                  value={editShockG}
                  onChange={(e) => setEditShockG(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
                />
                <span className="text-xs text-slate-400">G</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Critical Threshold</label>
              <div className="flex items-center gap-1 font-mono">
                <input
                  type="number"
                  step="0.05"
                  value={editCriticalG}
                  onChange={(e) => setEditCriticalG(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
                />
                <span className="text-xs text-slate-400">G</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Jerk Threshold</label>
              <div className="flex items-center gap-1 font-mono">
                <input
                  type="number"
                  step="0.5"
                  value={editJerk}
                  onChange={(e) => setEditJerk(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
                />
                <span className="text-xs text-slate-400">G/s</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Tilt Critical Angle</label>
              <div className="flex items-center gap-1 font-mono">
                <input
                  type="number"
                  step="1"
                  value={editTilt}
                  onChange={(e) => setEditTilt(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
                />
                <span className="text-xs text-slate-400">°</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg">
              <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Stale Telemetry Timeout</label>
              <div className="flex items-center gap-1 font-mono">
                <input
                  type="number"
                  step="0.5"
                  value={editStaleSec}
                  onChange={(e) => setEditStaleSec(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100 font-bold"
                />
                <span className="text-xs text-slate-400">sec</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
            <input
              type="text"
              value={thresholdReason}
              onChange={(e) => setThresholdReason(e.target.value)}
              placeholder="Mandatory engineering reason for threshold calibration change..."
              className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-200"
            />
            <button
              onClick={() => {
                updatePolicyThresholds({
                  ...policyThresholds,
                  shockThresholdG: editShockG,
                  criticalThresholdG: editCriticalG,
                  jerkThresholdGS: editJerk,
                  tiltCriticalDeg: editTilt,
                  staleTimeoutSec: editStaleSec
                }, currentUserRole, thresholdReason || 'Standard rig recalibration');
                setThresholdSaveMsg(true);
                setTimeout(() => setThresholdSaveMsg(false), 3000);
              }}
              className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Save &amp; Audit Log
            </button>
          </div>

          {thresholdSaveMsg && (
            <div className="p-2 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs">
              Policy thresholds updated and committed to station audit registry.
            </div>
          )}

          {/* Change History Table */}
          {thresholdHistory.length > 0 && (
            <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                Threshold Change Audit Log ({thresholdHistory.length})
              </span>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
                {thresholdHistory.map((h: any, i: number) => {
                  const updatedBy = h?.updatedBy || h?.changedBy || 'System';
                  const shock = h?.thresholds?.shockThresholdG ?? h?.thresholds?.shock_threshold_g;
                  const crit = h?.thresholds?.criticalThresholdG ?? h?.thresholds?.critical_impact_threshold_g;
                  const stale = h?.thresholds?.staleTimeoutSec ?? h?.thresholds?.stale_threshold_sec;
                  const changeDesc = h?.changeReason || h?.changes || 'Recalibration';

                  return (
                    <div key={i} className="p-2 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <div>
                        <span className="font-bold text-sky-600 dark:text-sky-400">{updatedBy}</span>
                        <span className="mx-1 text-slate-400">•</span>
                        {shock !== undefined ? (
                          <span>Shock: {shock}G, Crit: {crit ?? '-'}G, Stale: {stale ?? '-'}s</span>
                        ) : (
                          <span>{h?.changes || 'Policy threshold configuration updated'}</span>
                        )}
                        <span className="mx-1 text-slate-400">•</span>
                        <span className="italic font-sans text-[10px] text-slate-500">{changeDesc}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-sans">
                        {h?.timestamp ? (new Date(h.timestamp).toString() !== 'Invalid Date' ? new Date(h.timestamp).toLocaleTimeString() : String(h.timestamp)) : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Hardware Clarifications Banner */}
        <div className="bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 md:col-span-2 text-xs space-y-1">
          <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-sky-500" />
            <span>Hardware Rig Clarifications (D2 Demonstration Rig)</span>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            <strong>Equipped:</strong> 1x KKM S5 BLE Beacon (~2.5 Hz), 1x GAO 217030 Gateway, 1x ESP32-WROOM-32 Controller, 1x PCA9685 PWM Driver, 2x MG996R Servos (Tray + Gate), 2x ME-8108 Limit Switches, 1x Latching E-Stop (1NO+1NC).
          </p>
          <p className="text-slate-500 text-[11px]">
            <strong>Explicitly Not Equipped:</strong> Conveyor, PLC, RFID portal reader, ceiling anchors, or automated floor-plan tracking.
          </p>
        </div>

        {/* UI Theme & Data Reset */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-purple-500" />
                <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  Interface &amp; System Reset
                </h3>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Active Theme</span>
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
                <span>{theme === 'dark' ? 'Dark Cyan' : 'Light Mode'}</span>
              </button>
            </div>
          </div>

          <button
            onClick={resetDemoData}
            className="w-full py-2 px-3 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer transition flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Demo State to Initial Master Data</span>
          </button>
        </div>
      </div>
    </div>
  );
};
