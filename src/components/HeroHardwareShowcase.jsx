import { ArrowUpRight } from 'lucide-react';
import { formatCompactDateTime, formatCountdown, formatINR, getUnitLiveStatus } from '../lib/time';

export function HeroHardwareShowcase({ units, slots, nowMs, settings, onBookUnit }) {
  const displayUnits = units.slice(0, 2);

  return (
    <div className="w-full min-w-0">
      {/* Gallery studio plate */}
      <div className="overflow-hidden rounded-[24px] border border-[#E6E6E1] bg-[#F6F6F3] transition-colors duration-300 hover:border-[#D0D0C8]">
        {/* Architectural product plate */}
        <div className="relative flex h-64 items-center justify-center border-b border-[#E6E6E1] bg-gradient-to-b from-[#FAF9F7] to-[#EFEFEA] px-6 py-8 sm:h-72">
          <div className="absolute top-4 left-5 font-mono text-[11px] font-medium text-[#7D818C]">
            Disc Edition · 4K 120Hz
          </div>
          <div className="absolute top-4 right-5 font-mono text-[11px] font-medium text-[#0A0B0D]">
            {formatINR(settings.pricePerDay)} / day
          </div>

          <svg
            viewBox="0 0 420 220"
            className="h-full w-full max-w-[380px] transition-transform duration-500 ease-out hover:scale-[1.03]"
            role="img"
            aria-label="PlayStation 5 console with two DualSense controllers"
          >
            <defs>
              <linearGradient id="plateWhite" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#E4E4DF" />
              </linearGradient>
              <linearGradient id="plateShade" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F5F5F2" />
                <stop offset="100%" stopColor="#D3D3CC" />
              </linearGradient>
              <linearGradient id="coreInk" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1A1D24" />
                <stop offset="100%" stopColor="#0A0B0D" />
              </linearGradient>
              <radialGradient id="floorShadow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#0A0B0D" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0A0B0D" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Clean studio contact shadow */}
            <ellipse cx="210" cy="196" rx="155" ry="11" fill="url(#floorShadow)" />

            {/* Secondary PS5 silhouette behind (subtle twin unit cue) */}
            <g transform="translate(232, 26) scale(0.76)" opacity="0.48">
              <path d="M26 22 C34 8, 52 8, 58 20 L66 184 L20 184 Z" fill="#2A2D36" />
              <path d="M12 18 C22 10, 28 24, 30 58 L24 184 L6 184 C12 126, 6 66, 12 18 Z" fill="#EAEAE5" stroke="#CECEC6" strokeWidth="1" />
              <path d="M58 18 C68 8, 80 14, 84 38 C78 98, 82 142, 74 184 L58 184 Z" fill="#F8F8F6" stroke="#D2D2CA" strokeWidth="1" />
              <path d="M28 26 L30 96" stroke="#0046C7" strokeWidth="2.5" strokeLinecap="round" />
            </g>

            {/* Primary PS5 Console */}
            <g transform="translate(154, 10)">
              <ellipse cx="52" cy="186" rx="44" ry="5.5" fill="#1F2229" />
              <path d="M28 14 C38 6, 66 6, 76 16 L82 184 L24 184 Z" fill="url(#coreInk)" />
              {/* Refined cobalt status line */}
              <path d="M27.5 24 L27.5 104" stroke="#0046C7" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M76.5 24 L76.5 104" stroke="#0046C7" strokeWidth="2.6" strokeLinecap="round" />
              {/* Left sculpted shell */}
              <path
                d="M12 8 C22 0, 30 14, 33 48 L28 184 L8 184 C14 130, 2 56, 12 8 Z"
                fill="url(#plateShade)"
                stroke="#D4D4CE"
                strokeWidth="1"
              />
              {/* Right disc-edition shell */}
              <path
                d="M72 14 C82 0, 95 4, 100 24 C95 68, 104 110, 98 184 L72 184 C76 122, 74 58, 72 14 Z"
                fill="url(#plateWhite)"
                stroke="#D4D4CE"
                strokeWidth="1"
              />
              <rect x="92" y="118" width="2.2" height="32" rx="1" fill="#1E2028" />
              <rect x="51" y="132" width="3" height="9" rx="1" fill="#4B505C" />
              <rect x="51.3" y="154" width="2.4" height="7" rx="1" fill="#0046C7" />
            </g>

            {/* DualSense Left */}
            <g transform="translate(56, 134) rotate(-6)">
              <path
                d="M14 20 C24 6, 72 6, 82 20 L92 48 C94 58, 82 62, 76 52 L68 38 L28 38 L20 52 C14 62, 2 58, 4 48 Z"
                fill="#FFFFFF"
                stroke="#D2D2CA"
                strokeWidth="1.2"
              />
              <path d="M27 25 L69 25 L64 41 L32 41 Z" fill="#0A0B0D" />
              <path d="M35 12 L61 12 L59 24 L37 24 Z" fill="#F1F1EC" stroke="#D8D8D1" strokeWidth="0.9" />
              <path d="M34 13 L36 23" stroke="#0046C7" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M62 13 L60 23" stroke="#0046C7" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="36" cy="34" r="5.5" fill="#1C1F26" />
              <circle cx="60" cy="34" r="5.5" fill="#1C1F26" />
              <path d="M21 19 h7 M24.5 15.5 v7" stroke="#52555E" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="71" cy="17" r="1.6" fill="#0A0B0D" />
              <circle cx="75" cy="21" r="1.6" fill="#0A0B0D" />
              <circle cx="67" cy="21" r="1.6" fill="#0A0B0D" />
              <circle cx="71" cy="25" r="1.6" fill="#0A0B0D" />
            </g>

            {/* DualSense Right */}
            <g transform="translate(274, 140) rotate(7) scale(0.9)">
              <path
                d="M14 20 C24 6, 72 6, 82 20 L92 48 C94 58, 82 62, 76 52 L68 38 L28 38 L20 52 C14 62, 2 58, 4 48 Z"
                fill="#FFFFFF"
                stroke="#D2D2CA"
                strokeWidth="1.2"
              />
              <path d="M27 25 L69 25 L64 41 L32 41 Z" fill="#0A0B0D" />
              <path d="M35 12 L61 12 L59 24 L37 24 Z" fill="#F1F1EC" stroke="#D8D8D1" strokeWidth="0.9" />
              <path d="M34 13 L36 23" stroke="#0046C7" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M62 13 L60 23" stroke="#0046C7" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="36" cy="34" r="5.5" fill="#1C1F26" />
              <circle cx="60" cy="34" r="5.5" fill="#1C1F26" />
              <path d="M21 19 h7 M24.5 15.5 v7" stroke="#52555E" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="71" cy="17" r="1.6" fill="#0A0B0D" />
              <circle cx="75" cy="21" r="1.6" fill="#0A0B0D" />
              <circle cx="67" cy="21" r="1.6" fill="#0A0B0D" />
              <circle cx="71" cy="25" r="1.6" fill="#0A0B0D" />
            </g>
          </svg>
        </div>

        {/* Clean hairline live rows */}
        <div className="divide-y divide-[#E6E6E1] bg-white">
          {displayUnits.map((unit) => {
            const live = getUnitLiveStatus(unit, nowMs, slots, settings.turnaroundMinutes);
            const isFree = live.state === 'available';
            const isMaint = live.state === 'maintenance';

            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => onBookUnit(unit.id, isFree ? null : live.freeAt)}
                className={`group flex w-full min-w-0 flex-col gap-2 px-5 py-4 text-left transition-colors duration-200 sm:flex-row sm:items-center sm:justify-between ${
                  isFree
                    ? 'hover:bg-[#ECFDF5]'
                    : isMaint
                    ? 'hover:bg-[#F6F6F3]'
                    : 'hover:bg-[#FFF1F2]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      isFree
                        ? 'bg-[#047857]'
                        : isMaint
                        ? 'bg-[#9CA3AF]'
                        : 'bg-[#BE123C]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-display text-sm font-semibold text-[#0A0B0D]">
                        {unit.name}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          isFree
                            ? 'text-[#047857]'
                            : isMaint
                            ? 'text-[#6B7280]'
                            : 'text-[#BE123C]'
                        }`}
                      >
                        {isFree ? 'Available now' : isMaint ? 'Maintenance' : 'Already booked'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      {isFree
                        ? live.nextSlot
                          ? `Next reservation ${formatCompactDateTime(live.nextSlot.startMs)}`
                          : 'Open for doorstep delivery across Trichy'
                        : isMaint
                        ? 'Temporarily offline'
                        : `Free again ${formatCompactDateTime(live.freeAt)}`}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 pl-5 sm:pl-0 sm:text-right">
                  {!isFree && !isMaint && (
                    <span className="font-mono text-xs font-medium text-[#BE123C] tabular-nums">
                      {formatCountdown(live.freeAt, nowMs)}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold transition-transform duration-200 group-hover:translate-x-0.5 ${
                      isFree ? 'text-[#047857]' : 'text-[#0A0B0D]'
                    }`}
                  >
                    {isFree ? 'Book' : 'Reserve after'}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
