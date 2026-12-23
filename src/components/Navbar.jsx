import { useState } from 'react';
import { Clock, Menu, Search, ShieldCheck, X } from 'lucide-react';
import { formatINR } from '../lib/time';

export function Navbar({
  connected,
  liveViewers,
  pricePerDay,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onOpenBook,
  onOpenTrack,
  onOpenAdmin,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const marqueeItems = [
    `${formatINR(pricePerDay || 600)} / DAY FLAT`,
    'REAL-TIME LIVE AVAILABILITY',
    'FREE DELIVERY ACROSS CENTRAL TRICHY',
    'GTA 6 · MORTAL KOMBAT 1 · FIFA PRE-LOADED',
    '2 DUALSENSE CONTROLLERS INCLUDED',
    '30–60 MIN EXPRESS DISPATCH',
    'NO HIDDEN CHARGES',
  ];

  const navLinks = [
    { href: '#live', label: 'Consoles' },
    { href: '#games', label: 'Games' },
    { href: '#schedule', label: 'Schedule' },
    { href: '#trichy', label: 'Trichy Zones' },
  ];

  return (
    <div className="sticky top-0 z-40">
      {/* Top SKO-style thin black announcement marquee */}
      <div className="overflow-hidden bg-[#0A0A0A] py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white">
        <div className="marquee-track">
          {[...marqueeItems, ...marqueeItems].map((item, idx) => (
            <span key={idx} className="inline-flex items-center gap-6 px-6 whitespace-nowrap">
              <span>{item}</span>
              <span className="h-1 w-1 rounded-full bg-[#FFE01B]" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>

      {/* Main pure-white SKO-inspired header */}
      <header className="border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Bold compact brand logo */}
          <a href="#top" className="group flex shrink-0 items-center gap-2 whitespace-nowrap">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A0A0A] font-poster text-sm tracking-wide text-white transition-colors group-hover:bg-[#0B5CFF]">
              P5
            </span>
            <span className="font-display text-[15px] font-extrabold tracking-tight text-[#0A0A0A]">
              PS5RENTAL<span className="text-[#0B5CFF]">.EXPRESS</span>
            </span>
          </a>

          {/* Primary nav */}
          <nav className="hidden shrink-0 items-center gap-6 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="group relative whitespace-nowrap py-1 text-[13px] font-semibold text-[#1F2937] transition-colors hover:text-[#0B5CFF]"
              >
                {link.label}
                <span className="absolute right-0 -bottom-[2px] left-0 h-[2px] origin-left scale-x-0 bg-[#0B5CFF] transition-transform duration-200 group-hover:scale-x-100" />
              </a>
            ))}
            <a
              href="#live"
              className="whitespace-nowrap border-b-2 border-[#E11D48] py-0.5 text-[13px] font-bold text-[#E11D48]"
            >
              Live Now
            </a>
          </nav>

          {/* Search bar + Actions */}
          <div className="flex shrink-0 items-center gap-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit?.();
              }}
              className="hidden items-center rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-3.5 py-1.5 transition focus-within:border-[#0B5CFF] focus-within:bg-white xl:flex"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder='Search "GTA 6", "FIFA"…'
                className="w-40 bg-transparent text-xs text-[#0A0A0A] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-0 focus:shadow-none"
                style={{ boxShadow: 'none' }}
              />
              <button type="submit" aria-label="Search games" className="text-[#374151] hover:text-[#0B5CFF]">
                <Search className="h-3.5 w-3.5" />
              </button>
            </form>

            <div
              title={connected ? `Live sync active (${liveViewers} viewing)` : 'Reconnecting'}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap px-1.5 font-mono text-[11px] font-semibold text-[#374151] sm:flex"
            >
              <span
                className={`relative h-2 w-2 shrink-0 rounded-full live-pulse ${
                  connected ? 'bg-[#059669] text-[#059669]' : 'bg-[#D97706] text-[#D97706]'
                }`}
              />
              <span>{connected ? 'LIVE' : 'SYNC'}</span>
            </div>

            <button
              type="button"
              onClick={onOpenTrack}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] text-[#1F2937] transition hover:border-[#0A0A0A] hover:text-[#0A0A0A] sm:inline-flex"
              title="Track Booking"
              aria-label="Track Booking"
            >
              <Clock className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] text-[#1F2937] transition hover:border-[#0B5CFF] hover:text-[#0B5CFF] sm:inline-flex"
              title="Owner Admin"
              aria-label="Owner Admin"
            >
              <ShieldCheck className="h-4 w-4" />
            </button>

            {/* Punchy SKO Royal Blue primary CTA */}
            <button
              type="button"
              onClick={onOpenBook}
              className="btn-royal shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-[13px] font-bold"
            >
              Book PS5
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#0A0A0A] lg:hidden"
              aria-label="Toggle menu"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="border-t border-[#E5E7EB] bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-semibold text-[#0A0A0A] hover:bg-[#F3F4F6]"
                >
                  {link.label}
                </a>
              ))}
              <div className="my-2 h-px bg-[#E5E7EB]" />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenTrack();
                  }}
                  className="btn-outline rounded-lg px-3 py-2.5 text-xs font-semibold"
                >
                  Track Booking
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="btn-outline rounded-lg px-3 py-2.5 text-xs font-semibold"
                >
                  Owner Admin
                </button>
              </div>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
