import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Send,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Scissors,
  Ruler,
  Shirt
} from 'lucide-react';
import { useSEO } from '../hooks/useSEO';

const TIME_SLOTS = [
  '10:00 AM - 12:00 PM',
  '12:00 PM - 2:00 PM',
  '2:00 PM - 4:00 PM',
  '4:00 PM - 6:00 PM'
];

const PURPOSES: { value: string; label: string; description: string; icon: React.ElementType }[] = [
  {
    value: 'new_garment',
    label: 'Design a New Garment',
    description: "Work with our master tailor to create a garment from scratch, built to your requirements.",
    icon: Sparkles
  },
  {
    value: 'customization',
    label: 'Customize an Existing Design',
    description: 'Take one of our designs and have it tailored or modified to your preference.',
    icon: Scissors
  },
  {
    value: 'alteration',
    label: 'Alter a Garment I Own',
    description: 'Bring in a garment you already own for fitting adjustments or repairs.',
    icon: Ruler
  },
  {
    value: 'other',
    label: 'Something Else',
    description: "Not sure which category fits? Tell us more in the notes and we'll take care of it.",
    icon: Shirt
  }
];

function getMinDate(): string {
  const d = new Date();
  return d.toISOString().split('T')[0];
}

export const AppointmentPage: React.FC = () => {
  useSEO({
    title: 'Book a Showroom Appointment | Sa and Sha',
    description: 'Book an in-person appointment at our Sa and Sha showroom. Meet our master tailor for custom garment design, fittings, or alterations.'
  });

  const location = useLocation();
  const prefill = (location.state || {}) as { productId?: string; productName?: string; productImage?: string };

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    mobile: '',
    preferredDate: '',
    preferredTimeSlot: '',
    purpose: prefill.productId ? 'customization' : '',
    notes: '',
    honeypot: ''
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<{
    appointmentId: string;
    fullName: string;
    mobile: string;
    preferredDate: string;
    preferredTimeSlot: string;
  } | null>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validateForm = () => {
    const errs: Record<string, string> = {};

    if (!formData.fullName.trim() || formData.fullName.trim().length < 2) {
      errs.fullName = 'Please enter your full name (at least 2 characters).';
    }

    const phoneDigits = formData.mobile.replace(/\D/g, '');
    if (!formData.mobile.trim() || phoneDigits.length < 10) {
      errs.mobile = 'Please enter a valid 10-digit mobile number.';
    }

    if (formData.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        errs.email = 'Please enter a valid email address.';
      }
    }

    if (!formData.preferredDate) {
      errs.preferredDate = 'Please choose a preferred date.';
    } else if (formData.preferredDate < getMinDate()) {
      errs.preferredDate = 'Please choose an upcoming date.';
    }

    if (!formData.preferredTimeSlot) {
      errs.preferredTimeSlot = 'Please choose a preferred time slot.';
    }

    if (!formData.purpose) {
      errs.purpose = 'Please choose the purpose of your visit.';
    }

    if (formData.notes.trim().length > 1000) {
      errs.notes = 'Notes must not exceed 1000 characters.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.honeypot) {
      console.warn('Bot submission blocked.');
      return;
    }

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          productId: prefill.productId || '',
          productName: prefill.productName || '',
          productImage: prefill.productImage || ''
        })
      });

      const resData = await response.json();

      if (resData.success) {
        setSubmittedData({
          appointmentId: resData.appointmentId || `APT-${Math.floor(10000 + Math.random() * 90000)}`,
          fullName: formData.fullName,
          mobile: formData.mobile,
          preferredDate: formData.preferredDate,
          preferredTimeSlot: formData.preferredTimeSlot
        });
      } else {
        setErrors({ form: resData.error || 'Failed to submit your appointment request. Please try again or call us directly.' });
      }
    } catch (err) {
      setErrors({ form: 'Failed to submit your appointment request. Please check your connection and try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSubmittedData(null);
    setFormData({
      fullName: '',
      email: '',
      mobile: '',
      preferredDate: '',
      preferredTimeSlot: '',
      purpose: '',
      notes: '',
      honeypot: ''
    });
    setErrors({});
  };

  return (
    <div className="min-h-screen bg-[#FBF6EE] text-[#2A211C] font-sans pt-6 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12">

        {/* Breadcrumb Navigation */}
        <nav className="flex items-center space-x-2 text-xs text-stone-500 font-sans uppercase tracking-wider">
          <Link to="/" className="hover:text-[#B08D57] transition-colors">Home</Link>
          <span>/</span>
          <span className="text-[#2A211C] font-semibold">Book Appointment</span>
        </nav>

        {/* Page Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4E6D7]/50 border border-[#E5D2BC]/30 text-xs font-sans font-bold tracking-widest text-[#B08D57] uppercase">
            <Calendar className="w-3.5 h-3.5" />
            Visit Our Showroom
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-bold text-[#2A211C] tracking-tight">
            Book a Tailoring Appointment
          </h1>
          <p className="font-sans text-sm sm:text-base text-stone-600 leading-relaxed">
            Visit our showroom and meet our master tailor in person — for a brand new custom garment, a
            customization of an existing design, or an alteration. Tell us your preferred date and time, and
            our team will call you to confirm.
          </p>
        </div>

        {prefill.productName && !submittedData && (
          <div className="max-w-2xl mx-auto bg-white rounded-xl border border-[#E5D2BC]/30 shadow-sm p-4 flex items-center gap-4">
            {prefill.productImage && (
              <img
                src={prefill.productImage}
                alt={prefill.productName}
                className="w-14 h-14 rounded-lg object-cover border border-[#E5D2BC]/30 shrink-0"
              />
            )}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#B08D57]">Regarding this piece</div>
              <div className="font-serif font-bold text-[#2A211C] text-sm">{prefill.productName}</div>
            </div>
          </div>
        )}

        {submittedData ? (
          /* Success Confirmation View */
          <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E5D2BC]/30 p-8 shadow-sm space-y-6 text-center animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-sans font-bold tracking-widest text-emerald-700 uppercase bg-emerald-100/60 px-3 py-1 rounded-full">
                Request Received
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#2A211C]">
                Thank You, {submittedData.fullName}!
              </h2>
              <p className="text-stone-600 text-sm max-w-md mx-auto">
                Your appointment request has been logged. Our team will call you on{' '}
                <strong className="text-[#2A211C]">{submittedData.mobile}</strong> shortly to confirm the date and
                time.
              </p>
            </div>

            <div className="bg-[#FBF6EE]/50 rounded-xl p-5 border border-[#E5D2BC]/30 text-left space-y-3 max-w-lg mx-auto text-xs sm:text-sm">
              <div className="flex justify-between items-center border-b border-[#E5D2BC]/20 pb-2">
                <span className="text-stone-500 font-medium">Reference ID:</span>
                <span className="font-serif font-bold text-[#B08D57] text-base">{submittedData.appointmentId}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-stone-500">Requested Date:</span>
                <span className="font-semibold text-[#2A211C]">
                  {new Date(`${submittedData.preferredDate}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-stone-500">Requested Slot:</span>
                <span className="font-semibold text-[#2A211C]">{submittedData.preferredTimeSlot}</span>
              </div>
            </div>

            <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/60 text-xs text-amber-900 flex items-start gap-3 text-left max-w-lg mx-auto">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Note:</strong> This slot is a request, not a confirmation. Our team will call you to confirm
                the final date and time based on availability.
              </div>
            </div>

            <button
              onClick={handleResetForm}
              className="px-6 py-3 bg-[#2A211C] hover:bg-[#332C23] text-[#FBF6EE] font-sans font-bold text-xs uppercase tracking-widest rounded-lg transition-colors shadow"
            >
              Book Another Appointment
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

            {/* Left Column: Showroom Info */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-2xl border border-[#E5D2BC]/30 p-6 shadow-sm space-y-6">
                <h2 className="font-serif text-xl font-bold text-[#2A211C] border-b border-[#E5D2BC]/20 pb-3">
                  What to Expect
                </h2>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-[#FBF6EE] border border-[#E5D2BC]/30 flex items-center justify-center text-[#B08D57] shrink-0">
                    <Scissors className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-sans font-bold text-stone-500 uppercase tracking-wider">Master Tailor</div>
                    <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                      Our master tailor will be present to discuss fabric, fit, and design details with you in
                      person.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-[#FBF6EE] border border-[#E5D2BC]/30 flex items-center justify-center text-[#B08D57] shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-sans font-bold text-stone-500 uppercase tracking-wider">Business Hours</div>
                    <div className="font-sans font-medium text-[#2A211C] text-sm mt-0.5">
                      Monday to Saturday: 10:00 AM – 7:00 PM IST
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-[#FBF6EE] border border-[#E5D2BC]/30 flex items-center justify-center text-[#B08D57] shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-sans font-bold text-stone-500 uppercase tracking-wider">Showroom</div>
                    <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                      Exact address and directions will be shared by our team when your appointment is confirmed.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Booking Form */}
            <div className="lg:col-span-8">
              <div className="bg-white rounded-2xl border border-[#E5D2BC]/30 p-6 sm:p-8 shadow-sm space-y-6">
                <div className="border-b border-[#E5D2BC]/20 pb-4">
                  <h2 className="font-serif text-2xl font-bold text-[#2A211C]">
                    Request Your Appointment
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Share your details below and we'll call you to confirm your visit.
                  </p>
                </div>

                {errors.form && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errors.form}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5" noValidate>

                  {/* Honeypot field for anti-spam */}
                  <input
                    type="text"
                    name="honeypot"
                    value={formData.honeypot}
                    onChange={handleInputChange}
                    style={{ display: 'none' }}
                    tabIndex={-1}
                    autoComplete="off"
                  />

                  {/* Name and Mobile */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C] mb-1.5">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="fullName"
                        value={formData.fullName}
                        onChange={handleInputChange}
                        placeholder="e.g. Vikramaditya Singh"
                        className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-[#FBF6EE]/10 text-[#2A211C] focus:outline-none focus:border-[#2A211C] transition-colors ${
                          errors.fullName ? 'border-red-500 bg-red-50/10' : 'border-[#E5D2BC]/40'
                        }`}
                      />
                      {errors.fullName && <p className="text-red-500 text-[11px] mt-1">{errors.fullName}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C] mb-1.5">
                        Mobile Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        name="mobile"
                        value={formData.mobile}
                        onChange={handleInputChange}
                        placeholder="e.g. +91 9876543210"
                        className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-[#FBF6EE]/10 text-[#2A211C] focus:outline-none focus:border-[#2A211C] transition-colors ${
                          errors.mobile ? 'border-red-500 bg-red-50/10' : 'border-[#E5D2BC]/40'
                        }`}
                      />
                      {errors.mobile && <p className="text-red-500 text-[11px] mt-1">{errors.mobile}</p>}
                    </div>
                  </div>

                  {/* Email (optional) */}
                  <div>
                    <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C] mb-1.5">
                      Email Address <span className="text-stone-400 font-normal lowercase">(optional)</span>
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder="e.g. vikram@example.com"
                      className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-[#FBF6EE]/10 text-[#2A211C] focus:outline-none focus:border-[#2A211C] transition-colors ${
                        errors.email ? 'border-red-500 bg-red-50/10' : 'border-[#E5D2BC]/40'
                      }`}
                    />
                    {errors.email && <p className="text-red-500 text-[11px] mt-1">{errors.email}</p>}
                  </div>

                  {/* Preferred Date and Time Slot */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C] mb-1.5">
                        Preferred Date <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        name="preferredDate"
                        min={getMinDate()}
                        value={formData.preferredDate}
                        onChange={handleInputChange}
                        className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-[#FBF6EE]/10 text-[#2A211C] focus:outline-none focus:border-[#2A211C] transition-colors ${
                          errors.preferredDate ? 'border-red-500 bg-red-50/10' : 'border-[#E5D2BC]/40'
                        }`}
                      />
                      {errors.preferredDate && <p className="text-red-500 text-[11px] mt-1">{errors.preferredDate}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C] mb-1.5">
                        Preferred Time Slot <span className="text-red-500">*</span>
                      </label>
                      <select
                        name="preferredTimeSlot"
                        value={formData.preferredTimeSlot}
                        onChange={handleInputChange}
                        className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-white text-[#2A211C] focus:outline-none focus:border-[#2A211C] transition-colors ${
                          errors.preferredTimeSlot ? 'border-red-500 bg-red-50/10' : 'border-[#E5D2BC]/40'
                        }`}
                      >
                        <option value="">Select a slot</option>
                        {TIME_SLOTS.map(slot => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                      {errors.preferredTimeSlot && <p className="text-red-500 text-[11px] mt-1">{errors.preferredTimeSlot}</p>}
                    </div>
                  </div>

                  {/* Purpose */}
                  <div>
                    <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C] mb-2">
                      Purpose of Visit <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {PURPOSES.map(p => {
                        const Icon = p.icon;
                        const isSelected = formData.purpose === p.value;
                        return (
                          <button
                            type="button"
                            key={p.value}
                            onClick={() => setFormData(prev => ({ ...prev, purpose: p.value }))}
                            className={`text-left p-3.5 rounded-lg border transition-colors flex items-start gap-3 cursor-pointer ${
                              isSelected
                                ? 'border-[#B08D57] bg-[#F4E6D7]/40'
                                : 'border-[#E5D2BC]/40 bg-[#FBF6EE]/10 hover:border-[#B08D57]/60'
                            }`}
                          >
                            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${isSelected ? 'text-[#B08D57]' : 'text-stone-400'}`} />
                            <div>
                              <div className="text-xs font-sans font-bold text-[#2A211C]">{p.label}</div>
                              <div className="text-[11px] text-stone-500 mt-0.5 leading-snug">{p.description}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {errors.purpose && <p className="text-red-500 text-[11px] mt-1.5">{errors.purpose}</p>}
                  </div>

                  {/* Notes */}
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-sans font-bold uppercase tracking-wider text-[#2A211C]">
                        Notes <span className="text-stone-400 font-normal lowercase">(optional)</span>
                      </label>
                      <span className="text-[11px] text-stone-400">
                        {formData.notes.length}/1000 chars
                      </span>
                    </div>
                    <textarea
                      name="notes"
                      rows={4}
                      value={formData.notes}
                      onChange={handleInputChange}
                      placeholder="Tell us about the garment, fabric, design, or any specific requirement you'd like to discuss..."
                      className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-[#FBF6EE]/10 text-[#2A211C] focus:outline-none focus:border-[#2A211C] transition-colors resize-y ${
                        errors.notes ? 'border-red-500 bg-red-50/10' : 'border-[#E5D2BC]/40'
                      }`}
                    ></textarea>
                    {errors.notes && <p className="text-red-500 text-[11px] mt-1">{errors.notes}</p>}
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 px-6 bg-[#2A211C] hover:bg-[#332C23] text-[#FBF6EE] font-sans font-bold text-xs uppercase tracking-widest rounded-lg transition-colors shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-[#FBF6EE] border-t-transparent rounded-full animate-spin"></div>
                        <span>Submitting Request...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Request Appointment</span>
                      </>
                    )}
                  </button>

                </form>
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
