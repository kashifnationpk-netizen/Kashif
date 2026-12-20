import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import type { AppSettings, CustomerRecord } from '../types/billing';
import { cleanPhoneDisplay, formatPKR, getWhatsAppHref } from '../utils/billing';
import { type BillingCycleWindow } from '../utils/months';
import {
  buildCustomerBillImage,
  buildCustomerBillPdf,
  buildCustomerBillWhatsAppText,
  getBillingMonthTitle,
  shareBillFile,
  triggerBlobDownload,
} from '../utils/pdfBill';

interface BillShareModalProps {
  customer: CustomerRecord | null;
  settings: AppSettings;
  cycle: BillingCycleWindow;
  onClose: () => void;
  onToast: (message: string) => void;
}

type GeneratedFormat = 'pdf' | 'image';

export function BillShareModal({
  customer,
  settings,
  cycle,
  onClose,
  onToast,
}: BillShareModalProps) {
  const [busyFormat, setBusyFormat] = useState<GeneratedFormat | null>(null);
  const [generated, setGenerated] = useState<{
    format: GeneratedFormat;
    blob: Blob;
    filename: string;
    previewUrl?: string;
    waHref: string;
    waText: string;
    hasPhone: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const waAnchorRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    setBusyFormat(null);
    setGenerated(null);
    setError(null);
  }, [customer?.uid]);

  if (!customer) return null;

  const phoneStr = cleanPhoneDisplay(customer.phone);
  const hasPhone = Boolean(phoneStr);
  const billingMonth = getBillingMonthTitle(cycle);

  const handleChooseFormat = async (format: GeneratedFormat) => {
    setError(null);
    setBusyFormat(format);

    try {
      const waText = buildCustomerBillWhatsAppText(customer, settings, cycle);
      const waHref = hasPhone ? getWhatsAppHref(phoneStr, waText) : '#';

      let blob: Blob;
      let filename: string;
      let previewUrl: string | undefined;

      if (format === 'pdf') {
        const res = buildCustomerBillPdf(customer, settings, cycle);
        blob = res.blob;
        filename = res.filename;
      } else {
        const res = await buildCustomerBillImage(customer, settings, cycle);
        blob = res.blob;
        filename = res.filename;
        previewUrl = res.dataUrl;
      }

      setGenerated({
        format,
        blob,
        filename,
        previewUrl,
        waHref,
        waText,
        hasPhone,
      });

      // If customer has a WhatsApp phone number: download bill file + immediately open their WhatsApp chat.
      // If no phone number: directly invoke the share sheet (fallback to download).
      if (hasPhone && waHref !== '#') {
        triggerBlobDownload(blob, filename);
        onToast(`${format.toUpperCase()} bill saved. Opening WhatsApp...`);
        window.setTimeout(() => {
          waAnchorRef.current?.click();
        }, 120);
      } else {
        const outcome = await shareBillFile(
          blob,
          filename,
          'National Broadband Bill',
          waText
        );
        if (outcome === 'downloaded') {
          onToast(`${format.toUpperCase()} bill downloaded.`);
        } else if (outcome === 'shared') {
          onToast('Bill ready to share.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create bill.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleShareAgain = async () => {
    if (!generated) return;
    const outcome = await shareBillFile(
      generated.blob,
      generated.filename,
      'National Broadband Bill',
      generated.waText
    );
    if (outcome === 'downloaded') {
      onToast(`${generated.format.toUpperCase()} bill downloaded.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bill-share-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl p-5 shadow-xl space-y-4 pb-safe-nav"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="bill-share-modal-title" className="text-lg font-semibold text-slate-900">
              Send Bill
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              <span className="font-mono font-semibold text-slate-800">
                {customer.connectionId}
              </span>
              <span className="mx-1.5">·</span>
              <span>{customer.name}</span>
              <span className="mx-1.5">·</span>
              <span>{billingMonth}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bill menu"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary pill */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div>
            <span className="text-slate-500">Package: </span>
            <span className="font-semibold text-slate-800">{customer.packageName || '-'}</span>
          </div>
          <div>
            <span className="text-slate-500">Pending: </span>
            <span
              className={`font-mono font-semibold ${
                customer.pending > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {customer.pending > 0 ? formatPKR(customer.pending) : 'Paid'}
            </span>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Format Picker: PDF or Image */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={Boolean(busyFormat)}
            onClick={() => void handleChooseFormat('pdf')}
            className="min-h-[92px] p-4 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-900 hover:bg-slate-50 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busyFormat === 'pdf' ? (
              <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
            ) : (
              <FileText className="w-6 h-6 text-slate-900" />
            )}
            <span className="text-sm font-semibold text-slate-900">PDF</span>
            <span className="text-[11px] text-slate-500">Document Bill</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyFormat)}
            onClick={() => void handleChooseFormat('image')}
            className="min-h-[92px] p-4 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-900 hover:bg-slate-50 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busyFormat === 'image' ? (
              <Loader2 className="w-6 h-6 animate-spin text-slate-900" />
            ) : (
              <ImageIcon className="w-6 h-6 text-slate-900" />
            )}
            <span className="text-sm font-semibold text-slate-900">Image</span>
            <span className="text-[11px] text-slate-500">Photo Bill (PNG)</span>
          </button>
        </div>

        {/* Hidden anchor to launch WhatsApp chat cleanly without window.open */}
        <a
          ref={waAnchorRef}
          href={generated?.waHref ?? '#'}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden"
          aria-hidden="true"
        >
          Open WhatsApp
        </a>

        {/* Generated Result + WhatsApp & Share Fallback */}
        {generated && (
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
            <div className="flex items-start gap-2 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {generated.format === 'pdf' ? 'PDF Bill ready' : 'Image Bill ready'}
                </p>
                <p className="text-emerald-800 mt-0.5">
                  {generated.hasPhone
                    ? 'File saved to your device. Attach it in WhatsApp or use Share below if WhatsApp does not open.'
                    : 'No phone number saved — use Share below to send to any app or contact.'}
                </p>
              </div>
            </div>

            {generated.previewUrl && (
              <div className="rounded-xl overflow-hidden border border-emerald-200 bg-white max-h-48 overflow-y-auto">
                <img
                  src={generated.previewUrl}
                  alt="Generated bill preview"
                  className="w-full h-auto block"
                />
              </div>
            )}

            <div className="flex flex-col gap-2">
              {generated.hasPhone && (
                <a
                  href={generated.waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-700"
                >
                  <MessageCircle className="w-4 h-4" />
                  Open WhatsApp Chat
                </a>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleShareAgain()}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share Bill
                </button>
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(generated.blob, generated.filename)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
