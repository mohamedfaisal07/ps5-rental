import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  DAY_MS,
  HOUR_MS,
  formatCompactDateTime,
  formatDateTime,
  formatDayHeader,
  formatTimeOnly,
  getStartOfLocalDay,
  roundUpToHour,
} from '../lib/time';

export function LiveTimeline({ units, slots, nowMs, onPickSlot }) {
  const [dayOffset, setDayOffset] = useState(0);
  const [selectedDayMs, setSelectedDayMs] = useState(() => getStartOfLocalDay(nowMs));
  const [activeSlotPopup, setActiveSlotPopup] = useState(null);

  const todayStart = getStartOfLocalDay(nowMs);
  const days = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 7; i++) {
      arr.push(todayStart + (dayOffset + i) * DAY_MS);
    }
    return arr;
  }, [todayStart, dayOffset]);

  const hours = useMemo(() => {
    const arr = [];
    for (let h = 0; h < 24; h++) {
      arr.push(selectedDayMs + h * HOUR_MS);
    }
    return arr;
  }, [selectedDayMs]);

  const activeUnits = units.filter((u) => u.status === 'active');

  return (
    <div className="rounded-[24px] border border-[#E5E7EB] bg-white p-5 shadow-sm sm:p-8">
      {/* Header & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFEFEA] pb-5">
        <div>
          <h3 className="font-display text-xl font-bold text-[#0A0B0D]">
            7-day live calendar
          </h3>
          <p className="mt-1 text-xs text-[#6B7280]">
            Click any open day or hour to reserve immediately. Red stripes indicate booked slots in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#52555E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] border border-[#A7F3D0] bg-[#ECFDF5]" />
            Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="booked-hatch h-2.5 w-2.5 rounded-[3px] border border-[#FECDD3]" />
            Booked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="blocked-hatch h-2.5 w-2.5 rounded-[3px] border border-[#FDE68A]" />
            Shop hold
          </span>

          <div className="flex items-center gap-1 pl-1">
            <button
              type="button"
              disabled={dayOffset === 0}
              onClick={() => setDayOffset((d) => Math.max(0, d - 7))}
              className="btn-outline flex h-8 w-8 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-35"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDayOffset((d) => Math.min(28, d + 7))}
              className="btn-outline flex h-8 w-8 items-center justify-center rounded-full"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 7-Day Grid */}
      <div className="mt-5 overflow-x-auto pb-2">
        <div className="min-w-[680px]">
          <div className="grid grid-cols-[150px_repeat(7,1fr)] gap-2 pb-2.5">
            <div className="px-2 py-1 text-[11px] font-medium text-[#7D818C]">Console</div>
            {days.map((dMs) => {
              const info = formatDayHeader(dMs);
              const isToday = dMs === todayStart;
              const isSelected = dMs === selectedDayMs;
              return (
                <button
                  key={dMs}
                  type="button"
                  onClick={() => {
                    setSelectedDayMs(dMs);
                    setActiveSlotPopup(null);
                  }}
                  className={`flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition-colors duration-200 ${
                    isSelected
                      ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#0A0A0A] hover:border-[#0B5CFF] hover:bg-[#EFF4FF]'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] uppercase tracking-wider ${
                      isSelected ? 'text-white/70' : 'text-[#7D818C]'
                    }`}
                  >
                    {isToday ? 'Today' : info.weekday}
                  </span>
                  <span className="mt-0.5 font-display text-sm font-bold">
                    {info.day} {info.month}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5">
            {activeUnits.map((unit) => (
              <div
                key={unit.id}
                className="grid grid-cols-[150px_repeat(7,1fr)] items-stretch gap-2"
              >
                <div className="flex flex-col justify-center rounded-xl border border-[#EFEFEA] bg-[#FAFAF8] px-3.5 py-3">
                  <span className="font-display text-sm font-semibold text-[#0A0B0D]">
                    {unit.name}
                  </span>
                  <span className="font-mono text-[10px] text-[#7D818C]">{unit.shortCode}</span>
                </div>

                {days.map((dMs) => {
                  const dayEnd = dMs + DAY_MS;
                  const daySlots = slots.filter(
                    (s) => s.unitId === unit.id && s.startMs < dayEnd && s.endMs > dMs
                  );
                  const isPastDay = dayEnd <= nowMs;

                  return (
                    <div
                      key={dMs}
                      onClick={() => {
                        setSelectedDayMs(dMs);
                        if (daySlots.length === 0 && !isPastDay) {
                          const defaultStart =
                            dMs === todayStart
                              ? roundUpToHour(nowMs + 15 * 60_000)
                              : dMs + 10 * HOUR_MS;
                          onPickSlot(unit.id, defaultStart, defaultStart + DAY_MS);
                        }
                      }}
                      className={`group relative flex h-16 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border p-2 transition-colors duration-200 ${
                        daySlots.length === 0
                          ? 'border-[#E6E6E1] bg-[#FFFFFF] hover:border-[#047857] hover:bg-[#ECFDF5]'
                          : 'border-[#E6E6E1] bg-[#FFFFFF] hover:border-[#0A0B0D]/40'
                      }`}
                    >
                      <div className="relative h-5 w-full overflow-hidden rounded-[5px] bg-[#ECFDF5]">
                        {daySlots.map((slot) => {
                          const leftPct = Math.max(0, ((slot.startMs - dMs) / DAY_MS) * 100);
                          const rightPct = Math.min(100, ((slot.endMs - dMs) / DAY_MS) * 100);
                          const widthPct = Math.max(5, rightPct - leftPct);
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              title={`Already booked by ${slot.bookedBy} · ${formatDateTime(slot.startMs)} to ${formatDateTime(slot.endMs)}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDayMs(dMs);
                                setActiveSlotPopup({ ...slot, unitName: unit.name });
                              }}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`absolute inset-y-0 rounded-[4px] border transition-opacity hover:opacity-80 ${
                                slot.status === 'blocked'
                                  ? 'blocked-hatch border-[#F59E0B]/60'
                                  : 'booked-hatch border-[#E11D48]/55'
                              }`}
                            />
                          );
                        })}
                        {dMs === todayStart && (
                          <span
                            style={{ left: `${((nowMs - dMs) / DAY_MS) * 100}%` }}
                            className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#0046C7]"
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[10px]">
                        {daySlots.length === 0 ? (
                          <>
                            <span className="font-medium text-[#047857]">Open</span>
                            <Plus className="h-3 w-3 text-[#047857] opacity-0 transition-opacity group-hover:opacity-100" />
                          </>
                        ) : (
                          <span className="truncate font-mono text-[#BE123C]">
                            {daySlots.length === 1
                              ? `Till ${formatTimeOnly(daySlots[0].endMs)}`
                              : `${daySlots.length} bookings`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Booked Slot Banner */}
      {activeSlotPopup && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs sm:text-sm">
          <span className="text-[#881337]">
            <strong>{activeSlotPopup.unitName}</strong> is already booked by{' '}
            <strong>{activeSlotPopup.status === 'blocked' ? 'the shop' : 'someone'}</strong> from{' '}
            <span className="font-mono">{formatCompactDateTime(activeSlotPopup.startMs)}</span> until{' '}
            <span className="font-mono">{formatCompactDateTime(activeSlotPopup.endMs)}</span>.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onPickSlot(
                  activeSlotPopup.unitId,
                  activeSlotPopup.endMs,
                  activeSlotPopup.endMs + DAY_MS
                )
              }
              className="btn-ink rounded-full px-3.5 py-1.5 text-xs font-semibold"
            >
              Book after {formatTimeOnly(activeSlotPopup.endMs)}
            </button>
            <button
              type="button"
              onClick={() => setActiveSlotPopup(null)}
              className="rounded-full px-2.5 py-1.5 text-xs font-medium text-[#881337] hover:bg-[#FFE4E6]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Hourly Zoom Strip */}
      <div className="mt-7 border-t border-[#EFEFEA] pt-6">
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-sm font-semibold text-[#0A0B0D]">
            Hourly view —{' '}
            <span className="text-[#0B5CFF]">
              {new Intl.DateTimeFormat('en-IN', {
                timeZone: 'Asia/Kolkata',
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              }).format(new Date(selectedDayMs))}
            </span>
          </div>
          <span className="text-[11px] text-[#7D818C]">
            Select any open hour to start your rental then
          </span>
        </div>

        <div className="space-y-3 overflow-x-auto pb-1">
          {activeUnits.map((unit) => (
            <div key={unit.id} className="min-w-[740px]">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-[#0A0B0D]">{unit.name}</span>
                <span className="font-mono text-[10px] text-[#7D818C]">12 AM → 11 PM IST</span>
              </div>
              <div className="grid grid-cols-24 gap-1">
                {hours.map((hMs) => {
                  const slot = slots.find(
                    (s) => s.unitId === unit.id && s.startMs < hMs + HOUR_MS && s.endMs > hMs
                  );
                  const isPast = hMs + HOUR_MS <= nowMs;
                  const hourLabel = new Date(hMs).getHours();
                  const shortLabel =
                    hourLabel === 0
                      ? '12a'
                      : hourLabel === 12
                      ? '12p'
                      : hourLabel > 12
                      ? `${hourLabel - 12}`
                      : `${hourLabel}`;

                  if (slot) {
                    return (
                      <button
                        key={hMs}
                        type="button"
                        onClick={() => setActiveSlotPopup({ ...slot, unitName: unit.name })}
                        title={`Already booked by ${slot.bookedBy} until ${formatDateTime(slot.endMs)}`}
                        className={`flex h-9 items-center justify-center rounded-md border font-mono text-[10px] font-medium transition-opacity hover:opacity-75 ${
                          slot.status === 'blocked'
                            ? 'blocked-hatch border-[#F59E0B]/50 text-[#92400E]'
                            : 'booked-hatch border-[#E11D48]/45 text-[#9F1239]'
                        }`}
                      >
                        {shortLabel}
                      </button>
                    );
                  }
                  if (isPast) {
                    return (
                      <div
                        key={hMs}
                        className="flex h-9 items-center justify-center rounded-md border border-[#F0F0EC] bg-[#FAFAF8] font-mono text-[10px] text-[#B4B6BE]"
                      >
                        {shortLabel}
                      </div>
                    );
                  }
                  return (
                    <button
                      key={hMs}
                      type="button"
                      title={`Available — click to book ${unit.name} at ${formatDateTime(hMs)}`}
                      onClick={() => onPickSlot(unit.id, hMs, hMs + DAY_MS)}
                      className="flex h-9 items-center justify-center rounded-md border border-[#D1FAE5] bg-[#ECFDF5]/65 font-mono text-[10px] font-medium text-[#047857] transition-all duration-150 hover:scale-105 hover:border-[#047857] hover:bg-[#047857] hover:text-white"
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
