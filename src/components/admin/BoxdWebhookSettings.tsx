import React, { useState } from 'react';
import { Truck, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

interface BoxdWebhookSettingsProps {
  adminToken?: string;
}

export const BoxdWebhookSettings: React.FC<BoxdWebhookSettingsProps> = ({ adminToken }) => {
  const [registering, setRegistering] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; webhookUrl?: string } | null>(null);

  const handleRegister = async () => {
    setRegistering(true);
    setResult(null);
    try {
      const headers: Record<string, string> = {};
      if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;

      const res = await fetch('/api/admin/boxd/register-webhook', { method: 'POST', headers });
      const data = await res.json();

      if (res.ok && data.success) {
        setResult({ success: true, message: 'Webhook registered successfully.', webhookUrl: data.webhookUrl });
      } else {
        setResult({ success: false, message: data.error || 'Failed to register the Boxd webhook.' });
      }
    } catch (err: any) {
      setResult({ success: false, message: 'Network error registering the Boxd webhook.' });
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div className="space-y-1">
        <h3 className="font-serif text-lg font-bold text-stone-900 flex items-center gap-2">
          <Truck className="w-5 h-5 text-[#B08D57]" />
          Boxd Logistics Webhook
        </h3>
        <p className="text-sm text-stone-600">
          Registers this exact domain's tracking endpoint with Boxd so shipment status updates push in
          near-real-time, instead of only refreshing when a customer opens the tracking page (which happens
          anyway, up to once every 10 minutes, as a fallback).
        </p>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-1">
        <p className="font-bold uppercase tracking-wide">One-time setup per domain</p>
        <p>
          Click this once after deploying. Boxd has no documented way to list or remove webhooks and caps
          accounts at 5, so clicking it repeatedly will just register duplicate entries — don't click it again
          unless you've rotated <code className="bg-amber-100 px-1 rounded">BOXD_WEBHOOK_SECRET</code> and need
          to re-register with the new value.
        </p>
      </div>

      <button
        type="button"
        onClick={handleRegister}
        disabled={registering}
        className="px-5 py-2.5 bg-[#B08D57] hover:bg-[#9A7A49] text-white rounded font-bold text-xs uppercase tracking-wide transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2"
      >
        {registering && <Loader2 className="w-4 h-4 animate-spin" />}
        {registering ? 'Registering…' : 'Register Boxd Webhook'}
      </button>

      {result && (
        <div
          className={`p-3 rounded-lg text-sm flex items-start gap-2 ${
            result.success ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          {result.success ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
          <div>
            <p>{result.message}</p>
            {result.webhookUrl && <p className="font-mono text-xs mt-1 opacity-80">{result.webhookUrl}</p>}
          </div>
        </div>
      )}
    </div>
  );
};
