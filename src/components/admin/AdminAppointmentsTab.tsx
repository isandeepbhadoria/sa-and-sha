import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, XCircle, Clock, Phone, Mail, ImageOff, RefreshCw, CheckCheck, Ban } from 'lucide-react';
import { db, collection, getDocs, doc, updateDoc } from '../../lib/firebase';

const TIME_SLOTS = [
  '10:00 AM - 12:00 PM',
  '12:00 PM - 2:00 PM',
  '2:00 PM - 4:00 PM',
  '4:00 PM - 6:00 PM'
];

const PURPOSE_LABELS: Record<string, string> = {
  new_garment: 'New Garment Design',
  customization: 'Customize Existing Design',
  alteration: 'Alteration',
  other: 'Other'
};

interface AppointmentRow {
  id: string;
  appointmentRef: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  preferredDate: string;
  preferredTimeSlot: string;
  purpose: string;
  productId: string;
  productName: string;
  productImage: string;
  notes: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'completed' | 'cancelled';
  confirmedDate: string;
  confirmedTimeSlot: string;
  createdAt: string;
}

interface AdminAppointmentsTabProps {
  showToast?: (message: string, type?: 'success' | 'error') => void;
}

type FilterKey = 'pending' | 'confirmed' | 'rejected' | 'completed' | 'cancelled' | 'all';

