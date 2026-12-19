import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Pencil,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  X,
  Layers,
  Monitor,
  Users,
  Check,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Booking, Station, StationType } from '../../types';
import {
  STANDARD_STATION_TYPES,
  formatChargeUnitSuffix,
  formatHourLabel,
  formatINR,
  getEffectiveRateDetails,
  getStationTypeKey,
  getTodayISO,
  isTableStationType,
} from '../../services/integrations';

interface StationsManagerViewProps {
  onNavigate?: (page: string) => void;
}

export const StationsManagerView: React.FC<StationsManagerViewProps> = ({ onNavigate }) => {
  const {
    activeCafe,
    db,
    addStation,
    addStationsBulk,
    updateStation,
    deleteStation,
    getStationBlockingBookings,
    pushToast,
  } = useApp();

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<'bulk' | 'single'>('bulk');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  // Add form state
  const [stationType, setStationType] = useState<StationType>('PC');
  const [customTypeName, setCustomTypeName] = useState('');
  const [bulkCount, setBulkCount] = useState(5);
  const [prefix, setPrefix] = useState('PC');
  const [singleName, setSingleName] = useState('');
  const [singleCode, setSingleCode] = useState('');
  const [notes, setNotes] = useState('');
  const [playersPerTable, setPlayersPerTable] = useState(4);

  // Edit modal state
  const [editing, setEditing] = useState<Station | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editType, setEditType] = useState<StationType>('PC');
  const [editCustomType, setEditCustomType] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPlayersPerTable, setEditPlayersPerTable] = useState(4);

  // Warning modal state for delete / maintenance with active or future bookings
  const [warningModal, setWarningModal] = useState<{
    station: Station;
    action: 'delete' | 'maintenance';
    blockers: Booking[];
    hasActiveSession: boolean;
  } | null>(null);

  const cafeStations = useMemo(
    () => (activeCafe ? db.stations.filter((s) => s.cafeId === activeCafe.id) : []),
    [activeCafe, db.stations]
  );

  const availableTypes = useMemo(() => {
    const keys = new Set<string>();
    cafeStations.forEach((s) => keys.add(getStationTypeKey(s.type, s.customTypeName)));
    return Array.from(keys);
  }, [cafeStations]);

  const filteredStations = useMemo(() => {
    if (typeFilter === 'ALL') return cafeStations;
    return cafeStations.filter((s) => getStationTypeKey(s.type, s.customTypeName) === typeFilter);
  }, [cafeStations, typeFilter]);

  if (!activeCafe) return null;

  const todayISO = getTodayISO();
  const currentHour = new Date().getHours();

  const handleOpenAdd = (mode: 'bulk' | 'single' = 'bulk') => {
    setAddMode(mode);
    setStationType('PC');
    setCustomTypeName('');
    setPrefix('PC');
    setBulkCount(5);
    setSingleName('');
    setSingleCode('');
    setNotes('');
    setPlayersPerTable(4);
    setAddModalOpen(true);
  };

  const handleTypeSelect = (next: StationType) => {
    setStationType(next);
    if (next === 'Snooker') setPrefix('Snooker Table');
    else if (next === 'Pool') setPrefix('Pool Table');
    else if (next === 'Other') setPrefix(customTypeName.trim() || 'Station');
    else setPrefix(next);
  };

  const handleSubmitAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (stationType === 'Other' && !customTypeName.trim()) {
      pushToast('Please enter a custom station type name (e.g. VR, Racing Simulator).', 'warning');
      return;
    }

    if (addMode === 'bulk') {
      const count = Math.max(1, Math.min(100, Number(bulkCount) || 1));
      addStationsBulk({
        type: stationType,
        customTypeName: stationType === 'Other' ? customTypeName.trim() : undefined,
        count,
        prefix: prefix.trim() || getStationTypeKey(stationType, customTypeName),
        notes: notes.trim() || undefined,
        playersPerTable: isTableStationType(stationType) ? Math.max(1, Number(playersPerTable) || 4) : undefined,
      });
    } else {
      const finalLabel = singleName.trim() || singleCode.trim();
      const finalCode = (singleCode.trim() || singleName.trim()).replace(/\s+/g, '-').toUpperCase();
      if (!finalLabel || !finalCode) {
        pushToast('Enter a station name or code.', 'warning');
        return;
      }
      addStation({
        code: finalCode,
        label: finalLabel,
        type: stationType,
        customTypeName: stationType === 'Other' ? customTypeName.trim() : undefined,
        notes: notes.trim() || undefined,
        specs: notes.trim() || undefined,
        playersPerTable: isTableStationType(stationType) ? Math.max(1, Number(playersPerTable) || 4) : undefined,
      });
    }
    setAddModalOpen(false);
  };

  const openEdit = (st: Station) => {
    setEditing(st);
    setEditLabel(st.label || st.code);
    setEditCode(st.code);
    setEditType(st.type);
    setEditCustomType(st.customTypeName || '');
    setEditNotes(st.notes || st.specs || '');
    setEditPlayersPerTable(st.playersPerTable || 4);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editType === 'Other' && !editCustomType.trim()) {
      pushToast('Please enter a custom type name for Other.', 'warning');
      return;
    }
    const rateInfo = getEffectiveRateDetails(
      activeCafe,
      editType,
      todayISO,
      currentHour,
      editType === 'Other' ? editCustomType.trim() : undefined
    );
    const updated: Station = {
      ...editing,
      label: editLabel.trim() || editing.label,
      code: editCode.trim().toUpperCase() || editing.code,
      type: editType,
      customTypeName: editType === 'Other' ? editCustomType.trim() : undefined,
      playersPerTable: isTableStationType(editType) ? Math.max(1, Number(editPlayersPerTable) || 4) : undefined,
      notes: editNotes.trim() || undefined,
      specs: editNotes.trim() || `${getStationTypeKey(editType, editCustomType)} Station`,
      hourlyRate: rateInfo.rate || editing.hourlyRate,
    };
    updateStation(updated);
    setEditing(null);
  };

  const handleToggleMaintenanceClick = (st: Station) => {
    if (st.status === 'maintenance') {
      updateStation({ ...st, status: 'free' });
      return;
    }
    const { bookings, hasActiveSession } = getStationBlockingBookings(st.id);
    if (hasActiveSession || bookings.length > 0) {
      setWarningModal({ station: st, action: 'maintenance', blockers: bookings, hasActiveSession });
      return;
    }
    updateStation({ ...st, status: 'maintenance' });
  };

  const handleDeleteClick = (st: Station) => {
    const { bookings, hasActiveSession } = getStationBlockingBookings(st.id);
    if (hasActiveSession || bookings.length > 0) {
      setWarningModal({ station: st, action: 'delete', blockers: bookings, hasActiveSession });
      return;
    }
    deleteStation(st.id);
  };

  const activeCount = cafeStations.filter((s) => s.status !== 'maintenance').length;
  const maintenanceCount = cafeStations.filter((s) => s.status === 'maintenance').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Manage Stations</h1>
          <p className="text-sm text-[#9CA3AF] mt-0.5">
            Add PCs, consoles, snooker/pool tables, or custom setups anytime. New stations appear live immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="px-3.5 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-white hover:border-[#FF8A00] cursor-pointer"
              >
                Live Grid
              </button>
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="px-3.5 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-white hover:border-[#FF8A00] cursor-pointer"
              >
                Slot Rates
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => handleOpenAdd('bulk')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-sm font-bold text-white hover:brightness-110 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add stations
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Total Stations</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{cafeStations.length}</p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Active</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#4ADE80] mt-1">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Maintenance</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#F59E0B] mt-1">{maintenanceCount}</p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Station Types</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#FF8A00] mt-1">{availableTypes.length}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      {availableTypes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white'
                : 'border border-[#262626] bg-[#121212] text-[#9CA3AF] hover:text-white'
            }`}
          >
            All ({cafeStations.length})
          </button>
          {availableTypes.map((key) => {
            const count = cafeStations.filter((s) => getStationTypeKey(s.type, s.customTypeName) === key).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  typeFilter === key
                    ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white'
                    : 'border border-[#262626] bg-[#121212] text-[#9CA3AF] hover:text-white'
                }`}
              >
                {key} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Stations Table */}
      {filteredStations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#262626] bg-[#121212] py-16 px-6 text-center space-y-3">
          <Monitor className="w-10 h-10 text-[#6B7280] mx-auto" />
          <p className="text-base font-semibold text-white">No stations added yet</p>
          <p className="text-sm text-[#9CA3AF] max-w-md mx-auto">
            Use Bulk Add to create multiple PCs, PS5s, Xbox consoles, Snooker/Pool tables, or custom stations in one go.
          </p>
          <button
            type="button"
            onClick={() => handleOpenAdd('bulk')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-sm font-bold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add stations
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#262626] bg-[#0A0A0A] text-xs font-semibold text-[#9CA3AF]">
                  <th className="py-3 px-4">Station</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Rate</th>
                  <th className="py-3 px-4">Notes / Specs</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {filteredStations.map((st) => {
                  const typeLabel = getStationTypeKey(st.type, st.customTypeName);
                  const isTable = isTableStationType(st.type);
                  const rateInfo = getEffectiveRateDetails(
                    activeCafe,
                    st.type,
                    todayISO,
                    currentHour,
                    st.customTypeName
                  );
                  const { bookings: blockers, hasActiveSession } = getStationBlockingBookings(st.id);
                  const isMaint = st.status === 'maintenance';
                  return (
                    <tr key={st.id} className="hover:bg-[#1A1A1A]/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{st.label || st.code}</div>
                        <div className="text-xs font-mono text-[#6B7280]">{st.code}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFFFFF]">
                          {typeLabel}
                          {isTable && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-normal text-[#9CA3AF]">
                              <Users className="w-3 h-3" />
                              Up to {st.playersPerTable || 4}
                            </span>
                          )}
                        </span>
                        {isTable && (
                          <div className="text-[11px] text-[#FF8A00]">Table</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-white">
                        {rateInfo.rate > 0
                          ? `${formatINR(rateInfo.chargeUnit === 'per_frame' ? (rateInfo.framePrice || rateInfo.rate) : rateInfo.rate)}${formatChargeUnitSuffix(rateInfo.chargeUnit)}`
                          : 'Not set'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#9CA3AF] max-w-[260px] truncate">
                        {st.notes || st.specs || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`text-xs font-semibold ${
                              isMaint
                                ? 'text-[#F59E0B]'
                                : hasActiveSession
                                ? 'text-[#FF8A00]'
                                : 'text-[#4ADE80]'
                            }`}
                          >
                            {isMaint ? 'Maintenance' : hasActiveSession ? 'Active (In use)' : 'Active'}
                          </span>
                          {blockers.length > 0 && (
                            <span className="text-[11px] text-[#F59E0B] inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              {blockers.length} booking{blockers.length === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(st)}
                            className="p-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#9CA3AF] hover:text-white hover:border-[#FF8A00] cursor-pointer"
                            title="Edit station"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleMaintenanceClick(st)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                              isMaint
                                ? 'border-[#4ADE80]/40 bg-[#4ADE80]/10 text-[#4ADE80]'
                                : 'border-[#262626] bg-[#1A1A1A] text-[#F59E0B] hover:border-[#F59E0B]'
                            }`}
                            title={isMaint ? 'Mark Active' : 'Put under Maintenance'}
                          >
                            {isMaint ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Wrench className="w-3.5 h-3.5" />}
                            {isMaint ? 'Activate' : 'Maintenance'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(st)}
                            className="p-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-[#EF4444] hover:border-[#EF4444] cursor-pointer"
                            title="Delete station"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Stations Modal (Bulk & Single) */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSubmitAdd}
            className="w-full max-w-lg rounded-2xl border border-[#262626] bg-[#121212] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#FF8A00]" />
                <h2 className="text-lg font-bold text-white">Add stations</h2>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0A0A0A] border border-[#262626]">
              <button
                type="button"
                onClick={() => setAddMode('bulk')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  addMode === 'bulk' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF]'
                }`}
              >
                Bulk Add
              </button>
              <button
                type="button"
                onClick={() => setAddMode('single')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  addMode === 'single' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF]'
                }`}
              >
                Single Station
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-[#9CA3AF] block mb-1.5">Station Type</label>
              <div className="grid grid-cols-3 gap-2">
                {STANDARD_STATION_TYPES.map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => handleTypeSelect(tp)}
                    className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                      stationType === tp
                        ? 'border-[#FF8A00] bg-[#FF8A00]/15 text-[#FF8A00]'
                        : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {tp}
                  </button>
                ))}
              </div>
            </div>

            {stationType === 'Other' && (
              <div>
                <label className="text-xs font-medium text-[#9CA3AF] block mb-1">Custom type name</label>
                <input
                  value={customTypeName}
                  onChange={(e) => {
                    setCustomTypeName(e.target.value);
                    if (addMode === 'bulk') setPrefix(e.target.value || 'Station');
                  }}
                  placeholder="e.g. VR, Racing Simulator, Table Tennis"
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
                  required
                />
              </div>
            )}

            {addMode === 'bulk' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[#9CA3AF] block mb-1">How many?</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={bulkCount}
                    onChange={(e) => setBulkCount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm font-mono text-white focus:border-[#FF8A00] outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#9CA3AF] block mb-1">Name prefix</label>
                  <input
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="e.g. PC or Table"
                    className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
                    required
                  />
                </div>
                <p className="col-span-2 text-xs text-[#9CA3AF]">
                  Will generate names like <span className="text-white font-mono">{prefix || 'Station'} 1</span> to{' '}
                  <span className="text-white font-mono">{prefix || 'Station'} {Math.max(1, bulkCount)}</span> (skipping duplicates automatically).
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[#9CA3AF] block mb-1">Station name</label>
                  <input
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    placeholder={isTableStationType(stationType) ? 'e.g. Table 1 (Tournament)' : 'e.g. VIP PC 1'}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#9CA3AF] block mb-1">Short code</label>
                  <input
                    value={singleCode}
                    onChange={(e) => setSingleCode(e.target.value)}
                    placeholder="e.g. TBL-1 or PC-1"
                    className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm font-mono text-white focus:border-[#FF8A00] outline-none"
                  />
                </div>
              </div>
            )}

            {isTableStationType(stationType) && (
              <div>
                <label className="text-xs font-medium text-[#9CA3AF] block mb-1">Max players per table</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={playersPerTable}
                  onChange={(e) => setPlayersPerTable(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm font-mono text-white focus:border-[#FF8A00] outline-none"
                />
                <p className="text-[11px] text-[#6B7280] mt-1">
                  Players book the whole table and can optionally specify how many players are joining.
                </p>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-[#9CA3AF] block mb-1">Optional specs / notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isTableStationType(stationType)
                    ? 'e.g. 12ft tournament cloth, Strachan 6811'
                    : 'e.g. RTX 4070, i7-14700K, 240Hz monitor'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-sm font-medium text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-sm font-bold text-white cursor-pointer"
              >
                {addMode === 'bulk' ? `Add ${Math.max(1, bulkCount)} station${bulkCount === 1 ? '' : 's'}` : 'Add station'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Station Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl border border-[#262626] bg-[#121212] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Edit Station</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#9CA3AF] block mb-1">Station name</label>
                <input
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-[#9CA3AF] block mb-1">Code</label>
                <input
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm font-mono text-white focus:border-[#FF8A00] outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-[#9CA3AF] block mb-1">Type</label>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value as StationType)}
                className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
              >
                {STANDARD_STATION_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>

            {editType === 'Other' && (
              <div>
                <label className="text-xs text-[#9CA3AF] block mb-1">Custom type name</label>
                <input
                  value={editCustomType}
                  onChange={(e) => setEditCustomType(e.target.value)}
                  placeholder="e.g. VR, Racing Simulator"
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
                  required
                />
              </div>
            )}

            {isTableStationType(editType) && (
              <div>
                <label className="text-xs text-[#9CA3AF] block mb-1">Max players per table</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={editPlayersPerTable}
                  onChange={(e) => setEditPlayersPerTable(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm font-mono text-white focus:border-[#FF8A00] outline-none"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-[#9CA3AF] block mb-1">Specs / Notes</label>
              <input
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="GPU, console model, table details..."
                className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-[#262626] text-sm text-white focus:border-[#FF8A00] outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-sm text-[#9CA3AF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-sm font-bold text-white cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Save changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Blocking Bookings Warning Modal */}
      {warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#F59E0B]/40 bg-[#121212] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-[#F59E0B] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-white">
                  {warningModal.action === 'delete'
                    ? `Cannot delete ${warningModal.station.label || warningModal.station.code}`
                    : `Warning: ${warningModal.station.label || warningModal.station.code} has bookings`}
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  {warningModal.action === 'delete'
                    ? 'Move or cancel all active/future bookings and end any running session before deleting this station.'
                    : 'This station has active/future bookings or a running session. Move or reassign them first if needed.'}
                </p>
              </div>
            </div>

            {warningModal.hasActiveSession && (
              <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
                An active session is currently running on this station.
              </div>
            )}

            {warningModal.blockers.length > 0 && (
              <div className="max-h-44 overflow-y-auto space-y-2">
                {warningModal.blockers.map((b) => (
                  <div key={b.id} className="rounded-lg border border-[#262626] bg-[#0A0A0A] p-2.5 text-xs">
                    <div className="flex justify-between font-semibold text-white">
                      <span>{b.id} · {b.customerName}</span>
                      <span className="capitalize text-[#F59E0B]">{b.status.replace('_', ' ')}</span>
                    </div>
                    <div className="text-[#9CA3AF] font-mono mt-0.5">
                      {b.date} · {formatHourLabel(b.startHour)} ({b.durationHours}h)
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    setWarningModal(null);
                    onNavigate('bookings');
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs font-semibold text-white hover:border-[#FF8A00] cursor-pointer"
                >
                  Open Bookings
                </button>
              )}
              {warningModal.action === 'maintenance' && !warningModal.hasActiveSession && (
                <button
                  type="button"
                  onClick={() => {
                    updateStation({ ...warningModal.station, status: 'maintenance' });
                    setWarningModal(null);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#F59E0B] text-xs font-bold text-black cursor-pointer"
                >
                  Disable anyway
                </button>
              )}
              <button
                type="button"
                onClick={() => setWarningModal(null)}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
