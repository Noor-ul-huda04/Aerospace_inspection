import React from 'react';
import { usePhysicalAi } from '../../context/AerospaceContext';
import { 
  Radio, 
  Network, 
  Cpu, 
  Binary, 
  Cog, 
  ToggleRight, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle,
  ArrowRight
} from 'lucide-react';

export const HardwarePipelineStatus: React.FC = () => {
  const { stationPipeline, isStale, packetAgeSec, esp32Controller } = usePhysicalAi();

  const links = [
    {
      step: 1,
      id: 'beacon',
      title: 'BLE Beacon',
      model: 'KKM S5 / W8',
      rate: '~2.5 Hz Adv',
      status: isStale ? 'WARNING' : 'HEALTHY',
      detail: isStale ? `Packet age ${packetAgeSec.toFixed(1)}s` : 'Signal nominal (-64 dBm)',
      icon: Radio
    },
    {
      step: 2,
      id: 'gateway',
      title: 'BLE Gateway',
      model: 'GAO 217030',
      rate: 'HTTP / MQTT',
      status: 'HEALTHY',
      detail: 'IP: 192.168.1.145 (Bay 1)',
      icon: Network
    },
    {
      step: 3,
      id: 'backend',
      title: 'Rules Engine',
      model: 'Deterministic Physics',
      rate: '<10ms Latency',
      status: 'HEALTHY',
      detail: 'Immediate decision (no AI wait)',
      icon: Binary
    },
    {
      step: 4,
      id: 'controller',
      title: 'Station Controller',
      model: 'ESP32-WROOM-32',
      rate: 'Watchdog 2.5s',
      status: esp32Controller.connected ? 'HEALTHY' : 'FAULT',
      detail: esp32Controller.connected ? 'PCA9685 I2C Bus Active' : 'Controller Timeout',
      icon: Cpu
    },
    {
      step: 5,
      id: 'servos',
      title: 'Servo Actuators',
      model: '2x MG996R Servos',
      rate: 'PWM 50Hz',
      status: esp32Controller.servo1Tray.verificationStatus === 'VERIFIED' ? 'HEALTHY' : 'WARNING',
      detail: 'Tray (0°-90°), Gate (0°-90°)',
      icon: Cog
    },
    {
      step: 6,
      id: 'switches',
      title: 'Limit Switches',
      model: '2x ME-8108',
      rate: 'Hardware NC',
      status: (esp32Controller.switchTray.isClosedTriggered || esp32Controller.switchTray.isOpenTriggered || esp32Controller.switchTray.isClosedContactMade) ? 'HEALTHY' : 'FAULT',
      detail: 'Electromechanical Feedback',
      icon: ToggleRight
    }
  ];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'HEALTHY':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3 h-3" /> VERIFIED
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
            <AlertTriangle className="w-3 h-3" /> STALE / DELAY
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800">
            <XCircle className="w-3 h-3" /> FAULT
          </span>
        );
    }
  };

  return (
    <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
            Hardware Signal Pipeline & Verification Chain
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Strict end-to-end signal integrity: Sensor → Gateway → Decision → Actuation → Limit Switch Confirmation
          </p>
        </div>
        <span className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
          6-Stage Interlock Chain
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {links.map((link, idx) => {
          const Icon = link.icon;
          return (
            <div 
              key={link.id} 
              className="relative p-3.5 rounded-lg border bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 flex flex-col justify-between transition hover:border-cyan-500/50 group"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-7 h-7 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 group-hover:text-cyan-500 transition">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                    Step {link.step}
                  </span>
                </div>

                <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                  {link.title}
                </div>
                <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 mt-0.5">
                  {link.model}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                  {link.detail}
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between">
                <span className="text-[10px] font-mono text-slate-400">
                  {link.rate}
                </span>
                {getStatusBadge(link.status)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
