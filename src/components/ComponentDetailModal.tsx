import React, { useState } from 'react';
import { AerospaceComponent } from '../types/aerospace';
import { usePhysicalAi } from '../context/AerospaceContext';
import { 
  X, 
  Boxes, 
  ScanSearch, 
  FileText, 
  ShieldCheck, 
  Calendar, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowRight,
  ExternalLink,
  Printer,
  Radio,
  Clock,
  User
} from 'lucide-react';

interface ComponentDetailModalProps {
  component: AerospaceComponent;
  onClose: () => void;
}

export const ComponentDetailModal: React.FC<ComponentDetailModalProps> = ({
  component,
  onClose,
}) => {
  const { 
    setSelectedComponentForInspection,
    setActiveTab,
    inspections,
    workOrders,
    updateComponentStatus
  } = usePhysicalAi();

  const [activeTab, setActiveTabLocal] = useState<'details' | 'custody' | 'history' | 'ndt_heatmap'>('details');
  const [ndtMethod, setNdtMethod] = useState<'ultrasonic' | 'eddy' | 'mpi'>('ultrasonic');
  const [isScanning, setIsScanning] = useState(false);

  const compInspections = inspections.filter(i => i.componentId === component.id);
  const compWorkOrders = workOrders.filter(w => w.componentId === component.id);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 font-sans">
      <div className="bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-xs">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50 dark:bg-[#11192d]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-600 flex items-center justify-center text-white shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-slate-900 dark:text-white text-base">
                  {component.partNumber}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  component.status === 'Approved' ? 'bg-emerald-600 text-white' :
                  component.status === 'Quarantine' ? 'bg-rose-600 text-white' :
                  component.status === 'Rework' ? 'bg-amber-600 text-white' :
                  'bg-blue-600 text-white'
                }`}>
                  {component.status}
                </span>
              </div>
              <h2 className="text-slate-600 dark:text-slate-300 font-semibold">{component.name}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedComponentForInspection(component);
                setActiveTab('ai_inspection');
                onClose();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-sm cursor-pointer transition"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span>Inspect Part</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Selectors */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-4 text-xs font-semibold">
          <button
            onClick={() => setActiveTabLocal('details')}
            className={`pb-2 border-b-2 cursor-pointer transition ${
              activeTab === 'details' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}
          >
            Engineering Specs
          </button>
          <button
            onClick={() => setActiveTabLocal('ndt_heatmap')}
            className={`pb-2 border-b-2 cursor-pointer transition flex items-center gap-1.5 ${
              activeTab === 'ndt_heatmap' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
            NDT Crack Heatmap
          </button>
          <button
            onClick={() => setActiveTabLocal('custody')}
            className={`pb-2 border-b-2 cursor-pointer transition ${
              activeTab === 'custody' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}
          >
            Chain of Custody ({component.chainOfCustody?.length || 0})
          </button>
          <button
            onClick={() => setActiveTabLocal('history')}
            className={`pb-2 border-b-2 cursor-pointer transition ${
              activeTab === 'history' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}
          >
            Inspections &amp; Work Orders
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3 bg-slate-50 dark:bg-[#11192d] p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                    Physical Metadata
                  </h3>
                  <div className="space-y-1 text-slate-600 dark:text-slate-400">
                    <div>Serial Number: <span className="font-mono font-bold text-slate-900 dark:text-white">{component.serialNumber}</span></div>
                    <div>Lot Number: <span className="font-mono text-slate-900 dark:text-white">{component.lotNumber || 'N/A'}</span></div>
                    <div>Category: <span className="text-slate-900 dark:text-white">{component.category}</span></div>
                    <div>Material: <span className="text-slate-900 dark:text-white">{component.material}</span></div>
                    <div>Specifications: <span className="text-slate-900 dark:text-white">{component.specifications}</span></div>
                    <div>Weight: <span className="text-slate-900 dark:text-white">{component.weightKg} kg</span></div>
                    <div>Current Location: <span className="text-cyan-600 dark:text-cyan-400 font-semibold">{component.currentLocation}</span></div>
                  </div>
                </div>

                <div className="space-y-3 bg-slate-50 dark:bg-[#11192d] p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                    Spatial &amp; Sensor Telemetry
                  </h3>
                  <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
                    <div>UHF RFID EPC Tag: <span className="font-mono text-[10px] text-slate-900 dark:text-white block bg-slate-100 dark:bg-slate-900 p-1 rounded">{component.rfidTagEpc}</span></div>
                    <div>BLE Beacon MAC: <span className="font-mono text-[10px] text-slate-900 dark:text-white block bg-slate-100 dark:bg-slate-900 p-1 rounded">{component.bleBeaconMac}</span></div>
                    <div>Handling Sensitivity: <span className="text-amber-600 dark:text-amber-400 font-semibold">{component.handlingSensitivity}</span></div>
                    <div>Technician: <span className="text-slate-900 dark:text-white">{component.assignedTechnician}</span></div>
                  </div>
                </div>
              </div>

              {/* Photo */}
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 h-52 flex items-center justify-center">
                <img src={component.imageUri} alt={component.name} className="w-full h-full object-contain" />
              </div>
            </div>
          )}

          {activeTab === 'ndt_heatmap' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 dark:bg-[#11192d] p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                    Non-Destructive Testing (NDT) Crack Analysis Heatmap
                  </h3>
                  <p className="text-slate-500 text-[11px]">
                    Visualizing stress concentration gradients and micro-crack defect probability.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                  <button
                    onClick={() => setNdtMethod('ultrasonic')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${ndtMethod === 'ultrasonic' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Ultrasonic C-Scan
                  </button>
                  <button
                    onClick={() => setNdtMethod('eddy')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${ndtMethod === 'eddy' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Eddy Current
                  </button>
                  <button
                    onClick={() => setNdtMethod('mpi')}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${ndtMethod === 'mpi' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Magnetic MPI
                  </button>
                </div>
              </div>

              {/* Heatmap Image Overlay Container */}
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 h-64 flex items-center justify-center">
                <img src={component.imageUri} alt={component.name} className="w-full h-full object-contain opacity-80" />
                
                {/* Synthetic Heatmap Glowing Hotspots */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="absolute w-28 h-28 rounded-full bg-radial from-rose-500/70 via-amber-500/40 to-transparent blur-md animate-pulse"></div>
                  <div className="absolute -translate-x-12 translate-y-8 w-20 h-20 rounded-full bg-radial from-rose-600/80 via-amber-600/50 to-transparent blur-sm animate-ping opacity-75"></div>
                  <div className="absolute translate-x-16 -translate-y-6 w-24 h-24 rounded-full bg-radial from-emerald-500/40 via-cyan-500/20 to-transparent blur-md"></div>
                </div>

                {/* Animated NDT Scan Laser Line */}
                <div className="absolute inset-y-0 w-1 bg-cyan-400 shadow-[0_0_15px_#22d3ee] animate-pulse opacity-90"></div>

                {/* Scan Overlay Badge */}
                <div className="absolute bottom-3 left-3 bg-black/80 backdrop-blur-sm border border-cyan-500/40 px-3 py-1.5 rounded-lg text-cyan-300 font-mono text-[10px] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
                  <span>NDT {ndtMethod.toUpperCase()} SCAN ACTIVE · FREQ: 15MHz · ATTENUATION: 0.84 dB/mm</span>
                </div>
              </div>

              {/* NDT Metrics Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px]">
                <div className="bg-slate-50 dark:bg-[#11192d] p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Defect Risk Probability</div>
                  <div className={`font-mono font-bold text-sm mt-0.5 ${component.status === 'Quarantine' ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {component.status === 'Quarantine' ? '94.2% (CRITICAL)' : '2.1% (NOMINAL)'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-[#11192d] p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Stress Concentration (Kt)</div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white text-sm mt-0.5">2.85</div>
                </div>
                <div className="bg-slate-50 dark:bg-[#11192d] p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">Acoustic Impedance</div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white text-sm mt-0.5">27.3 Mrayl</div>
                </div>
                <div className="bg-slate-50 dark:bg-[#11192d] p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">NDT Inspector signoff</div>
                  <div className="font-mono font-bold text-cyan-600 dark:text-cyan-400 text-[11px] mt-0.5">Marcus Vance (Lv 3)</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'custody' && (
            <div className="space-y-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                Verifiable Custody &amp; Movement Log
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(component.chainOfCustody || []).map((step, idx) => (
                  <div key={idx} className="py-2.5 flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-cyan-100 dark:bg-cyan-950 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                    </div>
                    <div className="space-y-0.5 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{step.action}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{step.timestamp}</span>
                      </div>
                      <div className="text-slate-500">
                        Authorized by: <strong className="text-slate-700 dark:text-slate-300">{step.user}</strong> ({step.role}) | Location: {step.location}
                      </div>
                      {step.notes && <p className="text-slate-400 italic text-[11px]">{step.notes}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-4">
              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2">
                  Inspection Records ({compInspections.length})
                </h4>
                {compInspections.length === 0 ? (
                  <p className="text-slate-500">No inspections logged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {compInspections.map(i => (
                      <div key={i.id} className="p-3 bg-slate-50 dark:bg-[#11192d] rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{i.type} - {i.humanResult}</div>
                          <div className="text-[11px] text-slate-500">By {i.inspector} on {i.date}</div>
                        </div>
                        <span className="text-cyan-600 font-bold">{i.findings.length} findings</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider mb-2">
                  Work Orders ({compWorkOrders.length})
                </h4>
                {compWorkOrders.length === 0 ? (
                  <p className="text-slate-500">No active work orders for this part.</p>
                ) : (
                  <div className="space-y-2">
                    {compWorkOrders.map(w => (
                      <div key={w.id} className="p-3 bg-slate-50 dark:bg-[#11192d] rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{w.title}</div>
                          <div className="text-[11px] text-slate-500">Assigned: {w.assignedTo} | Status: {w.status}</div>
                        </div>
                        <span className="font-mono text-slate-500">{w.priority} Priority</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
