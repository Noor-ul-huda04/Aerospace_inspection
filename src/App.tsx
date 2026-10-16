import React from 'react';
import { AerospaceProvider, usePhysicalAi } from './context/AerospaceContext';
import { Sidebar } from './components/Sidebar';
import { HeaderBar } from './components/HeaderBar';

// Core Focused Views
import { DashboardView } from './components/DashboardView';
import { ComponentsView } from './components/ComponentsView';
import { AiInspectionWorkspace } from './components/AiInspectionWorkspace';
import { HandlingMonitorView } from './components/HandlingMonitorView';
import { QuarantineReworkView } from './components/QuarantineReworkView';
import { WorkOrdersView } from './components/WorkOrdersView';
import { AuditHistoryView } from './components/AuditHistoryView';
import { LiveRoomView } from './components/LiveRoomView';
import { SettingsView } from './components/SettingsView';
import { AlertsView } from './components/AlertsView';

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
  } = usePhysicalAi();

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'components':
        return <ComponentsView />;
      case 'ai_inspection':
        return <AiInspectionWorkspace />;
      case 'handling_monitor':
        return <HandlingMonitorView />;
      case 'quality_review':
        return <QuarantineReworkView />;
      case 'work_orders':
        return <WorkOrdersView />;
      case 'audit_reports':
        return <AuditHistoryView />;
      case 'spatial_tracking':
        return <LiveRoomView />;
      case 'settings':
        return <SettingsView />;
      case 'alerts':
        return <AlertsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-[#070b13] text-slate-900 dark:text-slate-100 antialiased font-sans transition-colors">
      <div className="flex w-full flex-1 min-h-0">
        {/* 7-Item Focused Sidebar */}
        <Sidebar />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <HeaderBar />

          <main className="flex-1 p-4 lg:p-6 pb-20">
            {renderActiveView()}
          </main>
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
