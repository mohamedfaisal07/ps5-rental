import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MoveHorizontal,
  Phone,
  RotateCw,
} from 'lucide-react';
import { LiveHeroShader } from './LiveHeroShader';
import { formatCompactDateTime, formatCountdown, formatINR, getUnitLiveStatus } from '../lib/time';

const HERO_SLIDES = [
  {
    id: 'ps5',
    index: '01 / 04',
    kicker: 'TRICHY’S #1 RATED PS5 RENTAL',
    stageLabel: 'PS5 DISC · 4K 120HZ',
    category: 'Console Rental',
    image: '/images/ps5-cutout.png',
    isCutout: true,
    isLight: true,
    shader: ['#F7F8FC', '#DCE8FF', '#0B5CFF', '#FFE01B'],
    fallbackBg: 'linear-gradient(125deg, #F7F8FC 0%, #E6EEFF 52%, #FFF3B0 100%)',
    ink: '#0A0A0A',
    serifAccent: '#0B5CFF',
    mutedInk: 'rgba(10,10,10,0.68)',
    border: 'rgba(10,10,10,0.10)',
    glassBg: 'rgba(255,255,255,0.72)',
    btnBg: '#0A0A0A',
    btnFg: '#FFFFFF',
    btnHoverBg: '#0B5CFF',
    shadowColor: 'rgba(11,36,102,0.28)',
  },
  {
    id: 'gta',
    index: '02 / 04',
    kicker: 'GTA 6 · PRE-LOADED & READY',
    stageLabel: 'OPEN WORLD · NEXT GEN',
    category: 'Flagship Title',
    image: '/images/game-gta6.jpg',
    isCutout: false,
    isLight: false,
    shader: ['#04134A', '#0B5CFF', '#1E3A8A', '#38BDF8'],
    fallbackBg: 'linear-gradient(125deg, #04134A 0%, #0B5CFF 62%, #38BDF8 100%)',
    ink: '#FFFFFF',
    serifAccent: '#FFE01B',
    mutedInk: 'rgba(255,255,255,0.80)',
    border: 'rgba(255,255,255,0.18)',
    glassBg: 'rgba(255,255,255,0.12)',
    btnBg: '#FFFFFF',
    btnFg: '#0A0A0A',
    btnHoverBg: '#FFE01B',
    shadowColor: 'rgba(0,12,48,0.52)',
  },
  {
    id: 'mk1',
    index: '03 / 04',
    kicker: 'MORTAL KOMBAT 1 · 1V1 VERSUS',
    stageLabel: 'PARTY HIT · 2 PADS',
    category: 'Fighting Arena',
    image: '/images/game-mk1.jpg',
    isCutout: false,
    isLight: false,
    shader: ['#1E050E', '#9F1239', '#E11D48', '#FB923C'],
    fallbackBg: 'linear-gradient(125deg, #1E050E 0%, #BE123C 62%, #FB923C 100%)',
    ink: '#FFFFFF',
    serifAccent: '#FFE01B',
    mutedInk: 'rgba(255,255,255,0.80)',
    border: 'rgba(255,255,255,0.18)',
    glassBg: 'rgba(255,255,255,0.12)',
    btnBg: '#FFFFFF',
    btnFg: '#0A0A0A',
    btnHoverBg: '#FFE01B',
    shadowColor: 'rgba(42,0,14,0.55)',
  },
  {
    id: 'fifa',
    index: '04 / 04',
    kicker: 'FIFA / EA FC 25 · COUCH CO-OP',
    stageLabel: 'UP TO 4 PLAYERS',
    category: 'Sports Night',
    image: '/images/game-fc25.jpg',
    isCutout: false,
    isLight: false,
    shader: ['#02241A', '#047857', '#10B981', '#D9F99D'],
    fallbackBg: 'linear-gradient(125deg, #02241A 0%, #059669 65%, #6EE7B7 100%)',
    ink: '#FFFFFF',
    serifAccent: '#D9F99D',
    mutedInk: 'rgba(255,255,255,0.82)',
    border: 'rgba(255,255,255,0.20)',
    glassBg: 'rgba(255,255,255,0.12)',
    btnBg: '#FFFFFF',
    btnFg: '#0A0A0A',
    btnHoverBg: '#D9F99D',
    shadowColor: 'rgba(0,30,18,0.52)',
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

  const slide = HERO_SLIDES[slideIdx];
  const activeUnits = units.filter((u) => u.status === 'active');
  const freeNowCount = activeUnits.filter(
    (u) => getUnitLiveStatus(u, nowMs, slots, settings.turnaroundMinutes).state === 'available'
  ).length;

  useEffect(() => {
    const tick = () => {
      if (!draggingRef.current) {
        if (Math.abs(velRef.current) > 0.08) {
          setTiltY((prev) => prev + velRef.current);
          velRef.current *= 0.93;
        } else {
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
    setSlideIdx((i) => (i + 1) % HERO_SLIDES.length);
    setTiltY(0);
    setTiltX(0);
  }

  function prevSlide() {
    setSlideIdx((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
    setTiltY(0);
    setTiltX(0);
  }

  const displayUnits = units.slice(0, 2);
  const phoneHref = `tel:${String(settings.supportPhone || '+919486452727').replace(/\s+/g, '')}`;

  return (
    <div className="space-y-4">
      {/* Live WebGL Shader Editorial Hero Frame */}
      <div
        style={{
          background: slide.fallbackBg,
          color: slide.ink,
          borderColor: slide.border,
        }}
        className="relative isolate overflow-hidden rounded-[28px] border shadow-[0_30px_80px_-38px_rgba(11,36,102,0.28)] transition-colors duration-500 ease-out sm:rounded-[34px]"
      >
        {/* Real-time GLSL liquid-silk shader background */}
        <LiveHeroShader colors={slide.shader} isLight={slide.isLight} />

        {/* Subtle directional scrim to lock text legibility */}
        <div
          aria-hidden="true"
          style={{
            background: slide.isLight
              ? 'linear-gradient(96deg, rgba(250,251,255,0.82) 0%, rgba(248,250,255,0.44) 48%, rgba(248,250,255,0.08) 100%)'
              : 'linear-gradient(96deg, rgba(4,8,24,0.52) 0%, rgba(4,8,24,0.20) 52%, rgba(4,8,24,0.04) 100%)',
          }}
          className="pointer-events-none absolute inset-0 z-0 transition-all duration-500"
        />

        <div className="relative z-10 flex flex-col justify-between p-5 sm:p-8 lg:min-h-[530px] lg:p-11">
          {/* Top Bar: Live Status Pill + Slide Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              style={{
                backgroundColor: slide.glassBg,
                borderColor: slide.border,
              }}
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] backdrop-blur-md sm:text-[11px]"
            >
              <span
                className={`relative h-2 w-2 shrink-0 rounded-full live-pulse ${
                  freeNowCount > 0 ? 'bg-[#059669] text-[#059669]' : 'bg-[#E11D48] text-[#E11D48]'
                }`}
              />
              <span>
                {activeUnits.length > 0
                  ? `${freeNowCount}/${activeUnits.length} Ready Now`
                  : 'Live Fleet'}
              </span>
              <span className="opacity-35">·</span>
              <span className="opacity-80">{slide.kicker}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevSlide}
                style={{ borderColor: slide.border, backgroundColor: slide.glassBg }}
                className="flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition hover:scale-105"
                aria-label="Previous showcase"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[46px] text-center font-mono text-[11px] font-bold tracking-wider">
                {slide.index}
              </span>
              <button
                type="button"
                onClick={nextSlide}
                style={{ borderColor: slide.border, backgroundColor: slide.glassBg }}
                className="flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition hover:scale-105"
                aria-label="Next showcase"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Main Editorial Split */}
          <div className="mt-7 grid items-center gap-8 lg:mt-4 lg:grid-cols-12 lg:gap-6">
            {/* Left: Monumental Premium Typography */}
            <div className="min-w-0 lg:col-span-7">
              <h1 className="font-display text-[clamp(2.85rem,6vw,5.4rem)] font-extrabold leading-[0.94] tracking-[-0.045em]">
                <span className="block">No. 1 PS5</span>
                <span className="mt-0.5 block">
                  Rental{' '}
                  <span
                    style={{ color: slide.serifAccent }}
                    className="font-serif text-[1.14em] font-normal italic leading-[0.9] tracking-[-0.02em] transition-colors duration-500"
                  >
                    in Trichy.
                  </span>
                </span>
              </h1>

              <p
                style={{ color: slide.mutedInk }}
                className="mt-5 max-w-[500px] text-[14px] leading-relaxed sm:text-[15.5px]"
              >
                {settings.tagline || 'Next Gen Gaming. Premium Experience.'} PlayStation 5 Disc
                Edition delivered in 25–60 min across Trichy &amp; Tamil Nadu —{' '}
                <strong style={{ color: slide.ink }} className="font-semibold">
                  {formatINR(settings.pricePerDay)}/day flat
                </strong>{' '}
                with 2 DualSense controllers and GTA 6, Spider-Man 2, RDR 2 &amp; FIFA pre-loaded.
              </p>

              {/* CTA Cluster */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onBookNow}
                  style={{ backgroundColor: slide.btnBg, color: slide.btnFg }}
                  className="group inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-xs font-bold shadow-[0_14px_30px_-14px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:text-sm"
                >
                  <span>Book PS5 — {formatINR(settings.pricePerDay)}/day</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>

                <a
                  href="#live"
                  style={{
                    borderColor: slide.border,
                    backgroundColor: slide.glassBg,
                    color: slide.ink,
                  }}
                  className="inline-flex items-center gap-2 rounded-full border px-5 py-3.5 text-xs font-semibold backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 sm:text-sm"
                >
                  Check Live Slots
                </a>

                <a
                  href={phoneHref}
                  style={{ color: slide.mutedInk }}
                  className="inline-flex items-center gap-1.5 px-2 py-2 font-mono text-xs font-semibold transition-opacity hover:opacity-100"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{settings.supportPhone || '+91 94864 52727'}</span>
                </a>
              </div>
            </div>

            {/* Right: Interactive 360° Real PS5 Cutout / Game Art floating over shader */}
            <div className="stage-3d relative flex h-[255px] min-w-0 select-none items-center justify-center sm:h-[320px] lg:col-span-5 lg:h-[345px]">
              {/* Rotating dashed 360° stamp */}
              <div className="pointer-events-none absolute top-0 right-1 flex h-16 w-16 items-center justify-center sm:h-20 sm:w-20">
                <div
                  style={{ borderColor: slide.border }}
                  className="stamp-spin absolute inset-0 rounded-full border-[1.5px] border-dashed"
                />
                <span className="font-mono text-[11px] font-bold sm:text-xs">360°</span>
              </div>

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
                    <div
                      aria-hidden="true"
                      style={{
                        backgroundColor: slide.shadowColor,
                        transform: `translateX(${tiltY * 0.6}px) translateY(112px) scaleX(${
                          1 - Math.abs(tiltY) * 0.005
                        })`,
                      }}
                      className="pointer-events-none absolute h-9 w-64 rounded-full blur-xl"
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
                      className="relative h-[235px] w-auto max-w-full object-contain drop-shadow-[0_30px_36px_rgba(10,20,50,0.28)] sm:h-[305px]"
                    />
                  </>
                ) : (
                  <div
                    style={{
                      transform: `perspective(1100px) rotateX(${tiltX}deg) rotateY(${
                        tiltY + spinKick
                      }deg) rotateZ(-2deg)`,
                      transition: isDragging
                        ? 'none'
                        : 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
                      boxShadow: `0 32px 58px -18px ${slide.shadowColor}`,
                    }}
                    className="relative w-full max-w-[440px] overflow-hidden rounded-[22px] border-[3px] border-white/90 bg-black"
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

              {/* Compact spin trigger button */}
              <button
                type="button"
                onClick={triggerSpinBurst}
                style={{
                  backgroundColor: slide.glassBg,
                  borderColor: slide.border,
                  color: slide.ink,
                }}
                className="group absolute bottom-1 left-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider backdrop-blur-md transition hover:scale-105"
                aria-label="Spin hero showcase 360 degrees"
              >
                <RotateCw className="h-3 w-3 transition-transform duration-500 group-hover:rotate-180" />
                <span>Spin</span>
              </button>
            </div>
          </div>

          {/* Bottom Editorial Spec & Switcher Row */}
          <div
            style={{ borderColor: slide.border }}
            className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t pt-4 lg:mt-4"
          >
            <div
              style={{ color: slide.mutedInk }}
              className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] sm:text-[11px]"
            >
              <span className="inline-flex items-center gap-1.5">
                <MoveHorizontal className="h-3.5 w-3.5" />
                Drag to rotate
              </span>
              <span className="opacity-35">·</span>
              <span>{slide.stageLabel}</span>
              <span className="hidden opacity-35 sm:inline">·</span>
              <span className="hidden sm:inline">Real-Time Slot Lock</span>
              <span className="hidden opacity-35 md:inline">·</span>
              <span className="hidden md:inline">No Hidden Fee</span>
            </div>

            <div className="flex items-center gap-2">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSlideIdx(idx);
                    setTiltY(0);
                    setTiltX(0);
                  }}
                  aria-label={`Show slide ${idx + 1}: ${s.category}`}
                  style={{
                    backgroundColor: slideIdx === idx ? slide.ink : 'transparent',
                    borderColor: slide.ink,
                  }}
                  className={`h-2 rounded-full border transition-all duration-300 ${
                    slideIdx === idx ? 'w-7' : 'w-2 opacity-45 hover:opacity-90'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live 2-Console Strip right underneath Hero */}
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
                        : 'Ready for 25–60 min Trichy delivery'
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
