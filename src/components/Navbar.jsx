import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, Search, X } from 'lucide-react';
import { formatINR } from '../lib/time';

export function Navbar({
  connected,
  liveViewers,
  availableNowCount,
  activeUnitsCount,
  pricePerDay,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onOpenBook,
  onOpenTrack,
  onOpenAdmin,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  const marqueeItems = [
    `${formatINR(pricePerDay || 600)} per day flat`,
    'Real-time slot locking',
    'Free delivery in central Trichy',
    'GTA 6 · Mortal Kombat 1 · FIFA pre-loaded',
    '2 DualSense controllers included',
    '30–60 min express dispatch',
  ];

  const navLinks = [
    { href: '#live', label: 'Consoles' },
    { href: '#games', label: 'Games' },
    { href: '#schedule', label: 'Schedule' },
    { href: '#trichy', label: 'Zones' },
  ];

  const showSearchInput = searchOpen || Boolean(searchQuery);

  return (
    <div className="sticky top-0 z-40">
      {/* Ultra-slim editorial top bar */}
      <div className="overflow-hidden bg-[#090A0C] py-[6px] text-[10px] font-medium uppercase tracking-[0.16em] text-white/85">
        <div className="marquee-track">
          {[...marqueeItems, ...marqueeItems].map((item, idx) => (
            <span key={idx} className="inline-flex items-center gap-7 px-7 whitespace-nowrap">
              <span>{item}</span>
              <span className="h-[3px] w-[3px] rounded-full bg-[#FFE01B]/90" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>

      {/* Luxury minimal frosted-white header */}
      <header
        className={`border-b transition-all duration-300 ${
          scrolled
            ? 'border-black/[0.08] bg-white/90 shadow-[0_8px_30px_-20px_rgba(10,10,10,0.18)] backdrop-blur-xl'
            : 'border-black/[0.06] bg-white/95 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          {/* Left: Bespoke geometric monogram + calm tracked wordmark */}
          <a href="#top" className="group flex shrink-0 items-center gap-2 whitespace-nowrap sm:gap-2.5">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#0A0A0A] transition-all duration-300 group-hover:scale-105 group-hover:bg-[#0B5CFF]">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
                <path
                  d="M6.5 16.5V7.5H11.5C13.6 7.5 15 8.7 15 10.6C15 12.5 13.6 13.7 11.5 13.7H8.8"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="17.2" cy="15.8" r="1.8" fill="#FFE01B" />
              </svg>
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-[15px] font-extrabold tracking-[-0.03em] text-[#0A0A0A]">
                PS5RENTAL
              </span>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0B5CFF]">
                .express
              </span>
            </div>
          </a>

          {/* Center: Floating pill nav bar (Apple / Linear polish) */}
          <nav
            aria-label="Primary navigation"
            className="hidden shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-[#F5F6F8]/90 p-1 lg:flex"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-medium text-[#4B5563] transition-all duration-200 hover:bg-white hover:text-[#0A0A0A] hover:shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
              >
                {link.label}
              </a>
            ))}

            <a
              href="#live"
              className="ml-0.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 py-1.5 font-mono text-[11px] font-semibold text-[#0A0A0A] shadow-[0_1px_3px_rgba(0,0,0,0.08)] transition-colors duration-200 hover:text-[#047857]"
              title={connected ? `Live sync active (${liveViewers} watching)` : 'Syncing'}
            >
              <span
                className={`relative h-1.5 w-1.5 shrink-0 rounded-full live-pulse ${
                  connected ? 'bg-[#059669] text-[#059669]' : 'bg-[#D97706] text-[#D97706]'
                }`}
              />
              <span className="tabular-nums">
                {activeUnitsCount > 0 ? `${availableNowCount}/${activeUnitsCount} Live` : 'Live'}
              </span>
            </a>
          </nav>

          {/* Right: Expandable minimal search + quiet text links + sculpted obsidian->cobalt CTA */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Search — clean icon at rest, expands smoothly on click */}
            {showSearchInput ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSearchSubmit?.();
                }}
                className="hidden items-center gap-1.5 rounded-full border border-black/[0.1] bg-[#F6F7F9] px-3 py-1.5 transition-all xl:flex"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  onBlur={() => {
                    if (!searchQuery.trim()) setSearchOpen(false);
                  }}
                  placeholder="GTA 6, FIFA…"
                  className="w-32 bg-transparent text-xs font-medium text-[#0A0A0A] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-0"
                  style={{ boxShadow: 'none' }}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onSearchChange('');
                    setSearchOpen(false);
                  }}
                  className="text-[#9CA3AF] hover:text-[#0A0A0A]"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#4B5563] transition-colors duration-200 hover:bg-[#F3F4F6] hover:text-[#0A0A0A] xl:inline-flex"
                aria-label="Search games"
                title="Search games"
              >
                <Search className="h-4 w-4" strokeWidth={1.9} />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenTrack}
              className="hidden shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-[#4B5563] transition-colors duration-200 hover:bg-[#F3F4F6] hover:text-[#0A0A0A] sm:inline-flex"
            >
              Track
            </button>

            <span className="hidden h-3.5 w-px bg-black/[0.1] sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={onOpenAdmin}
              className="hidden shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium text-[#4B5563] transition-colors duration-200 hover:bg-[#F3F4F6] hover:text-[#0A0A0A] sm:inline-flex"
            >
              Admin
            </button>

            {/* Primary CTA — sculpted matte obsidian pill shifting smoothly to royal cobalt */}
            <button
              type="button"
              onClick={onOpenBook}
              className="group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0A0A0A] px-3.5 py-2 text-[12px] font-semibold text-white shadow-[0_6px_18px_-8px_rgba(10,10,10,0.45)] transition-all duration-200 hover:bg-[#0B5CFF] hover:shadow-[0_10px_24px_-8px_rgba(11,92,255,0.5)] active:translate-y-px sm:px-4.5 sm:py-2.5 sm:text-[13px]"
            >
              <span>Book PS5</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/[0.1] text-[#0A0A0A] transition-colors hover:bg-[#F3F4F6] lg:hidden"
              aria-label="Toggle menu"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet menu */}
        {menuOpen && (
          <div className="border-t border-black/[0.06] bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#0A0A0A] transition-colors hover:bg-[#F5F6F8]"
                >
                  {link.label}
                </a>
              ))}
              <div className="my-2 h-px bg-black/[0.06]" />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenTrack();
                  }}
                  className="rounded-full border border-black/[0.12] px-3 py-2.5 text-xs font-semibold text-[#0A0A0A] hover:bg-[#F5F6F8]"
                >
                  Track Booking
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="rounded-full border border-black/[0.12] px-3 py-2.5 text-xs font-semibold text-[#0A0A0A] hover:bg-[#F5F6F8]"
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
