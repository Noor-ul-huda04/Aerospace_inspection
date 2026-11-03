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
      case 'dashboard':
      case 'handling_monitor':
        return <StationView />;
      case 'components':
        return <ComponentsView />;
      case 'ai_inspection':
        return <AiInspectionWorkspace />;
      case 'events_quarantine':
      case 'quality_review':
      case 'alerts':
        return <EventsQuarantineView />;
      case 'work_orders':
        return <WorkOrdersView />;
      case 'reports':
      case 'audit_reports':
        return <AuditHistoryView />;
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

          <main className="flex-1 p-4 lg:p-6 pb-12">
            {renderActiveView()}
          </main>

          {/* Footer Disclaimer */}
          <footer className="py-2.5 px-4 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-900 text-center text-[11px] text-slate-500 font-sans select-none transition-colors">
            Demonstration system, not a certified aerospace safety system.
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
