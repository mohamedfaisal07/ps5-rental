import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  DAY_MS,
  buildWhatsappUrl,
  checkUnitAvailability,
  combineDateAndHour,
  findEarliestFreeSlot,
  formatCompactDateTime,
  formatDateTime,
  formatINR,
  roundUpToHour,
  toDateInputValue,
  toHourInputValue,
} from '../lib/time';

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => {
  const val = `${String(h).padStart(2, '0')}:00`;
  const label =
    h === 0 ? '12:00 AM' : h === 12 ? '12:00 PM' : h > 12 ? `${h - 12}:00 PM` : `${h}:00 AM`;
  return { val, label };
});

export function BookingModal({
  open,
  onClose,
  units,
  games,
  slots,
  areas,
  settings,
  nowMs,
  initialUnitId,
  initialStartMs,
  initialEndMs,
  preselectedGames,
  onBooked,
}) {
  const [unitId, setUnitId] = useState('AUTO');
  const [startDate, setStartDate] = useState('');
  const [startHour, setStartHour] = useState('10:00');
  const [durationDays, setDurationDays] = useState(1);
  const [selectedGames, setSelectedGames] = useState([]);
  const [extraControllers, setExtraControllers] = useState(0);
  const [includeMonitor, setIncludeMonitor] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('Thillai Nagar');
  const [address, setAddress] = useState('');
  const [idProofType, setIdProofType] = useState('Aadhaar Card');
  const [paymentMode, setPaymentMode] = useState('cod');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setConfirmation(null);
    setCopiedCode(false);

    const baseStart = initialStartMs
      ? Math.max(roundUpToHour(nowMs), initialStartMs)
      : roundUpToHour(nowMs + 15 * 60_000);

    setStartDate(toDateInputValue(baseStart));
    setStartHour(toHourInputValue(baseStart));

    if (initialEndMs && initialEndMs > baseStart) {
      const d = Math.max(1, Math.min(14, Math.round((initialEndMs - baseStart) / DAY_MS)));
      setDurationDays(d);
    } else {
      setDurationDays(1);
    }

    setUnitId(initialUnitId || 'AUTO');
    setSelectedGames(
      preselectedGames?.length ? preselectedGames.slice(0, 5) : ['GTA 6', 'FIFA / EA FC 25', 'Mortal Kombat 1']
    );
    if (areas?.length && !areas.includes(area)) {
      setArea(areas[0]);
    }
  }, [open, initialUnitId, initialStartMs, initialEndMs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const startMs = useMemo(() => combineDateAndHour(startDate, startHour), [startDate, startHour]);
  const endMs = startMs + durationDays * DAY_MS;

  const activeUnits = useMemo(() => units.filter((u) => u.status === 'active'), [units]);

  const unitChecks = useMemo(() => {
    const map = {};
    for (const u of activeUnits) {
      map[u.id] = checkUnitAvailability(u.id, startMs, endMs, slots, settings.turnaroundMinutes);
    }
    return map;
  }, [activeUnits, startMs, endMs, slots, settings.turnaroundMinutes]);

  const freeUnitsForSlot = activeUnits.filter((u) => unitChecks[u.id]?.available);

  const selectedUnitCheck =
    unitId === 'AUTO'
      ? freeUnitsForSlot.length > 0
        ? { available: true, assignedUnit: freeUnitsForSlot[0] }
        : { available: false, assignedUnit: null }
      : {
          ...unitChecks[unitId],
          assignedUnit: activeUnits.find((u) => u.id === unitId) || null,
        };

  const earliestFallback = useMemo(
    () =>
      !selectedUnitCheck.available
        ? findEarliestFreeSlot(activeUnits, slots, durationDays * 24, nowMs, settings.turnaroundMinutes)
        : null,
    [selectedUnitCheck.available, activeUnits, slots, durationDays, nowMs, settings.turnaroundMinutes]
  );

  const activeRateUnit = selectedUnitCheck.assignedUnit || activeUnits[0];
  const pricePerDay = activeRateUnit?.dailyRateOverride ?? settings.pricePerDay;
  const addOnPerDay =
    extraControllers * settings.extraControllerFee + (includeMonitor ? settings.monitorFee : 0);
  const addOnTotal = addOnPerDay * durationDays;
  const baseTotal = pricePerDay * durationDays;
  const totalAmount = baseTotal + addOnTotal + Number(settings.deliveryFee || 0);

  if (!open) return null;

  function applyPreset(preset) {
    let target = roundUpToHour(nowMs + 15 * 60_000);
    if (preset === 'tonight') {
      const d = new Date(nowMs);
      d.setHours(19, 0, 0, 0);
      if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
      target = d.getTime();
    } else if (preset === 'tomorrow') {
      const d = new Date(nowMs);
      d.setDate(d.getDate() + 1);
      d.setHours(10, 0, 0, 0);
      target = d.getTime();
    } else if (preset === 'weekend') {
      const d = new Date(nowMs);
      const daysUntilFri = (5 - d.getDay() + 7) % 7 || 7;
      d.setDate(d.getDate() + daysUntilFri);
      d.setHours(18, 0, 0, 0);
      target = d.getTime();
    }
    setStartDate(toDateInputValue(target));
    setStartHour(toHourInputValue(target));
    setErrorMsg('');
  }

  function toggleGame(title) {
    setSelectedGames((prev) => {
      if (prev.includes(title)) return prev.filter((g) => g !== title);
      if (prev.length >= 5) return [...prev.slice(1), title];
      return [...prev, title];
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedUnitCheck.available) {
      setErrorMsg('That slot is already booked by someone else. Please pick a free console or time.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBooking({
        unitId: unitId === 'AUTO' ? freeUnitsForSlot[0]?.id || 'AUTO' : unitId,
        startMs,
        endMs,
        customerName: customerName.trim(),
        phone: phone.trim(),
        area,
        address: address.trim(),
        idProofType,
        games: selectedGames,
        extraControllers,
        includeMonitor,
        paymentMode,
        notes: notes.trim(),
      });
      setConfirmation(res.booking);
      onBooked?.(res.booking);
    } catch (err) {
      setErrorMsg(err.message || 'Booking failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyCode() {
    if (!confirmation?.bookingCode) return;
    navigator.clipboard?.writeText(confirmation.bookingCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0B0D]/40 p-3 backdrop-blur-sm sm:p-5">
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-[#E6E6E1] bg-white shadow-[0_32px_90px_-20px_rgba(10,11,13,0.3)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFEFEA] px-6 py-4 sm:px-8">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0A0B0D]">
              {confirmation ? 'Booking confirmed' : 'Reserve your PS5'}
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {confirmation
                ? 'Your slot is now locked in real time for everyone in Trichy.'
                : `Instant live lock · ${formatINR(settings.pricePerDay)}/day`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6E6E1] text-[#52555E] transition hover:border-[#0A0B0D] hover:text-[#0A0B0D]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {confirmation ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-6 text-center">
                <CheckCircle2 className="h-10 w-10 text-[#047857]" />
                <h3 className="mt-3 font-display text-2xl font-bold text-[#0A0B0D]">
                  {confirmation.unitName} reserved
                </h3>
                <p className="mt-1 max-w-md text-sm text-[#065F46]">
                  Everyone else now sees this console as <strong>already booked</strong> until{' '}
                  {formatDateTime(confirmation.endMs)}.
                </p>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="mt-4 inline-flex items-center gap-2.5 rounded-xl border border-[#A7F3D0] bg-white px-5 py-2.5 font-mono text-lg font-bold tracking-wider text-[#0A0B0D] transition hover:border-[#047857]"
                >
                  <span>{confirmation.bookingCode}</span>
                  {copiedCode ? (
                    <Check className="h-4 w-4 text-[#047857]" />
                  ) : (
                    <Copy className="h-4 w-4 text-[#7D818C]" />
                  )}
                </button>
              </div>

              <div className="grid gap-4 rounded-2xl border border-[#E6E6E1] bg-[#FAFAF8] p-5 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-[#7D818C]">Window</span>
                  <p className="mt-0.5 font-mono text-xs font-medium text-[#0A0B0D]">
                    {formatDateTime(confirmation.startMs)} → {formatDateTime(confirmation.endMs)}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#7D818C]">Area</span>
                  <p className="mt-0.5 font-medium text-[#0A0B0D]">{confirmation.area}, Trichy</p>
                </div>
                <div>
                  <span className="text-xs text-[#7D818C]">Games</span>
                  <p className="mt-0.5 text-xs text-[#52555E]">
                    {confirmation.games?.length ? confirmation.games.join(', ') : 'Standard library'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#7D818C]">Total</span>
                  <p className="mt-0.5 font-display text-lg font-bold text-[#0A0B0D]">
                    {formatINR(confirmation.totalAmount)}{' '}
                    <span className="text-xs font-normal text-[#6B7280]">
                      ({confirmation.paymentMode === 'upi_advance' ? 'UPI token / COD' : 'Pay on delivery'})
                    </span>
                  </p>
                </div>
              </div>

              {confirmation.paymentMode === 'upi_advance' && settings.upiId && (
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-xs text-[#1E3A8A]">
                  <strong>UPI token:</strong> Send ₹100 to{' '}
                  <span className="font-mono font-semibold">{settings.upiId}</span> ({settings.upiName}) with note{' '}
                  <span className="font-mono font-semibold">{confirmation.bookingCode}</span>.
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <a
                  href={buildWhatsappUrl(
                    settings.whatsappNumber,
                    `Hi PS5RENTAL.EXPRESS! I just booked ${confirmation.unitName}.\nCode: ${confirmation.bookingCode}\nName: ${confirmation.customerName}\nArea: ${confirmation.area}, Trichy\nFrom: ${formatDateTime(confirmation.startMs)}\nTo: ${formatDateTime(confirmation.endMs)}\nGames: ${confirmation.games?.join(', ') || 'Standard'}\nTotal: ${formatINR(confirmation.totalAmount)}`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#047857] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#065F46]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Confirm on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-outline rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form id="booking-form" onSubmit={handleSubmit} className="space-y-7">
              {/* 1. Date & time */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#0A0B0D]">1. Date & time</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      ['now', 'Next hour'],
                      ['tonight', 'Tonight 7 PM'],
                      ['tomorrow', 'Tomorrow 10 AM'],
                      ['weekend', 'Weekend'],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => applyPreset(key)}
                        className="rounded-full border border-[#E6E6E1] bg-[#FAFAF8] px-3 py-1 text-[11px] font-medium text-[#52555E] transition hover:border-[#0A0B0D] hover:bg-[#0A0B0D] hover:text-white"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Start date</span>
                    <input
                      type="date"
                      value={startDate}
                      min={toDateInputValue(nowMs)}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setErrorMsg('');
                      }}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      required
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Start time (IST)</span>
                    <select
                      value={startHour}
                      onChange={(e) => {
                        setStartHour(e.target.value);
                        setErrorMsg('');
                      }}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                    >
                      {HOUR_OPTIONS.map((o) => (
                        <option key={o.val} value={o.val}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Duration</span>
                    <select
                      value={durationDays}
                      onChange={(e) => {
                        setDurationDays(Number(e.target.value));
                        setErrorMsg('');
                      }}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                    >
                      {[1, 2, 3, 4, 5, 7, 10, 14].map((d) => (
                        <option key={d} value={d}>
                          {d} {d === 1 ? 'Day (24 hrs)' : 'Days'} · {formatINR(d * pricePerDay)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="mt-2 text-xs text-[#6B7280]">
                  Return due: <span className="font-mono font-medium text-[#0A0B0D]">{formatDateTime(endMs)}</span>
                </p>
              </div>

              {/* 2. Console */}
              <div>
                <label className="text-xs font-semibold text-[#0A0B0D]">2. Select console</label>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setUnitId('AUTO')}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      unitId === 'AUTO'
                        ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                        : 'border-[#E6E6E1] bg-white hover:border-[#0A0B0D]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-semibold">Auto-assign</span>
                      <span
                        className={`font-mono text-[10px] font-semibold ${
                          unitId === 'AUTO'
                            ? 'text-white/80'
                            : freeUnitsForSlot.length > 0
                            ? 'text-[#047857]'
                            : 'text-[#BE123C]'
                        }`}
                      >
                        {freeUnitsForSlot.length} open
                      </span>
                    </div>
                    <p className={`mt-1 text-[11px] ${unitId === 'AUTO' ? 'text-white/70' : 'text-[#7D818C]'}`}>
                      Any free PS5 for your dates
                    </p>
                  </button>

                  {activeUnits.map((u) => {
                    const chk = unitChecks[u.id];
                    const isSelected = unitId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setUnitId(u.id)}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? chk?.available
                              ? 'border-[#047857] bg-[#ECFDF5]'
                              : 'border-[#BE123C] bg-[#FFF1F2]'
                            : chk?.available
                            ? 'border-[#E6E6E1] bg-white hover:border-[#047857]/60'
                            : 'border-[#FECDD3] bg-[#FFF1F2]/50 hover:border-[#BE123C]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-semibold text-[#0A0B0D]">
                            {u.name}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-semibold ${
                              chk?.available ? 'text-[#047857]' : 'text-[#BE123C]'
                            }`}
                          >
                            {chk?.available ? 'Open' : 'Booked'}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[#6B7280]">
                          {chk?.available
                            ? `${formatINR(u.dailyRateOverride ?? settings.pricePerDay)}/day`
                            : `Until ${formatCompactDateTime(chk?.freeAt)}`}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {!selectedUnitCheck.available && (
                  <div className="mt-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-[#881337]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C]" />
                        <span>
                          {unitId === 'AUTO'
                            ? 'Both PS5 consoles are already booked by someone for this window.'
                            : `${selectedUnitCheck.assignedUnit?.name} is already booked by someone until ${formatDateTime(
                                selectedUnitCheck.freeAt
                              )}.`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {unitId !== 'AUTO' && freeUnitsForSlot[0] && (
                          <button
                            type="button"
                            onClick={() => setUnitId(freeUnitsForSlot[0].id)}
                            className="rounded-full bg-[#047857] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
                          >
                            Switch to {freeUnitsForSlot[0].name}
                          </button>
                        )}
                        {earliestFallback && (
                          <button
                            type="button"
                            onClick={() => {
                              setUnitId(earliestFallback.unit.id);
                              setStartDate(toDateInputValue(earliestFallback.startMs));
                              setStartHour(toHourInputValue(earliestFallback.startMs));
                            }}
                            className="btn-ink rounded-full px-3.5 py-1.5 text-xs font-semibold"
                          >
                            Jump to {formatCompactDateTime(earliestFallback.startMs)}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Games & Add-ons */}
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <label className="flex items-center justify-between text-xs font-semibold text-[#0A0B0D]">
                    <span>3. Pre-load games</span>
                    <span className="font-mono text-[10px] font-medium text-[#7D818C]">
                      {selectedGames.length}/5
                    </span>
                  </label>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {games
                      .filter((g) => g.available !== false)
                      .map((g) => {
                        const active = selectedGames.includes(g.title);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => toggleGame(g.title)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                              active
                                ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                                : 'border-[#E6E6E1] bg-white text-[#52555E] hover:border-[#0046C7] hover:text-[#0046C7]'
                            }`}
                          >
                            {g.title}
                          </button>
                        );
                      })}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#0A0B0D]">
                    4. Optional add-ons
                  </label>
                  <div className="flex items-center justify-between rounded-xl border border-[#E6E6E1] bg-[#FAFAF8] px-3.5 py-3">
                    <div>
                      <div className="text-xs font-semibold text-[#0A0B0D]">Extra DualSense</div>
                      <div className="text-[11px] text-[#7D818C]">
                        +{formatINR(settings.extraControllerFee)}/day each (2 included)
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[0, 1, 2].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setExtraControllers(n)}
                          className={`h-7 w-8 rounded-lg border text-xs font-semibold transition ${
                            extraControllers === n
                              ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                              : 'border-[#DCDCD6] bg-white text-[#52555E] hover:border-[#0A0B0D]'
                          }`}
                        >
                          +{n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIncludeMonitor((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
                      includeMonitor
                        ? 'border-[#0046C7] bg-[#F0F5FF]'
                        : 'border-[#E6E6E1] bg-[#FAFAF8] hover:border-[#0A0B0D]/40'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#0A0B0D]">27&quot; gaming monitor</div>
                      <div className="text-[11px] text-[#7D818C]">
                        +{formatINR(settings.monitorFee)}/day
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        includeMonitor
                          ? 'border-[#0046C7] bg-[#0046C7] text-white'
                          : 'border-[#C8C8C2] bg-white'
                      }`}
                    >
                      {includeMonitor && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                </div>
              </div>

              {/* 5. Customer details */}
              <div className="space-y-3 border-t border-[#EFEFEA] pt-6">
                <label className="block text-xs font-semibold text-[#0A0B0D]">
                  5. Doorstep delivery details (Trichy)
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Full name *</span>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Arjun Kumar"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 text-sm text-[#0A0B0D] placeholder:text-[#A1A3AA]"
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Mobile / WhatsApp *</span>
                    <input
                      type="tel"
                      required
                      placeholder="10-digit number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 text-sm text-[#0A0B0D] placeholder:text-[#A1A3AA]"
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Trichy area *</span>
                    <select
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 text-sm text-[#0A0B0D]"
                    >
                      {areas.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">ID proof at delivery</span>
                    <select
                      value={idProofType}
                      onChange={(e) => setIdProofType(e.target.value)}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 text-sm text-[#0A0B0D]"
                    >
                      <option value="Aadhaar Card">Aadhaar Card</option>
                      <option value="Driving License">Driving License</option>
                      <option value="Passport">Passport</option>
                      <option value="College ID + Aadhaar">College ID + Aadhaar</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] text-[#7D818C]">Address / landmark *</span>
                  <input
                    type="text"
                    required
                    placeholder="House/Flat no., Street, Landmark in Trichy"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 text-sm text-[#0A0B0D] placeholder:text-[#A1A3AA]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Payment</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMode('cod')}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          paymentMode === 'cod'
                            ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                            : 'border-[#DCDCD6] bg-white text-[#52555E] hover:border-[#0A0B0D]'
                        }`}
                      >
                        Pay on delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMode('upi_advance')}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          paymentMode === 'upi_advance'
                            ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                            : 'border-[#DCDCD6] bg-white text-[#52555E] hover:border-[#0A0B0D]'
                        }`}
                      >
                        ₹100 UPI token
                      </button>
                    </div>
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-[#7D818C]">Note (optional)</span>
                    <input
                      type="text"
                      placeholder="Call 15 min before arrival"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3.5 py-2.5 text-sm text-[#0A0B0D] placeholder:text-[#A1A3AA]"
                    />
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#881337]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C]" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Sticky Summary Footer */}
        {!confirmation && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EFEFEA] bg-[#FAFAF8] px-6 py-4 sm:px-8">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[#0A0B0D] tabular-nums">
                  {formatINR(totalAmount)}
                </span>
                <span className="text-xs text-[#6B7280]">
                  {durationDays}d × {formatINR(pricePerDay)}
                  {addOnTotal > 0 ? ` + ${formatINR(addOnTotal)} add-ons` : ''}
                  {Number(settings.deliveryFee) > 0 ? ` + ${formatINR(settings.deliveryFee)} delivery` : ' · free delivery'}
                </span>
              </div>
              <div className="text-[11px] text-[#7D818C]">
                {selectedUnitCheck.available
                  ? `Locks ${selectedUnitCheck.assignedUnit?.name} immediately`
                  : 'Select an available slot to continue'}
              </div>
            </div>

            <button
              type="submit"
              form="booking-form"
              disabled={submitting || !selectedUnitCheck.available}
              className="btn-ink inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Locking slot…</span>
                </>
              ) : (
                <>
                  <span>Confirm booking</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
