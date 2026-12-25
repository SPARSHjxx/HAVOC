import React, { useState } from 'react';
import { Copy, Check, Save, Upload, Plus, Trash2, Rocket } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StationType } from '../../types';
import {
  STANDARD_STATION_TYPES,
  compressImageFile,
  getStationTypeKey,
} from '../../services/integrations';
import { UpiQrCard } from '../shared/UpiQrCard';
import { SlotRatesEditor } from './SlotRatesEditor';
import { CafeLocationPicker } from '../shared/GoogleMapComponents';

const ACCENT_PRESETS = ['#FF8A00', '#22D3EE', '#34D399', '#FBBF24', '#A78BFA', '#FB7185'];

interface CafeSetupViewProps {
  onNavigate?: (tab: string) => void;
}

export const CafeSetupView: React.FC<CafeSetupViewProps> = ({ onNavigate }) => {
  const { db, activeCafe, updateCafeSetup, publishCafe, addStation, deleteStation, pushToast } = useApp();
  if (!activeCafe) return null;

  const cafeStations = db.stations.filter((s) => s.cafeId === activeCafe.id);

  const [name, setName] = useState(activeCafe.name);
  const [logoText, setLogoText] = useState(activeCafe.logoText);
  const [logoImage, setLogoImage] = useState(activeCafe.logoImage || '');
  const [photos, setPhotos] = useState<string[]>(activeCafe.photos);
  const [address, setAddress] = useState(activeCafe.address);
  const [area, setArea] = useState(activeCafe.area);
  const [city, setCity] = useState(activeCafe.city);
  const [lat, setLat] = useState<number | undefined>(activeCafe.lat);
  const [lng, setLng] = useState<number | undefined>(activeCafe.lng);
  const [mapLink, setMapLink] = useState(activeCafe.mapLink || '');
  const [workingHours, setWorkingHours] = useState(activeCafe.workingHours);
  const [upiId, setUpiId] = useState(activeCafe.upiId);
  const [paymentQrImage, setPaymentQrImage] = useState(activeCafe.paymentQrImage || '');
  const [cancellationPolicy, setCancellationPolicy] = useState(activeCafe.cancellationPolicy || '');
  const [googleReviewLink, setGoogleReviewLink] = useState(activeCafe.googleReviewLink || '');
  const [accentColor, setAccentColor] = useState(activeCafe.accentColor);
  const [copiedLink, setCopiedLink] = useState(false);

  // Add station inline
  const [stType, setStType] = useState<StationType>('PC');
  const [stCustomType, setStCustomType] = useState('');
  const [stCode, setStCode] = useState('');
  const [stLabel, setStLabel] = useState('');

  const publicUrl = `https://havoc.in/cafe/${activeCafe.slug}`;

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPaymentQrImage(await compressImageFile(file, 640, 0.85));
    } catch {
      pushToast('Could not read QR image', 'danger');
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setLogoImage(await compressImageFile(file, 320, 0.78));
    } catch {
      pushToast('Could not read logo image', 'danger');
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCafeSetup({
      name,
      logoText: logoText.slice(0, 3).toUpperCase(),
      logoImage: logoImage || undefined,
      photos,
      address,
      area,
      city,
      lat,
      lng,
      mapLink: mapLink.trim(),
      workingHours,
      upiId,
      paymentQrImage: paymentQrImage || undefined,
      cancellationPolicy: cancellationPolicy.trim(),
      googleReviewLink: googleReviewLink.trim() || undefined,
      accentColor,
    });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Cafe Setup & Branding</h1>
            <p className="text-xs text-[#9CA3AF] mt-1">
              {activeCafe.isPublished ? 'Published and visible to players in Explore.' : 'Draft — publish when ready.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!activeCafe.isPublished && (
              <button
                type="button"
                onClick={() => publishCafe(activeCafe.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#22D3EE] text-[#0A0A0A] text-xs font-bold cursor-pointer"
              >
                <Rocket className="w-4 h-4" /> Publish cafe
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Changes
            </button>
          </div>
        </div>

        {/* Identity & Public Link */}
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
          <h2 className="font-semibold text-sm text-[#FFFFFF]">Cafe Identity & Branding</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#9CA3AF] mb-1">Cafe Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Logo Monogram</label>
              <input
                type="text"
                maxLength={3}
                value={logoText}
                onChange={(e) => setLogoText(e.target.value)}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm font-mono uppercase text-[#FFFFFF]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Working Hours</label>
              <input
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-sm text-[#FFFFFF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street Address"
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area"
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
          </div>

          <CafeLocationPicker
            lat={lat}
            lng={lng}
            mapLink={mapLink}
            cityHint={city}
            areaHint={area}
            cafeName={name}
            onChange={(next) => {
              setLat(next.lat);
              setLng(next.lng);
              if (next.mapLink !== undefined) setMapLink(next.mapLink);
            }}
          />

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#262626]">
            <div className="flex items-center gap-2">
              {logoImage && (
                <img src={logoImage} alt="Logo" className="w-10 h-10 rounded-lg object-cover border border-[#262626]" />
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#262626] bg-[#0A0A0A] text-xs text-[#FFFFFF] cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {logoImage ? 'Change Logo' : 'Upload Logo'}
                <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
              </label>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#262626] bg-[#0A0A0A] text-xs text-[#FFFFFF] cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Add Photos ({photos.length}/6)
              <input type="file" accept="image/*" multiple onChange={handleUploadPhoto} className="hidden" />
            </label>
          </div>

          {photos.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {photos.map((p, idx) => (
                <div key={idx} className="relative shrink-0">
                  <img src={p} alt={`Cafe ${idx + 1}`} className="w-20 h-14 rounded-lg object-cover border border-[#262626]" />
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

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#262626]">
            <div>
              <p className="text-xs text-[#9CA3AF] mb-2">Brand Accent Color</p>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAccentColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-7 h-7 rounded-full cursor-pointer border-2 ${
                      accentColor === hex ? 'border-white scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2">
              <span className="font-mono text-xs text-[#9CA3AF] truncate max-w-[240px]">{publicUrl}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(publicUrl);
                  setCopiedLink(true);
                  pushToast('Public page link copied', 'success');
                  setTimeout(() => setCopiedLink(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#FF8A00] cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        {/* UPI Payment QR & Cancellation Policy */}
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
          <h2 className="font-semibold text-sm text-[#FFFFFF]">Payment QR, UPI ID & Cancellation Policy</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Cafe UPI ID</label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourcafe@okhdfcbank"
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]"
              />
            </div>
            <div>
              <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#262626] bg-[#0A0A0A] text-xs font-semibold text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {paymentQrImage ? 'Replace QR Image' : 'Upload Payment QR'}
                <input type="file" accept="image/*" onChange={handleUploadQr} className="hidden" />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Cancellation & Refund Policy</label>
            <textarea
              rows={2}
              value={cancellationPolicy}
              onChange={(e) => setCancellationPolicy(e.target.value)}
              placeholder="e.g., Cancel 2 hours before the slot for a refund."
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
            <p className="text-[11px] text-[#6B7280] mt-1">
              Players pay the full booking amount via UPI and see this policy before paying.
            </p>
          </div>
          <div className="pt-2 border-t border-[#262626] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs text-[#9CA3AF]">Google Maps Review Link (optional)</label>
              <span className="text-[11px] font-mono text-[#10B981]">
                Review links sent: {activeCafe.reviewLinksSentCount || 0}
              </span>
            </div>
            <input
              type="url"
              value={googleReviewLink}
              onChange={(e) => setGoogleReviewLink(e.target.value)}
              placeholder="https://g.page/r/your-cafe/review"
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[#6B7280]">
                Shown on player thank-you screens and used by the WhatsApp review button on Billing (max once per player per week).
              </p>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="text-[11px] font-semibold text-[#FF8A00] hover:underline cursor-pointer"
                >
                  Open Notification Settings →
                </button>
              )}
            </div>
          </div>
          <UpiQrCard
            upiId={upiId}
            payeeName={name}
            amount={activeCafe.slotRates[0]?.hourlyRate || 100}
            note="BK-XXXX"
            qrImage={paymentQrImage || undefined}
            label="Sample full booking payment preview"
            compact
          />
        </div>
      </form>

      {/* Stations Manager */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-sm text-[#FFFFFF]">Stations ({cafeStations.length})</h2>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('stations')}
              className="px-3 py-1.5 rounded-lg border border-[#FF8A00]/40 bg-[#FF8A00]/10 text-xs font-semibold text-[#FF8A00] hover:bg-[#FF8A00]/20 cursor-pointer"
            >
              Open Manage Stations (Bulk Add)
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <select
            value={stType}
            onChange={(e) => setStType(e.target.value as StationType)}
            className="sm:col-span-2 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
          >
            {STANDARD_STATION_TYPES.map((tp) => (
              <option key={tp} value={tp}>
                {tp}
              </option>
            ))}
          </select>
          {stType === 'Other' ? (
            <input
              type="text"
              value={stCustomType}
              onChange={(e) => setStCustomType(e.target.value)}
              placeholder="Custom type (VR...)"
              className="sm:col-span-2 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            />
          ) : null}
          <input
            type="text"
            value={stCode}
            onChange={(e) => setStCode(e.target.value)}
            placeholder="Code (e.g., PC-01)"
            className={`${stType === 'Other' ? 'sm:col-span-2' : 'sm:col-span-3'} rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-mono text-[#FFFFFF]`}
          />
          <input
            type="text"
            value={stLabel}
            onChange={(e) => setStLabel(e.target.value)}
            placeholder="Name / label"
            className={`${stType === 'Other' ? 'sm:col-span-4' : 'sm:col-span-5'} rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]`}
          />
          <button
            type="button"
            onClick={() => {
              if (!stCode.trim()) return;
              if (stType === 'Other' && !stCustomType.trim()) {
                pushToast('Enter a custom type name', 'warning');
                return;
              }
              addStation({
                code: stCode,
                label: stLabel || stCode,
                type: stType,
                customTypeName: stType === 'Other' ? stCustomType.trim() : undefined,
              });
              setStCode('');
              setStLabel('');
            }}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>

        {cafeStations.length === 0 ? (
          <p className="text-xs text-[#9CA3AF]">No stations added yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {cafeStations.map((st) => (
              <div key={st.id} className="rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 flex items-center justify-between text-xs">
                <span>
                  <strong className="font-mono text-[#FFFFFF]">{st.code}</strong> · {getStationTypeKey(st.type, st.customTypeName)} ({st.label})
                </span>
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
      </div>

      {/* Slot Rates Editor */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4">
        <div>
          <h2 className="font-semibold text-sm text-[#FFFFFF]">Slot Rates (Time-Based Pricing)</h2>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            Online bookings and counter billing use these rates automatically based on day and hour.
          </p>
        </div>
        <SlotRatesEditor />
      </div>
    </div>
  );
};
