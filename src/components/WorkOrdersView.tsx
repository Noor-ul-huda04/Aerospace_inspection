import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { WorkOrder } from '../types/aerospace';
import { 
  ClipboardList, 
  Plus, 
  Search, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  User, 
  Calendar,
  ExternalLink
} from 'lucide-react';

export const WorkOrdersView: React.FC = () => {
  const { 
    workOrders, 
    setIsAddWorkOrderModalOpen, 
    setSelectedComponentForInspection,
    setActiveTab,
    getComponentById 
  } = usePhysicalAi();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  const filtered = workOrders.filter((wo) => {
    const titleText = wo.title || wo.workType || '';
    const assignedText = wo.assignedTo || wo.assignedEngineer || '';
    const matchSearch =
      wo.id.toLowerCase().includes(search.toLowerCase()) ||
      wo.partNumber.toLowerCase().includes(search.toLowerCase()) ||
      titleText.toLowerCase().includes(search.toLowerCase()) ||
      assignedText.toLowerCase().includes(search.toLowerCase());

    const matchStatus = filterStatus === 'ALL' || wo.status === filterStatus;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Top Banner */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Work Orders &amp; Maintenance Routing
            </h1>
            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800">
              {workOrders.length} Orders Issued
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Certified inspection assignments, post-shock investigation directives, and cleanroom deburring rework tasks.
          </p>
        </div>

        <button
          onClick={() => setIsAddWorkOrderModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Issue Work Order</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {(['ALL', 'Open', 'In Progress', 'Completed'] as const).map((st) => {
            const isSelected = filterStatus === st;
            return (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition flex items-center justify-center ${
                  isSelected
                    ? 'bg-cyan-600 dark:bg-cyan-600 text-white shadow-sm ring-1 ring-cyan-500'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium'
                }`}
                style={{ color: isSelected ? '#ffffff' : undefined }}
              >
                {st === 'ALL' ? 'All Work Orders' : st}
              </button>
            );
          })}
        </div>

        <div className="relative w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search work order or part..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 dark:bg-[#11192d] border border-slate-200 dark:border-slate-700/80 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Work Orders List */}
      <div className="space-y-4">
        {filtered.map((wo) => {
          const comp = getComponentById(wo.componentId);

          return (
            <div
              key={wo.id}
              className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                    {wo.id}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                    wo.status === 'Completed' ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300' :
                    wo.status === 'In Progress' ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300' :
                    'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                  }`}>
                    {wo.status.toUpperCase()}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    wo.priority?.toUpperCase() === 'CRITICAL' ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300' :
                    wo.priority?.toUpperCase() === 'HIGH' ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300' :
                    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}>
                    {wo.priority} Priority
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {comp && (
                    <button
                      onClick={() => {
                        setSelectedComponentForInspection(comp);
                        setActiveTab('ai_inspection');
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-sm cursor-pointer transition"
                    >
                      <span>Execute Inspection &rarr;</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">{wo.title || wo.workType || 'Work Order Directive'}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">{wo.description || wo.notes || 'Routine NDT inspection'}</p>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-slate-500 font-mono">
                <div>Part: <span className="font-bold text-slate-800 dark:text-slate-200">{wo.partNumber}</span></div>
                <div>Assigned: <span className="text-slate-800 dark:text-slate-200">{wo.assignedTo || wo.assignedEngineer || 'QA Team'}</span></div>
                <div>Created: <span className="text-slate-800 dark:text-slate-200">{wo.createdDate}</span></div>
                <div>Due: <span className="text-slate-800 dark:text-slate-200">{wo.dueDate}</span></div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
