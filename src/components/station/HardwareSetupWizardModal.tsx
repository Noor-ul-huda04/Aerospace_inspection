import React, { useState } from 'react';
import { 
  CheckCircle2, 
  Circle, 
  X, 
  ArrowRight, 
  ArrowLeft, 
  Wrench, 
  Radio, 
  Cpu, 
  OctagonAlert, 
  ShieldCheck,
  RotateCcw
} from 'lucide-react';

interface HardwareSetupWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface StepInfo {
  number: number;
  title: string;
  summary: string;
  hardwareItems: string[];
  verificationCriteria: string;
}

const WIZARD_STEPS: StepInfo[] = [
  {
    number: 1,
    title: 'Beacon & Gateway Ingestion',
    summary: 'Verify KKM S5/W8 BLE beacon advertising at ~2.5 Hz and GAO 217030 Gateway webhook connectivity.',
    hardwareItems: ['KKM S5/W8 BLE Beacon', 'GAO 217030 BLE Gateway', '5V Gateway Supply'],
    verificationCriteria: 'Gateway receiving advertising packets, forwarding HTTP POST to /api/station/telemetry/gao-upload without packet drops.'
  },
  {
    number: 2,
    title: 'Component Identity Mapping',
    summary: 'Bind test component ID (dummy foam-lined case) to beacon BLE MAC address.',
    hardwareItems: ['Component Tag / Barcode', 'Beacon MAC Label', 'Station Registry'],
    verificationCriteria: 'Beacon MAC mapped in registry with duplicate protection. Telemetry tagged with component part number.'
  },
  {
    number: 3,
    title: 'Deterministic Rules Engine Validation',
    summary: 'Validate immediate deterministic decision logic (never waits for AI) across safe, moderate, and critical thresholds.',
    hardwareItems: ['Deterministic Rules Core', 'Threshold Config (2.5G critical, 12 G/s jerk, 45° tilt)'],
    verificationCriteria: 'Normal carry maintains ELIGIBLE state; transient shock immediately latches QUARANTINE and commands tray.'
  },
  {
    number: 4,
    title: 'ESP32 Controller & Limit Switches (No Load)',
    summary: 'Power ESP32-WROOM-32 station controller and verify ME-8108 limit switch contact state.',
    hardwareItems: ['ESP32-WROOM-32 Board', '2x ME-8108 Roller Lever Limit Switches', 'GPIO 21 & GPIO 22'],
    verificationCriteria: 'Switch contacts read normally closed (NC) with hardware debounce. State updates verified in controller memory.'
  },
  {
    number: 5,
    title: 'PCA9685 & Servos (Unloaded Linkage)',
    summary: 'Exercise Servo 1 (Tray) and Servo 2 (Gate) through 0° to 90° travel to confirm limit switch contact.',
    hardwareItems: ['PCA9685 I2C PWM Driver', '2x MG996R Metal Gear Servos', 'Fused 5V/6V Power Rail'],
    verificationCriteria: 'Tray travel hits ME-8108 contact (TRAY_OPEN_VERIFIED). Gate travel hits contact (GATE_OPEN_VERIFIED) within 3.0s timeout.'
  },
  {
    number: 6,
    title: 'Dummy Case on Neoprene Padded Surface',
    summary: 'Position the foam-lined dummy aerospace case on the 0.75m x 0.55m guarded test surface and perform resting baseline calibration.',
    hardwareItems: ['Foam-lined Dummy Case', '0.75m x 0.55m Neoprene Pad', 'Rig Enclosure'],
    verificationCriteria: 'Vector magnitude resting at 1.00g ± 0.05g. Zero offset calibrated; roll and pitch baseline angles stored.'
  },
  {
    number: 7,
    title: 'Emergency Stop & Manual Reset Interlock',
    summary: 'Depress physical latching Emergency Stop button (1NO+1NC) and confirm complete actuator safe-lock.',
    hardwareItems: ['Latching E-Stop Button', 'Manual Reset Button', 'GPIO 23 & GPIO 19'],
    verificationCriteria: 'Station immediately switches to E_STOP state, releases gate lock, diverts tray, and refuses all actuation until reset.'
  },
  {
    number: 8,
    title: 'Optional Peripherals (Camera & Barcode)',
    summary: 'Inspect camera alignment and barcode scanner if installed, or mark optional peripherals as unequipped.',
    hardwareItems: ['Optional USB Inspection Camera', 'Optional Barcode Reader', 'Mounting Bracket'],
    verificationCriteria: 'Component label visible in frame or skipped if standard manual entry is utilized for demonstration.'
  }
];

export const HardwareSetupWizardModal: React.FC<HardwareSetupWizardModalProps> = ({ isOpen, onClose }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [stepStatus, setStepStatus] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
    6: false,
    7: false,
    8: false
  });

  if (!isOpen) return null;

  const current = WIZARD_STEPS[currentStep - 1];
  const isPassed = !!stepStatus[currentStep];

  const toggleStep = (stepNum: number) => {
    setStepStatus(prev => ({ ...prev, [stepNum]: !prev[stepNum] }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-2xl w-full p-6 shadow-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/10 border border-sky-500/20 rounded-lg text-sky-400">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">D2 Hardware Rig Setup & Integration Wizard</h2>
              <p className="text-xs text-slate-400">8-Step Sequential Commissioning & Verification Protocol</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-8 gap-1.5">
          {WIZARD_STEPS.map((s) => (
            <button
              key={s.number}
              onClick={() => setCurrentStep(s.number)}
              className={`p-2 rounded-lg text-center border transition-all ${
                s.number === currentStep 
                  ? 'bg-sky-950 border-sky-500 text-sky-300 font-bold ring-2 ring-sky-500/30' 
                  : stepStatus[s.number]
                  ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                  : 'bg-slate-950/60 border-slate-800 text-slate-500'
              }`}
            >
              <div className="text-[10px]">Step</div>
              <div className="text-xs font-mono">{s.number}</div>
            </button>
          ))}
        </div>

        {/* Step Detail Content */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-sky-400 font-semibold">
                Step {current.number} of 8
              </span>
              <h3 className="text-base font-semibold text-slate-100 mt-0.5">{current.title}</h3>
            </div>
            <button
              onClick={() => toggleStep(current.number)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                isPassed 
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-800' 
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {isPassed ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Circle className="w-4 h-4 text-slate-500" />}
              {isPassed ? 'Verified & Passed' : 'Mark Step Passed'}
            </button>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {current.summary}
          </p>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Required Hardware Components:</span>
            <div className="flex flex-wrap gap-2">
              {current.hardwareItems.map((item, idx) => (
                <span key={idx} className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded text-xs text-slate-300 font-mono">
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-lg space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Verification Pass Criteria:</span>
            <p className="text-xs text-slate-300 font-mono">
              {current.verificationCriteria}
            </p>
          </div>
        </div>

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-4">
          <button
            onClick={() => setCurrentStep(prev => Math.max(1, prev - 1))}
            disabled={currentStep === 1}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg border flex items-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous Step
          </button>

          <div className="text-xs text-slate-400 font-mono">
            {Object.values(stepStatus).filter(Boolean).length} of 8 steps verified
          </div>

          {currentStep < 8 ? (
            <button
              onClick={() => setCurrentStep(prev => Math.min(8, prev + 1))}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg border border-sky-400 flex items-center gap-1.5 transition-colors"
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg border border-emerald-400 flex items-center gap-1.5 transition-colors shadow-md"
            >
              <CheckCircle2 className="w-4 h-4" />
              Complete Commissioning
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
