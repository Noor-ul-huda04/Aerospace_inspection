import React from 'react';
import { usePhysicalAi } from '../../context/AerospaceContext';
import { 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Clock, 
  Lock, 
  Unlock, 
  ShieldCheck, 
  ToggleRight,
  Info
} from 'lucide-react';
import { ActuatorVerificationStatus } from '../../types/d2Handling';

export const ActuatorVerificationPanel: React.FC = () => {
  const { 
    servoTrayState, 
    servoGateState, 
    trayVerificationStatus, 
    gateVerificationStatus,
    esp32Controller,
    actuateServoTray,
    actuateServoGate,
    quarantineLatched,
    emergencyStopped,
    currentUserRole
  } = usePhysicalAi();

  const getVerificationBadge = (status: ActuatorVerificationStatus) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" /> VERIFIED BY LIMIT SWITCH
          </span>
        );
      case 'COMMANDED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700 animate-pulse">
            <Clock className="w-3.5 h-3.5" /> COMMANDED (IN TRANSIT)
          </span>
        );
      case 'UNVERIFIED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700">
            <AlertTriangle className="w-3.5 h-3.5" /> UNVERIFIED (SWITCH TIMEOUT)
          </span>
        );
      case 'FAULT':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-400 dark:border-red-800">
            <XCircle className="w-3.5 h-3.5" /> FAULT / SWITCH MISMATCH
          </span>
        );
    }
  };

  const isOperatorOrAdmin = currentUserRole === 'Operator' || currentUserRole === 'Administrator' || currentUserRole === 'Quality Inspector';

  return (
    <div className="bg-white dark:bg-[#0d1629] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-purple-500"></span>
            Actuator Verification & Limit Switch Feedback
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Electromechanical confirmation via ME-8108 rotary limit switches. Dashboard animations never count as proof of movement.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 rounded border border-amber-200 dark:border-amber-800">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>Release remains blocked unless verified by limit switches.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Servo 1: Inspection Tray */}
        <div className="p-4 rounded-xl border bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actuator #1</span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Inspection / Diverter Tray
                </h4>
              </div>
              {getVerificationBadge(trayVerificationStatus)}
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
                <span>Hardware:</span>
                <span className="font-mono font-medium text-slate-800 dark:text-slate-200">MG996R Servo (PWM Ch 0)</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
                <span>Physical Position:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {servoTrayState === 'OPEN' ? 'OPEN (90° Divert)' : 'CLOSED (0° Standby)'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
                <span>ME-8108 Limit Switch:</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <ToggleRight className="w-3.5 h-3.5" />
                  {servoTrayState === 'OPEN' ? 'Pin GPIO 21 (Open Contact)' : 'Pin GPIO 21 (Closed Contact)'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Purpose:</span>
                <span className="text-[11px] text-slate-500">Swings open on shock event to divert component to inspection bay.</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 font-medium">Manual Test Actuation:</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => actuateServoTray(true)}
                disabled={!isOperatorOrAdmin || emergencyStopped}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 disabled:opacity-50 transition cursor-pointer"
              >
                Open Tray (90°)
              </button>
              <button
                onClick={() => actuateServoTray(false)}
                disabled={!isOperatorOrAdmin || emergencyStopped}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 disabled:opacity-50 transition cursor-pointer"
              >
                Close Tray (0°)
              </button>
            </div>
          </div>
        </div>

        {/* Servo 2: Release Gate */}
        <div className="p-4 rounded-xl border bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actuator #2</span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Miniature Release Gate
                </h4>
              </div>
              {getVerificationBadge(gateVerificationStatus)}
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
                <span>Hardware:</span>
                <span className="font-mono font-medium text-slate-800 dark:text-slate-200">MG996R Servo (PWM Ch 1)</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
                <span>Physical Position:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {servoGateState === 'OPEN' ? 'OPEN / ALLOWED (90°)' : 'CLOSED / LOCKED (0°)'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60 dark:border-slate-800/60">
                <span>ME-8108 Limit Switch:</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <ToggleRight className="w-3.5 h-3.5" />
                  {servoGateState === 'OPEN' ? 'Pin GPIO 22 (Gate Open Contact)' : 'Pin GPIO 22 (Gate Closed Contact)'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Safety Interlock:</span>
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {quarantineLatched 
                    ? 'BLOCKED: Component Quarantined' 
                    : (emergencyStopped ? 'BLOCKED: Emergency Stop Active' : 'Arm ready for authorized release')}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 font-medium">Gate Position Control:</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => actuateServoGate(true)}
                disabled={!isOperatorOrAdmin || quarantineLatched || emergencyStopped}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition flex items-center gap-1.5 cursor-pointer"
                title={quarantineLatched ? "Blocked by quarantine" : "Open release gate"}
              >
                <Unlock className="w-3.5 h-3.5" /> Open Gate
              </button>
              <button
                onClick={() => actuateServoGate(false)}
                disabled={!isOperatorOrAdmin}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 disabled:opacity-50 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" /> Lock Gate
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
