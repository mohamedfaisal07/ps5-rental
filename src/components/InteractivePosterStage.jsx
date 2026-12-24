import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, MoveHorizontal, RotateCw } from 'lucide-react';
import { formatCompactDateTime, formatCountdown, formatINR, getUnitLiveStatus } from '../lib/time';

const POSTER_SLIDES = [
  {
    id: 'ps5',
    index: '01 / 04',
    title: 'SPIN IT',
    kicker: 'PS5 DISC · TRICHY & TN',
    category: 'Console Rental',
    image: '/images/ps5-cutout.png',
    isCutout: true,
    bg: '#FFE01B',
    ink: '#0A0A0A',
    mutedInk: 'rgba(10,10,10,0.72)',
    btnBg: '#0A0A0A',
    btnFg: '#FFE01B',
    stampBorder: 'rgba(10,10,10,0.72)',
    shadowColor: 'rgba(10,10,10,0.28)',
  },
  {
    id: 'gta',
    index: '02 / 04',
    title: 'DRIVE IT',
    kicker: 'GTA 6 PRE-LOADED',
    category: 'Open World',
    image: '/images/game-gta6.jpg',
    isCutout: false,
    bg: '#0B5CFF',
    ink: '#FFFFFF',
    mutedInk: 'rgba(255,255,255,0.82)',
    btnBg: '#0A0A0A',
    btnFg: '#FFFFFF',
    stampBorder: 'rgba(255,255,255,0.75)',
    shadowColor: 'rgba(0,18,66,0.45)',
  },
  {
    id: 'mk1',
    index: '03 / 04',
    title: 'FIGHT IT',
    kicker: 'MORTAL KOMBAT 1',
    category: '1v1 Versus',
    image: '/images/game-mk1.jpg',
    isCutout: false,
    bg: '#FF3B5C',
    ink: '#0A0A0A',
    mutedInk: 'rgba(10,10,10,0.75)',
    btnBg: '#0A0A0A',
    btnFg: '#FFFFFF',
    stampBorder: 'rgba(10,10,10,0.72)',
    shadowColor: 'rgba(70,0,15,0.34)',
  },
  {
    id: 'fifa',
    index: '04 / 04',
    title: 'SCORE IT',
    kicker: 'FIFA / EA FC 25',
    category: '4-Player Co-op',
    image: '/images/game-fc25.jpg',
    isCutout: false,
    bg: '#00C96D',
    ink: '#0A0A0A',
    mutedInk: 'rgba(10,10,10,0.75)',
    btnBg: '#0A0A0A',
    btnFg: '#00C96D',
    stampBorder: 'rgba(10,10,10,0.72)',
    shadowColor: 'rgba(0,55,28,0.3)',
  },
];

