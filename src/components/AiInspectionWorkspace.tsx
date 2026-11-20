import React, { useState, useRef, useEffect } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import {
  AerospaceComponent,
  InspectionRecord,
  InspectionFinding,
  FindingSeverity,
} from '../types/aerospace';
import {
  ScanSearch,
  Upload,
  Sparkles,
  CheckCircle2,
  GitCompare,
  FileCheck2,
  Image as ImageIcon,
} from 'lucide-react';
import { inspectComponentWithGemini, compareWithReferenceGemini, InspectResult } from '../services/geminiService';
import { ReferenceComparison } from '../types/inspectionSchema';

export const AiInspectionWorkspace: React.FC = () => {
  const {
    operatingMode,
    components,
    selectedComponentForInspection,
    setSelectedComponentForInspection,
    addInspectionRecord,
    updateComponentStatus,
    currentUserRole,
    aiConfidenceThreshold,
    setAiConfidenceThreshold,
  } = usePhysicalAi();

  const [activeComp, setActiveComp] = useState<AerospaceComponent | null>(
    selectedComponentForInspection || components[0] || null
  );

  const [mode, setMode] = useState<'standard' | 'compare'>('standard');
  const [currentImageUri, setCurrentImageUri] = useState<string>(
    activeComp?.imageUri || activeComp?.image || ''
  );
  const [referenceImageUri, setReferenceImageUri] = useState<string>(
    activeComp?.imageUri || activeComp?.image || ''
  );

  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectionResult, setInspectionResult] = useState<InspectResult | null>(null);
  const [comparisonResult, setComparisonResult] = useState<ReferenceComparison | null>(null);

  const [findingsDecisions, setFindingsDecisions] = useState<Record<string, 'Confirmed' | 'Dismissed'>>({});
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [finalDisposition, setFinalDisposition] = useState<
    'Approved' | 'Quarantine' | 'Rework Required' | 'Pending Review'
  >('Approved');
  const [signOffComplete, setSignOffComplete] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleComponentSelect = (comp: AerospaceComponent) => {
    setActiveComp(comp);
    setSelectedComponentForInspection(comp);
    setCurrentImageUri(comp.imageUri || comp.image || '');
    setReferenceImageUri(comp.imageUri || comp.image || '');
    setInspectionResult(null);
    setComparisonResult(null);
    setSignOffComplete(false);
  };

  useEffect(() => {
    if (selectedComponentForInspection && selectedComponentForInspection.id !== activeComp?.id) {
      handleComponentSelect(selectedComponentForInspection);
    } else if (!activeComp && components.length > 0) {
      handleComponentSelect(components[0]);
    } else if (activeComp && components.length === 0 && operatingMode === 'live') {
      setActiveComp(null);
      setCurrentImageUri('');
      setReferenceImageUri('');
    }
  }, [selectedComponentForInspection, components, operatingMode]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, isReference = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const b64 = uploadEvent.target?.result as string;
      if (isReference) {
        setReferenceImageUri(b64);
      } else {
        setCurrentImageUri(b64);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunAiInspection = async () => {
    if (!currentImageUri) return;
    setIsInspecting(true);
    setSignOffComplete(false);
    try {
      const result = await inspectComponentWithGemini({
        image: currentImageUri,
        partNumber: activeComp?.partNumber || 'UNREGISTERED-PART',
        partName: activeComp?.name || 'Uploaded Inspection Image',
        material: activeComp?.material || activeComp?.materialAlloy || 'Aerospace Alloy',
        spec: activeComp?.specifications || 'D2 Optical & Custody Protocol',
        userThreshold: aiConfidenceThreshold,
      });
      setInspectionResult(result);

      const findingsList = result.findings || [];
      const hasCritical = findingsList.some((f) => f.severity === 'CRITICAL');
      const hasMajor = findingsList.some((f) => f.severity === 'MAJOR');
      if (hasCritical) {
        setFinalDisposition('Quarantine');
      } else if (hasMajor) {
        setFinalDisposition('Rework Required');
      } else {
        setFinalDisposition('Approved');
      }
    } finally {
      setIsInspecting(false);
    }
  };

  const handleRunCompareReference = async () => {
    if (!currentImageUri || !referenceImageUri) return;
    setIsInspecting(true);
    try {
      const result = await compareWithReferenceGemini({
        referenceImage: referenceImageUri,
        currentImage: currentImageUri,
        partNumber: activeComp?.partNumber || 'UNREGISTERED-PART',
        partName: activeComp?.name || 'Uploaded Inspection Image',
      });
      setComparisonResult(result);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleSignOffDisposition = () => {
    if (!inspectionResult || !activeComp) return;

    const recordFindings: InspectionFinding[] = (inspectionResult.findings || []).map((f, i) => ({
      id: f.id || `find-${i}`,
      type: f.type,
      confidence: f.confidence,
      bbox: f.bbox,
      sizeMm: f.estimatedSizeMm || 1.0,
      severity: f.severity as FindingSeverity,
      description: f.description,
      inspectorDecision: findingsDecisions[f.id || `find-${i}`] || 'Confirmed',
    }));

    const record: InspectionRecord = {
      id: `INSP-${Date.now().toString().slice(-6)}`,
      componentId: activeComp.id,
      partNumber: activeComp.partNumber,
      serialNumber: activeComp.serialNumber,
      type: 'Visual Inspection',
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      aiResult: inspectionResult.overallResult === 'NORMAL' ? 'Normal' : 'Anomaly Detected',
      humanResult: finalDisposition === 'Quarantine' ? 'Quarantined' : finalDisposition,
      inspector: currentUserRole,
      status:
        finalDisposition === 'Approved'
          ? 'Completed'
          : finalDisposition === 'Quarantine'
          ? 'Quarantined'
          : 'Pending Review',
      imageUri: currentImageUri,
      findings: recordFindings,
      notes: inspectorNotes,
    };

    addInspectionRecord(record);

    const compStatus =
      finalDisposition === 'Approved'
        ? 'Approved'
        : finalDisposition === 'Quarantine'
        ? 'Quarantine'
        : finalDisposition === 'Rework Required'
        ? 'Rework'
        : 'In Inspection';
    updateComponentStatus(
      activeComp.id,
      compStatus,
      `Visual Inspection completed: ${finalDisposition}. Notes: ${inspectorNotes}`
    );

    setSignOffComplete(true);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Top Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ScanSearch className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              AI Visual Inspection &amp; Metrology Workspace
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Optical surface defect identification, reference deviation comparison, and mandatory human inspector sign-off (D2 Optical &amp; Custody Protocol).
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setMode('standard')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                mode === 'standard' ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Standard AI Scan
            </button>
            <button
              onClick={() => setMode('compare')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition flex items-center gap-1.5 ${
                mode === 'compare' ? 'bg-purple-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>Compare to Reference</span>
            </button>
          </div>
        </div>
      </div>

      {/* Part Selector Bar */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Active Component:</span>
          {components.length === 0 ? (
            <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-500 font-mono">
              {operatingMode === 'live' ? 'No live components registered (upload an image below)' : 'No components available'}
            </span>
          ) : (
            <select
              value={activeComp?.id || ''}
              onChange={(e) => {
                const found = components.find((c) => c.id === e.target.value);
                if (found) handleComponentSelect(found);
              }}
              className="bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
            >
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.partNumber} - {c.name} ({c.serialNumber})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-6 text-slate-600 dark:text-slate-400 text-xs">
          <div>
            Material:{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {activeComp?.material || activeComp?.materialAlloy || '--'}
            </span>
          </div>
          <div>
            Status:{' '}
            <span className="font-semibold text-cyan-600 dark:text-cyan-400">{activeComp?.status || '--'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span>AI Sensitivity:</span>
            <input
              type="range"
              min="50"
              max="95"
              value={aiConfidenceThreshold}
              onChange={(e) => setAiConfidenceThreshold(Number(e.target.value))}
              className="w-20 h-1 bg-slate-300 dark:bg-slate-700 rounded-lg cursor-pointer accent-cyan-500"
            />
            <span className="font-mono font-bold text-slate-900 dark:text-white">{aiConfidenceThreshold}%</span>
          </div>
        </div>
      </div>

      {/* Workspace Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Image Viewer & Overlay */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-cyan-500" />
                Optical Image Capture &amp; Detection Overlay
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => handleFileUpload(e, false)}
                  accept="image/*"
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg cursor-pointer transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Image</span>
                </button>
              </div>
            </div>

            <div className="relative mt-4 bg-slate-100 dark:bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 aspect-4/3 flex items-center justify-center">
              {currentImageUri ? (
                <img
                  src={currentImageUri}
                  alt={activeComp?.name || 'Inspection image'}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-6 space-y-2">
                  <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a component image to run optical AI inspection.
                  </p>
                </div>
              )}

              {inspectionResult &&
                (inspectionResult.findings || []).map((finding, idx) => {
                  const confPercent = Math.round(finding.confidence * 100);
                  const isLowConfidence = confPercent < aiConfidenceThreshold;
                  const isCritical = finding.severity === 'CRITICAL';
                  const isMajor = finding.severity === 'MAJOR';

                  const borderColor = isCritical ? 'border-rose-500' : isMajor ? 'border-amber-500' : 'border-cyan-400';
                  const bgColor = isCritical ? 'bg-rose-500/20' : isMajor ? 'bg-amber-500/20' : 'bg-cyan-500/20';

                  return (
                    <div
                      key={idx}
                      style={{
                        left: `${finding.bbox.x}%`,
                        top: `${finding.bbox.y}%`,
                        width: `${finding.bbox.w}%`,
                        height: `${finding.bbox.h}%`,
                      }}
                      className={`absolute border-2 ${borderColor} ${bgColor} rounded transition-all group cursor-pointer hover:ring-2 hover:ring-white`}
                    >
                      <div
                        className={`absolute -top-6 left-0 px-2 py-0.5 text-[10px] font-bold rounded whitespace-nowrap text-white ${
                          isCritical ? 'bg-rose-600' : isMajor ? 'bg-amber-600' : 'bg-cyan-600'
                        }`}
                      >
                        {finding.type} ({confPercent}%)
                        {isLowConfidence && (
                          <span className="ml-1 text-amber-200 font-extrabold uppercase">[INSPECTION REQUIRED]</span>
                        )}
                      </div>
                    </div>
                  );
                })}

              {isInspecting && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center space-y-3">
                  <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-mono font-bold text-cyan-300">Visual metrology scan in progress...</p>
                </div>
              )}
            </div>
          </div>

          {/* Action Trigger Buttons */}
          <div className="pt-4 flex items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500">D2 Optical &amp; Custody Protocol</span>
            {mode === 'standard' ? (
              <button
                onClick={handleRunAiInspection}
                disabled={isInspecting || !currentImageUri}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>Run Visual AI Scan</span>
              </button>
            ) : (
              <button
                onClick={handleRunCompareReference}
                disabled={isInspecting || !currentImageUri || !referenceImageUri}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-50"
              >
                <GitCompare className="w-4 h-4" />
                <span>Compare Against Reference</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Column: AI Analysis, Findings, and Human Disposition */}
        <div className="lg:col-span-5 space-y-6">
          {!inspectionResult && !comparisonResult && (
            <div className="bg-white dark:bg-[#0c1322] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center space-y-2">
              <ScanSearch className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select or upload a component image and run an optical AI scan to review surface findings and sign off inspection disposition.
              </p>
            </div>
          )}

          {inspectionResult && (
            <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
                  AI Inspection Assessment
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                    inspectionResult.overallResult === 'NORMAL'
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                      : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                  }`}
                >
                  {inspectionResult.overallResult}
                </span>
              </div>

              <div className="p-2.5 bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/80 rounded-lg flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 text-cyan-800 dark:text-cyan-300 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Recommendation — Requires Inspector Sign-Off</span>
                </div>
                <div className="text-slate-500 font-mono">
                  {Math.round((inspectionResult.confidence || 0.9) * 100)}%
                </div>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
                {inspectionResult.reasoning}
              </p>

              <div className="space-y-2 pt-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-200">
                  Detected Surface Findings ({(inspectionResult.findings || []).length}):
                </span>

                {!inspectionResult.findings || inspectionResult.findings.length === 0 ? (
                  <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-500">
                    No visual surface anomalies detected.
                  </div>
                ) : (
                  (inspectionResult.findings || []).map((f, i) => (
                    <div
                      key={f.id || i}
                      className="p-3 bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-800 rounded-lg space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{f.type}</span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              f.severity === 'CRITICAL'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : f.severity === 'MAJOR'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                            }`}
                          >
                            {f.severity}
                          </span>
                          <span className="font-mono text-slate-500">{f.estimatedSizeMm} mm</span>
                        </div>
                      </div>

                      <p className="text-slate-600 dark:text-slate-400 text-[11px]">{f.description}</p>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800/80">
                        <span className="text-[10px] text-slate-500">Inspector Verification:</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setFindingsDecisions((p) => ({
                                ...p,
                                [f.id || `find-${i}`]: 'Confirmed',
                              }))
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                              findingsDecisions[f.id || `find-${i}`] === 'Confirmed' ||
                              !findingsDecisions[f.id || `find-${i}`]
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Confirm Finding
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFindingsDecisions((p) => ({
                                ...p,
                                [f.id || `find-${i}`]: 'Dismissed',
                              }))
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                              findingsDecisions[f.id || `find-${i}`] === 'Dismissed'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {comparisonResult && (
            <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 shadow-sm text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <GitCompare className="w-4 h-4 text-purple-400" />
                  Reference Comparison Results
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                    comparisonResult.hasDifferences
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  {comparisonResult.hasDifferences ? 'DEVIATION DETECTED' : 'IDENTICAL TO REFERENCE'}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{comparisonResult.summary}</p>
              <div className="p-3 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/80 rounded-lg">
                <span className="text-slate-500 font-semibold">Recommended Disposition:</span>
                <div className="text-purple-700 dark:text-purple-300 font-bold mt-0.5">
                  {comparisonResult.recommendedDisposition}
                </div>
              </div>
            </div>
          )}

          {inspectionResult && activeComp && (
            <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-emerald-500" />
                  Human Inspector Disposition Sign-Off
                </span>
                <span className="text-xs text-slate-500">
                  Signed by: <strong className="text-slate-900 dark:text-white">{currentUserRole}</strong>
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Final Component Disposition:</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { val: 'Approved', label: 'Release / Pass' },
                    { val: 'Quarantine', label: 'Quarantine (Lock)' },
                    { val: 'Rework Required', label: 'Rework' },
                    { val: 'Pending Review', label: 'Escalate to MRB' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setFinalDisposition(opt.val as any)}
                      className={`p-2 rounded-lg border text-xs font-bold text-center cursor-pointer transition ${
                        finalDisposition === opt.val
                          ? 'bg-cyan-600 text-white border-cyan-600 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Inspector Certification Notes:</label>
                <textarea
                  rows={2}
                  value={inspectorNotes}
                  onChange={(e) => setInspectorNotes(e.target.value)}
                  placeholder="Record D2 optical inspection observations and handling review notes..."
                  className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500 text-xs"
                />
              </div>

              {signOffComplete ? (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-lg text-emerald-800 dark:text-emerald-300 text-xs font-bold text-center flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>Disposition Signed &amp; Recorded to Audit Ledger</span>
                </div>
              ) : (
                <button
                  onClick={handleSignOffDisposition}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>Authorize &amp; Sign Off Disposition ({finalDisposition})</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
