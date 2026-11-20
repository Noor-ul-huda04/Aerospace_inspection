import React from 'react';
import { AerospaceProvider, useAerospace } from './context/AerospaceContext';
import { Sidebar } from './components/Sidebar';
import { HeaderBar } from './components/HeaderBar';

// Views
import { StationView } from './components/station/StationView';
import { ComponentsView } from './components/ComponentsView';
import { AiInspectionWorkspace } from './components/AiInspectionWorkspace';
import { EventsQuarantineView } from './components/EventsQuarantineView';
import { WorkOrdersView } from './components/WorkOrdersView';
import { AuditHistoryView } from './components/AuditHistoryView';
import { FaultInjectionView } from './components/FaultInjectionView';
import { SettingsView } from './components/SettingsView';

// Modals
import { ComponentDetailModal } from './components/ComponentDetailModal';
import { ComplianceModal } from './components/ComplianceModal';
import { NewScanModal } from './components/NewScanModal';
import { AddComponentModal } from './components/AddComponentModal';
import { AddWorkOrderModal } from './components/AddWorkOrderModal';

export const AppContent: React.FC = () => {
  const { 
    activeTab, 
    viewingComponentModal, 
    setViewingComponentModal,
    viewingComplianceModal,
    setViewingComplianceModal
  } = useAerospace();

  const renderActiveView = () => {
    switch (activeTab) {
      case 'station':
        return <StationView />;
      case 'components':
        return <ComponentsView />;
      case 'ai_inspection':
        return <AiInspectionWorkspace />;
      case 'events_quarantine':
        return <EventsQuarantineView />;
      case 'work_orders':
        return <WorkOrdersView />;
      case 'reports':
        return <AuditHistoryView />;
      case 'fault_injection':
        return <FaultInjectionView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <StationView />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased font-sans transition-colors">
      <div className="flex w-full flex-1 min-h-0">
        {/* Streamlined 6-Item Sidebar */}
        <Sidebar />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <HeaderBar />

          <main className="flex-1 p-4 lg:p-6 pb-8">
            {renderActiveView()}
          </main>

          <footer className="px-4 lg:px-6 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Demonstration design, not a certified aerospace inspection or safety system.
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              D2 Handling Inspection &bull; Acceleration unit: g &bull; Controller heartbeat limit: 5.0s
            </span>
          </footer>
        </div>
      </div>

      {/* Modals */}
      {viewingComponentModal && (
        <ComponentDetailModal
          component={viewingComponentModal}
          onClose={() => setViewingComponentModal(null)}
        />
      )}

      {viewingComplianceModal && (
        <ComplianceModal
          component={viewingComplianceModal}
          onClose={() => setViewingComplianceModal(null)}
        />
      )}

      <NewScanModal />
      <AddComponentModal />
      <AddWorkOrderModal />
    </div>
  );
};

export function App() {
  return (
    <AerospaceProvider>
      <AppContent />
    </AerospaceProvider>
  );
}

export default App;
