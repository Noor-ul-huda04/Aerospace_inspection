import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { X, Scan, Radio, Check, Sparkles } from 'lucide-react';

export const NewScanModal: React.FC = () => {
  const { 
    components, 
    setSelectedComponentForInspection, 
    setActiveTab, 
    isNewScanModalOpen,
    setIsNewScanModalOpen
  } = usePhysicalAi();

  const [selectedCompId, setSelectedCompId] = useState(components[0]?.id || '');
  const [isScanning, setIsScanning] = useState(false);

  if (!isNewScanModalOpen) return null;

  const handleTriggerScan = () => {
    setIsScanning(true);
    setTimeout(() => {
      const found = components.find(c => c.id === selectedCompId);
      if (found) {
        setSelectedComponentForInspection(found);
      }
      setIsScanning(false);
      setIsNewScanModalOpen(false);
      setActiveTab('ai_inspection');
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs font-sans text-xs">
      <div className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17]">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-500" />
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase">
              RFID &amp; Optical Scan Trigger
            </span>
          </div>
          <button
            onClick={() => setIsNewScanModalOpen(false)}
            className="text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Select Flight Hardware in Field:
            </label>
            <select
              value={selectedCompId}
              onChange={(e) => setSelectedCompId(e.target.value)}
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#131B2A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.partNumber} - {c.name} ({c.serialNumber})
                </option>
              ))}
            </select>
          </div>

          <p className="text-slate-500 leading-relaxed">
            Interrogates UHF RFID tag and immediately mounts part onto optical turntable for Gemini multimodal inspection.
          </p>

          <div className="pt-2 flex justify-end gap-2">
            <button
              onClick={() => setIsNewScanModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleTriggerScan}
              disabled={isScanning}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold shadow cursor-pointer transition flex items-center gap-2"
            >
              {isScanning ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Interrogate &amp; Inspect</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
