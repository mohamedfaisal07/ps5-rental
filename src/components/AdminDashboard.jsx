import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  Trash2,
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
  roundUpToHour,
  toDateInputValue,
  toHourInputValue,
} from '../lib/time';

const STATUS_BADGE = {
  confirmed: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
  active: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
  completed: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#374151]',
  cancelled: 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]',
  blocked: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
};

export function AdminDashboard({ open, onClose, nowMs, onDataChanged }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('ps5x_admin_token') || '');
  const [pin, setPin] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState('bookings');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const [blockUnitId, setBlockUnitId] = useState('PS5-01');
  const [blockType, setBlockType] = useState('active');
  const [blockName, setBlockName] = useState('');
  const [blockPhone, setBlockPhone] = useState('');
  const [blockArea, setBlockArea] = useState('Thillai Nagar');
  const [blockStartDate, setBlockStartDate] = useState(() => toDateInputValue(nowMs));
  const [blockStartHour, setBlockStartHour] = useState(() => toHourInputValue(roundUpToHour(nowMs)));
  const [blockHours, setBlockHours] = useState(6);

  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitRate, setNewUnitRate] = useState('');

  const [newGameTitle, setNewGameTitle] = useState('');
  const [newGameGenre, setNewGameGenre] = useState('Action');
  const [newGamePlayers, setNewGamePlayers] = useState('1–2 Players');

  const [settingsForm, setSettingsForm] = useState(null);

  useEffect(() => {
    if (!open || !token) return;
    fetchOverview();
  }, [open, token]);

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
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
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
      flash(msg || 'Updated live.');
      await fetchOverview();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleDeleteBooking(id) {
    if (!window.confirm('Permanently delete this booking?')) return;
    try {
      await api.adminDeleteBooking(token, id);
      flash('Deleted.');
      await fetchOverview();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleClearDemo() {
    if (!window.confirm('Remove all sample demo bookings?')) return;
    try {
      const res = await api.adminClearDemo(token);
      flash(`Cleared ${res.removed} demo record(s).`);
      await fetchOverview();
      onDataChanged?.();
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
          (blockType === 'blocked' ? 'Shop Hold / Service' : 'Walk-in / WhatsApp Customer'),
        phone: blockPhone.trim() || '0000000000',
        area: blockArea,
        startMs: finalStart,
        endMs,
        paymentStatus: blockType === 'blocked' ? 'paid' : 'pending',
      });
      setBlockName('');
      setBlockPhone('');
      flash('Locked live across all customer tabs.');
      await fetchOverview();
      onDataChanged?.();
      setTab('bookings');
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleAddUnit(e) {
    e.preventDefault();
    try {
      await api.adminAddUnit(token, {
        name: newUnitName.trim() || undefined,
        dailyRateOverride: newUnitRate || null,
      });
      setNewUnitName('');
      setNewUnitRate('');
      flash('Console added.');
      await fetchOverview();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleToggleUnitStatus(unit) {
    const nextStatus = unit.status === 'active' ? 'maintenance' : 'active';
    try {
      await api.adminUpdateUnit(token, unit.id, { status: nextStatus });
      flash(`${unit.name} marked ${nextStatus}.`);
      await fetchOverview();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleAddGame(e) {
    e.preventDefault();
    if (!newGameTitle.trim()) return;
    try {
      await api.adminAddGame(token, {
        title: newGameTitle.trim(),
        genre: newGameGenre,
        players: newGamePlayers,
      });
      setNewGameTitle('');
      flash('Game added.');
      await fetchOverview();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    try {
      const payload = { ...settingsForm };
      if (!payload.newAdminPin) delete payload.newAdminPin;
      await api.adminUpdateSettings(token, payload);
      setSettingsForm((s) => ({ ...s, newAdminPin: '' }));
      flash('Settings saved live.');
      await fetchOverview();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  const filteredBookings = useMemo(() => {
    const list = data?.bookings || [];
    if (filterStatus === 'all') return list;
    return list.filter((b) => b.status === filterStatus);
  }, [data, filterStatus]);

  const totalRevenue = useMemo(() => {
    return (data?.bookings || [])
      .filter((b) => ['confirmed', 'active', 'completed'].includes(b.status) && b.totalAmount > 0)
      .reduce((acc, b) => acc + Number(b.totalAmount || 0), 0);
  }, [data]);

  const hasDemoBookings = (data?.bookings || []).some((b) => b.isDemo);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0B0D]/40 p-2 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border border-[#E6E6E1] bg-white shadow-[0_32px_90px_-20px_rgba(10,11,13,0.3)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFEFEA] px-6 py-4 sm:px-8">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0A0B0D]">Owner admin</h2>
            <p className="text-xs text-[#6B7280]">Bookings, walk-in locks, fleet, games & rates</p>
          </div>
          <div className="flex items-center gap-2">
            {token && (
              <>
                <button
                  type="button"
                  onClick={fetchOverview}
                  className="btn-outline inline-flex h-9 w-9 items-center justify-center rounded-full"
                  title="Refresh"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-outline inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E6E6E1] text-[#52555E] hover:border-[#0A0B0D] hover:text-[#0A0B0D]"
              aria-label="Close admin"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!token ? (
          <div className="flex flex-1 flex-col items-center justify-center bg-[#FAFAF8] p-8 text-center">
            <div className="w-full max-w-sm rounded-2xl border border-[#E6E6E1] bg-white p-7 shadow-sm">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#F6F6F3] text-[#0A0B0D]">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#0A0B0D]">Enter owner PIN</h3>
              <p className="mt-1 text-xs text-[#6B7280]">
                Default setup PIN is <span className="font-mono font-semibold text-[#0A0B0D]">2026</span>.
              </p>

              <form onSubmit={handleLogin} className="mt-5 space-y-3">
                <input
                  type="password"
                  autoFocus
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="w-full rounded-xl border border-[#DCDCD6] bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-[#0A0B0D]"
                />
                {authErr && <p className="text-xs text-[#BE123C]">{authErr}</p>}
                <button
                  type="submit"
                  disabled={loggingIn || !pin}
                  className="btn-ink w-full rounded-full py-3 text-sm font-semibold disabled:opacity-50"
                >
                  {loggingIn ? 'Unlocking…' : 'Unlock dashboard'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEA] bg-[#FAFAF8] px-6 py-2.5 sm:px-8">
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['bookings', 'Bookings'],
                  ['block', 'Quick block'],
                  ['fleet', 'Consoles & games'],
                  ['settings', 'Settings'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                      tab === key
                        ? 'bg-[#0A0B0D] text-white'
                        : 'text-[#52555E] hover:bg-white hover:text-[#0A0B0D]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {notice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {notice}
                </span>
              )}
            </div>

            {errorMsg && (
              <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs text-[#881337] sm:mx-8">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#BE123C]" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto bg-[#F6F6F3] p-6 sm:p-8">
              {data && (
                <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#E6E6E1] bg-white p-4">
                    <div className="text-[11px] font-medium text-[#7D818C]">Free right now</div>
                    <div className="mt-1 font-display text-2xl font-bold text-[#047857] tabular-nums">
                      {data.summary.availableNowCount} / {data.summary.activeUnits}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E6E6E1] bg-white p-4">
                    <div className="text-[11px] font-medium text-[#7D818C]">Currently booked</div>
                    <div className="mt-1 font-display text-2xl font-bold text-[#BE123C] tabular-nums">
                      {data.summary.bookedNowCount}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E6E6E1] bg-white p-4">
                    <div className="text-[11px] font-medium text-[#7D818C]">Est. revenue</div>
                    <div className="mt-1 font-display text-2xl font-bold text-[#0A0B0D] tabular-nums">
                      {formatINR(totalRevenue)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E6E6E1] bg-white p-4">
                    <div className="text-[11px] font-medium text-[#7D818C]">Live visitors</div>
                    <div className="mt-1 font-display text-2xl font-bold text-[#0046C7] tabular-nums">
                      {data.liveViewers || 1}
                    </div>
                  </div>
                </div>
              )}

              {/* Bookings */}
              {tab === 'bookings' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {['all', 'active', 'confirmed', 'blocked', 'completed', 'cancelled'].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setFilterStatus(s)}
                          className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition ${
                            filterStatus === s
                              ? 'border-[#0A0B0D] bg-[#0A0B0D] text-white'
                              : 'border-[#DCDCD6] bg-white text-[#52555E] hover:border-[#0A0B0D]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>

                    {hasDemoBookings && (
                      <button
                        type="button"
                        onClick={handleClearDemo}
                        className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                      >
                        Clear demo bookings
                      </button>
                    )}
                  </div>

                  {filteredBookings.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#DCDCD6] bg-white p-10 text-center text-sm text-[#7D818C]">
                      No bookings for this filter.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredBookings.map((b) => (
                        <div key={b.id} className="rounded-2xl border border-[#E6E6E1] bg-white p-5">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-[#0046C7]">
                                  {b.bookingCode}
                                </span>
                                <span className="rounded-md bg-[#F6F6F3] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0A0B0D]">
                                  {b.unitId}
                                </span>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                    STATUS_BADGE[b.status] || STATUS_BADGE.confirmed
                                  }`}
                                >
                                  {b.status}
                                </span>
                                {b.isDemo && (
                                  <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-medium text-[#B45309]">
                                    Demo
                                  </span>
                                )}
                              </div>

                              <div className="text-sm font-semibold text-[#0A0B0D]">
                                {b.customerName}{' '}
                                <span className="font-normal text-[#6B7280]">
                                  · {b.phone !== '0000000000' ? b.phone : 'Manual hold'} · {b.area}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B7280]">
                                <span className="inline-flex items-center gap-1 font-mono text-[#0A0B0D]">
                                  <Clock className="h-3.5 w-3.5 text-[#0046C7]" />
                                  {formatCompactDateTime(b.startMs)} → {formatCompactDateTime(b.endMs)}
                                </span>
                                {b.games?.length > 0 && <span>{b.games.join(', ')}</span>}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end text-right">
                              <div className="font-display text-lg font-bold leading-tight text-[#0A0B0D] tabular-nums">
                                {b.totalAmount > 0 ? formatINR(b.totalAmount) : 'Shop hold'}
                              </div>
                              <div className="mt-1 font-mono text-[10px] uppercase whitespace-nowrap text-[#7D818C]">
                                {b.paymentStatus.replace('_', ' ')}
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EFEFEA] pt-3.5">
                            {b.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBooking(b.id, { status: 'active' }, 'Marked active.')
                                }
                                className="rounded-full bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]"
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
                                  className="btn-outline rounded-full px-3 py-1.5 text-xs font-medium"
                                >
                                  +1 day
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBooking(
                                      b.id,
                                      { status: 'completed', paymentStatus: 'paid' },
                                      'Returned — slot is now open live.'
                                    )
                                  }
                                  className="btn-ink rounded-full px-3 py-1.5 text-xs font-semibold"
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
                                  className="rounded-full border border-[#FECDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2]"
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
                                className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#047857]"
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
                                className="inline-flex items-center gap-1 rounded-full border border-[#E6E6E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0A0B0D] hover:border-[#047857] hover:text-[#047857]"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteBooking(b.id)}
                              className="ml-auto rounded-full p-2 text-[#7D818C] hover:bg-[#FFF1F2] hover:text-[#BE123C]"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Quick Block */}
              {tab === 'block' && data && (
                <form
                  onSubmit={handleQuickBlock}
                  className="max-w-2xl space-y-4 rounded-2xl border border-[#E6E6E1] bg-white p-6"
                >
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0A0B0D]">
                      Lock a console for phone / walk-in booking
                    </h3>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      Updates every customer&apos;s screen immediately.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Console</span>
                      <select
                        value={blockUnitId}
                        onChange={(e) => setBlockUnitId(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      >
                        {data.units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Type</span>
                      <select
                        value={blockType}
                        onChange={(e) => setBlockType(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      >
                        <option value="active">Phone / walk-in booking</option>
                        <option value="blocked">Shop hold / maintenance</option>
                      </select>
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Customer name (private)</span>
                      <input
                        type="text"
                        placeholder="Optional"
                        value={blockName}
                        onChange={(e) => setBlockName(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Phone (private)</span>
                      <input
                        type="tel"
                        placeholder="Optional"
                        value={blockPhone}
                        onChange={(e) => setBlockPhone(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Start date</span>
                      <input
                        type="date"
                        value={blockStartDate}
                        onChange={(e) => setBlockStartDate(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Duration</span>
                      <select
                        value={blockHours}
                        onChange={(e) => setBlockHours(Number(e.target.value))}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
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
                      <span className="mb-1 block text-xs text-[#7D818C]">Area</span>
                      <select
                        value={blockArea}
                        onChange={(e) => setBlockArea(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      >
                        {data.areas.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Start time</span>
                      <input
                        type="time"
                        value={blockStartHour}
                        onChange={(e) => setBlockStartHour(e.target.value)}
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2.5 text-sm text-[#0A0B0D]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn-ink inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold hover:bg-[#BE123C]"
                  >
                    <Lock className="h-4 w-4" />
                    Lock slot live
                  </button>
                </form>
              )}

              {/* Fleet & Games */}
              {tab === 'fleet' && data && (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-4 rounded-2xl border border-[#E6E6E1] bg-white p-6">
                    <h3 className="font-display text-base font-bold text-[#0A0B0D]">
                      Consoles ({data.units.length})
                    </h3>
                    <div className="space-y-2">
                      {data.units.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between rounded-xl border border-[#EFEFEA] bg-[#FAFAF8] px-4 py-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-[#0A0B0D]">{u.name}</div>
                            <div className="text-xs text-[#6B7280]">
                              {formatINR(u.dailyRateOverride ?? data.settings.pricePerDay)}/day · {u.status}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleUnitStatus(u)}
                            className="btn-outline rounded-full px-3 py-1.5 text-xs font-medium"
                          >
                            {u.status === 'active' ? 'Set maintenance' : 'Set active'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleAddUnit} className="space-y-2 border-t border-[#EFEFEA] pt-4">
                      <div className="text-xs font-semibold text-[#0A0B0D]">Add console</div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder={`PS5 Console #${data.units.length + 1}`}
                          value={newUnitName}
                          onChange={(e) => setNewUnitName(e.target.value)}
                          className="flex-1 rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-sm text-[#0A0B0D]"
                        />
                        <input
                          type="number"
                          placeholder="₹/day"
                          value={newUnitRate}
                          onChange={(e) => setNewUnitRate(e.target.value)}
                          className="w-24 rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-sm text-[#0A0B0D]"
                        />
                        <button type="submit" className="btn-ink inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold">
                          <Plus className="h-4 w-4" />
                          Add
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-[#E6E6E1] bg-white p-6">
                    <h3 className="font-display text-base font-bold text-[#0A0B0D]">
                      Games ({data.games.length})
                    </h3>
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {data.games.map((g) => (
                        <div
                          key={g.id}
                          className="flex items-center justify-between rounded-xl border border-[#EFEFEA] bg-[#FAFAF8] px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#0A0B0D]">{g.title}</div>
                            <div className="text-[#7D818C]">
                              {g.genre} · {g.players}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.adminToggleGame(token, g.id, !g.available);
                                await fetchOverview();
                                onDataChanged?.();
                              }}
                              className={`rounded-full px-2.5 py-1 font-semibold ${
                                g.available
                                  ? 'bg-[#ECFDF5] text-[#047857]'
                                  : 'bg-[#F3F4F6] text-[#6B7280]'
                              }`}
                            >
                              {g.available ? 'In stock' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.adminDeleteGame(token, g.id);
                                await fetchOverview();
                                onDataChanged?.();
                              }}
                              className="rounded-full p-1.5 text-[#7D818C] hover:text-[#BE123C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleAddGame} className="space-y-2 border-t border-[#EFEFEA] pt-4">
                      <div className="text-xs font-semibold text-[#0A0B0D]">Add game</div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          placeholder="Title"
                          value={newGameTitle}
                          onChange={(e) => setNewGameTitle(e.target.value)}
                          className="rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-xs text-[#0A0B0D]"
                        />
                        <input
                          type="text"
                          placeholder="Genre"
                          value={newGameGenre}
                          onChange={(e) => setNewGameGenre(e.target.value)}
                          className="rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-xs text-[#0A0B0D]"
                        />
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            placeholder="Players"
                            value={newGamePlayers}
                            onChange={(e) => setNewGamePlayers(e.target.value)}
                            className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-xs text-[#0A0B0D]"
                          />
                          <button type="submit" className="btn-ink rounded-xl px-3.5 py-2 text-xs font-semibold">
                            Add
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Settings */}
              {tab === 'settings' && settingsForm && (
                <form
                  onSubmit={handleSaveSettings}
                  className="max-w-3xl space-y-4 rounded-2xl border border-[#E6E6E1] bg-white p-6"
                >
                  <h3 className="font-display text-base font-bold text-[#0A0B0D]">
                    Pricing & contact details
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ['pricePerDay', 'Daily rate (₹)', 'number'],
                      ['extraControllerFee', 'Extra controller (₹/day)', 'number'],
                      ['monitorFee', '27" monitor (₹/day)', 'number'],
                      ['deliveryFee', 'Delivery fee (₹)', 'number'],
                      ['whatsappNumber', 'WhatsApp number (with 91)', 'text'],
                      ['supportPhone', 'Support phone display', 'text'],
                      ['upiId', 'UPI ID', 'text'],
                    ].map(([field, label, type]) => (
                      <div key={field}>
                        <span className="mb-1 block text-xs text-[#7D818C]">{label}</span>
                        <input
                          type={type}
                          value={settingsForm[field]}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, [field]: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-sm text-[#0A0B0D]"
                        />
                      </div>
                    ))}
                    <div>
                      <span className="mb-1 block text-xs text-[#7D818C]">Turnaround buffer</span>
                      <select
                        value={settingsForm.turnaroundMinutes}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, turnaroundMinutes: Number(e.target.value) })
                        }
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-sm text-[#0A0B0D]"
                      >
                        <option value={0}>0 min (back-to-back)</option>
                        <option value={30}>30 minutes</option>
                        <option value={60}>60 minutes</option>
                        <option value={120}>2 hours</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="mb-1 block text-xs text-[#7D818C]">Operating hours</span>
                      <input
                        type="text"
                        value={settingsForm.operatingHours}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, operatingHours: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-sm text-[#0A0B0D]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <span className="mb-1 block text-xs text-[#7D818C]">Change owner PIN (optional)</span>
                      <input
                        type="password"
                        placeholder="Leave blank to keep current PIN"
                        value={settingsForm.newAdminPin || ''}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, newAdminPin: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#DCDCD6] bg-white px-3 py-2 text-sm text-[#0A0B0D]"
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn-ink rounded-full px-6 py-2.5 text-sm font-semibold">
                    Save settings
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
