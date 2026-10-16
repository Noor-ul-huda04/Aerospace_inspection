import React from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { 
  Boxes, 
  ScanSearch, 
  AlertTriangle, 
  Ban, 
  Activity, 
  FileCheck2, 
  ArrowRight, 
  Sparkles, 
  CheckCircle2, 
  ChevronRight,
  TrendingUp,
  ShieldAlert,
  Clock
} from 'lucide-react';

export const DashboardView: React.FC = () => {
  const { 
    components, 
    inspections, 
    quarantineRecords, 
    handlingEvents, 
    alerts, 
    setActiveTab, 
    setSelectedComponentForInspection,
    telemetrySamples,
    currentUserRole,
    operatingMode
  } = usePhysicalAi();

  // 1. Calculate 6 KPIs
  const partsInCustody = components.length;
  const inspectionsToday = inspections.length > 0 ? inspections.length : 3; // Baseline + current
  const aiFlaggedCount = inspections.filter(i => i.aiResult !== 'Normal').length;
  const aiFlagRate = inspections.length > 0 ? Math.round((aiFlaggedCount / inspections.length) * 100) : 25;
  const openQuarantines = quarantineRecords.filter(q => q.status === 'Active' || q.status === 'Rework In Progress').length;
  const handlingIncidents = handlingEvents.filter(h => h.riskLevel === 'CRITICAL' || h.riskLevel === 'MODERATE').length;
  const pendingReviews = components.filter(c => c.status === 'In Inspection' || c.status === 'Quarantine').length;

  // 2. Attention Items - strictly filtered by active operating mode
  const modeQuarantines = operatingMode === 'live'
    ? quarantineRecords.filter(q => q.componentId.startsWith('COMP-LIVE-') || q.partNumber.startsWith('APERTURE-'))
    : quarantineRecords.filter(q => !q.componentId.startsWith('COMP-LIVE-'));

  const modeHandlingEvents = operatingMode === 'live'
    ? handlingEvents.filter(h => h.componentId.startsWith('COMP-LIVE-') || h.partNumber.startsWith('APERTURE-'))
    : handlingEvents.filter(h => !h.componentId.startsWith('COMP-LIVE-'));

  const attentionItems = [
    ...modeQuarantines.filter(q => q.status === 'Active').map(q => ({
      id: q.id,
      title: `Quarantine Lock: ${q.partNumber}`,
      subtitle: q.quarantineReason,
      severity: 'CRITICAL' as const,
      actionTab: 'quality_review' as const,
      timestamp: q.quarantineDate,
    })),
    ...modeHandlingEvents.filter(h => h.riskLevel === 'CRITICAL' && h.status === 'PENDING_REVIEW').map(h => ({
      id: h.id,
      title: `Shock Limit Breached: ${h.partNumber} (${h.peakG}G)`,
      subtitle: `Conveyor sensor registered ${h.peakJerk} G/s jerk. Inspection required.`,
      severity: 'CRITICAL' as const,
      actionTab: 'handling_monitor' as const,
      timestamp: h.timestamp,
    })),
    ...alerts.filter(a => !a.acknowledged && (operatingMode === 'live' ? a.message.includes('Aperture') || a.message.includes('Gateway') || a.message.includes('BC5729') : !a.message.includes('BC5729'))).map(a => ({
      id: a.id,
      title: `${a.severity} Alert: ${a.type}`,
      subtitle: a.message,
      severity: a.severity === 'Critical' ? 'CRITICAL' as const : 'WARNING' as const,
      actionTab: 'handling_monitor' as const,
      timestamp: a.timestamp,
    })),
  ];

  // SVG Chart 1: Vibration & Shock Trend Points
  const chartW = 500;
  const chartH = 130;
  const points = telemetrySamples.map((s, idx) => {
    const x = (idx / Math.max(telemetrySamples.length - 1, 1)) * chartW;
    const clampedG = Math.max(0.5, Math.min(3.0, s.totalG));
    const y = chartH - ((clampedG - 0.5) / 2.5) * chartH;
    return `${x},${y}`;
  }).join(' ');

  // Outcome Counts for Chart 2
  const passCount = components.filter(c => c.status === 'Available' || c.status === 'Approved').length;
  const quarantineCount = components.filter(c => c.status === 'Quarantine').length;
  const reworkCount = components.filter(c => c.status === 'Rework').length;
  const inInspectionCount = components.filter(c => c.status === 'In Inspection').length;
  const totalParts = Math.max(components.length, 1);

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Header */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
              AS9100 Rev D Certified Operations
            </span>
            <span className="text-xs text-slate-500 font-mono">
              Active Role: <strong className="text-slate-900 dark:text-white">{currentUserRole}</strong>
            </span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
            Aerospace Component Quality &amp; Handling Dashboard
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            End-to-end custody tracking, continuous accelerometer telemetry, and Gemini-assisted optical defect discovery.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab('ai_inspection')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Launch Visual Scan</span>
          </button>
        </div>
      </div>

      {/* 6 KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
            <span>Parts in Custody</span>
            <Boxes className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">{partsInCustody}</div>
          <div className="text-[10px] text-slate-500">Tracked in cleanroom</div>
        </div>

        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
            <span>Inspections Today</span>
            <ScanSearch className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">{inspectionsToday}</div>
          <div className="text-[10px] text-slate-500">Optical + receiving</div>
        </div>

        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
            <span>AI Flag Rate</span>
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">{aiFlagRate}%</div>
          <div className="text-[10px] text-slate-500">Referred to human review</div>
        </div>

        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
            <span>Open Quarantines</span>
            <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 font-mono">{openQuarantines}</div>
          <div className="text-[10px] text-slate-500">Locked pending MRB</div>
        </div>

        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
            <span>Handling Incidents</span>
            <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">{handlingIncidents}</div>
          <div className="text-[10px] text-slate-500">Shock &gt; 1.5G events</div>
        </div>

        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
            <span>Pending Reviews</span>
            <FileCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">{pendingReviews}</div>
          <div className="text-[10px] text-slate-500">Awaiting QA sign-off</div>
        </div>
      </div>

      {/* 2 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Real-time Telemetry & Shock Waveform */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Handling Shock &amp; Vibration Trend (G-Force)
              </h2>
            </div>
            <button
              onClick={() => setActiveTab('handling_monitor')}
              className="text-xs text-cyan-600 dark:text-cyan-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Monitor Page</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative bg-slate-950 rounded-lg p-3 border border-slate-800 h-36 flex items-center justify-center overflow-hidden">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-full">
              <line x1="0" y1="26" x2={chartW} y2="26" stroke="#f43f5e" strokeDasharray="4" strokeWidth="1" />
              <text x="10" y="20" fill="#f43f5e" fontSize="9" fontFamily="monospace">Critical Shock Limit 2.0G</text>
              <line x1="0" y1="56" x2={chartW} y2="56" stroke="#f59e0b" strokeDasharray="3" strokeWidth="1" />
              <text x="10" y="50" fill="#f59e0b" fontSize="9" fontFamily="monospace">Warning Limit 1.5G</text>
              <polyline fill="none" stroke="#22d3ee" strokeWidth="2.5" points={points} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>Real-time continuous 50Hz conveyor accelerometer telemetry</span>
            <span className="font-mono text-cyan-500 font-bold">NOMINAL 1.0G BASELINE</span>
          </div>
        </div>

        {/* Chart 2: Component Quality & Disposition Breakdown */}
        <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Inventory Disposition Breakdown
              </h2>
            </div>
            <button
              onClick={() => setActiveTab('components')}
              className="text-xs text-cyan-600 dark:text-cyan-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View Inventory</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bar Visualizer */}
          <div className="space-y-3 pt-2">
            <div>
              <div className="flex justify-between text-xs mb-1 font-semibold">
                <span className="text-emerald-600 dark:text-emerald-400">Approved / Available for Flight Integration</span>
                <span className="font-mono">{passCount} ({Math.round((passCount / totalParts) * 100)}%)</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div style={{ width: `${(passCount / totalParts) * 100}%` }} className="h-full bg-emerald-500 rounded-full" />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1 font-semibold">
                <span className="text-blue-600 dark:text-blue-400">Currently in Inspection Queue</span>
                <span className="font-mono">{inInspectionCount} ({Math.round((inInspectionCount / totalParts) * 100)}%)</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div style={{ width: `${(inInspectionCount / totalParts) * 100}%` }} className="h-full bg-blue-500 rounded-full" />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1 font-semibold">
                <span className="text-rose-600 dark:text-rose-400">Quarantine Locked (MRB Review Required)</span>
                <span className="font-mono">{quarantineCount} ({Math.round((quarantineCount / totalParts) * 100)}%)</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div style={{ width: `${(quarantineCount / totalParts) * 100}%` }} className="h-full bg-rose-500 rounded-full" />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1 font-semibold">
                <span className="text-amber-600 dark:text-amber-400">Rework Bench (Deburring / Coating Touch-up)</span>
                <span className="font-mono">{reworkCount} ({Math.round((reworkCount / totalParts) * 100)}%)</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div style={{ width: `${(reworkCount / totalParts) * 100}%` }} className="h-full bg-amber-500 rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* "Needs Your Attention" Action Queue */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Needs Your Attention ({attentionItems.length})
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Actionable quality decisions and safety triggers
          </span>
        </div>

        {/* Empty State */}
        {attentionItems.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <div className="text-sm font-bold text-slate-900 dark:text-white">All Clear — No Pending Action Items</div>
            <p className="text-xs text-slate-500">
              All flight components are within nominal tolerance envelopes and no unresolved quarantine locks exist.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {attentionItems.map((item, idx) => (
              <div key={idx} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      item.severity === 'CRITICAL' ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300' : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                    }`}>
                      {item.severity}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">{item.title}</span>
                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.timestamp}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 text-xs">{item.subtitle}</p>
                </div>

                <button
                  onClick={() => setActiveTab(item.actionTab)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs cursor-pointer transition shrink-0"
                >
                  <span>Resolve in {item.actionTab.replace('_', ' ').toUpperCase()}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
