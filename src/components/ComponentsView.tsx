import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { ComponentCategory, ComponentStatus } from '../types/aerospace';
import {
  Boxes,
  Search,
  Plus,
  ScanSearch,
  ExternalLink,
  Cpu,
} from 'lucide-react';

export const ComponentsView: React.FC = () => {
  const {
    operatingMode,
    components,
    setSelectedComponentForInspection,
    setViewingComponentModal,
    setActiveTab,
    setIsAddComponentModalOpen,
  } = usePhysicalAi();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  const categories: ComponentCategory[] = [
    'Propulsion & Turbomachinery',
    'Aerostructures & Spars',
    'Flight Hydraulics & Actuation',
    'Avionics & Sensors',
  ];

  const statuses: ComponentStatus[] = [
    'Available',
    'In Inspection',
    'Approved',
    'Quarantine',
    'Rework',
  ];

  const filtered = components.filter((c) => {
    const mat = c.material || c.materialAlloy || '';
    const matchSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.partNumber.toLowerCase().includes(search.toLowerCase()) ||
      c.serialNumber.toLowerCase().includes(search.toLowerCase()) ||
      mat.toLowerCase().includes(search.toLowerCase());

    const matchCat = selectedCategory === 'ALL' || c.category === selectedCategory;
    const matchStatus = selectedStatus === 'ALL' || c.status === selectedStatus;

    return matchSearch && matchCat && matchStatus;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Top Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Boxes className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Flight Hardware &amp; Components Registry
            </h1>
            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
              {components.length} Registered Parts
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {operatingMode === 'live'
              ? 'Live Mode: Showing genuine registered flight hardware from PostgreSQL backend.'
              : 'Demo Mode: Sample aerospace hardware registry for testing and demonstration.'}
          </p>
        </div>

        <button
          onClick={() => setIsAddComponentModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 text-white" />
          <span>Register New Component</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 font-medium text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 font-medium text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            {statuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search part, serial, or material..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700/80 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Empty State or Components Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#0c1322] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-2">
          <Boxes className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {components.length === 0
              ? operatingMode === 'live'
                ? 'No Live Components Registered'
                : 'No Components Registered'
              : 'No Components Match Filters'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {components.length === 0 && operatingMode === 'live'
              ? 'No flight hardware records have been received or saved in Live Mode yet. Register a real component or verify backend API connectivity.'
              : 'Try adjusting your search or filter criteria, or register a new aerospace component.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((comp) => {
            const imgSrc = comp.imageUri || comp.image;
            return (
              <div
                key={comp.id}
                className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm hover:border-cyan-500/50 transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Image Preview or Clean Placeholder */}
                  <div className="h-40 bg-slate-100 dark:bg-slate-950 relative overflow-hidden flex items-center justify-center border-b border-slate-200 dark:border-slate-800">
                    {imgSrc ? (
                      <img src={imgSrc} alt={comp.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-slate-400 dark:text-slate-600">
                        <Cpu className="w-10 h-10" />
                        <span className="text-[11px] font-mono">{comp.partNumber}</span>
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-bold bg-black/70 backdrop-blur-xs text-white">
                      {comp.category}
                    </div>
                    <div
                      className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                        comp.status === 'Approved'
                          ? 'bg-emerald-600 text-white'
                          : comp.status === 'Quarantine'
                          ? 'bg-rose-600 text-white'
                          : comp.status === 'Rework'
                          ? 'bg-amber-600 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {comp.status}
                    </div>
                  </div>

                  {/* Info Body */}
                  <div className="p-4 space-y-2 text-xs">
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white text-sm">{comp.partNumber}</div>
                      <div className="font-semibold text-slate-700 dark:text-slate-300">{comp.name}</div>
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <div>
                        Serial: <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{comp.serialNumber}</span>
                      </div>
                      <div>
                        Material: <span className="text-slate-800 dark:text-slate-200">{comp.material || comp.materialAlloy || '--'}</span>
                      </div>
                      <div>
                        Location: <span className="text-slate-800 dark:text-slate-200">{comp.currentLocation}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="p-4 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <button
                    onClick={() => setViewingComponentModal(comp)}
                    className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium cursor-pointer"
                  >
                    <span>Details &amp; Custody</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => {
                      setSelectedComponentForInspection(comp);
                      setActiveTab('ai_inspection');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-sm cursor-pointer transition"
                  >
                    <ScanSearch className="w-3.5 h-3.5 text-white" />
                    <span>Run AI Scan</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
