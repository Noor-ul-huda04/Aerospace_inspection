import React, { useState } from 'react';
import { usePhysicalAi } from '../context/AerospaceContext';
import { AerospaceComponent, ComponentCategory } from '../types/aerospace';
import { X, Plus, Boxes } from 'lucide-react';

export const AddComponentModal: React.FC = () => {
  const { isAddComponentModalOpen, setIsAddComponentModalOpen, addComponent } = usePhysicalAi();

  const [name, setName] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [category, setCategory] = useState<ComponentCategory>('Propulsion & Turbomachinery');
  const [serialNumber, setSerialNumber] = useState('');
  const [material, setMaterial] = useState('Titanium Ti-6Al-4V Grade 5');
  const [weightKg, setWeightKg] = useState(1.2);
  const [currentLocation, setCurrentLocation] = useState('Receiving Dock Bay 1');
  const [specifications, setSpecifications] = useState('AS9100 Rev D Standard');

  if (!isAddComponentModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !partNumber || !serialNumber) return;

    addComponent({
      name,
      partNumber,
      category,
      serialNumber,
      material,
      currentLocation,
      specifications,
      weightKg,
      status: 'Available',
      lifecycleStage: 'Receiving',
    });

    setIsAddComponentModalOpen(false);
    setName('');
    setPartNumber('');
    setSerialNumber('');
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs font-sans">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Boxes className="w-5 h-5 text-cyan-500" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Register New Aerospace Component
            </h3>
          </div>
          <button
            onClick={() => setIsAddComponentModalOpen(false)}
            className="text-slate-400 hover:text-slate-200 font-bold text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Part Name:</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Turbine Rotor Blade Stage 1"
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Part Number:</label>
              <input
                type="text"
                required
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
                placeholder="e.g. TB-9040-HP"
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Serial Number:</label>
              <input
                type="text"
                required
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. SN-88210"
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Category:</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              <option value="Propulsion & Turbomachinery">Propulsion & Turbomachinery</option>
              <option value="Aerostructures & Spars">Aerostructures & Spars</option>
              <option value="Flight Hydraulics & Actuation">Flight Hydraulics & Actuation</option>
              <option value="Avionics & Sensors">Avionics & Sensors</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Certified Material Alloy:</label>
            <input
              type="text"
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Weight (kg):</label>
              <input
                type="number"
                step="0.01"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Initial Location:</label>
              <input
                type="text"
                value={currentLocation}
                onChange={(e) => setCurrentLocation(e.target.value)}
                className="w-full p-2 rounded-lg bg-slate-50 dark:bg-[#11192d] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddComponentModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold shadow cursor-pointer transition"
            >
              Save &amp; Generate RFID
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
