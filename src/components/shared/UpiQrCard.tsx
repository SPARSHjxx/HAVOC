import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, QrCode } from 'lucide-react';
import { buildUpiUri, formatINR } from '../../services/integrations';

interface UpiQrCardProps {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
  qrImage?: string;
  compact?: boolean;
  label?: string;
}

export const UpiQrCard: React.FC<UpiQrCardProps> = ({
  upiId,
  payeeName,
  amount,
  note,
  qrImage,
  compact = false,
  label = 'Full amount to pay via UPI',
}) => {
  const [copied, setCopied] = React.useState(false);
  const uri = upiId ? buildUpiUri({ upiId, payeeName, amount, note }) : '';

  const handleCopy = (value: string) => {
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`flex ${
        compact ? 'flex-row items-center gap-4' : 'flex-col sm:flex-row items-center gap-5'
      } rounded-xl border border-[#262626] bg-[#121212] p-4`}
    >
      <div className="bg-white p-2 rounded-lg shrink-0 flex items-center justify-center">
        {qrImage ? (
          <img
            src={qrImage}
            alt="Cafe payment QR code"
            className={`${compact ? 'w-[92px] h-[92px]' : 'w-[140px] h-[140px]'} object-contain rounded`}
          />
        ) : uri ? (
          <QRCodeSVG value={uri} size={compact ? 92 : 128} level="M" includeMargin={false} />
        ) : (
          <div className={`${compact ? 'w-[92px] h-[92px]' : 'w-[128px] h-[128px]'} flex flex-col items-center justify-center text-[#6B7280]`}>
            <QrCode className="w-8 h-8 mb-1" />
            <span className="text-[10px] text-center px-2">No QR yet</span>
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
        <div>
          <p className="text-xs text-[#9CA3AF]">{label}</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#FF8A00]">{formatINR(amount)}</p>
        </div>
        {upiId ? (
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <span className="font-mono text-xs text-[#FFFFFF] truncate max-w-[200px]">{upiId}</span>
            <button
              type="button"
              onClick={() => handleCopy(upiId)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-[#262626] bg-[#1A1A1A] text-[#FFFFFF] hover:border-[#FF8A00] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-[#FF8A00]" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        ) : (
          <p className="text-xs text-[#F59E0B]">Owner has not added a UPI ID yet.</p>
        )}
        <p className="text-xs text-[#9CA3AF] leading-relaxed">
          Write Booking ID in payment note:{' '}
          <span className="font-mono text-[#FFFFFF] font-semibold">{note}</span>
        </p>
      </div>
    </div>
  );
};
