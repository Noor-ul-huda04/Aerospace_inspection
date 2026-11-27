import React from 'react';
import { AerospaceProvider, useAerospace } from './context/AerospaceContext';
import { Sidebar } from './components/Sidebar';
import { HeaderBar } from './components/HeaderBar';

// Views
import { StationView } from './components/station/StationView';
import { ComponentsView } from './components/ComponentsView';
import { EventsQuarantineView } from './components/EventsQuarantineView';
import { AlertsView } from './components/AlertsView';
import { AiInspectionWorkspace } from './components/AiInspectionWorkspace';
import { FaultInjectionView } from './components/FaultInjectionView';
import { SettingsView } from './components/SettingsView';

export const AppContent: React.FC = () => {
  const { activeTab } = useAerospace();

  const renderActiveView = () => {
    switch (activeTab) {
      case 'station':
        return <StationView />;
      case 'components':
        return <ComponentsView />;
      case 'ai_inspection':
        return <AiInspectionWorkspace />;
      case 'events':
        return <EventsQuarantineView />;
      case 'alerts':
        return <AlertsView />;
      case 'settings':
        return <SettingsView />;
      case 'test':
        return <FaultInjectionView />;
      default:
        return <StationView />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased font-sans transition-colors">
      <div className="flex w-full flex-1 min-h-0">
        {/* Sidebar */}
        <Sidebar />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <HeaderBar />

          <main className="flex-1 p-4 lg:p-6 pb-8">
            {renderActiveView()}
          </main>

          <footer className="px-4 lg:px-6 py-2 border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>D2 Aerospace Component Handling Inspection</span>
            <span className="font-mono text-[10px]">
              Unit: g &bull; Controller Heartbeat Limit: 5.0s
            </span>
          </footer>
        </div>
      </div>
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
