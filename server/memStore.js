import crypto from 'node:crypto';
import {
  DEFAULT_GAMES,
  TRICHY_AREAS,
  formatReadableTime,
  generateBookingCode,
  getDefaultSettings,
  getDefaultUnits,
  hashPin,
  makeDemoBookings,
  verifyPin,
} from './seedData.js';

// Ephemeral in-memory fallback used only when deployed on Vercel before DATABASE_URL is attached.
function getMem() {
  if (!globalThis.__ps5RentalMem) {
    const now = Date.now();
    const games = DEFAULT_GAMES.map((g) => ({
      id: g[0],
      title: g[1],
      subtitle: g[2],
      genre: g[3],
      players: g[4],
      badge: g[5],
      artworkKey: g[6],
      featured: Boolean(g[7]),
      available: Boolean(g[8]),
      sortOrder: Number(g[9]),
    }));
    const bookings = makeDemoBookings(now).map((b, i) => ({ id: i + 1, ...b }));
    globalThis.__ps5RentalMem = {
      settings: getDefaultSettings(),
      units: getDefaultUnits(now),
      games,
      bookings,
      nextBookingId: bookings.length + 1,
      sessions: new Map(),
    };
  }
  return globalThis.__ps5RentalMem;
}

function publicSettingsFrom(map) {
  return {
    businessName: map.businessName || 'PS5RENTAL.EXPRESS',
    tagline: map.tagline || 'Instant PlayStation 5 Doorstep Rentals in Trichy',
    city: map.city || 'Tiruchirappalli (Trichy)',
    pricePerDay: Number(map.pricePerDay || 600),
    extraControllerFee: Number(map.extraControllerFee || 150),
    monitorFee: Number(map.monitorFee || 250),
    deliveryFee: Number(map.deliveryFee || 0),
    freeDeliveryNote: map.freeDeliveryNote || '',
    securityDepositNote: map.securityDepositNote || '',
    turnaroundMinutes: Number(map.turnaroundMinutes || 0),
    whatsappNumber: map.whatsappNumber || '',
    supportPhone: map.supportPhone || '',
    operatingHours: map.operatingHours || '',
    upiId: map.upiId || '',
    upiName: map.upiName || '',
  };
}

