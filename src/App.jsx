import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Radio,
  SearchX,
} from 'lucide-react';
import { BookingModal } from './components/BookingModal';
import { GameCard } from './components/GameArtwork';
import { InteractivePosterStage } from './components/InteractivePosterStage';
import { LiveTimeline } from './components/LiveTimeline';
import { LiveUnitCard } from './components/LiveUnitCard';
import { Navbar } from './components/Navbar';
import { TrackBookingModal } from './components/TrackBookingModal';
import { api } from './lib/api';
import {
  DAY_MS,
  buildWhatsappUrl,
  checkUnitAvailability,
  combineDateAndHour,
  findEarliestFreeSlot,
  formatCompactDateTime,
  formatDateTime,
  formatINR,
  toDateInputValue,
} from './lib/time';

const DEFAULT_FALLBACK_STATE = {
  serverTimeMs: Date.now(),
  liveViewers: 1,
  settings: {
    businessName: 'PS5RENTAL.EXPRESS',
    tagline: 'Next Gen Gaming. Premium Experience.',
    city: 'Trichy & Across Tamil Nadu',
    pricePerDay: 600,
    extraControllerFee: 150,
    monitorFee: 250,
    deliveryFee: 0,
    freeDeliveryNote: 'Free delivery in Trichy · Doorstep across Tamil Nadu',
    securityDepositNote: 'Valid Govt ID (Aadhaar / DL) verified at doorstep',
    turnaroundMinutes: 0,
    whatsappNumber: '919486452727',
    supportPhone: '+91 94864 52727',
    operatingHours: '8:00 AM – 11:00 PM · All 7 Days',
    upiId: 'ps5rental@upi',
    upiName: 'PS5RENTAL.EXPRESS',
  },
  units: [],
  games: [],
  slots: [],
  areas: [],
  summary: { totalUnits: 0, activeUnits: 0, availableNowCount: 0, bookedNowCount: 0 },
};

const TRICHY_DELIVERY_ZONES = [
  { name: 'Thillai Nagar', eta: '25–35 min' },
  { name: 'Cantonment', eta: '25–35 min' },
  { name: 'Woraiyur', eta: '25–40 min' },
  { name: 'Tennur', eta: '25–35 min' },
  { name: 'Srirangam', eta: '35–50 min' },
  { name: 'KK Nagar', eta: '30–45 min' },
  { name: 'Anna Nagar', eta: '30–45 min' },
  { name: 'Golden Rock', eta: '35–50 min' },
  { name: 'Trichy Airport', eta: '40–55 min' },
  { name: 'Panjappur', eta: '40–55 min' },
  { name: 'Karumandapam', eta: '30–45 min' },
  { name: 'Uraiyur', eta: '25–40 min' },
  { name: 'Kattur', eta: '40–55 min' },
  { name: 'Thuvakudi / NIT', eta: '45–60 min' },
  { name: 'BHEL Township', eta: '45–60 min' },
  { name: 'Tiruverumbur', eta: '45–60 min' },
];

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => {
  const val = `${String(h).padStart(2, '0')}:00`;
  const label =
    h === 0 ? '12 AM' : h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
  return { val, label };
});

