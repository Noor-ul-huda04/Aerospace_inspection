import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { Sliders, X, CheckCircle2, RotateCcw } from 'lucide-react';

interface CalibrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CalibrationModal: React.FC<CalibrationModalProps> = ({ isOpen, onClose }) => {
  const { 
    calibrationBaseline, 
    calibrateBaseline, 
    latestFeatures 
  } = useAerospace();

  const [calibrating, setCalibrating] = useState(false);
  const [calibSuccess, setCalibSuccess] = useState(false);

  if (!isOpen) return null;

  const handleCapture = () => {
    setCalibrating(true);
    setCalibSuccess(false);
    setTimeout(() => {
      calibrateBaseline();
      setCalibrating(false);
      setCalibSuccess(true);
      setTimeout(() => setCalibSuccess(false), 3000);
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/10 border border-sky-500/20 rounded-lg text-sky-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">Resting Baseline Calibration</h2>
              <p className="text-xs text-slate-400">D2 Padded Rig Zero & Orientation Calibration</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Ensure the dummy foam-lined case is stationary on the Neoprene padded surface. Calibrating stores the 1.00g gravitational vector reference and zero dynamic acceleration offsets.
        </p>

        {/* Current Calibration Values */}
        <div className="grid grid-cols-2 gap-3 p-4 bg-slate-950 border border-slate-800 rounded-xl">
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Zero Offset</span>
            <div className="text-sm font-mono font-bold text-slate-100">
              {calibrationBaseline.zeroOffsetG >= 0 ? '+' : ''}{calibrationBaseline.zeroOffsetG.toFixed(3)} G
            </div>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Resting Gravity</span>
            <div className="text-sm font-mono font-bold text-emerald-400">
              {calibrationBaseline.restingMagnitudeG.toFixed(3)} G
            </div>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Pitch Reference</span>
            <div className="text-sm font-mono font-bold text-slate-100">
              {calibrationBaseline.pitchBaselineDeg.toFixed(1)}°
            </div>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Roll Reference</span>
            <div className="text-sm font-mono font-bold text-slate-100">
              {calibrationBaseline.rollBaselineDeg.toFixed(1)}°
            </div>
          </div>
        </div>

        {calibSuccess && (
          <div className="p-3 bg-emerald-950/60 border border-emerald-800 rounded-lg text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Resting zero baseline successfully captured and saved.</span>
          </div>
        )}

        <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 text-xs font-semibold rounded-lg border dark:border-slate-700 transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCapture}
            disabled={calibrating}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg border border-sky-400 flex items-center gap-1.5 transition-colors shadow-md disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${calibrating ? 'animate-spin' : ''}`} />
            {calibrating ? 'Sampling Sensors...' : 'Capture Resting Baseline'}
          </button>
        </div>
      </div>
    </div>
  );
};
