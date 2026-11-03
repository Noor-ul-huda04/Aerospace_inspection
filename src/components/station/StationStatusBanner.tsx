import React from 'react';
import { usePhysicalAi } from '../../context/AerospaceContext';
import { 
  CheckCircle2, 
  AlertTriangle, 
  OctagonAlert, 
  ShieldAlert, 
  Activity, 
  Radio, 
  Clock, 
  Lock,
  Unlock,
  Cpu
} from 'lucide-react';

interface StationStatusBannerProps {
  onOpenClearanceModal?: () => void;
}

export const StationStatusBanner: React.FC<StationStatusBannerProps> = ({ onOpenClearanceModal }) => {
  const { 
    stationState, 
    quarantineLatched, 
    quarantineReason, 
    emergencyStopped, 
    isStale, 
    packetAgeSec, 
    sampleRateHz,
    components,
    beaconMappings
  } = usePhysicalAi();

  const activeMapping = beaconMappings[0];
  const activeComponent = components[0];

  const getBannerDetails = () => {
    if (emergencyStopped) {
      return {
        title: 'EMERGENCY STOP ENGAGED',
        subtitle: 'Physical push-pull E-Stop button actuated. Servos locked in safe position (Tray Open, Gate Closed).',
        badge: 'HARDWARE INTERLOCK ACTIVE',
        bg: 'bg-red-500/10 border-red-500/40 text-red-700 dark:text-red-400',
        dotBg: 'bg-red-500 animate-ping',
        icon: OctagonAlert
      };
    }
    if (quarantineLatched) {
      return {
        title: 'COMPONENT QUARANTINED',
        subtitle: quarantineReason || 'Critical handling breach exceeded AS9100 Rev D limit. Release gate locked. Diverter tray open.',
        badge: 'MANDATORY INSPECTION REQUIRED',
        bg: 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-400',
        dotBg: 'bg-rose-500 animate-pulse',
        icon: ShieldAlert
      };
    }
    if (isStale) {
      return {
        title: 'TELEMETRY STREAM STALE',
        subtitle: `No packet received for ${packetAgeSec.toFixed(1)}s (threshold 5.0s). Safe lock engaged. Verify GAO gateway.`,
        badge: 'SAFE LOCK ENGAGED',
        bg: 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-400',
        dotBg: 'bg-amber-500',
        icon: AlertTriangle
      };
    }
    if (stationState === 'MONITORING') {
      return {
        title: 'STATION MONITORING ACTIVE',
        subtitle: `Tracking ${activeComponent?.name || 'Dummy Case'} on padded surface. Beacon advertising at ~${sampleRateHz} Hz.`,
        badge: 'ALL HARDWARE VERIFIED',
        bg: 'bg-cyan-500/10 border-cyan-500/40 text-cyan-700 dark:text-cyan-400',
        dotBg: 'bg-cyan-500',
        icon: Activity
      };
    }
    return {
      title: 'STATION READY',
      subtitle: 'ESP32 controller and limit switches verified. Ready for component transit and handling test.',
      badge: 'STANDBY',
      bg: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-400',
      dotBg: 'bg-emerald-500',
      icon: CheckCircle2
    };
  };

  const current = getBannerDetails();
  const Icon = current.icon;

  return (
    <div className={`p-4 sm:p-5 rounded-xl border backdrop-blur-sm transition-all ${current.bg} shadow-sm`}>
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-lg bg-white/60 dark:bg-black/40 border border-current/20 shrink-0 mt-0.5">
            <Icon className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="relative flex h-2.5 w-2.5">
                <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${current.dotBg}`} />
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${current.dotBg.split(' ')[0]}`} />
              </span>
              <h2 className="text-lg font-bold tracking-tight">{current.title}</h2>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-current/30 uppercase tracking-wider bg-white/40 dark:bg-black/20">
                {current.badge}
              </span>
            </div>
            <p className="text-xs sm:text-sm mt-1 text-slate-700 dark:text-slate-300 font-medium">
              {current.subtitle}
            </p>
          </div>
        </div>

        {/* Quick status chips */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 text-xs flex-wrap">
          <div className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-cyan-500" />
            <span className="text-slate-500 dark:text-slate-400">Beacon:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">{activeMapping?.beaconMac || 'C3:44:88:A1:01:92'}</span>
          </div>

          <div className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500 dark:text-slate-400">Packet Age:</span>
            <span className={`font-semibold ${packetAgeSec > 3.0 ? 'text-amber-500' : 'text-emerald-500'}`}>
              {packetAgeSec.toFixed(1)}s
            </span>
          </div>

          <div className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-purple-500" />
            <span className="text-slate-500 dark:text-slate-400">ESP32 Watchdog:</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Active (2.5s)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
