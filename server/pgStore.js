import crypto from 'node:crypto';
import { Pool } from '@neondatabase/serverless';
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

function getPool() {
  if (!globalThis.__ps5NeonPool) {
    globalThis.__ps5NeonPool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
  }
  return globalThis.__ps5NeonPool;
}

async function ensureReady() {
  if (globalThis.__ps5NeonInitPromise) return globalThis.__ps5NeonInitPromise;
  globalThis.__ps5NeonInitPromise = (async () => {
    const pool = getPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS units (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        short_code TEXT NOT NULL,
        edition TEXT NOT NULL,
        storage TEXT NOT NULL,
        included_controllers INT NOT NULL DEFAULT 2,
        extra_controllers_max INT NOT NULL DEFAULT 2,
        daily_rate_override INT,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        sort_order INT NOT NULL DEFAULT 0,
        created_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        genre TEXT NOT NULL,
        players TEXT NOT NULL DEFAULT '1–2 Players',
        badge TEXT NOT NULL DEFAULT '',
        artwork_key TEXT NOT NULL DEFAULT 'default',
        featured BOOLEAN NOT NULL DEFAULT FALSE,
        available BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INT NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS bookings (
        id SERIAL PRIMARY KEY,
        booking_code TEXT NOT NULL UNIQUE,
        unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
        customer_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        area TEXT NOT NULL,
        address TEXT NOT NULL DEFAULT '',
        id_proof_type TEXT NOT NULL DEFAULT 'Aadhaar Card',
        games_json TEXT NOT NULL DEFAULT '[]',
        extra_controllers INT NOT NULL DEFAULT 0,
        include_monitor BOOLEAN NOT NULL DEFAULT FALSE,
        start_ms BIGINT NOT NULL,
        end_ms BIGINT NOT NULL,
        days INT NOT NULL DEFAULT 1,
        price_per_day INT NOT NULL,
        add_on_total INT NOT NULL DEFAULT 0,
        delivery_fee INT NOT NULL DEFAULT 0,
        total_amount INT NOT NULL,
        payment_mode TEXT NOT NULL DEFAULT 'cod',
        payment_status TEXT NOT NULL DEFAULT 'pending',
        status TEXT NOT NULL DEFAULT 'confirmed',
        notes TEXT NOT NULL DEFAULT '',
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        created_at BIGINT NOT NULL,
        updated_at BIGINT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_bookings_unit_time ON bookings (unit_id, status, start_ms, end_ms);
      CREATE TABLE IF NOT EXISTS admin_sessions (
        token TEXT PRIMARY KEY,
        created_at BIGINT NOT NULL,
        expires_at BIGINT NOT NULL
      );
    `);

    // Seed defaults idempotently
    const defaults = getDefaultSettings();
    for (const [k, v] of Object.entries(defaults)) {
      await pool.query(
        'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
        [k, String(v)]
      );
    }

    const { rows: unitCountRows } = await pool.query('SELECT COUNT(*)::int AS c FROM units');
    if (unitCountRows[0].c === 0) {
      for (const u of getDefaultUnits()) {
        await pool.query(
          `INSERT INTO units (
            id, name, short_code, edition, storage, included_controllers,
            extra_controllers_max, daily_rate_override, description, status, sort_order, created_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
          ON CONFLICT (id) DO NOTHING`,
          [
            u.id, u.name, u.shortCode, u.edition, u.storage, u.includedControllers,
            u.extraControllersMax, u.dailyRateOverride, u.description, u.status, u.sortOrder, u.createdAt,
          ]
        );
      }
    }

    const { rows: gameCountRows } = await pool.query('SELECT COUNT(*)::int AS c FROM games');
    if (gameCountRows[0].c === 0) {
      for (const g of DEFAULT_GAMES) {
        await pool.query(
          `INSERT INTO games (id, title, subtitle, genre, players, badge, artwork_key, featured, available, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
          [g[0], g[1], g[2], g[3], g[4], g[5], g[6], Boolean(g[7]), Boolean(g[8]), g[9]]
        );
      }
    }

    const { rows: bookingCountRows } = await pool.query('SELECT COUNT(*)::int AS c FROM bookings');
    if (bookingCountRows[0].c === 0) {
      for (const b of makeDemoBookings()) {
        await pool.query(
          `INSERT INTO bookings (
            booking_code, unit_id, customer_name, phone, area, address, id_proof_type,
            games_json, extra_controllers, include_monitor, start_ms, end_ms, days,
            price_per_day, add_on_total, delivery_fee, total_amount,
            payment_mode, payment_status, status, notes, is_demo, created_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
          [
            b.bookingCode, b.unitId, b.customerName, b.phone, b.area, b.address, b.idProofType,
            JSON.stringify(b.games), b.extraControllers, b.includeMonitor, b.startMs, b.endMs, b.days,
            b.pricePerDay, b.addOnTotal, b.deliveryFee, b.totalAmount,
            b.paymentMode, b.paymentStatus, b.status, b.notes, b.isDemo, b.createdAt, b.updatedAt,
          ]
        );
      }
    }
  })().catch((err) => {
    globalThis.__ps5NeonInitPromise = null;
    throw err;
  });
  return globalThis.__ps5NeonInitPromise;
}

function mapUnit(r) {
  return {
    id: r.id,
    name: r.name,
    shortCode: r.short_code,
    edition: r.edition,
    storage: r.storage,
    includedControllers: Number(r.included_controllers),
    extraControllersMax: Number(r.extra_controllers_max),
    dailyRateOverride: r.daily_rate_override !== null ? Number(r.daily_rate_override) : null,
    description: r.description,
    status: r.status,
    sortOrder: Number(r.sort_order),
    createdAt: Number(r.created_at),
  };
}

function mapGame(r) {
  return {
    id: r.id,
    title: r.title,
    subtitle: r.subtitle,
    genre: r.genre,
    players: r.players,
    badge: r.badge,
    artworkKey: r.artwork_key,
    featured: Boolean(r.featured),
    available: Boolean(r.available),
    sortOrder: Number(r.sort_order),
  };
}

function mapBooking(r) {
  let games = [];
  try {
    games = JSON.parse(r.games_json || '[]');
  } catch {
    games = [];
  }
  return {
    id: Number(r.id),
    bookingCode: r.booking_code,
    unitId: r.unit_id,
    customerName: r.customer_name,
    phone: r.phone,
    area: r.area,
    address: r.address,
    idProofType: r.id_proof_type,
    games,
    extraControllers: Number(r.extra_controllers),
    includeMonitor: Boolean(r.include_monitor),
    startMs: Number(r.start_ms),
    endMs: Number(r.end_ms),
    days: Number(r.days),
    pricePerDay: Number(r.price_per_day),
    addOnTotal: Number(r.add_on_total),
    deliveryFee: Number(r.delivery_fee),
    totalAmount: Number(r.total_amount),
    paymentMode: r.payment_mode,
    paymentStatus: r.payment_status,
    status: r.status,
    notes: r.notes,
    isDemo: Boolean(r.is_demo),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  };
}

export const pgStore = {
  driver: 'neon-postgres',

  async getPublicSettings() {
    await ensureReady();
    const { rows } = await getPool().query('SELECT key, value FROM settings');
    const map = {};
    for (const r of rows) {
      if (r.key !== 'adminPinHash') map[r.key] = r.value;
    }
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
  },

  async updateSettings(patch) {
    await ensureReady();
    const pool = getPool();
    const allowed = [
      'businessName', 'tagline', 'city', 'pricePerDay', 'extraControllerFee',
      'monitorFee', 'deliveryFee', 'freeDeliveryNote', 'securityDepositNote',
      'turnaroundMinutes', 'whatsappNumber', 'supportPhone', 'operatingHours',
      'upiId', 'upiName',
    ];
    for (const k of allowed) {
      if (patch[k] !== undefined && patch[k] !== null) {
        await pool.query(
          'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
          [k, String(patch[k]).trim()]
        );
      }
    }
    if (patch.newAdminPin && String(patch.newAdminPin).trim().length >= 4) {
      await pool.query(
        'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
        ['adminPinHash', hashPin(String(patch.newAdminPin).trim())]
      );
    }
    return this.getPublicSettings();
  },

  async verifyAdminPin(pin) {
    await ensureReady();
    const { rows } = await getPool().query("SELECT value FROM settings WHERE key = 'adminPinHash'");
    return verifyPin(pin, rows[0]?.value);
  },

  async createAdminSession() {
    await ensureReady();
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + 7 * 24 * 3600_000;
    const pool = getPool();
    await pool.query('DELETE FROM admin_sessions WHERE expires_at < $1', [now]);
    await pool.query('INSERT INTO admin_sessions (token, created_at, expires_at) VALUES ($1, $2, $3)', [
      token, now, expiresAt,
    ]);
    return { token, expiresAt };
  },

  async isValidAdminSession(token) {
    if (!token) return false;
    await ensureReady();
    const { rows } = await getPool().query('SELECT expires_at FROM admin_sessions WHERE token = $1', [token]);
    if (!rows[0] || Number(rows[0].expires_at) < Date.now()) {
      await getPool().query('DELETE FROM admin_sessions WHERE token = $1', [token]);
      return false;
    }
    return true;
  },

  async deleteAdminSession(token) {
    if (!token) return;
    await ensureReady();
    await getPool().query('DELETE FROM admin_sessions WHERE token = $1', [token]);
  },

  async getPublicState() {
    await ensureReady();
    const pool = getPool();
    const now = Date.now();
    const [settings, unitsRes, gamesRes, slotsRes, countRes] = await Promise.all([
      this.getPublicSettings(),
      pool.query('SELECT * FROM units ORDER BY sort_order ASC, created_at ASC'),
      pool.query('SELECT * FROM games ORDER BY sort_order ASC, title ASC'),
      pool.query(
        `SELECT id, unit_id, start_ms, end_ms, status FROM bookings
         WHERE status IN ('confirmed', 'active', 'blocked')
           AND end_ms > $1 AND start_ms < $2
         ORDER BY start_ms ASC`,
        [now - 2 * 3600_000, now + 45 * 24 * 3600_000]
      ),
      pool.query("SELECT COUNT(*)::int AS c FROM bookings WHERE status IN ('confirmed', 'active', 'completed')"),
    ]);

    const units = unitsRes.rows.map(mapUnit);
    const games = gamesRes.rows.map(mapGame);
    const slots = slotsRes.rows.map((r) => ({
      id: Number(r.id),
      unitId: r.unit_id,
      startMs: Number(r.start_ms),
      endMs: Number(r.end_ms),
      status: r.status === 'blocked' ? 'blocked' : 'booked',
      bookedBy: r.status === 'blocked' ? 'Shop Hold' : 'Someone',
    }));

    const activeUnits = units.filter((u) => u.status === 'active');
    const availableNowCount = activeUnits.filter(
      (u) => !slots.some((s) => s.unitId === u.id && s.startMs <= now && s.endMs > now)
    ).length;

    return {
      serverTimeMs: now,
      storageMode: 'neon-postgres',
      realtimeMode: 'poll',
      settings,
      units,
      games,
      slots,
      areas: TRICHY_AREAS,
      summary: {
        totalUnits: units.length,
        activeUnits: activeUnits.length,
        availableNowCount,
        bookedNowCount: activeUnits.length - availableNowCount,
        totalBookings: countRes.rows[0].c,
      },
    };
  },

  async createBooking(payload, options = { isAdminBlock: false }) {
    await ensureReady();
    const settings = await this.getPublicSettings();
    const bufferMs = Math.max(0, Number(settings.turnaroundMinutes || 0)) * 60_000;
    const startMs = Number(payload.startMs);
    const endMs = Number(payload.endMs);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      const err = new Error('Please choose a valid start and return date/time.');
      err.status = 400;
      throw err;
    }
    const isAdminBlock = Boolean(options.isAdminBlock);
    const customerName = isAdminBlock
      ? String(payload.customerName || 'Shop Walk-in / Phone Booking').trim()
      : String(payload.customerName || '').trim();
    const rawPhone = String(payload.phone || '').replace(/\D/g, '');
    const phone = isAdminBlock ? rawPhone || '0000000000' : rawPhone.slice(-10);

    if (!isAdminBlock) {
      if (customerName.length < 2) {
        const err = new Error('Please enter your full name.');
        err.status = 400;
        throw err;
      }
      if (phone.length !== 10) {
        const err = new Error('Please enter a valid 10-digit mobile / WhatsApp number.');
        err.status = 400;
        throw err;
      }
      if (startMs < Date.now() - 10 * 60_000) {
        const err = new Error('Start time cannot be in the past.');
        err.status = 400;
        throw err;
      }
    }

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      // Global advisory lock guarantees zero double-booking races across all serverless instances
      await client.query('SELECT pg_advisory_xact_lock(995501)');

      const { rows: unitRows } = await client.query('SELECT * FROM units ORDER BY sort_order ASC, created_at ASC');
      const allUnits = unitRows.map(mapUnit);
      let targetUnit = null;

      if (!payload.unitId || payload.unitId === 'AUTO') {
        for (const u of allUnits.filter((x) => x.status === 'active')) {
          const { rows: c } = await client.query(
            `SELECT id FROM bookings WHERE unit_id = $1 AND status IN ('confirmed', 'active', 'blocked')
             AND start_ms < $2 AND (end_ms + $3) > $4 LIMIT 1`,
            [u.id, endMs + bufferMs, bufferMs, startMs]
          );
          if (c.length === 0) {
            targetUnit = u;
            break;
          }
        }
        if (!targetUnit) {
          const err = new Error('All PS5 consoles are already booked by someone for that time.');
          err.status = 409;
          err.code = 'ALL_UNITS_BOOKED';
          throw err;
        }
      } else {
        targetUnit = allUnits.find((x) => x.id === payload.unitId);
        if (!targetUnit) {
          const err = new Error('Selected PS5 console does not exist.');
          err.status = 404;
          throw err;
        }
        const { rows: c } = await client.query(
          `SELECT id, start_ms, end_ms, status FROM bookings
           WHERE unit_id = $1 AND status IN ('confirmed', 'active', 'blocked')
             AND start_ms < $2 AND (end_ms + $3) > $4
           ORDER BY end_ms DESC LIMIT 1`,
          [targetUnit.id, endMs + bufferMs, bufferMs, startMs]
        );
        if (c.length > 0) {
          const freeAt = Number(c[0].end_ms) + bufferMs;
          const err = new Error(
            `${targetUnit.name} is already booked by ${c[0].status === 'blocked' ? 'the shop' : 'someone'} until ${formatReadableTime(freeAt)}.`
          );
          err.status = 409;
          err.code = 'SLOT_ALREADY_BOOKED';
          err.unitId = targetUnit.id;
          err.conflictingStartMs = Number(c[0].start_ms);
          err.conflictingUntil = freeAt;
          throw err;
        }
      }

      const days = Math.max(1, Math.ceil((endMs - startMs) / (24 * 3600_000)));
      const pricePerDay = targetUnit.dailyRateOverride ?? settings.pricePerDay;
      const extraControllers = Math.max(0, Math.min(2, Number(payload.extraControllers || 0)));
      const includeMonitor = Boolean(payload.includeMonitor);
      const addOnTotal =
        isAdminBlock && payload.status === 'blocked'
          ? 0
          : (extraControllers * settings.extraControllerFee + (includeMonitor ? settings.monitorFee : 0)) * days;
      const deliveryFee = isAdminBlock ? 0 : settings.deliveryFee;
      const totalAmount =
        isAdminBlock && payload.status === 'blocked' ? 0 : days * pricePerDay + addOnTotal + deliveryFee;

      let bookingCode = generateBookingCode();
      for (let i = 0; i < 6; i++) {
        const { rows } = await client.query('SELECT 1 FROM bookings WHERE booking_code = $1', [bookingCode]);
        if (!rows.length) break;
        bookingCode = generateBookingCode();
      }

      const now = Date.now();
      const status =
        isAdminBlock && ['active', 'confirmed', 'blocked'].includes(payload.status) ? payload.status : 'confirmed';
      const games = Array.isArray(payload.games) ? payload.games.map(String).slice(0, 6) : [];

      const { rows: inserted } = await client.query(
        `INSERT INTO bookings (
          booking_code, unit_id, customer_name, phone, area, address, id_proof_type,
          games_json, extra_controllers, include_monitor, start_ms, end_ms, days,
          price_per_day, add_on_total, delivery_fee, total_amount,
          payment_mode, payment_status, status, notes, is_demo, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,FALSE,$22,$22)
        RETURNING *`,
        [
          bookingCode, targetUnit.id, customerName, phone,
          String(payload.area || 'Thillai Nagar').trim(), String(payload.address || '').trim(),
          String(payload.idProofType || 'Aadhaar Card').trim(), JSON.stringify(games),
          extraControllers, includeMonitor, startMs, endMs, days,
          pricePerDay, addOnTotal, deliveryFee, totalAmount,
          payload.paymentMode === 'upi_advance' ? 'upi_advance' : 'cod',
          isAdminBlock ? payload.paymentStatus || 'pending' : 'pending',
          status, String(payload.notes || '').trim(), now,
        ]
      );
      await client.query('COMMIT');
      return { booking: mapBooking(inserted[0]), unit: targetUnit };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },

  async lookupBooking(code, phoneLast4) {
    await ensureReady();
    const c = String(code || '').trim().toUpperCase();
    const l4 = String(phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (!c || l4.length !== 4) {
      const err = new Error('Enter your booking code and the last 4 digits of your phone number.');
      err.status = 400;
      throw err;
    }
    const pool = getPool();
    const { rows } = await pool.query('SELECT * FROM bookings WHERE UPPER(booking_code) = $1', [c]);
    if (!rows[0] || !String(rows[0].phone).endsWith(l4)) {
      const err = new Error('No booking found matching that booking code and phone digits.');
      err.status = 404;
      throw err;
    }
    const { rows: unitRows } = await pool.query('SELECT id, name, short_code, edition FROM units WHERE id = $1', [rows[0].unit_id]);
    const u = unitRows[0] ? { id: unitRows[0].id, name: unitRows[0].name, shortCode: unitRows[0].short_code, edition: unitRows[0].edition } : null;
    return { ...mapBooking(rows[0]), unit: u };
  },

  async cancelBookingByCustomer(code, phoneLast4) {
    const found = await this.lookupBooking(code, phoneLast4);
    if (found.status === 'cancelled' || found.status === 'completed') {
      const err = new Error(`This booking is already ${found.status}.`);
      err.status = 400;
      throw err;
    }
    if (found.status === 'active') {
      const err = new Error('Active rentals cannot be cancelled online — please call/WhatsApp us.');
      err.status = 400;
      throw err;
    }
    const { rows } = await getPool().query(
      "UPDATE bookings SET status = 'cancelled', updated_at = $1 WHERE id = $2 RETURNING *",
      [Date.now(), found.id]
    );
    return mapBooking(rows[0]);
  },

  async listAllBookingsAdmin() {
    await ensureReady();
    const { rows } = await getPool().query('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 200');
    return rows.map(mapBooking);
  },

  async updateBookingAdmin(id, patch) {
    await ensureReady();
    const pool = getPool();
    const { rows: existingRows } = await pool.query('SELECT * FROM bookings WHERE id = $1', [Number(id)]);
    if (!existingRows[0]) {
      const err = new Error('Booking not found.');
      err.status = 404;
      throw err;
    }
    const existing = existingRows[0];
    const nextStatus = ['confirmed', 'active', 'completed', 'cancelled', 'blocked'].includes(patch.status)
      ? patch.status
      : existing.status;
    const nextPay = ['pending', 'advance_paid', 'paid'].includes(patch.paymentStatus)
      ? patch.paymentStatus
      : existing.payment_status;
    const nextNotes = patch.notes !== undefined ? String(patch.notes) : existing.notes;
    const nextEndMs = patch.endMs !== undefined && Number.isFinite(Number(patch.endMs)) ? Number(patch.endMs) : Number(existing.end_ms);
    const { rows } = await pool.query(
      'UPDATE bookings SET status = $1, payment_status = $2, notes = $3, end_ms = $4, updated_at = $5 WHERE id = $6 RETURNING *',
      [nextStatus, nextPay, nextNotes, nextEndMs, Date.now(), Number(id)]
    );
    return mapBooking(rows[0]);
  },

  async deleteBookingAdmin(id) {
    await ensureReady();
    const res = await getPool().query('DELETE FROM bookings WHERE id = $1', [Number(id)]);
    return res.rowCount > 0;
  },

  async clearDemoBookings() {
    await ensureReady();
    const res = await getPool().query('DELETE FROM bookings WHERE is_demo = TRUE');
    return res.rowCount || 0;
  },

  async addUnitAdmin(payload) {
    await ensureReady();
    const pool = getPool();
    const { rows: existing } = await pool.query('SELECT id FROM units');
    let idx = existing.length + 1;
    let id = `PS5-${String(idx).padStart(2, '0')}`;
    const ids = new Set(existing.map((r) => r.id));
    while (ids.has(id)) {
      idx += 1;
      id = `PS5-${String(idx).padStart(2, '0')}`;
    }
    const { rows } = await pool.query(
      `INSERT INTO units (id, name, short_code, edition, storage, included_controllers, extra_controllers_max, daily_rate_override, description, status, sort_order, created_at)
       VALUES ($1,$2,$3,$4,$5,2,2,$6,$7,'active',$8,$9) RETURNING *`,
      [
        id,
        String(payload.name || `PS5 Console #${idx}`).trim(),
        `UNIT ${String(idx).padStart(2, '0')}`,
        String(payload.edition || 'Disc Edition · 4K 120Hz').trim(),
        String(payload.storage || '1 TB NVMe SSD').trim(),
        payload.dailyRateOverride ? Number(payload.dailyRateOverride) : null,
        'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, and pre-installed game library.',
        idx,
        Date.now(),
      ]
    );
    return mapUnit(rows[0]);
  },

  async updateUnitAdmin(id, patch) {
    await ensureReady();
    const status = patch.status === 'maintenance' ? 'maintenance' : 'active';
    const { rows } = await getPool().query('UPDATE units SET status = $1 WHERE id = $2 RETURNING *', [status, id]);
    if (!rows[0]) {
      const err = new Error('Console not found.');
      err.status = 404;
      throw err;
    }
    return mapUnit(rows[0]);
  },

  async addGameAdmin(payload) {
    await ensureReady();
    const title = String(payload.title || '').trim();
    if (!title) {
      const err = new Error('Game title is required.');
      err.status = 400;
      throw err;
    }
    const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || `game-${Date.now()}`;
    const pool = getPool();
    const { rows: maxRows } = await pool.query('SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS n FROM games');
    const { rows } = await pool.query(
      `INSERT INTO games (id, title, subtitle, genre, players, badge, artwork_key, featured, available, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,TRUE,$8) RETURNING *`,
      [
        id, title, String(payload.subtitle || 'Pre-installed on PS5').trim(),
        String(payload.genre || 'Action').trim(), String(payload.players || '1–2 Players').trim(),
        String(payload.badge || '').trim(), String(payload.artworkKey || 'default').trim(), maxRows[0].n,
      ]
    );
    return mapGame(rows[0]);
  },

  async toggleGameAdmin(id, available) {
    await ensureReady();
    const { rows } = await getPool().query('UPDATE games SET available = $1 WHERE id = $2 RETURNING *', [Boolean(available), id]);
    return rows[0] ? mapGame(rows[0]) : null;
  },

  async deleteGameAdmin(id) {
    await ensureReady();
    const res = await getPool().query('DELETE FROM games WHERE id = $1', [id]);
    return res.rowCount > 0;
  },
};
