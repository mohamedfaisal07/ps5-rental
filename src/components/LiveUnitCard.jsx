import { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Gamepad2, Lock, ShoppingBag } from 'lucide-react';
import {
  checkUnitAvailability,
  formatCompactDateTime,
  formatCountdown,
  formatDateTime,
  formatINR,
  getUnitLiveStatus,
} from '../lib/time';

const BUNDLE_SWATCHES = {
  'PS5-01': [
    { id: 'console', label: 'Console', img: '/images/ps5-cutout.png', cutout: true, note: 'PS5 Disc + 2 DualSense' },
    { id: 'photo', label: 'Studio', img: '/images/ps5-hero.jpg', cutout: false, note: 'Crisp Disc Edition Unit' },
    { id: 'gta', label: 'GTA 6', img: '/images/game-gta6.jpg', cutout: false, note: 'GTA 6 pre-loaded' },
    { id: 'fifa', label: 'FC 25', img: '/images/game-fc25.jpg', cutout: false, note: 'FIFA / FC 25 ready' },
  ],
  'PS5-02': [
    { id: 'console', label: 'Console', img: '/images/ps5-hero.jpg', cutout: false, note: 'PS5 Disc + 2 DualSense' },
    { id: 'setup', label: 'Desk Shot', img: '/images/ps5-setup.jpg', cutout: false, note: 'Compact Vertical Setup' },
    { id: 'pad', label: 'Controllers', img: '/images/ps5-controller.jpg', cutout: false, note: 'DualSense Wireless Pads' },
    { id: 'gow', label: 'God of War', img: '/images/game-gow.jpg', cutout: false, note: 'Ragnarök pre-loaded' },
  ],
};

const DEFAULT_SWATCHES = BUNDLE_SWATCHES['PS5-01'];

