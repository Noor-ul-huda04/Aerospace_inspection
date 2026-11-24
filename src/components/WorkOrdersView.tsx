import React, { useState } from 'react';
import { INITIAL_WORK_ORDERS } from '../data/aerospaceData';
import { WorkOrder } from '../types/aerospace';
import { ClipboardList, Search, Calendar, User, CheckCircle2, Clock, AlertTriangle, ShieldCheck } from 'lucide-react';

export const WorkOrdersView: React.FC = () => {
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(INITIAL_WORK_ORDERS);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  const filtered = workOrders.filter((wo) => {
    if (filterStatus === 'ALL') return true;
    return wo.status === filterStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-sky-500 dark:text-sky-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Aerospace Work Orders &amp; Inspection Tasks</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage NDT inspection orders, alloy recertifications, material review board (MRB) dispositions, and FAA release compliance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {['ALL', 'Pending Review', 'In Progress', 'Completed'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                filterStatus === st
                  ? 'bg-sky-600 text-white font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {filtered.map((wo) => {
          const isCritical = wo.priority === 'CRITICAL';
          const isCompleted = wo.status === 'Completed';
          const isInProgress = wo.status === 'In Progress';

          return (
            <div
              key={wo.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4 hover:border-sky-500/50 transition"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-xs px-2.5 py-1 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                    {wo.id}
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{wo.workType}</h2>
                    <span className="text-xs font-mono text-slate-500">Component: {wo.componentId} ({wo.partNumber})</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                      isCritical
                        ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                        : 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                    }`}
                  >
                    Priority: {wo.priority}
                  </span>
                  <span
                    className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                      isCompleted
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800'
                    }`}
                  >
                    {wo.status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-sans">
                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-slate-400 font-mono text-[10px] uppercase">Assigned Location &amp; Engineer</div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{wo.assignedArea}</div>
                  <div className="text-slate-500 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-sky-500" /> {wo.assignedEngineer}
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-slate-400 font-mono text-[10px] uppercase">Schedule &amp; Target</div>
                  <div className="text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" /> Created: {wo.createdDate} &bull; Due: {wo.dueDate}
                  </div>
                  <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">Requirement: {wo.inspectionRequirement}</div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-slate-400 font-mono text-[10px] uppercase">Engineering Notes</div>
                  <div className="text-slate-600 dark:text-slate-400 italic">{wo.notes}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
