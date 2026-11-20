import React from 'react';
import { AerospaceComponent } from '../types/aerospace';
import { X, Printer, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';

interface ComplianceModalProps {
  component: AerospaceComponent | null;
  onClose: () => void;
}

export const ComplianceModal: React.FC<ComplianceModalProps> = ({
  component,
  onClose,
}) => {
  if (!component) return null;

  const handlePrint = () => {
    window.print();
  };

  const isApproved = component.status === 'Approved';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-[#0B0F17] border border-slate-700 rounded-lg max-w-4xl w-full text-slate-200 shadow-2xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-[#111827] border-b border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
            <span className="text-sm font-semibold text-slate-100">
              D2 Handling &amp; Custody Record Summary
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="py-1 px-3 bg-white hover:bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-600 text-xs font-mono rounded border flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Export</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-800 dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Record Summary Body */}
        <div className="p-6 space-y-4 text-xs font-mono bg-white text-slate-900 border m-4 rounded">
          <div className="p-2.5 bg-amber-50 border border-amber-400 rounded text-amber-950 font-sans font-semibold text-[11px]">
            Disclaimer: Demonstration rig, not a certified aerospace safety system. Acceleration logs indicate &ldquo;inspection required&rdquo; and never constitute proof of damage or airworthiness.
          </div>

          {/* Top Record Identification */}
          <div className="border border-slate-900 grid grid-cols-2">
            <div className="p-3 border-r border-slate-900">
              <div className="text-[10px] text-slate-600 uppercase">
                1. Station &amp; Test Rig
              </div>
              <div className="text-base font-bold mt-0.5">
                D2 HANDLING INSPECTION STATION #01
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] text-slate-600 uppercase">
                2. Custody Record ID
              </div>
              <div className="text-base font-bold mt-0.5 text-blue-900">
                {`D2-CUSTODY-${component.partNumber.slice(-4)}`}
              </div>
            </div>
          </div>

          {/* Rig & Telemetry Source Info */}
          <div className="border border-slate-900 grid grid-cols-2">
            <div className="p-3 border-r border-slate-900">
              <div className="text-[10px] text-slate-600 uppercase">
                3. Rig Hardware Configuration
              </div>
              <div className="font-semibold text-slate-800 mt-1">
                D2 BENCHMARK RIG (0.75m x 0.55m PADDED SURFACE)
              </div>
              <div className="text-[11px] text-slate-600">
                ESP32-WROOM-32 + PCA9685 + GAO 217030 + KKM S5 (~2.5 Hz low-rate identity)
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] text-slate-600 uppercase">
                4. Lot / Reference
              </div>
              <div className="font-bold text-slate-800 mt-1">
                LOT-{component.lotNumber || '2026-D2'}
              </div>
              <div className="text-[11px] text-slate-600">
                BLE Beacon MAC: {component.bleBeaconMac || 'C3:44:88:A1:01:92'}
              </div>
            </div>
          </div>

          {/* Main Component Record Grid */}
          <table className="w-full border-collapse border border-slate-900 text-left">
            <thead>
              <tr className="bg-slate-100 text-[10px] uppercase border-b border-slate-900">
                <th className="p-2 border-r border-slate-900">5. Item</th>
                <th className="p-2 border-r border-slate-900">6. Description</th>
                <th className="p-2 border-r border-slate-900">7. Part Number</th>
                <th className="p-2 border-r border-slate-900">8. Serial / Batch</th>
                <th className="p-2 border-r border-slate-900">9. Qty</th>
                <th className="p-2">10. Station Status</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-900">
                <td className="p-2 border-r border-slate-900">001</td>
                <td className="p-2 border-r border-slate-900 font-semibold">{component.name}</td>
                <td className="p-2 border-r border-slate-900">{component.partNumber} ({component.drawingRev || 'REV-C'})</td>
                <td className="p-2 border-r border-slate-900 text-blue-900 font-bold">{component.serialNumber}</td>
                <td className="p-2 border-r border-slate-900">1 EA</td>
                <td className="p-2 font-bold">
                  {isApproved ? (
                    <span className="text-emerald-700">HANDLING VERIFIED / ELIGIBLE</span>
                  ) : (
                    <span className="text-red-700">INSPECTION REQUIRED</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Remarks & Traceability */}
          <div className="border border-slate-900 p-3">
            <div className="text-[10px] text-slate-600 uppercase mb-1">
              11. Handling Telemetry &amp; Inspection Notes
            </div>
            <div className="text-[11px] text-slate-800 space-y-1">
              <div>• Test Article Spec: {component.specifications || component.material} ({component.material})</div>
              <div>• Active BLE Identity Beacon: {component.bleBeaconMac || 'C3:44:88:A1:01:92'} (KKM S5 ~2.5 Hz low-rate identity)</div>
              <div>• Deterministic Limits: Peak &ge; 2.5 g, Jerk &ge; 12.0 g/s, Tilt &ge; 45 deg, Stale &gt; 5.0 s</div>
              <div>• Acceleration telemetry is an inspection-required trigger only, not a structural damage measurement.</div>
            </div>
          </div>

          {/* Sign-Off Block */}
          <div className="border border-slate-900 grid grid-cols-2">
            <div className="p-3 border-r border-slate-900">
              <div className="text-[10px] text-slate-600 uppercase">
                12. Rig Custody Scope Notice
              </div>
              <div className="text-[11px] text-slate-700 mt-1">
                Summary of logged 400 Hz handling windows, deterministic limit-switch checks, and operator clearance events for the D2 demonstration station.
              </div>
            </div>
            <div className="p-3 bg-slate-50 flex flex-col justify-between">
              <div>
                <div className="text-[10px] text-slate-600 uppercase">
                  13. Station Custody Operator / Inspector
                </div>
                <div className="font-bold text-slate-900 mt-1">
                  D2 Rig Inspector Sign-Off Log
                </div>
              </div>
              <div className="text-[10px] text-slate-500 mt-2">
                UTC Date: {new Date().toISOString().slice(0, 10)} · Demonstration rig, not a certified aerospace safety system.
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-6 py-3 bg-[#111827] border-t border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-400 font-mono">
            Demonstration rig, not a certified aerospace safety system.
          </span>
          <button
            onClick={onClose}
            className="py-1.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 rounded font-medium transition-colors"
          >
            Close Viewer
          </button>
        </div>
      </div>
    </div>
  );
};
