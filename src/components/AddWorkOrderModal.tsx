import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { ClipboardList, X } from 'lucide-react';

export const AddWorkOrderModal: React.FC = () => {
  const { isAddWorkOrderModalOpen, setIsAddWorkOrderModalOpen, addWorkOrder, components } = usePhysicalAi();

  const [componentId, setComponentId] = useState(components[0]?.id || '');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'Inspection' | 'Maintenance' | 'Rework' | 'Investigation'>('Inspection');
  const [priority, setPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('High');
  const [assignedTo, setAssignedTo] = useState('Sarah Jenkins (Lead NDT)');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10));
  const [description, setDescription] = useState('Perform thorough defect inspection as mandated by AS9100 Rev D standards.');

  if (!isAddWorkOrderModalOpen) return null;

  const targetComp = components.find((c) => c.id === componentId) || components[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !targetComp) return;

    addWorkOrder({
      componentId: targetComp.id,
      partNumber: targetComp.partNumber,
      title,
      type,
      priority,
      assignedTo,
      dueDate,
      description,
    });

    setIsAddWorkOrderModalOpen(false);
    setTitle('');
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs font-sans">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-cyan-500" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Issue Engineering Work Order
            </h3>
          </div>
          <button
            onClick={() => setIsAddWorkOrderModalOpen(false)}
            className="text-slate-400 hover:text-slate-200 font-bold text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Target Flight Part:</label>
            <select
              value={componentId}
              onChange={(e) => setComponentId(e.target.value)}
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.partNumber} - {c.name} ({c.serialNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Work Order Title:</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ultrasonic NDT & Optical Scan"
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Task Type:</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                <option value="Inspection">Inspection</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Rework">Rework</option>
                <option value="Investigation">Investigation</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Priority:</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Assigned Inspector:</label>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Due Date:</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Task Scope &amp; Instructions:</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddWorkOrderModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold shadow cursor-pointer transition"
            >
              Issue Order
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