export function InteractivePosterStage({ units, slots, nowMs, settings, onBookNow, onBookUnit }) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [tiltY, setTiltY] = useState(0);
  const [tiltX, setTiltX] = useState(0);
  const [spinKick, setSpinKick] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const velRef = useRef(0);
  const rafRef = useRef(null);

  const slide = POSTER_SLIDES[slideIdx];

  useEffect(() => {
    const tick = () => {
      if (!draggingRef.current) {
        if (Math.abs(velRef.current) > 0.08) {
          setTiltY((prev) => prev + velRef.current);
          velRef.current *= 0.93;
        } else {
          // Gentle spring back toward center studio angle
          setTiltY((prev) => prev * 0.94);
        }
        setTiltX((prev) => prev * 0.92);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  function handlePointerDown(e) {
    draggingRef.current = true;
    setIsDragging(true);
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    velRef.current = dx * 0.65;
    setTiltY((prev) => Math.max(-38, Math.min(38, prev + dx * 0.5)));
    setTiltX((prev) => Math.max(-18, Math.min(18, prev - dy * 0.3)));
  }

  function handlePointerUp() {
    draggingRef.current = false;
    setIsDragging(false);
  }

  function triggerSpinBurst() {
    setSpinKick((k) => k + 360);
  }

  function nextSlide() {
    setSlideIdx((i) => (i + 1) % POSTER_SLIDES.length);
    setTiltY(0);
    setTiltX(0);
  }

  function prevSlide() {
    setSlideIdx((i) => (i - 1 + POSTER_SLIDES.length) % POSTER_SLIDES.length);
    setTiltY(0);
    setTiltX(0);
  }

  const displayUnits = units.slice(0, 2);

  return (
    <div className="space-y-4">
      {/* Bold PULP-inspired interactive poster card with REAL photography & PS5 cutout */}
      <div
        style={{ backgroundColor: slide.bg, color: slide.ink }}
        className="relative overflow-hidden rounded-[28px] p-5 transition-colors duration-500 ease-out sm:rounded-[34px] sm:p-8 lg:p-10"
      >
        {/* Top metadata bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-poster text-base tracking-[0.04em] sm:text-lg">
              PS5RENTAL.EXPRESS
            </span>
            <span
              style={{ borderColor: slide.ink }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold"
              aria-hidden="true"
            >
              :)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevSlide}
              style={{ borderColor: slide.stampBorder }}
              className="flex h-8 w-8 items-center justify-center rounded-full border transition hover:scale-105"
              aria-label="Previous showcase"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono text-xs font-bold tracking-wider">{slide.index}</span>
            <button
              type="button"
              onClick={nextSlide}
              style={{ borderColor: slide.stampBorder }}
              className="flex h-8 w-8 items-center justify-center rounded-full border transition hover:scale-105"
              aria-label="Next showcase"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 3-Column Hero Stage */}
        <div className="mt-6 grid items-center gap-6 lg:mt-3 lg:grid-cols-12">
          {/* Left: Spin Button + Chunky Poster Title */}
          <div className="flex flex-col items-start gap-4 lg:col-span-4">
            <button
              type="button"
              onClick={triggerSpinBurst}
              style={{ backgroundColor: slide.btnBg, color: slide.btnFg }}
              className="group flex h-20 w-20 items-center justify-center rounded-full shadow-[0_14px_30px_-10px_rgba(0,0,0,0.4)] transition-transform duration-200 hover:scale-105 active:scale-95 sm:h-24 sm:w-24"
              aria-label="Spin hero showcase 360 degrees"
            >
              <RotateCw
                className="h-9 w-9 transition-transform duration-500 group-hover:rotate-180 sm:h-10 sm:w-10"
                strokeWidth={2.4}
              />
            </button>

            <div>
              <div className="font-poster text-5xl leading-[0.9] tracking-[0.01em] sm:text-6xl lg:text-[72px]">
                {slide.title}
              </div>
              <div
                style={{ color: slide.mutedInk }}
                className="mt-2.5 flex items-center gap-2 text-xs font-semibold sm:text-sm"
              >
                <MoveHorizontal className="h-4 w-4 shrink-0" />
                <span>Drag to rotate · {formatINR(settings.pricePerDay)}/day flat</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onBookNow}
              style={{ backgroundColor: slide.btnBg, color: '#FFFFFF' }}
              className="mt-1 inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold uppercase tracking-wider shadow-lg transition hover:scale-[1.03] sm:text-sm"
            >
              <span>Book PS5 — {formatINR(settings.pricePerDay)}/day</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Center: Real PS5 Transparent Cutout / Official Game Key Art */}
          <div className="stage-3d relative flex h-[260px] select-none items-center justify-center sm:h-[320px] lg:col-span-5">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative flex h-full w-full items-center justify-center touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {slide.isCutout ? (
                <>
                  {/* Real grounded shadow underneath floating PS5 */}
                  <div
                    aria-hidden="true"
                    style={{
                      backgroundColor: slide.shadowColor,
                      transform: `translateX(${tiltY * 0.6}px) translateY(112px) scaleX(${1 - Math.abs(tiltY) * 0.005})`,
                    }}
                    className="pointer-events-none absolute h-9 w-64 rounded-full blur-lg"
                  />
                  <img
                    src={slide.image}
                    alt="PlayStation 5 Disc Edition Console and DualSense Controller"
                    draggable={false}
                    style={{
                      transform: `perspective(1100px) rotateX(${tiltX}deg) rotateY(${tiltY + spinKick}deg)`,
                      transition: isDragging
                        ? 'none'
                        : 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    className="relative h-[240px] w-auto max-w-full object-contain drop-shadow-[0_26px_30px_rgba(0,0,0,0.28)] sm:h-[300px]"
                  />
                </>
              ) : (
                <div
                  style={{
                    transform: `perspective(1100px) rotateX(${tiltX}deg) rotateY(${tiltY + spinKick}deg) rotateZ(-2deg)`,
                    transition: isDragging
                      ? 'none'
                      : 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
                    boxShadow: `0 32px 54px -18px ${slide.shadowColor}`,
                  }}
                  className="relative w-full max-w-[440px] overflow-hidden rounded-[22px] border-4 border-white/95 bg-black"
                >
                  <img
                    src={slide.image}
                    alt={slide.kicker}
                    draggable={false}
                    className="aspect-[16/9] w-full object-cover object-top"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right: Rotating dashed 360° stamp + slide switcher */}
          <div className="flex flex-row items-center justify-between gap-4 lg:col-span-3 lg:flex-col lg:items-end lg:justify-between lg:self-stretch lg:py-4">
            <div className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
              <div
                style={{ borderColor: slide.stampBorder }}
                className="stamp-spin absolute inset-0 rounded-full border-2 border-dashed"
              />
              <span className="font-mono text-base font-bold sm:text-lg">360°</span>
            </div>

            <div className="text-right">
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest opacity-75">
                {slide.kicker}
              </div>
              <div className="mt-0.5 font-display text-sm font-bold">{slide.category}</div>
              <div className="mt-2.5 flex items-center justify-end gap-1.5">
                {POSTER_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    aria-label={`Show slide ${idx + 1}`}
                    style={{
                      backgroundColor: slideIdx === idx ? slide.ink : 'transparent',
                      borderColor: slide.ink,
                    }}
                    className={`h-2.5 rounded-full border transition-all ${
                      slideIdx === idx ? 'w-6' : 'w-2.5 opacity-60 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live 2-Console Strip right underneath poster */}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {displayUnits.map((unit) => {
          const live = getUnitLiveStatus(unit, nowMs, slots, settings.turnaroundMinutes);
          const isFree = live.state === 'available';
          const isMaint = live.state === 'maintenance';
          return (
            <button
              key={unit.id}
              type="button"
              onClick={() => onBookUnit(unit.id, isFree ? null : live.freeAt)}
              className={`hover-card group flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 text-left sm:px-5 ${
                isFree
                  ? 'border-[#D1FAE5] bg-white hover:border-[#047857]'
                  : isMaint
                  ? 'border-[#E5E7EB] bg-white'
                  : 'border-[#FECDD3] bg-white hover:border-[#E11D48]'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`relative h-2.5 w-2.5 shrink-0 rounded-full ${
                    isFree
                      ? 'bg-[#059669] text-[#059669] live-pulse'
                      : isMaint
                      ? 'bg-[#9CA3AF]'
                      : 'bg-[#E11D48]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-display text-sm font-bold text-[#0A0A0A]">
                      {unit.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        isFree
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : isMaint
                          ? 'bg-[#F3F4F6] text-[#6B7280]'
                          : 'bg-[#FFF1F2] text-[#BE123C]'
                      }`}
                    >
                      {isFree ? 'Available Now' : isMaint ? 'Maintenance' : 'Already Booked'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B7280] sm:truncate">
                    {isFree
                      ? live.nextSlot
                        ? `Ready now · next booking ${formatCompactDateTime(live.nextSlot.startMs)}`
                        : 'Ready for 30–60 min Trichy delivery'
                      : isMaint
                      ? 'Offline for inspection'
                      : `Booked until ${formatCompactDateTime(live.freeAt)}`}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                {isFree ? (
                  <span className="inline-flex rounded-lg bg-[#0A0A0A] px-3 py-1.5 text-xs font-bold text-white transition group-hover:bg-[#0B5CFF]">
                    Book
                  </span>
                ) : isMaint ? null : (
                  <div className="font-mono text-xs font-bold text-[#BE123C] tabular-nums">
                    {formatCountdown(live.freeAt, nowMs)}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