export const AdminAppointmentsTab: React.FC<AdminAppointmentsTabProps> = ({ showToast }) => {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('pending');
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmDraft, setConfirmDraft] = useState<{ date: string; slot: string }>({ date: '', slot: '' });

  const loadAppointments = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'appointments'));
      const rows: AppointmentRow[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        rows.push({
          id: d.id,
          appointmentRef: data.appointment_ref || d.id,
          customerName: data.customer_name || 'Unknown',
          customerPhone: data.customer_phone || '',
          customerEmail: data.customer_email || '',
          preferredDate: data.preferred_date || '',
          preferredTimeSlot: data.preferred_time_slot || '',
          purpose: data.purpose || 'other',
          productId: data.product_id || '',
          productName: data.product_name || '',
          productImage: data.product_image || '',
          notes: data.notes || '',
          status: data.status || 'pending',
          confirmedDate: data.confirmed_date || '',
          confirmedTimeSlot: data.confirmed_time_slot || '',
          createdAt: data.created_at || ''
        });
      });
      rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setAppointments(rows);
    } catch (err) {
      console.error('Failed to load appointments:', err);
      showToast?.('Failed to load appointment requests.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAppointments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startConfirm = (appt: AppointmentRow) => {
    setConfirmingId(appt.id);
    setConfirmDraft({ date: appt.preferredDate, slot: appt.preferredTimeSlot });
  };

  const commitConfirm = async (appt: AppointmentRow) => {
    if (!confirmDraft.date || !confirmDraft.slot) {
      showToast?.('Please choose a confirmed date and time slot.', 'error');
      return;
    }
    setWorkingId(appt.id);
    try {
      await updateDoc(doc(db, 'appointments', appt.id), {
        status: 'confirmed',
        confirmed_date: confirmDraft.date,
        confirmed_time_slot: confirmDraft.slot,
        updated_at: new Date().toISOString()
      });
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appt.id
            ? { ...a, status: 'confirmed', confirmedDate: confirmDraft.date, confirmedTimeSlot: confirmDraft.slot }
            : a
        )
      );
      setConfirmingId(null);
      showToast?.('Appointment confirmed. Please call the customer with the final schedule.');
    } catch (err: any) {
      console.error('Failed to confirm appointment:', err);
      showToast?.(`Failed to confirm appointment: ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setWorkingId(null);
    }
  };

  const updateStatus = async (appt: AppointmentRow, newStatus: 'rejected' | 'completed' | 'cancelled') => {
    setWorkingId(appt.id);
    try {
      await updateDoc(doc(db, 'appointments', appt.id), { status: newStatus, updated_at: new Date().toISOString() });
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: newStatus } : a)));
      showToast?.(`Appointment marked as ${newStatus}.`);
    } catch (err: any) {
      console.error('Failed to update appointment:', err);
      showToast?.(`Failed to update appointment: ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setWorkingId(null);
    }
  };

  const counts = {
    pending: appointments.filter((a) => a.status === 'pending').length,
    confirmed: appointments.filter((a) => a.status === 'confirmed').length,
    rejected: appointments.filter((a) => a.status === 'rejected').length,
    completed: appointments.filter((a) => a.status === 'completed').length,
    cancelled: appointments.filter((a) => a.status === 'cancelled').length,
    all: appointments.length
  };

  const visibleAppointments = filter === 'all' ? appointments : appointments.filter((a) => a.status === filter);

  const filterTabs: { key: FilterKey; label: string }[] = [
    { key: 'pending', label: `Pending (${counts.pending})` },
    { key: 'confirmed', label: `Confirmed (${counts.confirmed})` },
    { key: 'completed', label: `Completed (${counts.completed})` },
    { key: 'rejected', label: `Rejected (${counts.rejected})` },
    { key: 'cancelled', label: `Cancelled (${counts.cancelled})` },
    { key: 'all', label: `All (${counts.all})` }
  ];

  const formatDate = (d: string) =>
    d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#2A211C]">Appointment Requests</h2>
          <p className="text-xs text-[#2A211C]/60 mt-0.5">
            Review showroom visit requests, confirm a final date & time, and call the customer to finalize.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAppointments}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#2A211C]/70 bg-stone-100 hover:bg-stone-200 rounded-lg border border-stone-200"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide border transition-colors ${
              filter === tab.key
                ? 'bg-[#B08D57] text-white border-[#B08D57]'
                : 'bg-white text-[#2A211C]/70 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-stone-500">Loading appointment requests...</div>
      ) : visibleAppointments.length === 0 ? (
        <div className="py-16 text-center text-xs text-stone-500">No appointment requests in this filter.</div>
      ) : (
        <div className="space-y-3">
          {visibleAppointments.map((a) => (
            <div key={a.id} className="bg-white rounded-xl border border-stone-200 p-4 flex gap-4 flex-wrap sm:flex-nowrap">
              <div className="w-14 h-16 rounded-lg bg-stone-100 border border-stone-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
                {a.productImage ? (
                  <img src={a.productImage} alt={a.productName} className="w-full h-full object-cover" />
                ) : (
                  <Calendar className="w-5 h-5 text-stone-400" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs font-bold text-[#2A211C]">
                    {a.customerName} <span className="text-stone-400 font-normal">· {a.appointmentRef}</span>
                  </h4>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-full ${
                      a.status === 'confirmed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : a.status === 'rejected' || a.status === 'cancelled'
                        ? 'bg-red-100 text-red-700'
                        : a.status === 'completed'
                        ? 'bg-stone-200 text-stone-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {a.status}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-stone-600 flex-wrap">
                  <a href={`tel:${a.customerPhone}`} className="inline-flex items-center gap-1 hover:text-[#B08D57]">
                    <Phone className="w-3 h-3" /> {a.customerPhone}
                  </a>
                  {a.customerEmail && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3 h-3" /> {a.customerEmail}
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 bg-[#F4E6D7]/60 text-[#B08D57] rounded font-bold">
                    {PURPOSE_LABELS[a.purpose] || a.purpose}
                  </span>
                </div>

                {a.productName && (
                  <p className="text-[11px] text-stone-500">Regarding: <span className="text-[#2A211C] font-semibold">{a.productName}</span></p>
                )}

                <div className="flex items-center gap-1.5 text-[11px] text-stone-600">
                  <Clock className="w-3 h-3 text-[#B08D57]" />
                  <span>Requested: {formatDate(a.preferredDate)} · {a.preferredTimeSlot}</span>
                </div>

                {a.status === 'confirmed' && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
                    <CheckCheck className="w-3 h-3" />
                    <span>Confirmed: {formatDate(a.confirmedDate)} · {a.confirmedTimeSlot}</span>
                  </div>
                )}

                {a.notes && <p className="text-xs text-[#2A211C]/80 leading-relaxed italic">"{a.notes}"</p>}

                {confirmingId === a.id && (
                  <div className="flex items-center gap-2 flex-wrap pt-1.5">
                    <input
                      type="date"
                      value={confirmDraft.date}
                      onChange={(e) => setConfirmDraft((prev) => ({ ...prev, date: e.target.value }))}
                      className="px-2 py-1.5 text-xs rounded border border-stone-300"
                    />
                    <select
                      value={confirmDraft.slot}
                      onChange={(e) => setConfirmDraft((prev) => ({ ...prev, slot: e.target.value }))}
                      className="px-2 py-1.5 text-xs rounded border border-stone-300"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>{slot}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={workingId === a.id}
                      onClick={() => commitConfirm(a)}
                      className="px-3 py-1.5 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded disabled:opacity-40"
                    >
                      Save Confirmation
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      className="px-3 py-1.5 text-[11px] font-bold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 flex-shrink-0 justify-center w-full sm:w-auto">
                {a.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={workingId === a.id}
                      onClick={() => startConfirm(a)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={workingId === a.id}
                      onClick={() => updateStatus(a, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 disabled:opacity-40"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </>
                )}
                {a.status === 'confirmed' && (
                  <>
                    <button
                      type="button"
                      disabled={workingId === a.id}
                      onClick={() => updateStatus(a, 'completed')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg border border-stone-200 disabled:opacity-40"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={workingId === a.id}
                      onClick={() => updateStatus(a, 'cancelled')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 disabled:opacity-40"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
