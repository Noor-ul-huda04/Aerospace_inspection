import React, { useState } from 'react';
import { useAerospace } from '../../context/AerospaceContext';
import { StationStatusBanner } from './StationStatusBanner';
import { HardwarePipelineStatus } from './HardwarePipelineStatus';
import { LiveGForceTelemetryChart } from './LiveGForceTelemetryChart';
import { ActuatorVerificationPanel } from './ActuatorVerificationPanel';
import { StationControls } from './StationControls';
import { BeaconHealthPanel } from './BeaconHealthPanel';
import { InspectorClearanceModal } from './InspectorClearanceModal';
import { HardwareSetupWizardModal } from './HardwareSetupWizardModal';
import { CalibrationModal } from './CalibrationModal';

export const StationView: React.FC = () => {
  const [showClearanceModal, setShowClearanceModal] = useState(false);
  const [showWizardModal, setShowWizardModal] = useState(false);
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Master Status Banner */}
      <StationStatusBanner 
        onOpenClearanceModal={() => setShowClearanceModal(true)} 
      />

      {/* 2. 6-Stage Hardware Interlock Pipeline */}
      <HardwarePipelineStatus />

      {/* 3. Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Live Telemetry & Primary Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <LiveGForceTelemetryChart />
          <StationControls 
            onOpenClearanceModal={() => setShowClearanceModal(true)}
            onOpenCalibrationModal={() => setShowCalibrationModal(true)}
            onOpenWizardModal={() => setShowWizardModal(true)}
          />
        </div>

        {/* Right Column: Actuator Verification & Beacon Registry (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <ActuatorVerificationPanel />
          <BeaconHealthPanel />
        </div>
      </div>

      {/* Modals */}
      <InspectorClearanceModal 
        isOpen={showClearanceModal}
        onClose={() => setShowClearanceModal(false)}
      />

      <HardwareSetupWizardModal 
        isOpen={showWizardModal}
        onClose={() => setShowWizardModal(false)}
      />

      <CalibrationModal 
        isOpen={showCalibrationModal}
        onClose={() => setShowCalibrationModal(false)}
      />
    </div>
  );
};
