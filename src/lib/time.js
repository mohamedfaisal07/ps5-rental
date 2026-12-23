const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function formatDateTime(ms) {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

export function formatCompactDateTime(ms) {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

export function formatDayHeader(ms) {
  return {
    weekday: new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date(ms)),
    day: new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric' }).format(new Date(ms)),
    month: new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' }).format(new Date(ms)),
  };
}

export function formatTimeOnly(ms) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

export function formatCountdown(targetMs, nowMs) {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m`;
  return `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
}

const IST_OFFSET_MS = 330 * 60_000;

export function roundUpToHour(ms) {
  // Align to whole IST (UTC+5:30) hour rather than UTC hour (:30 in India)
  return Math.ceil((ms + IST_OFFSET_MS) / HOUR_MS) * HOUR_MS - IST_OFFSET_MS;
}

export function getStartOfLocalDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function toDateInputValue(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toHourInputValue(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:00`;
}

export function combineDateAndHour(dateStr, timeStr) {
  if (!dateStr) return Date.now();
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '10:00').split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  return dt.getTime();
}

export function checkUnitAvailability(unitId, startMs, endMs, slots, turnaroundMinutes = 0) {
  const bufferMs = Math.max(0, Number(turnaroundMinutes || 0)) * 60_000;
  const unitSlots = slots
    .filter((s) => s.unitId === unitId)
    .sort((a, b) => a.startMs - b.startMs);

  let conflict = null;
  for (const s of unitSlots) {
    if (s.startMs < endMs + bufferMs && s.endMs + bufferMs > startMs) {
      conflict = s;
      break;
    }
  }
  if (!conflict) {
    return { available: true, conflict: null, freeAt: null };
  }

  // Walk contiguous overlapping slots to compute true next free time
  let freeAt = conflict.endMs + bufferMs;
  for (const s of unitSlots) {
    if (s.startMs <= freeAt && s.endMs + bufferMs > freeAt) {
      freeAt = s.endMs + bufferMs;
    }
  }
  return { available: false, conflict, freeAt };
}

export function getUnitLiveStatus(unit, nowMs, slots, turnaroundMinutes = 0) {
  if (unit.status !== 'active') {
    return {
      state: 'maintenance',
      currentSlot: null,
      nextSlot: null,
      freeAt: null,
    };
  }
  const bufferMs = Math.max(0, Number(turnaroundMinutes || 0)) * 60_000;
  const unitSlots = slots
    .filter((s) => s.unitId === unit.id && s.endMs + bufferMs > nowMs)
    .sort((a, b) => a.startMs - b.startMs);

  const currentSlot = unitSlots.find((s) => s.startMs <= nowMs && s.endMs + bufferMs > nowMs) || null;
  if (currentSlot) {
    let freeAt = currentSlot.endMs + bufferMs;
    for (const s of unitSlots) {
      if (s.startMs <= freeAt && s.endMs + bufferMs > freeAt) {
        freeAt = s.endMs + bufferMs;
      }
    }
    return {
      state: currentSlot.status === 'blocked' ? 'blocked' : 'booked',
      currentSlot,
      nextSlot: null,
      freeAt,
    };
  }

  const nextSlot = unitSlots.find((s) => s.startMs > nowMs) || null;
  return {
    state: 'available',
    currentSlot: null,
    nextSlot,
    freeAt: nowMs,
  };
}

export function findEarliestFreeSlot(units, slots, durationHours = 24, nowMs = Date.now(), turnaroundMinutes = 0) {
  const activeUnits = units.filter((u) => u.status === 'active');
  if (activeUnits.length === 0) return null;

  const durationMs = durationHours * HOUR_MS;
  const base = roundUpToHour(nowMs);
  const candidates = [];

  for (const unit of activeUnits) {
    let cursor = base;
    for (let i = 0; i < 40; i++) {
      const check = checkUnitAvailability(unit.id, cursor, cursor + durationMs, slots, turnaroundMinutes);
      if (check.available) {
        candidates.push({ unit, startMs: cursor, endMs: cursor + durationMs });
        break;
      }
      cursor = roundUpToHour(Math.max(check.freeAt, cursor + HOUR_MS));
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => a.startMs - b.startMs);
  return candidates[0];
}

export function buildWhatsappUrl(phone, text) {
  const clean = String(phone || '').replace(/\D/g, '');
  if (!clean) return '#';
  const normalized = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export { HOUR_MS, DAY_MS };
