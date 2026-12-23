import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatCountdown, formatDateTime, formatINR } from '../lib/time';

export function TrackBookingModal({ open, onClose, nowMs }) {
  const [code, setCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(null);

  if (!open) return null;

  async function handleLookup(e) {
    e.preventDefault();
    setError('');
    setBooking(null);
    setLoading(true);
    try {
      const res = await api.lookupBooking(code, phoneLast4);
      setBooking(res.booking);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (!booking) return;
    if (!window.confirm('Cancel this booking and release the PS5 slot immediately?')) return;
    setCancelling(true);
    setError('');
    try {
      const res = await api.cancelBooking(booking.bookingCode, phoneLast4);
      setBooking((prev) => ({ ...prev, ...res.booking }));
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
    }
  }

  const badgeMap = {
    confirmed: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
    active: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    completed: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
    cancelled: 'bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]',
    blocked: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0B0D]/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-[24px] border border-[#E6E6E1] bg-white shadow-[0_32px_90px_-20px_rgba(10,11,13,0.3)]">
        <div className="flex items-center justify-between border-b border-[#EFEFEA] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0A0B0D]">Track booking</h2>
            <p className="text-xs text-[#6B7280]">View status, return countdown, or cancel an upcoming slot</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6E6E1] text-[#52555E] hover:border-[#0A0B0D] hover:text-[#0A0B0D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <form onSubmit={handleLookup} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="mb-1 block text-[11px] text-[#7D818C]">Booking code</span>
                <input
                  type="text"
                  required
                  placeholder="PS5X-XXXX"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-[#0A0B0D] placeholder:text-[#A1A3AA]"
                />
              </div>
              <div>
                <span className="mb-1 block text-[11px] text-[#7D818C]">Last 4 phone digits</span>
                <input
                  type="text"
                  required
                  maxLength={4}
                  placeholder="4321"
                  value={phoneLast4}
                  onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0A0B0D] placeholder:text-[#A1A3AA]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-ink flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>Find booking</span>
            </button>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#881337]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C]" />
              <span>{error}</span>
            </div>
          )}

          {booking && (
            <div className="mt-5 space-y-4 rounded-2xl border border-[#E6E6E1] bg-[#FAFAF8] p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-xs text-[#7D818C]">{booking.bookingCode}</div>
                  <div className="font-display text-lg font-bold text-[#0A0B0D]">
                    {booking.unit?.name || booking.unitId}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase ${
                    badgeMap[booking.status] || badgeMap.confirmed
                  }`}
                >
                  {booking.status}
                </span>
              </div>

              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-[#7D818C]">Start</span>
                  <div className="font-mono text-[#0A0B0D]">{formatDateTime(booking.startMs)}</div>
                </div>
                <div>
                  <span className="text-[#7D818C]">Return</span>
                  <div className="font-mono text-[#0A0B0D]">{formatDateTime(booking.endMs)}</div>
                </div>
                <div>
                  <span className="text-[#7D818C]">Area</span>
                  <div className="text-[#0A0B0D]">{booking.area}</div>
                </div>
                <div>
                  <span className="text-[#7D818C]">Total</span>
                  <div className="font-semibold text-[#0A0B0D]">{formatINR(booking.totalAmount)}</div>
                </div>
              </div>

              {booking.status === 'active' && booking.endMs > nowMs && (
                <div className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 font-mono text-xs font-medium text-[#065F46]">
                  <Clock className="h-4 w-4" />
                  <span>Time remaining: {formatCountdown(booking.endMs, nowMs)}</span>
                </div>
              )}

              {booking.status === 'confirmed' && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="w-full rounded-full border border-[#FECDD3] bg-white px-4 py-2.5 text-xs font-semibold text-[#BE123C] transition hover:bg-[#BE123C] hover:text-white disabled:opacity-50"
                >
                  {cancelling ? 'Cancelling…' : 'Cancel & release slot'}
                </button>
              )}

              {booking.status === 'cancelled' && (
                <div className="flex items-center gap-2 text-xs font-medium text-[#047857]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Slot released back to live availability.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
