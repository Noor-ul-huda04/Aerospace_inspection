import React, { useState } from 'react';
import { useAerospace } from '../context/AerospaceContext';
import { Camera, RefreshCw, CheckCircle2, AlertTriangle, XCircle, ShieldCheck, Play, VideoOff } from 'lucide-react';

export const CameraView: React.FC = () => {
  const {
    cameraStatus,
    latestCameraInspection,
    refreshCameraStatus,
    configureCamera,
    captureCameraReference,
    runCameraInspection,
  } = useAerospace();

  const [loading, setLoading] = useState(false);
  const [scenario, setScenario] = useState<string>(cameraStatus?.simulated_scenario || 'PASS');
  const [sourceType, setSourceType] = useState<string>(cameraStatus?.source || 'SIMULATED');
  const [message, setMessage] = useState<string | null>(null);

  const previewFrame = cameraStatus?.latest_preview_frame || latestCameraInspection?.frames?.[0];
  const refFrame = cameraStatus?.reference_frame;
  const isOnline = cameraStatus?.camera_online ?? true;

  const handleCaptureRef = async () => {
    try {
      setLoading(true);
      setMessage(null);
      await captureCameraReference();
      await refreshCameraStatus();
      setMessage('Session reference frame captured successfully.');
    } catch (err: any) {
      setMessage(`Failed to capture reference frame: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRunInspect = async () => {
    try {
      setLoading(true);
      setMessage(null);
      await runCameraInspection({ scenario_override: scenario });
      await refreshCameraStatus();
      setMessage('Camera inspection sequence completed.');
    } catch (err: any) {
      setMessage(`Camera inspection failed: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSourceChange = async (newSource: string) => {
    try {
      setLoading(true);
      setSourceType(newSource);
      await configureCamera({ source: newSource, camera_online: true });
      await refreshCameraStatus();
      setMessage(`Camera source updated to ${newSource}.`);
    } catch (err: any) {
      setMessage(`Failed to configure source: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  const handleScenarioChange = async (sc: string) => {
    setScenario(sc);
    try {
      await configureCamera({ simulated_scenario: sc, camera_online: sc !== 'OFFLINE' });
      await refreshCameraStatus();
    } catch (err) {
      // ignore
    }
  };

  const decision = latestCameraInspection?.decision || 'PENDING';
  const confidence = latestCameraInspection?.confidence ?? 0.96;
  const quality = latestCameraInspection?.image_quality || 'GOOD';

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Live Camera Inspection Panel</h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
              {sourceType} ({isOnline ? 'ONLINE' : 'OFFLINE'})
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Automated 3-frame surface verification (Parts C1–C5) with SHA-256 hashing and fail-closed interlocks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleCaptureRef}
            disabled={loading}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Capture Reference Frame
          </button>
          <button
            onClick={handleRunInspect}
            disabled={loading}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Run Inspection
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 rounded-lg text-xs text-sky-800 dark:text-sky-300 font-medium">
          {message}
        </div>
      )}

      {/* Why camera is not working helper note */}
      <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-800 dark:text-amber-300 space-y-1">
        <div className="font-semibold flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Troubleshooting Camera Status ("Why camera is not working"):
        </div>
        <p className="text-amber-700 dark:text-amber-400/90 leading-relaxed">
          If the camera feed shows offline or USB capture errors, verify that the source is set to <span className="font-mono font-bold">SIMULATED</span> (which generates valid synthetic inspection frames for demo mode without physical webcam hardware) or check physical USB/IP-CAM connection.
        </p>
        <div className="pt-2 flex items-center gap-2">
          <button
            onClick={() => handleSourceChange('SIMULATED')}
            className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 dark:bg-amber-900 dark:hover:bg-amber-800 text-amber-900 dark:text-amber-200 rounded font-semibold transition cursor-pointer"
          >
            Switch to SIMULATED Mode
          </button>
        </div>
      </div>

      {/* Main Grid: Preview & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Live Frame Preview & Inspector Result */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Camera className="w-4 h-4 text-sky-500" />
                Live Camera Feed & Latest Frames
              </h2>
              <span className="text-xs font-mono text-slate-500">
                {previewFrame?.source_type || 'SIMULATED'} &bull; {previewFrame?.size_bytes ? `${Math.round(previewFrame.size_bytes / 1024)} KB` : '160x120 PNG'}
              </span>
            </div>

            {/* Frame Viewport Container */}
            <div className="aspect-video bg-slate-950 rounded-lg overflow-hidden border border-slate-800 relative flex items-center justify-center">
              {previewFrame?.image_data_url ? (
                <img
                  src={previewFrame.image_data_url}
                  alt="Live Camera Inspection Frame"
                  className="w-full h-full object-contain filter contrast-105"
                />
              ) : (
                <div className="text-center p-6 text-slate-500 space-y-2">
                  <VideoOff className="w-10 h-10 mx-auto opacity-50" />
                  <p className="text-xs">No preview frame loaded. Click "Run Inspection" or capture reference.</p>
                </div>
              )}

              {/* Overlay Badge */}
              <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md px-3 py-1 rounded-md border border-white/10 text-[11px] font-mono text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {previewFrame?.frame_id || 'PREVIEW-ACTIVE'}
              </div>
            </div>

            {/* Frame Metadata & SHA-256 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-slate-400">Captured UTC:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200">{previewFrame?.captured_at_utc || cameraStatus?.timestamp_utc || '--'}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-400">SHA-256:</span>{' '}
                <span className="text-slate-800 dark:text-slate-200">{previewFrame?.sha256 || '---'}</span>
              </div>
            </div>
          </div>

          {/* Inspection Decision Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Inspection Assessment & Confidence
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Decision Result</div>
                <div className="flex items-center gap-2 pt-1">
                  {decision === 'PASS' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                    </span>
                  ) : decision === 'FAIL' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                      <XCircle className="w-3.5 h-3.5" /> FAIL
                    </span>
                  ) : decision === 'UNCERTAIN' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                      <AlertTriangle className="w-3.5 h-3.5" /> UNCERTAIN
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500 font-mono">Pending Inspection</span>
                  )}
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Confidence & Quality</div>
                <div className="text-base font-mono font-bold text-slate-900 dark:text-slate-100 pt-1">
                  {(confidence * 100).toFixed(1)}% <span className="text-xs font-normal text-slate-500 font-sans">({quality})</span>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Auto-Release Gate</div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 pt-1">
                  {latestCameraInspection?.auto_released ? (
                    <span className="text-emerald-600 dark:text-emerald-400">Released (Camera PASS verified)</span>
                  ) : (
                    <span className="text-slate-500">Held in Quarantine / Gate Locked</span>
                  )}
                </div>
              </div>
            </div>

            {latestCameraInspection?.summary && (
              <div className="p-3 bg-slate-100 dark:bg-slate-950 rounded-lg text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold">Summary:</span> {latestCameraInspection.summary}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Configuration & Simulation Scenarios */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xs space-y-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Camera Source & Scenarios</h3>

            {/* Source Switcher */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Camera Source</label>
              <div className="grid grid-cols-3 gap-2">
                {['SIMULATED', 'USB', 'IP_ESP32_CAM'].map((src) => (
                  <button
                    key={src}
                    onClick={() => handleSourceChange(src)}
                    className={`px-3 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      sourceType === src
                        ? 'bg-sky-600 text-white border-sky-600 font-bold'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>
            </div>

            {/* Simulated Scenario Picker */}
            {sourceType === 'SIMULATED' && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Simulation Scenario Test State</label>
                <div className="grid grid-cols-2 gap-2">
                  {['PASS', 'FAIL', 'POOR', 'UNCERTAIN', 'OFFLINE'].map((sc) => (
                    <button
                      key={sc}
                      onClick={() => handleScenarioChange(sc)}
                      className={`px-3 py-2 rounded-lg text-xs font-mono font-medium border transition cursor-pointer ${
                        scenario === sc
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 pt-1">
                  Selecting <span className="font-mono font-bold">FAIL</span> or <span className="font-mono font-bold">POOR</span> simulates surface defects or blur to verify strict fail-closed enforcement.
                </p>
              </div>
            )}

            {/* Reference Frame Status */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">Session Reference Frame</div>
              {refFrame ? (
                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg text-xs font-mono text-slate-600 dark:text-slate-400 space-y-1">
                  <div>ID: {refFrame.frame_id}</div>
                  <div className="truncate">SHA: {refFrame.sha256}</div>
                </div>
              ) : (
                <div className="text-xs text-amber-600 dark:text-amber-400 italic">
                  No reference frame captured yet. Click "Capture Reference Frame" at session start.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