export const memStore = {
  driver: 'memory',
  getPublicSettings() {
    return publicSettingsFrom(getMem().settings);
  },
  updateSettings(patch) {
    const mem = getMem();
    const allowed = [
      'businessName', 'tagline', 'city', 'pricePerDay', 'extraControllerFee',
      'monitorFee', 'deliveryFee', 'freeDeliveryNote', 'securityDepositNote',
      'turnaroundMinutes', 'whatsappNumber', 'supportPhone', 'operatingHours',
      'upiId', 'upiName',
    ];
    for (const k of allowed) {
      if (patch[k] !== undefined && patch[k] !== null) mem.settings[k] = String(patch[k]).trim();
    }
    if (patch.newAdminPin && String(patch.newAdminPin).trim().length >= 4) {
      mem.settings.adminPinHash = hashPin(String(patch.newAdminPin).trim());
    }
    return publicSettingsFrom(mem.settings);
  },
  verifyAdminPin(pin) {
    return verifyPin(pin, getMem().settings.adminPinHash);
  },
  createAdminSession() {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + 7 * 24 * 3600_000;
    getMem().sessions.set(token, expiresAt);
    return { token, expiresAt };
  },
  isValidAdminSession(token) {
    if (!token) return false;
    const exp = getMem().sessions.get(token);
    if (!exp || exp < Date.now()) {
      getMem().sessions.delete(token);
      return false;
    }
    return true;
  },
  deleteAdminSession(token) {
    getMem().sessions.delete(token);
  },
  getPublicState() {
    const mem = getMem();
    const now = Date.now();
    const settings = publicSettingsFrom(mem.settings);
    const slots = mem.bookings
      .filter((b) => ['confirmed', 'active', 'blocked'].includes(b.status) && b.endMs > now - 2 * 3600_000 && b.startMs < now + 45 * 24 * 3600_000)
      .sort((a, b) => a.startMs - b.startMs)
      .map((r) => ({
        id: r.id,
        unitId: r.unitId,
        startMs: Number(r.startMs),
        endMs: Number(r.endMs),
        status: r.status === 'blocked' ? 'blocked' : 'booked',
        bookedBy: r.status === 'blocked' ? 'Shop Hold' : 'Someone',
      }));
    const activeUnits = mem.units.filter((u) => u.status === 'active');
    const availableNowCount = activeUnits.filter((u) => !slots.some((s) => s.unitId === u.id && s.startMs <= now && s.endMs > now)).length;
    return {
      serverTimeMs: now,
      storageMode: 'memory',
      realtimeMode: 'poll',
      settings,
      units: mem.units,
      games: mem.games,
      slots,
      areas: TRICHY_AREAS,
      summary: {
        totalUnits: mem.units.length,
        activeUnits: activeUnits.length,
        availableNowCount,
        bookedNowCount: activeUnits.length - availableNowCount,
        totalBookings: mem.bookings.filter((b) => ['confirmed', 'active', 'completed'].includes(b.status)).length,
      },
    };
  },
  createBooking(payload, options = { isAdminBlock: false }) {
    const mem = getMem();
    const settings = publicSettingsFrom(mem.settings);
    const bufferMs = Math.max(0, settings.turnaroundMinutes) * 60_000;
    const startMs = Number(payload.startMs);
    const endMs = Number(payload.endMs);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      const err = new Error('Please choose a valid start and return date/time.');
      err.status = 400;
      throw err;
    }
    const isAdminBlock = Boolean(options.isAdminBlock);
    const customerName = isAdminBlock ? String(payload.customerName || 'Shop Walk-in').trim() : String(payload.customerName || '').trim();
    const phone = isAdminBlock ? String(payload.phone || '').replace(/\D/g, '') || '0000000000' : String(payload.phone || '').replace(/\D/g, '').slice(-10);
    if (!isAdminBlock && (customerName.length < 2 || phone.length !== 10)) {
      const err = new Error('Please enter a valid name and 10-digit phone number.');
      err.status = 400;
      throw err;
    }
    const hasConflict = (uid) =>
      mem.bookings
        .filter((b) => b.unitId === uid && ['confirmed', 'active', 'blocked'].includes(b.status) && b.startMs < endMs + bufferMs && b.endMs + bufferMs > startMs)
        .sort((a, b) => b.endMs - a.endMs)[0];

    let targetUnit = null;
    if (!payload.unitId || payload.unitId === 'AUTO') {
      targetUnit = mem.units.filter((u) => u.status === 'active').find((u) => !hasConflict(u.id)) || null;
      if (!targetUnit) {
        const err = new Error('All PS5 consoles are already booked by someone for that time.');
        err.status = 409;
        err.code = 'ALL_UNITS_BOOKED';
        throw err;
      }
    } else {
      targetUnit = mem.units.find((u) => u.id === payload.unitId);
      if (!targetUnit) {
        const err = new Error('Selected PS5 console does not exist.');
        err.status = 404;
        throw err;
      }
      const conflict = hasConflict(targetUnit.id);
      if (conflict) {
        const freeAt = conflict.endMs + bufferMs;
        const err = new Error(`${targetUnit.name} is already booked by ${conflict.status === 'blocked' ? 'the shop' : 'someone'} until ${formatReadableTime(freeAt)}.`);
        err.status = 409;
        err.code = 'SLOT_ALREADY_BOOKED';
        err.unitId = targetUnit.id;
        err.conflictingUntil = freeAt;
        throw err;
      }
    }

    const days = Math.max(1, Math.ceil((endMs - startMs) / (24 * 3600_000)));
    const pricePerDay = targetUnit.dailyRateOverride ?? settings.pricePerDay;
    const extraControllers = Math.max(0, Math.min(2, Number(payload.extraControllers || 0)));
    const includeMonitor = Boolean(payload.includeMonitor);
    const addOnTotal = isAdminBlock && payload.status === 'blocked' ? 0 : (extraControllers * settings.extraControllerFee + (includeMonitor ? settings.monitorFee : 0)) * days;
    const deliveryFee = isAdminBlock ? 0 : settings.deliveryFee;
    const totalAmount = isAdminBlock && payload.status === 'blocked' ? 0 : days * pricePerDay + addOnTotal + deliveryFee;
    const now = Date.now();
    const booking = {
      id: mem.nextBookingId++,
      bookingCode: generateBookingCode(),
      unitId: targetUnit.id,
      customerName,
      phone,
      area: String(payload.area || 'Thillai Nagar').trim(),
      address: String(payload.address || '').trim(),
      idProofType: String(payload.idProofType || 'Aadhaar Card').trim(),
      games: Array.isArray(payload.games) ? payload.games.slice(0, 6) : [],
      extraControllers,
      includeMonitor,
      startMs,
      endMs,
      days,
      pricePerDay,
      addOnTotal,
      deliveryFee,
      totalAmount,
      paymentMode: payload.paymentMode === 'upi_advance' ? 'upi_advance' : 'cod',
      paymentStatus: isAdminBlock ? payload.paymentStatus || 'pending' : 'pending',
      status: isAdminBlock && ['active', 'confirmed', 'blocked'].includes(payload.status) ? payload.status : 'confirmed',
      notes: String(payload.notes || '').trim(),
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    mem.bookings.unshift(booking);
    return { booking, unit: targetUnit };
  },
  lookupBooking(code, phoneLast4) {
    const c = String(code || '').trim().toUpperCase();
    const l4 = String(phoneLast4 || '').replace(/\D/g, '').slice(-4);
    const mem = getMem();
    const found = mem.bookings.find((b) => b.bookingCode.toUpperCase() === c && String(b.phone).endsWith(l4));
    if (!found) {
      const err = new Error('No booking found matching that booking code and phone digits.');
      err.status = 404;
      throw err;
    }
    const unit = mem.units.find((u) => u.id === found.unitId);
    return { ...found, unit: unit ? { id: unit.id, name: unit.name, shortCode: unit.shortCode, edition: unit.edition } : null };
  },
  cancelBookingByCustomer(code, phoneLast4) {
    const found = this.lookupBooking(code, phoneLast4);
    if (found.status === 'active') {
      const err = new Error('Active rentals cannot be cancelled online — please call/WhatsApp us.');
      err.status = 400;
      throw err;
    }
    const row = getMem().bookings.find((b) => b.id === found.id);
    row.status = 'cancelled';
    row.updatedAt = Date.now();
    return row;
  },
  listAllBookingsAdmin() {
    return [...getMem().bookings].sort((a, b) => b.createdAt - a.createdAt);
  },
  updateBookingAdmin(id, patch) {
    const row = getMem().bookings.find((b) => b.id === Number(id));
    if (!row) {
      const err = new Error('Booking not found.');
      err.status = 404;
      throw err;
    }
    if (patch.status) row.status = patch.status;
    if (patch.paymentStatus) row.paymentStatus = patch.paymentStatus;
    if (patch.notes !== undefined) row.notes = String(patch.notes);
    if (patch.endMs !== undefined && Number.isFinite(Number(patch.endMs))) row.endMs = Number(patch.endMs);
    row.updatedAt = Date.now();
    return row;
  },
  deleteBookingAdmin(id) {
    const mem = getMem();
    const prev = mem.bookings.length;
    mem.bookings = mem.bookings.filter((b) => b.id !== Number(id));
    return mem.bookings.length < prev;
  },
  clearDemoBookings() {
    const mem = getMem();
    const prev = mem.bookings.length;
    mem.bookings = mem.bookings.filter((b) => !b.isDemo);
    return prev - mem.bookings.length;
  },
  addUnitAdmin(payload) {
    const mem = getMem();
    const idx = mem.units.length + 1;
    const id = `PS5-${String(idx).padStart(2, '0')}`;
    const unit = {
      id,
      name: String(payload.name || `PS5 Console #${idx}`).trim(),
      shortCode: `UNIT ${String(idx).padStart(2, '0')}`,
      edition: String(payload.edition || 'Disc Edition · 4K 120Hz').trim(),
      storage: String(payload.storage || '1 TB NVMe SSD').trim(),
      includedControllers: 2,
      extraControllersMax: 2,
      dailyRateOverride: payload.dailyRateOverride ? Number(payload.dailyRateOverride) : null,
      description: 'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, and pre-installed game library.',
      status: 'active',
      sortOrder: idx,
      createdAt: Date.now(),
    };
    mem.units.push(unit);
    return unit;
  },
  updateUnitAdmin(id, patch) {
    const unit = getMem().units.find((u) => u.id === id);
    if (!unit) {
      const err = new Error('Console not found.');
      err.status = 404;
      throw err;
    }
    if (patch.status === 'active' || patch.status === 'maintenance') unit.status = patch.status;
    if (patch.name) unit.name = String(patch.name).trim();
    return unit;
  },
  addGameAdmin(payload) {
    const mem = getMem();
    const title = String(payload.title || '').trim();
    const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || `game-${Date.now()}`;
    const game = {
      id,
      title,
      subtitle: String(payload.subtitle || 'Pre-installed on PS5').trim(),
      genre: String(payload.genre || 'Action').trim(),
      players: String(payload.players || '1–2 Players').trim(),
      badge: String(payload.badge || '').trim(),
      artworkKey: String(payload.artworkKey || 'default').trim(),
      featured: false,
      available: true,
      sortOrder: mem.games.length + 1,
    };
    mem.games.push(game);
    return game;
  },
  toggleGameAdmin(id, available) {
    const game = getMem().games.find((g) => g.id === id);
    if (game) game.available = Boolean(available);
    return game;
  },
  deleteGameAdmin(id) {
    const mem = getMem();
    const prev = mem.games.length;
    mem.games = mem.games.filter((g) => g.id !== id);
    return mem.games.length < prev;
  },
};