export function LiveUnitCard({
  unit,
  slots,
  nowMs,
  settings,
  filterStartMs,
  filterEndMs,
  hasCustomFilter,
  alternativeUnit,
  onBookUnit,
}) {
  const swatches = BUNDLE_SWATCHES[unit.id] || DEFAULT_SWATCHES;
  const [activeSwatchId, setActiveSwatchId] = useState(swatches[0].id);
  const swatch = swatches.find((s) => s.id === activeSwatchId) || swatches[0];

  const dailyRate = unit.dailyRateOverride ?? settings.pricePerDay;
  const live = getUnitLiveStatus(unit, nowMs, slots, settings.turnaroundMinutes);
  const windowCheck = hasCustomFilter
    ? checkUnitAvailability(unit.id, filterStartMs, filterEndMs, slots, settings.turnaroundMinutes)
    : null;

  const isUnavailableNow = live.state === 'booked' || live.state === 'blocked';
  const isMaintenance = live.state === 'maintenance';
  const isWindowBlocked = hasCustomFilter && windowCheck && !windowCheck.available;

  const cardState = isMaintenance
    ? 'maintenance'
    : isWindowBlocked
    ? 'booked'
    : hasCustomFilter
    ? 'available'
    : live.state;

  return (
    <article
      className={`hover-card group flex min-w-0 flex-col overflow-hidden rounded-[22px] border bg-white p-4 sm:p-5 ${
        cardState === 'booked'
          ? 'border-[#FECDD3] hover:border-[#E11D48]'
          : cardState === 'available'
          ? 'border-[#E5E7EB] hover:border-[#0B5CFF]'
          : 'border-[#E5E7EB] hover:border-[#0A0A0A]'
      }`}
    >
      {/* Floating REAL product image window (SKO e-commerce card) */}
      <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-2xl bg-[#F3F6FA]">
        <img
          src={swatch.img}
          alt={`${unit.name} — ${swatch.label}`}
          className={
            swatch.cutout
              ? 'h-56 w-auto max-w-[90%] object-contain drop-shadow-[0_18px_22px_rgba(10,10,10,0.18)] transition-transform duration-300 group-hover:scale-105'
              : 'h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105'
          }
        />

        {/* Subtle bottom gradient for label legibility on photos */}
        {!swatch.cutout && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent" />
        )}

        {/* Top-left live status pill */}
        <div className="absolute top-3 left-3">
          {isMaintenance ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#6B7280] shadow-sm">
              Maintenance
            </span>
          ) : cardState === 'available' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#047857] shadow-md">
              <span className="relative h-2 w-2 rounded-full bg-[#059669] text-[#059669] live-pulse" />
              {hasCustomFilter ? 'Open For Dates' : 'Available Now'}
            </span>
          ) : cardState === 'blocked' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFBEB] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#B45309] shadow-md">
              <Lock className="h-3 w-3" />
              Shop Hold
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E11D48] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-white shadow-md">
              <Lock className="h-3 w-3" />
              Already Booked
            </span>
          )}
        </div>

        {/* Top-right unit badge / live countdown */}
        {isUnavailableNow && !hasCustomFilter && !isMaintenance ? (
          <div className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 font-mono text-[10px] font-bold text-[#BE123C] shadow-md tabular-nums">
            <Clock className="h-3 w-3" />
            {formatCountdown(live.freeAt, nowMs)}
          </div>
        ) : (
          <div className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-1 font-mono text-[10px] font-bold text-[#0A0A0A] shadow-md">
            {unit.shortCode}
          </div>
        )}

        <span className="absolute bottom-2.5 left-3 rounded-md bg-white/92 px-2 py-0.5 text-[10px] font-bold text-[#0A0A0A] shadow-sm backdrop-blur-sm">
          {swatch.note}
        </span>
      </div>

      {/* SKO-style REAL photo thumbnail swatch selector */}
      <div className="mt-3.5 grid grid-cols-4 gap-2">
        {swatches.map((s) => {
          const active = activeSwatchId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveSwatchId(s.id)}
              title={s.label}
              className={`relative h-12 overflow-hidden rounded-lg border-2 bg-[#F3F4F6] transition ${
                active
                  ? 'border-[#0B5CFF] shadow-sm'
                  : 'border-[#E5E7EB] opacity-80 hover:border-[#0A0A0A] hover:opacity-100'
              }`}
            >
              <img
                src={s.img}
                alt={s.label}
                className={s.cutout ? 'h-full w-full object-contain p-1' : 'h-full w-full object-cover'}
              />
            </button>
          );
        })}
      </div>

      {/* Category & Title */}
      <div className="mt-4">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#0B5CFF]">
          PS5 Disc · {unit.storage}
        </div>
        <h3 className="mt-0.5 font-display text-xl font-extrabold uppercase tracking-tight text-[#0A0A0A]">
          {unit.name}
        </h3>
      </div>

      {/* Live Booking Status Banner */}
      <div className="mt-3">
        {isWindowBlocked ? (
          <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#9F1239]">
            <strong>
              Already booked by {windowCheck.conflict?.status === 'blocked' ? 'the shop' : 'someone'} until{' '}
              <span className="font-mono">{formatDateTime(windowCheck.freeAt)}</span>.
            </strong>
            {alternativeUnit ? ` ${alternativeUnit.name} is free for this slot!` : ''}
          </div>
        ) : isUnavailableNow && !hasCustomFilter ? (
          <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#9F1239]">
            <strong>
              Already booked by {live.state === 'blocked' ? 'the shop' : 'someone'} until{' '}
              <span className="font-mono">{formatDateTime(live.freeAt)}</span>.
            </strong>{' '}
            Pre-book starting right after.
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
            <span>
              {hasCustomFilter
                ? `Free for ${formatCompactDateTime(filterStartMs)} → ${formatCompactDateTime(filterEndMs)}`
                : live.nextSlot
                ? `Free now · next booking ${formatCompactDateTime(live.nextSlot.startMs)}`
                : 'Free now for doorstep Trichy delivery'}
            </span>
          </div>
        )}
      </div>

      {/* Price & SKO Pill */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <span className="block text-[11px] font-medium text-[#6B7280]">Starts From</span>
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-extrabold text-[#0A0A0A] tabular-nums">
              {formatINR(dailyRate)}
            </span>
            <span className="text-xs font-medium text-[#6B7280]">/ 24 hrs</span>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF4FF] px-2.5 py-1 text-[11px] font-bold text-[#0B5CFF]">
          <Gamepad2 className="h-3.5 w-3.5" />
          {unit.includedControllers} Pads Free
        </span>
      </div>

      {/* CTA */}
      <div className="mt-4 flex gap-2 pt-1">
        {isMaintenance ? (
          <button
            type="button"
            disabled
            className="w-full cursor-not-allowed rounded-xl bg-[#E5E7EB] px-4 py-3 text-sm font-bold text-[#6B7280]"
          >
            Currently Offline
          </button>
        ) : isWindowBlocked ? (
          <>
            <button
              type="button"
              onClick={() => onBookUnit(unit.id, windowCheck.freeAt)}
              className="btn-ink flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold"
            >
              <span>Book After {formatCompactDateTime(windowCheck.freeAt)}</span>
            </button>
            {alternativeUnit && (
              <button
                type="button"
                onClick={() => onBookUnit(alternativeUnit.id, filterStartMs, filterEndMs)}
                className="btn-royal inline-flex items-center gap-1 rounded-xl px-4 py-3 text-sm font-bold"
              >
                {alternativeUnit.shortCode}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </>
        ) : isUnavailableNow && !hasCustomFilter ? (
          <button
            type="button"
            onClick={() => onBookUnit(unit.id, live.freeAt)}
            className="btn-ink flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold"
          >
            <Clock className="h-4 w-4" />
            <span>Pre-Book From {formatCompactDateTime(live.freeAt)}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              onBookUnit(unit.id, hasCustomFilter ? filterStartMs : null, hasCustomFilter ? filterEndMs : null)
            }
            className="btn-ink flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Book {unit.name}</span>
          </button>
        )}
      </div>
    </article>
  );
}
