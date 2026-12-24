import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Gamepad2,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Tv2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  DAY_MS,
  HOUR_MS,
  buildWhatsappUrl,
  combineDateAndHour,
  formatCompactDateTime,
  formatDateTime,
  formatINR,
  getUnitLiveStatus,
  roundUpToHour,
  toDateInputValue,
  toHourInputValue,
} from '../lib/time';

const STATUS_BADGE = {
  confirmed: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
  active: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  completed: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#374151]',
  cancelled: 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]',
  blocked: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
};

const STORAGE_LABEL = {
  'neon-postgres': 'Neon Postgres',
  sqlite: 'Local SQLite',
  memory: 'Memory (Temp)',
};

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, desc: 'Live snapshot & fleet health' },
  { id: 'bookings', label: 'Bookings', icon: CalendarClock, desc: 'Orders, delivery status & payments' },
  { id: 'block', label: 'Walk-in / Hold', icon: Lock, desc: 'Lock slots for phone or shop holds' },
  { id: 'fleet', label: 'Fleet & Games', icon: Gamepad2, desc: 'PS5 consoles & pre-loaded titles' },
  { id: 'settings', label: 'Settings', icon: Settings, desc: 'Rates, contact, UPI & access PIN' },
];

export default function AdminPage() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [token, setToken] = useState(() => sessionStorage.getItem('ps5x_admin_token') || '');
  const [pin, setPin] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [bookingQuery, setBookingQuery] = useState('');

  const [blockUnitId, setBlockUnitId] = useState('PS5-01');
  const [blockType, setBlockType] = useState('active');
  const [blockName, setBlockName] = useState('');
  const [blockPhone, setBlockPhone] = useState('');
  const [blockArea, setBlockArea] = useState('Thillai Nagar');
  const [blockStartDate, setBlockStartDate] = useState(() => toDateInputValue(Date.now()));
  const [blockStartHour, setBlockStartHour] = useState(() => toHourInputValue(roundUpToHour(Date.now())));
  const [blockHours, setBlockHours] = useState(6);

  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitRate, setNewUnitRate] = useState('');

  const [newGameTitle, setNewGameTitle] = useState('');
  const [newGameGenre, setNewGameGenre] = useState('Action');
  const [newGamePlayers, setNewGamePlayers] = useState('1–2 Players');

  const [settingsForm, setSettingsForm] = useState(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Operations Console — PS5RENTAL.EXPRESS';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.title = prevTitle;
      meta.remove();
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!token) return;
    fetchOverview();
  }, [token]);

  async function fetchOverview() {
    if (!token) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const ov = await api.adminOverview(token);
      setData(ov);
      setSettingsForm({ ...ov.settings, newAdminPin: '' });
      if (ov.units?.[0] && !ov.units.some((u) => u.id === blockUnitId)) {
        setBlockUnitId(ov.units[0].id);
      }
    } catch (err) {
      if (err.status === 401) {
        sessionStorage.removeItem('ps5x_admin_token');
        setToken('');
        setData(null);
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthErr('');
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(pin);
      sessionStorage.setItem('ps5x_admin_token', res.token);
      setToken(res.token);
      setPin('');
    } catch (err) {
      setAuthErr(err.message);
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    try {
      await api.adminLogout(token);
    } catch {
      // ignore
    }
    sessionStorage.removeItem('ps5x_admin_token');
    setToken('');
    setData(null);
  }

  async function handleUpdateBooking(id, patch, msg) {
    setErrorMsg('');
    try {
      await api.adminUpdateBooking(token, id, patch);
      flash(msg || 'Updated live across storefront.');
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleDeleteBooking(id) {
    if (!window.confirm('Permanently delete this booking record?')) return;
    setErrorMsg('');
    try {
      await api.adminDeleteBooking(token, id);
      flash('Booking permanently deleted.');
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleClearDemo() {
    if (!window.confirm('Remove all sample demo bookings from the database?')) return;
    setErrorMsg('');
    try {
      const res = await api.adminClearDemo(token);
      flash(`Cleared ${res.removed} demo record(s).`);
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleQuickBlock(e) {
    e.preventDefault();
    setErrorMsg('');
    const actualStart = combineDateAndHour(blockStartDate, blockStartHour);
    const finalStart = actualStart > Date.now() ? actualStart : Date.now() - 60_000;
    const endMs = finalStart + Number(blockHours || 6) * HOUR_MS;

    try {
      await api.adminCreateBooking(token, {
        unitId: blockUnitId,
        status: blockType,
        customerName:
          blockName.trim() ||
          (blockType === 'blocked' ? 'Shop Hold / Maintenance' : 'Walk-in / WhatsApp Customer'),
        phone: blockPhone.trim() || '0000000000',
        area: blockArea,
        startMs: finalStart,
        endMs,
        paymentStatus: blockType === 'blocked' ? 'paid' : 'pending',
      });
      setBlockName('');
      setBlockPhone('');
      flash('Slot locked live across all customers.');
      await fetchOverview();
      setTab('bookings');
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleAddUnit(e) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api.adminAddUnit(token, {
        name: newUnitName.trim() || undefined,
        dailyRateOverride: newUnitRate || null,
      });
      setNewUnitName('');
      setNewUnitRate('');
      flash('New PS5 console added to fleet.');
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleToggleUnitStatus(unit) {
    const nextStatus = unit.status === 'active' ? 'maintenance' : 'active';
    setErrorMsg('');
    try {
      await api.adminUpdateUnit(token, unit.id, { status: nextStatus });
      flash(`${unit.name} set to ${nextStatus}.`);
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleAddGame(e) {
    e.preventDefault();
    if (!newGameTitle.trim()) return;
    setErrorMsg('');
    try {
      await api.adminAddGame(token, {
        title: newGameTitle.trim(),
        genre: newGameGenre,
        players: newGamePlayers,
      });
      setNewGameTitle('');
      flash('Game added to pre-load library.');
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = { ...settingsForm };
      if (!payload.newAdminPin) delete payload.newAdminPin;
      await api.adminUpdateSettings(token, payload);
      setSettingsForm((s) => ({ ...s, newAdminPin: '' }));
      flash('Settings saved and published live.');
      await fetchOverview();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  const bookings = data?.bookings || [];

  const filteredBookings = useMemo(() => {
    const q = bookingQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (filterStatus !== 'all' && b.status !== filterStatus) return false;
      if (!q) return true;
      return (
        String(b.bookingCode || '').toLowerCase().includes(q) ||
        String(b.customerName || '').toLowerCase().includes(q) ||
        String(b.phone || '').toLowerCase().includes(q) ||
        String(b.area || '').toLowerCase().includes(q) ||
        String(b.unitId || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, filterStatus, bookingQuery]);

  const metrics = useMemo(() => {
    const valid = bookings.filter(
      (b) => ['confirmed', 'active', 'completed'].includes(b.status) && b.totalAmount > 0
    );
    const totalRevenue = valid.reduce((acc, b) => acc + Number(b.totalAmount || 0), 0);
    const collected = valid
      .filter((b) => b.paymentStatus === 'paid')
      .reduce((acc, b) => acc + Number(b.totalAmount || 0), 0);
    const pendingCount = bookings.filter((b) => b.status === 'confirmed').length;
    const activeCount = bookings.filter((b) => b.status === 'active').length;
    return { totalRevenue, collected, pendingCount, activeCount };
  }, [bookings]);

  const hasDemoBookings = bookings.some((b) => b.isDemo);
  const activeNav = NAV_ITEMS.find((n) => n.id === tab) || NAV_ITEMS[0];
  const storageText = STORAGE_LABEL[data?.storageMode] || 'Live Sync';

  if (!token) {
    return (
      <div className="flex min-h-screen flex-col justify-between bg-[#F6F7F9] px-4 py-8 text-[#0A0A0A]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#4B5563] transition hover:text-[#0A0A0A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to storefront</span>
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B5CFF]" />
            Protected Staff Portal
          </span>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-12">
          <div className="rounded-[24px] border border-[#E5E7EB] bg-white p-8 shadow-[0_24px_60px_-24px_rgba(10,10,10,0.14)] sm:p-10">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A0A0A]">
                <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" aria-hidden="true">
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
              <div>
                <div className="font-display text-base font-extrabold tracking-[-0.02em] text-[#0A0A0A]">
                  PS5RENTAL<span className="text-[#0B5CFF]">.EXPRESS</span>
                </div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                  Operations Console
                </div>
              </div>
            </div>

            <div className="mt-7">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A0A0A]">
                Sign in to manage fleet
              </h1>
              <p className="mt-1.5 text-sm text-[#6B7280]">
                Enter your owner access PIN to manage live bookings, console locks, rates, and games.
              </p>
            </div>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                  Access PIN
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="password"
                    autoFocus
                    autoComplete="current-password"
                    placeholder="Enter PIN"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-[#FAFAFA] py-3 pr-4 pl-10 font-mono text-base tracking-[0.28em] text-[#0A0A0A] transition focus:border-[#0B5CFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/15"
                  />
                </div>
              </div>

              {authErr && (
                <div className="flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-medium text-[#9F1239]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{authErr}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn || !pin}
                className="w-full rounded-xl bg-[#0A0A0A] py-3 text-sm font-semibold text-white transition hover:bg-[#0B5CFF] disabled:opacity-50"
              >
                {loggingIn ? 'Verifying…' : 'Open Operations Console'}
              </button>
            </form>
          </div>
        </div>

        <p className="text-center font-mono text-[11px] text-[#9CA3AF]">
          Private staff access · Sessions expire automatically after 7 days
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F5F6F8] text-[#0A0A0A]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[252px] flex-col bg-[#0B0C0F] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0A0A0A]">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
                <path
                  d="M6.5 16.5V7.5H11.5C13.6 7.5 15 8.7 15 10.6C15 12.5 13.6 13.7 11.5 13.7H8.8"
                  stroke="#0A0A0A"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="17.2" cy="15.8" r="1.8" fill="#0B5CFF" />
              </svg>
            </span>
            <div>
              <div className="font-display text-[13px] font-extrabold tracking-tight">
                PS5RENTAL<span className="text-[#60A5FA]">.EXPRESS</span>
              </div>
              <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/45">
                Ops Console
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            const badge =
              id === 'bookings' && metrics.pendingCount > 0 ? metrics.pendingCount : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition ${
                  active
                    ? 'bg-[#0B5CFF] text-white shadow-[0_8px_20px_-8px_rgba(11,92,255,0.65)]'
                    : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {badge !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-[#FFE01B] text-[#0A0A0A]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/[0.08] p-4">
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-[11px] text-white/75">
            <Database className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
            <span className="truncate font-mono">{storageText}</span>
          </div>

          <a
            href="/"
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white"
          >
            <span>View storefront</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#FCA5A5] transition hover:bg-[#BE123C]/20 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Lock & Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#0A0A0A] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-bold text-[#0A0A0A] sm:text-lg">
                {activeNav.label}
              </h1>
              <p className="hidden truncate text-xs text-[#6B7280] sm:block">{activeNav.desc}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {notice && (
              <span className="hidden items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-medium text-[#047857] md:inline-flex">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {notice}
              </span>
            )}
            <button
              type="button"
              onClick={fetchOverview}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#374151] transition hover:border-[#0A0A0A] hover:text-[#0A0A0A]"
              title="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setTab('block')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0B5CFF]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Hold / Walk-in</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#047857] md:hidden">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-xs font-medium text-[#9F1239]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && data && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                  <div className="text-xs font-medium text-[#6B7280]">Free Right Now</div>
                  <div className="mt-2 font-display text-3xl font-bold text-[#047857] tabular-nums">
                    {data.summary.availableNowCount} / {data.summary.activeUnits}
                  </div>
                  <div className="mt-1 text-[11px] text-[#9CA3AF]">Active consoles ready</div>
                </div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                  <div className="text-xs font-medium text-[#6B7280]">Out With Customers</div>
                  <div className="mt-2 font-display text-3xl font-bold text-[#0A0A0A] tabular-nums">
                    {metrics.activeCount}
                  </div>
                  <div className="mt-1 text-[11px] text-[#9CA3AF]">
                    {metrics.pendingCount} upcoming confirmed
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                  <div className="text-xs font-medium text-[#6B7280]">Booked Revenue</div>
                  <div className="mt-2 font-display text-3xl font-bold text-[#0A0A0A] tabular-nums">
                    {formatINR(metrics.totalRevenue)}
                  </div>
                  <div className="mt-1 text-[11px] text-[#9CA3AF]">
                    {formatINR(metrics.collected)} marked paid
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                  <div className="text-xs font-medium text-[#6B7280]">Daily Rate</div>
                  <div className="mt-2 font-display text-3xl font-bold text-[#0B5CFF] tabular-nums">
                    {formatINR(data.settings.pricePerDay)}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-[#9CA3AF]">
                    {data.settings.supportPhone}
                  </div>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#0A0A0A]">Live Fleet Status</h2>
                    <button
                      type="button"
                      onClick={() => setTab('fleet')}
                      className="text-xs font-semibold text-[#0B5CFF] hover:underline"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="space-y-3">
                    {data.units.map((u) => {
                      const st = getUnitLiveStatus(
                        u,
                        nowMs,
                        data.slots || [],
                        data.settings?.turnaroundMinutes || 0
                      );
                      return (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                st.state === 'available'
                                  ? 'bg-[#ECFDF5] text-[#047857]'
                                  : st.state === 'maintenance'
                                  ? 'bg-[#F3F4F6] text-[#6B7280]'
                                  : 'bg-[#FFF1F2] text-[#BE123C]'
                              }`}
                            >
                              <Tv2 className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-[#0A0A0A]">
                                {u.name}
                              </div>
                              <div className="truncate font-mono text-[11px] text-[#6B7280]">
                                {st.state === 'available'
                                  ? 'Available for instant dispatch'
                                  : st.state === 'maintenance'
                                  ? 'Maintenance mode'
                                  : `Busy until ${formatCompactDateTime(st.freeAt || st.currentSlot?.endMs || nowMs)}`}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              st.state === 'available'
                                ? STATUS_BADGE.active
                                : st.state === 'maintenance'
                                ? STATUS_BADGE.completed
                                : STATUS_BADGE.cancelled
                            }`}
                          >
                            {st.state === 'available' ? 'Free' : st.state}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 lg:col-span-7">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#0A0A0A]">Recent Bookings</h2>
                    <button
                      type="button"
                      onClick={() => setTab('bookings')}
                      className="text-xs font-semibold text-[#0B5CFF] hover:underline"
                    >
                      View all ({bookings.length})
                    </button>
                  </div>
                  {bookings.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D1D5DB] p-8 text-center text-xs text-[#6B7280]">
                      No bookings yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F3F4F6]">
                      {bookings.slice(0, 5).map((b) => (
                        <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-[#0B5CFF]">
                                {b.bookingCode}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                  STATUS_BADGE[b.status] || STATUS_BADGE.confirmed
                                }`}
                              >
                                {b.status}
                              </span>
                              {b.isDemo && (
                                <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[9px] font-semibold text-[#B45309]">
                                  Demo
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-xs font-medium text-[#0A0A0A]">
                              {b.customerName} · {b.area}
                            </div>
                            <div className="font-mono text-[10px] text-[#6B7280]">
                              {b.unitId} · {formatCompactDateTime(b.startMs)} → {formatCompactDateTime(b.endMs)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-display text-sm font-bold text-[#0A0A0A] tabular-nums">
                              {b.totalAmount > 0 ? formatINR(b.totalAmount) : 'Hold'}
                            </div>
                            <div className="font-mono text-[10px] uppercase text-[#9CA3AF]">
                              {b.paymentStatus.replace('_', ' ')}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* BOOKINGS */}
          {tab === 'bookings' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={bookingQuery}
                    onChange={(e) => setBookingQuery(e.target.value)}
                    placeholder="Search code, name, phone, area…"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] py-2 pr-3 pl-9 text-xs text-[#0A0A0A] focus:border-[#0B5CFF] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {['all', 'active', 'confirmed', 'blocked', 'completed', 'cancelled'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setFilterStatus(s)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold capitalize transition ${
                        filterStatus === s
                          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#0A0A0A]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                  {hasDemoBookings && (
                    <button
                      type="button"
                      onClick={handleClearDemo}
                      className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                    >
                      Clear demos
                    </button>
                  )}
                </div>
              </div>

              {filteredBookings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-12 text-center text-sm text-[#6B7280]">
                  No bookings match your current filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredBookings.map((b) => (
                    <div key={b.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0B5CFF]">
                              {b.bookingCode}
                            </span>
                            <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0A0A0A]">
                              {b.unitId}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                STATUS_BADGE[b.status] || STATUS_BADGE.confirmed
                              }`}
                            >
                              {b.status}
                            </span>
                            {b.isDemo && (
                              <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                                Demo
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-semibold text-[#0A0A0A]">
                            {b.customerName}{' '}
                            <span className="font-normal text-[#6B7280]">
                              · {b.phone !== '0000000000' ? b.phone : 'Manual hold'} · {b.area}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B7280]">
                            <span className="inline-flex items-center gap-1 font-mono text-[#0A0A0A]">
                              <Clock className="h-3.5 w-3.5 text-[#0B5CFF]" />
                              {formatCompactDateTime(b.startMs)} → {formatCompactDateTime(b.endMs)}
                            </span>
                            {b.games?.length > 0 && <span>{b.games.join(', ')}</span>}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end text-right">
                          <div className="font-display text-lg font-bold text-[#0A0A0A] tabular-nums">
                            {b.totalAmount > 0 ? formatINR(b.totalAmount) : 'Shop Hold'}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] uppercase text-[#6B7280]">
                            {b.paymentStatus.replace('_', ' ')}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F3F4F6] pt-3.5">
                        {b.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBooking(b.id, { status: 'active' }, 'Marked delivered.')
                            }
                            className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#047857]"
                          >
                            Mark delivered
                          </button>
                        )}
                        {['confirmed', 'active', 'blocked'].includes(b.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateBooking(b.id, { endMs: b.endMs + DAY_MS }, 'Extended +1 day.')
                              }
                              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0A0A0A] hover:border-[#0A0A0A]"
                            >
                              +1 day
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateBooking(
                                  b.id,
                                  { status: 'completed', paymentStatus: 'paid' },
                                  'Returned — console freed live.'
                                )
                              }
                              className="rounded-lg bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5CFF]"
                            >
                              Mark returned
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateBooking(
                                  b.id,
                                  { status: 'cancelled' },
                                  'Cancelled — slot freed live.'
                                )
                              }
                              className="rounded-lg border border-[#FECDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2]"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {b.paymentStatus !== 'paid' && b.totalAmount > 0 && b.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBooking(b.id, { paymentStatus: 'paid' }, 'Marked paid.')
                            }
                            className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#047857]"
                          >
                            Mark paid
                          </button>
                        )}
                        {b.phone && b.phone !== '0000000000' && (
                          <a
                            href={buildWhatsappUrl(
                              b.phone,
                              `Hi ${b.customerName}, update from PS5RENTAL.EXPRESS regarding ${b.bookingCode} (${b.unitId}): ${formatDateTime(b.startMs)} to ${formatDateTime(b.endMs)}.`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0A0A0A] hover:border-[#059669] hover:text-[#059669]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBooking(b.id)}
                          className="ml-auto rounded-lg p-2 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
                          title="Delete booking"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* WALK-IN / SHOP HOLD */}
          {tab === 'block' && data && (
            <form
              onSubmit={handleQuickBlock}
              className="max-w-2xl space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7"
            >
              <div>
                <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                  Lock a console for phone, WhatsApp, or walk-in order
                </h2>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Immediately shows as booked to every customer browsing the storefront.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Console</label>
                  <select
                    value={blockUnitId}
                    onChange={(e) => setBlockUnitId(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  >
                    {data.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Lock type</label>
                  <select
                    value={blockType}
                    onChange={(e) => setBlockType(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  >
                    <option value="active">Phone / WhatsApp / walk-in booking</option>
                    <option value="blocked">Shop hold / maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">
                    Customer name (private)
                  </label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={blockName}
                    onChange={(e) => setBlockName(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">
                    Phone (private)
                  </label>
                  <input
                    type="tel"
                    placeholder="Optional"
                    value={blockPhone}
                    onChange={(e) => setBlockPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Start date</label>
                  <input
                    type="date"
                    value={blockStartDate}
                    onChange={(e) => setBlockStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Start time</label>
                  <input
                    type="time"
                    value={blockStartHour}
                    onChange={(e) => setBlockStartHour(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Duration</label>
                  <select
                    value={blockHours}
                    onChange={(e) => setBlockHours(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  >
                    <option value={3}>3 hours</option>
                    <option value={6}>6 hours</option>
                    <option value={12}>12 hours</option>
                    <option value={24}>24 hours (1 day)</option>
                    <option value={48}>48 hours (2 days)</option>
                    <option value={72}>72 hours (3 days)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Area / City</label>
                  <select
                    value={blockArea}
                    onChange={(e) => setBlockArea(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  >
                    {data.areas.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A0A0A] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#BE123C]"
              >
                <Lock className="h-4 w-4" />
                Lock slot live
              </button>
            </form>
          )}

          {/* FLEET & GAMES */}
          {tab === 'fleet' && data && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6">
                <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                  PS5 Fleet ({data.units.length})
                </h2>
                <div className="space-y-2.5">
                  {data.units.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#0A0A0A]">{u.name}</div>
                        <div className="text-xs text-[#6B7280]">
                          {formatINR(u.dailyRateOverride ?? data.settings.pricePerDay)}/day · {u.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleUnitStatus(u)}
                        className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
                      >
                        {u.status === 'active' ? 'Set maintenance' : 'Set active'}
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddUnit} className="space-y-2 border-t border-[#F3F4F6] pt-4">
                  <div className="text-xs font-semibold text-[#0A0A0A]">Add new console</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder={`PS5 Console #${data.units.length + 1}`}
                      value={newUnitName}
                      onChange={(e) => setNewUnitName(e.target.value)}
                      className="flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#0A0A0A]"
                    />
                    <input
                      type="number"
                      placeholder="₹/day"
                      value={newUnitRate}
                      onChange={(e) => setNewUnitRate(e.target.value)}
                      className="w-24 rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#0A0A0A]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5CFF]"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                </form>
              </div>

              <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6">
                <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                  Game Library ({data.games.length})
                </h2>
                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                  {data.games.map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#0A0A0A]">{g.title}</div>
                        <div className="text-[#6B7280]">
                          {g.genre} · {g.players}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminToggleGame(token, g.id, !g.available);
                            await fetchOverview();
                          }}
                          className={`rounded-lg px-2.5 py-1 font-semibold ${
                            g.available
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#E5E7EB] text-[#4B5563]'
                          }`}
                        >
                          {g.available ? 'In stock' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminDeleteGame(token, g.id);
                            await fetchOverview();
                          }}
                          className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddGame} className="space-y-2 border-t border-[#F3F4F6] pt-4">
                  <div className="text-xs font-semibold text-[#0A0A0A]">Add game title</div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      placeholder="Title"
                      value={newGameTitle}
                      onChange={(e) => setNewGameTitle(e.target.value)}
                      className="rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#0A0A0A]"
                    />
                    <input
                      type="text"
                      placeholder="Genre"
                      value={newGameGenre}
                      onChange={(e) => setNewGameGenre(e.target.value)}
                      className="rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#0A0A0A]"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Players"
                        value={newGamePlayers}
                        onChange={(e) => setNewGamePlayers(e.target.value)}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#0A0A0A]"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B5CFF]"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-3xl space-y-6 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8"
            >
              <div>
                <h2 className="font-display text-base font-bold text-[#0A0A0A]">
                  Business Profile, Rates & Security
                </h2>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Changes sync straight to the live storefront and booking calculator.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ['businessName', 'Business name', 'text'],
                  ['city', 'Coverage area / city', 'text'],
                  ['whatsappNumber', 'WhatsApp number (with 91)', 'text'],
                  ['supportPhone', 'Display phone number', 'text'],
                  ['upiId', 'UPI ID', 'text'],
                  ['upiName', 'UPI display name', 'text'],
                  ['pricePerDay', 'Daily rate (₹)', 'number'],
                  ['extraControllerFee', 'Extra controller (₹/day)', 'number'],
                  ['monitorFee', '27" monitor (₹/day)', 'number'],
                  ['deliveryFee', 'Delivery fee (₹)', 'number'],
                ].map(([field, label, type]) => (
                  <div key={field}>
                    <label className="mb-1 block text-xs font-medium text-[#4B5563]">{label}</label>
                    <input
                      type={type}
                      value={settingsForm[field] ?? ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, [field]: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                    />
                  </div>
                ))}

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">
                    Turnaround buffer
                  </label>
                  <select
                    value={settingsForm.turnaroundMinutes}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, turnaroundMinutes: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  >
                    <option value={0}>0 min (back-to-back)</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                    <option value={120}>2 hours</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">
                    Operating hours
                  </label>
                  <input
                    type="text"
                    value={settingsForm.operatingHours ?? ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, operatingHours: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.tagline ?? ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#4B5563]">
                    Delivery note
                  </label>
                  <input
                    type="text"
                    value={settingsForm.freeDeliveryNote ?? ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, freeDeliveryNote: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>

                <div className="sm:col-span-2 border-t border-[#F3F4F6] pt-4">
                  <label className="mb-1 block text-xs font-semibold text-[#0A0A0A]">
                    Change staff access PIN (optional)
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimum 4 characters — leave blank to keep current PIN"
                    value={settingsForm.newAdminPin || ''}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, newAdminPin: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-sm text-[#0A0A0A]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-[#0A0A0A] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0B5CFF]"
              >
                Save & publish changes
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