export default function App() {
  const [state, setState] = useState(DEFAULT_FALLBACK_STATE);
  const [connected, setConnected] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [liveToast, setLiveToast] = useState(null);
  const toastTimerRef = useRef(null);
  const prevSlotsRef = useRef(null);
  const broadcastRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterHour, setFilterHour] = useState('18:00');
  const [filterDays, setFilterDays] = useState(1);
  const [pickedGames, setPickedGames] = useState(['GTA 6', 'Mortal Kombat 1', 'FIFA / EA FC 25']);

  const [bookModal, setBookModal] = useState({
    open: false,
    unitId: 'AUTO',
    startMs: null,
    endMs: null,
  });
  const [trackOpen, setTrackOpen] = useState(false);
  const [showFloatingWa, setShowFloatingWa] = useState(false);

  const showToast = useCallback((text, tone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setLiveToast({ text, tone, id: Date.now() });
    toastTimerRef.current = setTimeout(() => setLiveToast(null), 5500);
  }, []);

  const diffAndToast = useCallback(
    (fresh) => {
      const prev = prevSlotsRef.current;
      prevSlotsRef.current = fresh.slots || [];
      if (!prev) return;
      const prevIds = new Set(prev.map((s) => `${s.id}:${s.unitId}:${s.endMs}`));
      const nextIds = new Set((fresh.slots || []).map((s) => `${s.id}:${s.unitId}:${s.endMs}`));
      const added = (fresh.slots || []).find((s) => !prevIds.has(`${s.id}:${s.unitId}:${s.endMs}`));
      if (added) {
        const unitName = fresh.units?.find((u) => u.id === added.unitId)?.name || added.unitId;
        showToast(
          `${unitName} was just booked by ${added.status === 'blocked' ? 'the shop' : 'someone'} until ${formatCompactDateTime(added.endMs)}.`,
          added.status === 'blocked' ? 'warn' : 'booked'
        );
        return;
      }
      const removed = prev.find((s) => !nextIds.has(`${s.id}:${s.unitId}:${s.endMs}`));
      if (removed) {
        showToast('A PS5 slot just opened up live!', 'free');
      }
    },
    [showToast]
  );

  const refreshState = useCallback(
    async ({ notifyLocalTabs = false, detectDiff = false } = {}) => {
      try {
        const fresh = await api.getPublicState();
        if (detectDiff) diffAndToast(fresh);
        else prevSlotsRef.current = fresh.slots || [];
        setState(fresh);
        setConnected(true);
        if (notifyLocalTabs) {
          broadcastRef.current?.postMessage({ type: 'sync', ts: Date.now() });
        }
        return fresh;
      } catch {
        setConnected(false);
        return null;
      }
    },
    [diffAndToast]
  );

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowFloatingWa(window.scrollY > 160);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let es = null;
    let pollTimer = null;
    let cancelled = false;

    if (typeof BroadcastChannel !== 'undefined') {
      broadcastRef.current = new BroadcastChannel('ps5rental_live');
      broadcastRef.current.onmessage = () => {
        refreshState({ detectDiff: true });
      };
    }

    function startPolling() {
      if (pollTimer || cancelled) return;
      pollTimer = setInterval(() => {
        if (!document.hidden) refreshState({ detectDiff: true });
      }, 4000);
    }

    (async () => {
      const initial = await refreshState();
      if (cancelled) return;

      // Local persistent Node server uses instant SSE; Vercel serverless uses 4s smart polling + BroadcastChannel
      if (initial?.realtimeMode === 'sse') {
        es = new EventSource('/api/events');

        es.addEventListener('init', (e) => {
          try {
            const data = JSON.parse(e.data);
            prevSlotsRef.current = data.slots || [];
            setState(data);
            setConnected(true);
          } catch {
            // ignore
          }
        });

        es.addEventListener('state_updated', (e) => {
          try {
            const data = JSON.parse(e.data);
            prevSlotsRef.current = data.slots || [];
            setState(data);
            setConnected(true);
            const meta = data.eventMeta;
            if (meta?.type === 'booking_created') {
              showToast(
                `${meta.unitName || meta.unitId} was just booked by someone until ${formatCompactDateTime(meta.endMs)}.`,
                'booked'
              );
            } else if (meta?.type === 'slot_blocked') {
              showToast(
                `${meta.unitName || meta.unitId} placed on shop hold until ${formatCompactDateTime(meta.endMs)}.`,
                'warn'
              );
            } else if (meta?.type === 'booking_released') {
              showToast('A PS5 slot just opened up live!', 'free');
            } else if (meta?.type === 'settings_updated' || meta?.type === 'units_updated') {
              showToast('Availability and pricing refreshed.', 'info');
            }
          } catch {
            // ignore
          }
        });

        es.addEventListener('viewers', (e) => {
          try {
            const data = JSON.parse(e.data);
            setState((prev) => ({ ...prev, liveViewers: data.liveViewers }));
          } catch {
            // ignore
          }
        });

        es.onopen = () => setConnected(true);
        es.onerror = () => {
          setConnected(false);
          startPolling();
        };
      } else {
        startPolling();
      }
    })();

    return () => {
      cancelled = true;
      es?.close();
      if (pollTimer) clearInterval(pollTimer);
      broadcastRef.current?.close();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [refreshState, showToast]);

  const hasCustomFilter = Boolean(filterDate);
  const filterStartMs = useMemo(
    () => (hasCustomFilter ? combineDateAndHour(filterDate, filterHour) : null),
    [hasCustomFilter, filterDate, filterHour]
  );
  const filterEndMs = filterStartMs ? filterStartMs + filterDays * DAY_MS : null;

  const activeUnits = useMemo(
    () => state.units.filter((u) => u.status === 'active'),
    [state.units]
  );

  const allBookedForFilter = useMemo(() => {
    if (!hasCustomFilter || activeUnits.length === 0) return false;
    return activeUnits.every(
      (u) => !checkUnitAvailability(u.id, filterStartMs, filterEndMs, state.slots, state.settings.turnaroundMinutes).available
    );
  }, [hasCustomFilter, activeUnits, filterStartMs, filterEndMs, state.slots, state.settings.turnaroundMinutes]);

  const earliestFreeOverall = useMemo(
    () =>
      findEarliestFreeSlot(
        state.units,
        state.slots,
        filterDays * 24,
        nowMs,
        state.settings.turnaroundMinutes
      ),
    [state.units, state.slots, filterDays, nowMs, state.settings.turnaroundMinutes]
  );

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.games;
    return state.games.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.genre.toLowerCase().includes(q) ||
        g.subtitle.toLowerCase().includes(q)
    );
  }, [state.games, searchQuery]);

  function openBookModal(unitId = 'AUTO', startMs = null, endMs = null) {
    setBookModal({
      open: true,
      unitId,
      startMs,
      endMs: endMs || (startMs ? startMs + filterDays * DAY_MS : null),
    });
  }

  function handleToggleGame(title) {
    setPickedGames((prev) => {
      if (prev.includes(title)) return prev.filter((g) => g !== title);
      if (prev.length >= 5) return [...prev.slice(1), title];
      return [...prev, title];
    });
  }

  function handleSearchSubmit() {
    document.getElementById('games')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div id="top" className="min-h-screen bg-white text-[#0A0A0A]">
      <Navbar
        connected={connected}
        liveViewers={state.liveViewers || 1}
        availableNowCount={state.summary.availableNowCount}
        activeUnitsCount={state.summary.activeUnits}
        pricePerDay={state.settings.pricePerDay}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={handleSearchSubmit}
        onOpenBook={() => openBookModal('AUTO', filterStartMs, filterEndMs)}
        onOpenTrack={() => setTrackOpen(true)}
      />

      {/* HERO — PULP-style Interactive 360° Drag-to-Spin Poster Stage */}
      <section className="bg-white pt-6 pb-12 sm:pt-8 sm:pb-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <InteractivePosterStage
            units={state.units}
            slots={state.slots}
            nowMs={nowMs}
            settings={state.settings}
            onBookNow={() => openBookModal('AUTO', filterStartMs, filterEndMs)}
            onBookUnit={(uId, startMs) => openBookModal(uId, startMs, startMs ? startMs + DAY_MS : null)}
          />
        </div>
      </section>

      {/* LIVE CONSOLES — SKO blue-washed section header + crisp product cards */}
      <section id="live" className="sko-header-wash border-t border-[#E5E7EB] pt-14 pb-16 lg:pt-20 lg:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-4xl font-extrabold tracking-tight text-[#0A0A0A] sm:text-5xl">
                Live <span className="text-[#0B5CFF]">Consoles</span>
              </h2>
              <p className="mt-2 text-base text-[#6B7280]">
                Real-time PS5 availability synced across all of Trichy
              </p>
              <div className="mt-4 h-[3px] w-12 rounded-full bg-[#0B5CFF]" />
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-[#DBEAFE] bg-white px-3.5 py-2 font-mono text-xs font-semibold text-[#0B5CFF] shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
              <span>
                {state.summary.availableNowCount} / {state.summary.activeUnits} Free Now ·{' '}
                {state.liveViewers || 1} Live
              </span>
            </div>
          </div>

          {/* Slot Checker Filter Bar */}
          <div className="mt-8 grid items-end gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:grid-cols-2 sm:p-5 lg:grid-cols-[1fr_150px_180px_auto]">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Check Date
              </label>
              <input
                type="date"
                value={filterDate}
                min={toDateInputValue(nowMs)}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0A0A0A]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Start Time
              </label>
              <select
                value={filterHour}
                onChange={(e) => setFilterHour(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0A0A0A]"
              >
                {HOUR_OPTIONS.map((o) => (
                  <option key={o.val} value={o.val}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Rental Days
              </label>
              <select
                value={filterDays}
                onChange={(e) => setFilterDays(Number(e.target.value))}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0A0A0A]"
              >
                {[1, 2, 3, 4, 5, 7].map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? 'Day' : 'Days'} — {formatINR(d * state.settings.pricePerDay)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              {hasCustomFilter ? (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="btn-outline h-[42px] w-full rounded-xl px-5 text-xs font-bold lg:w-auto"
                >
                  Clear Filter
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setFilterDate(toDateInputValue(nowMs))}
                  className="btn-royal h-[42px] w-full rounded-xl px-5 text-xs font-bold lg:w-auto"
                >
                  Check Today
                </button>
              )}
            </div>
          </div>

          {allBookedForFilter && earliestFreeOverall && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-5 py-3.5 text-sm text-[#881337]">
              <span>
                Both PS5s are already booked by someone for this window. Earliest free slot:{' '}
                <strong className="font-mono">{formatDateTime(earliestFreeOverall.startMs)}</strong> (
                {earliestFreeOverall.unit.name}).
              </span>
              <button
                type="button"
                onClick={() =>
                  openBookModal(
                    earliestFreeOverall.unit.id,
                    earliestFreeOverall.startMs,
                    earliestFreeOverall.endMs
                  )
                }
                className="btn-ink rounded-lg px-4 py-2 text-xs font-bold"
              >
                Book Earliest Free
              </button>
            </div>
          )}

          {/* SKO-style Crisp White Console Cards */}
          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            {state.units.map((unit) => {
              const altUnit = hasCustomFilter
                ? activeUnits.find(
                    (u) =>
                      u.id !== unit.id &&
                      checkUnitAvailability(u.id, filterStartMs, filterEndMs, state.slots, state.settings.turnaroundMinutes).available
                  )
                : null;

              return (
                <LiveUnitCard
                  key={unit.id}
                  unit={unit}
                  slots={state.slots}
                  nowMs={nowMs}
                  settings={state.settings}
                  filterStartMs={filterStartMs}
                  filterEndMs={filterEndMs}
                  hasCustomFilter={hasCustomFilter}
                  alternativeUnit={altUnit}
                  onBookUnit={(uId, sMs, eMs) => openBookModal(uId, sMs, eMs)}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* TOP GAMES — SKO product storefront grid with horizontal scroll on mobile */}
      <section id="games" className="sko-header-wash border-t border-[#E5E7EB] pt-14 pb-16 lg:pt-20 lg:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-4xl font-extrabold tracking-tight text-[#0A0A0A] sm:text-5xl">
                Top <span className="text-[#0B5CFF]">Games</span>
              </h2>
              <p className="mt-2 text-base text-[#6B7280]">
                Pick up to 5 titles — pre-loaded free before Trichy dispatch
              </p>
              <div className="mt-4 h-[3px] w-12 rounded-full bg-[#0B5CFF]" />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="btn-outline inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold"
                >
                  <SearchX className="h-3.5 w-3.5" />
                  Clear &ldquo;{searchQuery}&rdquo;
                </button>
              )}
              <button
                type="button"
                onClick={() => openBookModal('AUTO', filterStartMs, filterEndMs)}
                className="btn-ink inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold sm:text-sm"
              >
                <span>Reserve with {pickedGames.length} Game{pickedGames.length === 1 ? '' : 's'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {filteredGames.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-12 text-center text-sm text-[#6B7280]">
              No games match &ldquo;{searchQuery}&rdquo;. Try searching GTA, Mortal Kombat, or FIFA.
            </div>
          ) : (
            <div className="no-scrollbar mt-8 flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible md:grid-cols-3 lg:grid-cols-4">
              {filteredGames.map((game) => (
                <GameCard
                  key={game.id}
                  game={game}
                  selected={pickedGames.includes(game.title)}
                  onToggle={handleToggleGame}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* LIVE 7-DAY SCHEDULE */}
      <section id="schedule" className="border-t border-[#E5E7EB] bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <h2 className="font-display text-4xl font-extrabold tracking-tight text-[#0A0A0A] sm:text-5xl">
              Live <span className="text-[#0B5CFF]">Schedule</span>
            </h2>
            <p className="mt-2 text-base text-[#6B7280]">
              See every open hour and booked window across both consoles
            </p>
            <div className="mt-4 h-[3px] w-12 rounded-full bg-[#0B5CFF]" />
          </div>

          <LiveTimeline
            units={state.units}
            slots={state.slots}
            nowMs={nowMs}
            onPickSlot={(uId, startMs, endMs) => openBookModal(uId, startMs, endMs)}
          />
        </div>
      </section>

      {/* ALL OVER TRICHY */}
      <section id="trichy" className="border-t border-[#E5E7EB] bg-[#F8FAFC] py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="font-display text-4xl font-extrabold tracking-tight text-[#0A0A0A]">
                Trichy &amp; <span className="text-[#0B5CFF]">Tamil Nadu</span>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
                Express doorstep delivery across Tiruchirappalli (25–60 min) and doorstep delivery
                across Tamil Nadu — homes, apartments, hostels, and party nights.
              </p>
              <div className="mt-4 h-[3px] w-12 rounded-full bg-[#0B5CFF]" />

              <div className="mt-8 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
                {[
                  {
                    num: '01',
                    title: 'Pick your live slot',
                    desc: 'Book any free console in 30 seconds — it instantly locks live for everyone else.',
                  },
                  {
                    num: '02',
                    title: 'Fast delivery & setup',
                    desc: 'PS5 + 2 DualSense + HDMI 2.1 delivered to your door with quick Govt ID verification.',
                  },
                  {
                    num: '03',
                    title: 'Play & easy pickup',
                    desc: 'Pay ₹600/day by Cash or UPI on delivery. Need an extra day? Text on WhatsApp.',
                  },
                ].map((step) => (
                  <div key={step.num} className="flex gap-5 py-5">
                    <span className="font-mono text-xs font-extrabold text-[#0B5CFF]">{step.num}</span>
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#0A0A0A]">{step.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
                <h3 className="font-display text-lg font-extrabold text-[#0A0A0A]">
                  Delivery Zones (16+ Localities)
                </h3>
                <span className="font-mono text-xs text-[#6B7280]">{state.settings.operatingHours}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                {TRICHY_DELIVERY_ZONES.map((zone) => (
                  <div
                    key={zone.name}
                    className="group rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-3 transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[#0B5CFF] hover:bg-[#0B5CFF]"
                  >
                    <div className="truncate text-xs font-bold text-[#0A0A0A] transition-colors duration-200 group-hover:text-white">
                      {zone.name}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] font-medium text-[#6B7280] transition-colors duration-200 group-hover:text-white/80">
                      {zone.eta}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#DBEAFE] bg-[#EFF4FF] px-5 py-4">
                <div className="text-xs text-[#1E3A8A]">
                  <strong className="text-[#0A0A0A]">Booking from another city in Tamil Nadu?</strong>{' '}
                  Doorstep delivery is available statewide — call or WhatsApp{' '}
                  <a
                    href={`tel:${String(state.settings.supportPhone || '').replace(/\s+/g, '')}`}
                    className="font-semibold text-[#0B5CFF] hover:underline"
                  >
                    {state.settings.supportPhone}
                  </a>
                  .
                </div>
                <a
                  href={buildWhatsappUrl(
                    state.settings.whatsappNumber,
                    'Hi PS5RENTAL.EXPRESS! Can you deliver a PS5 to my location in Tamil Nadu?'
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-royal inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Us
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-[#E5E7EB] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 pt-10 pb-24 sm:flex-row sm:items-center sm:px-6 sm:pb-12 sm:pr-44 lg:px-8 lg:pr-48">
          <div>
            <div className="font-display text-base font-extrabold tracking-tight text-[#0A0A0A]">
              PS5RENTAL<span className="text-[#0B5CFF]">.EXPRESS</span>
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">
              {state.settings.city} · {formatINR(state.settings.pricePerDay)}/day · Call / WhatsApp{' '}
              <a
                href={`tel:${String(state.settings.supportPhone || '').replace(/\s+/g, '')}`}
                className="font-semibold text-[#0A0A0A] hover:text-[#0B5CFF]"
              >
                {state.settings.supportPhone}
              </a>
            </p>
            <p className="mt-1 text-[11px] text-[#9CA3AF]">
              {state.settings.tagline}{' '}
              <span className="mx-1.5" aria-hidden="true">·</span>
              <a
                href="/admin"
                className="text-[#9CA3AF] transition-colors hover:text-[#0A0A0A]"
              >
                Staff Portal
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <a
              href={buildWhatsappUrl(
                state.settings.whatsappNumber,
                'Hi PS5RENTAL.EXPRESS! I want to check PS5 availability.'
              )}
              target="_blank"
              rel="noreferrer"
              className="btn-royal inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-bold"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp {state.settings.supportPhone}
            </a>
            <button
              type="button"
              onClick={() => setTrackOpen(true)}
              className="btn-outline rounded-lg px-4 py-2 font-bold"
            >
              Track Booking
            </button>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp CTA — stays hidden over the hero for an unobstructed first screen */}
      <a
        href={buildWhatsappUrl(
          state.settings.whatsappNumber,
          'Hi PS5RENTAL.EXPRESS! I want to check PS5 availability in Trichy.'
        )}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        tabIndex={showFloatingWa ? 0 : -1}
        className={`fixed right-4 bottom-4 z-30 inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] px-3.5 py-3 text-xs font-bold text-white shadow-[0_14px_28px_-10px_rgba(10,10,10,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#059669] sm:right-6 sm:bottom-6 sm:px-4 sm:text-[13px] ${
          showFloatingWa
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-3 opacity-0'
        }`}
      >
        <MessageCircle className="h-4 w-4" />
        <span className="hidden lg:inline">WhatsApp</span>
      </a>

      {/* Live Toast */}
      {liveToast && (
        <div
          role="status"
          className={`animate-toast-in fixed bottom-20 left-4 z-40 flex max-w-sm items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs shadow-xl sm:bottom-6 sm:left-6 ${
            liveToast.tone === 'booked'
              ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#881337]'
              : liveToast.tone === 'free'
              ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
              : liveToast.tone === 'warn'
              ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
              : 'border-[#DBEAFE] bg-white text-[#0A0A0A]'
          }`}
        >
          {liveToast.tone === 'free' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
          ) : (
            <Radio className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="font-semibold leading-snug">{liveToast.text}</span>
        </div>
      )}

      {/* Modals */}
      <BookingModal
        open={bookModal.open}
        onClose={() => setBookModal((m) => ({ ...m, open: false }))}
        units={state.units}
        games={state.games}
        slots={state.slots}
        areas={state.areas}
        settings={state.settings}
        nowMs={nowMs}
        initialUnitId={bookModal.unitId}
        initialStartMs={bookModal.startMs}
        initialEndMs={bookModal.endMs}
        preselectedGames={pickedGames}
        onBooked={() => refreshState({ notifyLocalTabs: true })}
      />

      <TrackBookingModal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        nowMs={nowMs}
      />
    </div>
  );
}
