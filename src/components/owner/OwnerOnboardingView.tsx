import React, { useState } from 'react';
import { Check, Plus, Trash2, Upload, Rocket, ArrowRight, ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GamePlatform, StationType } from '../../types';
import {
  STANDARD_STATION_TYPES,
  compressImageFile,
  getStationTypeKey,
  isTableStationType,
} from '../../services/integrations';
import { SlotRatesEditor } from './SlotRatesEditor';
import { UpiQrCard } from '../shared/UpiQrCard';

interface OwnerOnboardingViewProps {
  onPublished: () => void;
}

const STEPS = [
  { id: 1, title: 'Cafe Info' },
  { id: 2, title: 'Stations' },
  { id: 3, title: 'Slot Rates' },
  { id: 4, title: 'Games' },
  { id: 5, title: 'Payment QR' },
  { id: 6, title: 'Policy & Publish' },
];

export const OwnerOnboardingView: React.FC<OwnerOnboardingViewProps> = ({ onPublished }) => {
  const {
    db,
    activeCafe,
    saveOwnerCafeBasics,
    updateCafeSetup,
    addStation,
    deleteStation,
    addGame,
    deleteGame,
    publishCafe,
    pushToast,
  } = useApp();

  const [step, setStep] = useState(1);

  // Step 1: Basics
  const [name, setName] = useState(activeCafe?.name || '');
  const [tagline, setTagline] = useState(activeCafe?.tagline || '');
  const [logoImage, setLogoImage] = useState(activeCafe?.logoImage || '');
  const [photos, setPhotos] = useState<string[]>(activeCafe?.photos || []);
  const [address, setAddress] = useState(activeCafe?.address || '');
  const [area, setArea] = useState(activeCafe?.area || '');
  const [city, setCity] = useState(activeCafe?.city || '');
  const [workingHours, setWorkingHours] = useState(activeCafe?.workingHours || '10:00 AM – 11:00 PM');

  // Step 2: Add station
  const [stType, setStType] = useState<StationType>('PC');
  const [stCustomType, setStCustomType] = useState('');
  const [stPlayersPerTable, setStPlayersPerTable] = useState(4);
  const [stCode, setStCode] = useState('PC-01');
  const [stLabel, setStLabel] = useState('Arena Rig 1');
  const [stSpecs, setStSpecs] = useState('');

  // Step 4: Add game
  const [gmName, setGmName] = useState('');
  const [gmPlatform, setGmPlatform] = useState<GamePlatform>('PC');
  const [gmCover, setGmCover] = useState('');

  // Step 5 & 6: Payment & policy
  const [upiId, setUpiId] = useState(activeCafe?.upiId || '');
  const [paymentQrImage, setPaymentQrImage] = useState(activeCafe?.paymentQrImage || '');
  const [cancellationPolicy, setCancellationPolicy] = useState(
    activeCafe?.cancellationPolicy || 'Cancel at least 2 hours before the slot for a refund.'
  );

  const cafeStations = activeCafe ? db.stations.filter((s) => s.cafeId === activeCafe.id) : [];

  const checklist = [
    { done: Boolean(activeCafe?.name && activeCafe?.city && activeCafe?.area), label: 'Cafe info & address' },
    { done: cafeStations.length > 0, label: 'At least 1 station' },
    { done: Boolean(activeCafe && activeCafe.slotRates.length > 0), label: 'Slot rates set' },
    { done: Boolean(activeCafe && activeCafe.games.length > 0), label: 'Games added' },
    { done: Boolean(activeCafe?.upiId || activeCafe?.paymentQrImage), label: 'Payment QR or UPI ID' },
    { done: Boolean(cancellationPolicy.trim()), label: 'Cancellation policy set' },
  ];
  const completedCount = checklist.filter((c) => c.done).length;
  const allReady = checklist.every((c) => c.done);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setLogoImage(await compressImageFile(file, 320, 0.78));
    } catch {
      pushToast('Invalid image file', 'danger');
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const compressed = await Promise.all(files.slice(0, 4).map((f) => compressImageFile(f, 800, 0.68)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 6));
    } catch {
      pushToast('Could not process photo', 'danger');
    }
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const img = await compressImageFile(file, 640, 0.85);
      setPaymentQrImage(img);
      if (activeCafe) updateCafeSetup({ paymentQrImage: img });
    } catch {
      pushToast('Could not process QR image', 'danger');
    }
  };

  const handleUploadGameCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setGmCover(await compressImageFile(file, 480, 0.7));
    } catch {
      pushToast('Could not process cover image', 'danger');
    }
  };

  const handleSaveBasicsAndNext = () => {
    if (!name.trim() || !area.trim() || !city.trim()) {
      pushToast('Please enter cafe name, area, and city', 'warning');
      return;
    }
    saveOwnerCafeBasics({
      name: name.trim(),
      tagline: tagline.trim(),
      logoImage: logoImage || undefined,
      photos,
      address: address.trim(),
      area: area.trim(),
      city: city.trim(),
      workingHours: workingHours.trim() || '10:00 AM – 11:00 PM',
    });
    setStep(2);
  };

  const handleSavePaymentAndNext = () => {
    if (!upiId.trim() && !paymentQrImage) {
      pushToast('Upload your payment QR code or enter your UPI ID', 'warning');
      return;
    }
    updateCafeSetup({ upiId: upiId.trim(), paymentQrImage: paymentQrImage || undefined });
    setStep(6);
  };

  const handlePublish = () => {
    if (!activeCafe) return;
    updateCafeSetup({
      upiId: upiId.trim(),
      paymentQrImage: paymentQrImage || undefined,
      cancellationPolicy: cancellationPolicy.trim(),
    });
    publishCafe(activeCafe.id);
    onPublished();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#FFFFFF]">Open your cafe</h1>
        <p className="text-sm text-[#9CA3AF] mt-1">
          Complete these 6 steps to unlock your counter desk and publish your cafe to players.
        </p>
      </div>

      {/* Progress Bar */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#FFFFFF]">
            Setup progress: {completedCount} of {checklist.length} done
          </span>
          <span className="font-mono text-[#FF8A00]">{Math.round((completedCount / checklist.length) * 100)}%</span>
        </div>
        <div className="h-2 rounded-full bg-[#0A0A0A] overflow-hidden">
          <div
            className="h-full bg-[#FF8A00] transition-all duration-300"
            style={{ width: `${(completedCount / checklist.length) * 100}%` }}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1">
          {STEPS.map((s) => {
            const done = checklist[s.id - 1]?.done;
            const active = step === s.id;
            const disabled = !activeCafe && s.id > 1;
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                onClick={() => setStep(s.id)}
                className={`px-2.5 py-2 rounded-lg border text-left text-[11px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'border-[#FF8A00] bg-[#FF8A00]/10 text-[#FF8A00] font-semibold'
                    : done
                    ? 'border-[#10B981]/50 bg-[#0A0A0A] text-[#10B981]'
                    : 'border-[#262626] bg-[#0A0A0A] text-[#9CA3AF]'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  {done && <Check className="w-3 h-3" />}
                  {s.id}. {s.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg text-[#FFFFFF]">1. Cafe Info, Logo & Photos</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Cafe Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Pixel Arena Gaming Lounge"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Working Hours *</label>
                <input
                  type="text"
                  value={workingHours}
                  onChange={(e) => setWorkingHours(e.target.value)}
                  placeholder="10:00 AM – 11:00 PM"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Short Description</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g., RTX PC rigs, PS5 lounges & chill cafe snacks"
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs text-[#9CA3AF] mb-1">Area *</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Indiranagar"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-[#9CA3AF] mb-1">City *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Bengaluru"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-[#9CA3AF] mb-1">Full Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Landmark"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#FFFFFF]">Cafe Logo</p>
                <div className="flex items-center gap-3">
                  {logoImage ? (
                    <img src={logoImage} alt="Cafe logo" className="w-14 h-14 rounded-xl object-cover border border-[#262626]" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-[#1A1A1A] border border-[#262626] flex items-center justify-center font-mono font-bold text-[#9CA3AF]">
                      {name ? name.slice(0, 2).toUpperCase() : 'KZ'}
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Upload Logo
                    <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#FFFFFF]">Cafe Photos ({photos.length}/6)</p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#262626] bg-[#1A1A1A] text-xs text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Add Photos
                    <input type="file" accept="image/*" multiple onChange={handleUploadPhoto} className="hidden" />
                  </label>
                </div>
                {photos.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto">
                    {photos.map((p, idx) => (
                      <div key={idx} className="relative shrink-0">
                        <img src={p} alt={`Photo ${idx + 1}`} className="w-16 h-12 rounded-md object-cover border border-[#262626]" />
                        <button
                          type="button"
                          onClick={() => setPhotos(photos.filter((_, i) => i !== idx))}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EF4444] text-white text-[10px] leading-none cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <button
                type="button"
                onClick={handleSaveBasicsAndNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
              >
                Save & Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && activeCafe && (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg text-[#FFFFFF]">2. Add Stations</h2>
            <p className="text-xs text-[#9CA3AF]">
              Add each PC, PS5, Xbox, Snooker table, Pool table, or custom setup. You can bulk-add more anytime in Manage Stations.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Type</label>
                <select
                  value={stType}
                  onChange={(e) => {
                    const tp = e.target.value as StationType;
                    setStType(tp);
                    const count = cafeStations.filter((s) => s.type === tp).length + 1;
                    const prefix = tp === 'Snooker' ? 'SNK' : tp === 'Pool' ? 'POOL' : tp === 'Xbox' ? 'XBX' : tp === 'Other' ? 'OTH' : tp;
                    setStCode(`${prefix}-${String(count).padStart(2, '0')}`);
                    setStLabel(isTableStationType(tp) ? `${tp} Table ${count}` : `${tp} ${count}`);
                  }}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  {STANDARD_STATION_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Code / Number</label>
                <input
                  type="text"
                  value={stCode}
                  onChange={(e) => setStCode(e.target.value)}
                  placeholder="PC-01"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Display Name</label>
                <input
                  type="text"
                  value={stLabel}
                  onChange={(e) => setStLabel(e.target.value)}
                  placeholder="Arena Rig 1"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Specs / Notes</label>
                <input
                  type="text"
                  value={stSpecs}
                  onChange={(e) => setStSpecs(e.target.value)}
                  placeholder="RTX 4060"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!stCode.trim()) return;
                    if (stType === 'Other' && !stCustomType.trim()) {
                      pushToast('Enter a custom type name for Other', 'warning');
                      return;
                    }
                    addStation({
                      code: stCode,
                      label: stLabel,
                      type: stType,
                      customTypeName: stType === 'Other' ? stCustomType.trim() : undefined,
                      playersPerTable: isTableStationType(stType) ? stPlayersPerTable : undefined,
                      specs: stSpecs,
                      notes: stSpecs || undefined,
                    });
                    const nextNum = cafeStations.filter((s) => s.type === stType).length + 2;
                    const prefix = stType === 'Snooker' ? 'SNK' : stType === 'Pool' ? 'POOL' : stType === 'Xbox' ? 'XBX' : stType === 'Other' ? 'OTH' : stType;
                    setStCode(`${prefix}-${String(nextNum).padStart(2, '0')}`);
                    setStLabel(isTableStationType(stType) ? `${stType} Table ${nextNum}` : `${stType} ${nextNum}`);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {(stType === 'Other' || isTableStationType(stType)) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {stType === 'Other' && (
                  <div>
                    <label className="block text-[11px] text-[#9CA3AF] mb-1">Custom Type Name *</label>
                    <input
                      type="text"
                      value={stCustomType}
                      onChange={(e) => setStCustomType(e.target.value)}
                      placeholder="e.g., VR, Racing Simulator"
                      className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                    />
                  </div>
                )}
                {isTableStationType(stType) && (
                  <div>
                    <label className="block text-[11px] text-[#9CA3AF] mb-1">Max players per table</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={stPlayersPerTable}
                      onChange={(e) => setStPlayersPerTable(Math.max(1, Number(e.target.value)))}
                      className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
                    />
                  </div>
                )}
              </div>
            )}

            {cafeStations.length === 0 ? (
              <p className="text-xs text-[#9CA3AF] rounded-lg border border-[#262626] bg-[#0A0A0A] p-6 text-center">
                No stations added yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {cafeStations.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#FFFFFF]">{st.code}</p>
                      <p className="text-[#9CA3AF] truncate">
                        {getStationTypeKey(st.type, st.customTypeName)} · {st.label}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteStation(st.id)}
                      className="text-[#6B7280] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between pt-3">
              <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#262626] text-xs text-[#FFFFFF] cursor-pointer">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button type="button" onClick={() => setStep(3)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer">
                Next: Slot Rates <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && activeCafe && (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg text-[#FFFFFF]">3. Set Slot Rates</h2>
            <p className="text-xs text-[#9CA3AF]">
              Define hourly rates per station type and time slot (for example: PC Mon–Fri 10 AM–4 PM = ₹50/hr, 4 PM–11 PM = ₹80/hr).
            </p>
            <SlotRatesEditor />
            <div className="flex justify-between pt-3">
              <button type="button" onClick={() => setStep(2)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#262626] text-xs text-[#FFFFFF] cursor-pointer">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button type="button" onClick={() => setStep(4)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer">
                Next: Add Games <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 4 && activeCafe && (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg text-[#FFFFFF]">4. Add Games</h2>
            <p className="text-xs text-[#9CA3AF]">Players can browse these games on your profile and filter cafes by game.</p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Game Name</label>
                <input
                  type="text"
                  value={gmName}
                  onChange={(e) => setGmName(e.target.value)}
                  placeholder="e.g., Valorant, CS2, EA FC 25"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Platform</label>
                <select
                  value={gmPlatform}
                  onChange={(e) => setGmPlatform(e.target.value as GamePlatform)}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                >
                  <option value="PC">PC</option>
                  <option value="PS5">PS5</option>
                  <option value="Xbox">Xbox</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">Cover (opt.)</label>
                <label className="w-full inline-flex items-center justify-center gap-1 px-2 py-2 rounded-lg border border-[#262626] bg-[#0A0A0A] text-xs text-[#D1D5DB] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> {gmCover ? 'Set' : 'Upload'}
                  <input type="file" accept="image/*" onChange={handleUploadGameCover} className="hidden" />
                </label>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!gmName.trim()) return;
                    addGame({ name: gmName.trim(), platform: gmPlatform, coverImage: gmCover || undefined });
                    setGmName('');
                    setGmCover('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {activeCafe.games.length === 0 ? (
              <p className="text-xs text-[#9CA3AF] rounded-lg border border-[#262626] bg-[#0A0A0A] p-6 text-center">
                No games added yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {activeCafe.games.map((g) => (
                  <div key={g.id} className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {g.coverImage && <img src={g.coverImage} alt={g.name} className="w-8 h-8 rounded object-cover" />}
                      <div className="min-w-0">
                        <p className="font-semibold text-[#FFFFFF] truncate">{g.name}</p>
                        <p className="text-[11px] text-[#22D3EE]">{g.platform}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => deleteGame(g.id)} className="text-[#6B7280] hover:text-[#EF4444] cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between pt-3">
              <button type="button" onClick={() => setStep(3)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#262626] text-xs text-[#FFFFFF] cursor-pointer">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button type="button" onClick={() => setStep(5)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer">
                Next: Payment QR <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 5 && activeCafe && (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg text-[#FFFFFF]">5. Upload Payment QR & UPI ID</h2>
            <p className="text-xs text-[#9CA3AF]">
              Players will see your payment QR and UPI ID when paying the full booking amount online.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Your UPI ID</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourcafe@okhdfcbank"
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono text-[#FFFFFF]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#262626] bg-[#0A0A0A] text-xs font-semibold text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer">
                  <Upload className="w-4 h-4" /> {paymentQrImage ? 'Replace QR Image' : 'Upload Payment QR Image'}
                  <input type="file" accept="image/*" onChange={handleUploadQr} className="hidden" />
                </label>
                {paymentQrImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentQrImage('');
                      updateCafeSetup({ paymentQrImage: undefined });
                    }}
                    className="text-xs text-[#EF4444] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <UpiQrCard
              upiId={upiId}
              payeeName={activeCafe.name}
              amount={activeCafe.slotRates[0]?.hourlyRate || 100}
              note="BK-XXXX"
              qrImage={paymentQrImage || undefined}
              label="Sample full booking payment preview"
            />

            <div className="flex justify-between pt-3">
              <button type="button" onClick={() => setStep(4)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#262626] text-xs text-[#FFFFFF] cursor-pointer">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button type="button" onClick={handleSavePaymentAndNext} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer">
                Next: Policy & Publish <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 6 && activeCafe && (
          <div className="space-y-5">
            <h2 className="font-semibold text-lg text-[#FFFFFF]">6. Cancellation Policy & Publish Cafe</h2>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Cancellation & Refund Policy</label>
              <textarea
                rows={3}
                value={cancellationPolicy}
                onChange={(e) => {
                  const val = e.target.value;
                  setCancellationPolicy(val);
                  updateCafeSetup({ cancellationPolicy: val });
                }}
                placeholder="e.g., Cancel at least 2 hours before the slot for a refund."
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
              />
              <p className="text-xs text-[#6B7280] mt-1">
                Players pay the full booking amount via UPI before confirmation. This policy is shown before payment.
              </p>
            </div>

            <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#FFFFFF] mb-2">Checklist before going live</p>
              {checklist.map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <span className={item.done ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
                    {item.done ? '✓' : '○'}
                  </span>
                  <span className={item.done ? 'text-[#FFFFFF]' : 'text-[#9CA3AF]'}>{item.label}</span>
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(5)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#262626] text-xs text-[#FFFFFF] cursor-pointer">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              <button
                type="button"
                disabled={!allReady}
                onClick={handlePublish}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-sm font-bold hover:brightness-95 disabled:opacity-40 cursor-pointer"
              >
                <Rocket className="w-4 h-4" /> Publish cafe
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
