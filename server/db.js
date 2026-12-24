import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_DB_PATH = path.join(ROOT, 'data', 'ps5rental.db');
const DB_PATH = process.env.DB_PATH || DEFAULT_DB_PATH;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

export const TRICHY_AREAS = [
  'Thillai Nagar',
  'Srirangam',
  'KK Nagar',
  'Cantonment',
  'Anna Nagar',
  'Woraiyur',
  'Tennur',
  'Golden Rock (Ponmalai)',
  'Trichy Airport',
  'Panjappur',
  'Thuvakudi / NIT Trichy',
  'Kattur',
  'BHEL Township',
  'Karumandapam',
  'Uraiyur',
  'Palakkarai',
  'Crawford',
  'Tiruverumbur',
  'Samayapuram',
  'Other Area in Trichy',
];

function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(pin), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(pin), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      shortCode TEXT NOT NULL,
      edition TEXT NOT NULL,
      storage TEXT NOT NULL,
      includedControllers INTEGER NOT NULL DEFAULT 2,
      extraControllersMax INTEGER NOT NULL DEFAULT 2,
      dailyRateOverride INTEGER,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      sortOrder INTEGER NOT NULL DEFAULT 0,
      createdAt INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL,
      players TEXT NOT NULL DEFAULT '1–2 Players',
      badge TEXT NOT NULL DEFAULT '',
      artworkKey TEXT NOT NULL DEFAULT 'default',
      featured INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 1,
      sortOrder INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bookingCode TEXT NOT NULL UNIQUE,
      unitId TEXT NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
      customerName TEXT NOT NULL,
      phone TEXT NOT NULL,
      area TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      idProofType TEXT NOT NULL DEFAULT 'Aadhaar Card',
      gamesJson TEXT NOT NULL DEFAULT '[]',
      extraControllers INTEGER NOT NULL DEFAULT 0,
      includeMonitor INTEGER NOT NULL DEFAULT 0,
      startMs INTEGER NOT NULL,
      endMs INTEGER NOT NULL,
      days INTEGER NOT NULL DEFAULT 1,
      pricePerDay INTEGER NOT NULL,
      addOnTotal INTEGER NOT NULL DEFAULT 0,
      deliveryFee INTEGER NOT NULL DEFAULT 0,
      totalAmount INTEGER NOT NULL,
      paymentMode TEXT NOT NULL DEFAULT 'cod',
      paymentStatus TEXT NOT NULL DEFAULT 'pending',
      status TEXT NOT NULL DEFAULT 'confirmed',
      notes TEXT NOT NULL DEFAULT '',
      isDemo INTEGER NOT NULL DEFAULT 0,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_unit_time
      ON bookings (unitId, status, startMs, endMs);

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      createdAt INTEGER NOT NULL,
      expiresAt INTEGER NOT NULL
    );
  `);
}

function getSettingRaw(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : undefined;
}

function setSettingRaw(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

const IST_OFFSET_MS = 330 * 60_000;

function roundToHour(ms) {
  const hour = 3600_000;
  // Align to whole IST (UTC+5:30) hour rather than UTC hour (:30 in India)
  return Math.ceil((ms + IST_OFFSET_MS) / hour) * hour - IST_OFFSET_MS;
}

function seedIfNeeded() {
  const defaultPin = process.env.ADMIN_PIN || '2026';
  const defaultSettings = {
    businessName: 'PS5RENTAL.EXPRESS',
    tagline: 'Next Gen Gaming. Premium Experience.',
    city: 'Trichy & Across Tamil Nadu',
    pricePerDay: '600',
    extraControllerFee: '150',
    monitorFee: '250',
    deliveryFee: '0',
    freeDeliveryNote: 'Free delivery in Trichy · Doorstep across Tamil Nadu',
    securityDepositNote: 'Valid Govt ID (Aadhaar / DL) verified at doorstep — ₹0 hidden fee',
    turnaroundMinutes: '0',
    whatsappNumber: '919486452727',
    supportPhone: '+91 94864 52727',
    operatingHours: '8:00 AM – 11:00 PM · All 7 Days',
    upiId: 'ps5rental@upi',
    upiName: 'PS5RENTAL.EXPRESS',
    adminPinHash: hashPin(defaultPin),
  };

  for (const [k, v] of Object.entries(defaultSettings)) {
    if (getSettingRaw(k) === undefined) {
      setSettingRaw(k, v);
    }
  }

  const unitCount = db.prepare('SELECT COUNT(*) AS c FROM units').get().c;
  if (unitCount === 0) {
    const now = Date.now();
    const insertUnit = db.prepare(`
      INSERT INTO units (
        id, name, shortCode, edition, storage, includedControllers,
        extraControllersMax, dailyRateOverride, description, status, sortOrder, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUnit.run(
      'PS5-01',
      'PS5 Console #1',
      'UNIT 01',
      'Disc Edition · 4K 120Hz',
      '1 TB NVMe SSD',
      2,
      2,
      null,
      'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, power cable, and pre-installed game library.',
      'active',
      1,
      now
    );
    insertUnit.run(
      'PS5-02',
      'PS5 Console #2',
      'UNIT 02',
      'Disc Edition · 4K 120Hz',
      '1 TB NVMe SSD',
      2,
      2,
      null,
      'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, power cable, and pre-installed game library.',
      'active',
      2,
      now
    );
  }

  const gameCount = db.prepare('SELECT COUNT(*) AS c FROM games').get().c;
  if (gameCount === 0) {
    const insertGame = db.prepare(`
      INSERT INTO games (
        id, title, subtitle, genre, players, badge, artworkKey, featured, available, sortOrder
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const games = [
      ['gta-6', 'GTA 6', 'Grand Theft Auto VI · Open-world action', 'Action / Open World', '1 Player', 'Most Requested', 'gta', 1, 1, 1],
      ['mk-1', 'Mortal Kombat 1', 'Brutal next-gen 1v1 fighting arena', 'Fighting', '1–2 Players', 'Party Hit', 'combat', 1, 1, 2],
      ['ea-fc-25', 'FIFA / EA FC 25', 'Local kickoff & tournament night', 'Sports', '1–4 Players', 'Couch Co-op', 'fifa', 1, 1, 3],
      ['spider-man-2', 'Marvel’s Spider-Man 2', '60fps ray-traced superhero action', 'Action', '1 Player', 'PS5 Exclusive', 'spiderman', 0, 1, 4],
      ['god-of-war', 'God of War Ragnarök', 'Epic Norse combat & story campaign', 'Action RPG', '1 Player', 'Masterpiece', 'godofwar', 0, 1, 5],
      ['tekken-8', 'Tekken 8', 'High-speed 60fps arcade versus', 'Fighting', '1–2 Players', 'Versus', 'tekken', 0, 1, 6],
      ['rdr-2', 'Red Dead Redemption 2', 'Cinematic outlaw story experience', 'Open World', '1 Player', 'Classic', 'rdr2', 0, 1, 7],
      ['gt-7', 'Gran Turismo 7', 'DualSense haptics sim racing', 'Racing', '1–2 Players', '4K 60fps', 'gt7', 0, 1, 8],
      ['cod-bo6', 'Call of Duty', 'Split-screen zombies & campaign', 'Shooter', '1–2 Players', 'Multiplayer', 'cod', 0, 1, 9],
      ['it-takes-two', 'It Takes Two', 'Hilarious 2-player co-op adventure', 'Co-op', '2 Players', 'Best Co-op', 'ittakestwo', 0, 1, 10],
      ['hogwarts', 'Hogwarts Legacy', 'Magical open-world RPG', 'RPG', '1 Player', 'Story', 'hogwarts', 0, 1, 11],
      ['ghost-tsushima', 'Ghost of Tsushima', 'Director’s Cut samurai action', 'Action', '1 Player', '60fps HDR', 'ghost', 0, 1, 12],
    ];
    for (const g of games) {
      insertGame.run(...g);
    }
  }

  const bookingCount = db.prepare('SELECT COUNT(*) AS c FROM bookings').get().c;
  if (bookingCount === 0) {
    const now = Date.now();
    const hour = 3600_000;
    const baseHour = roundToHour(now);
    const insertBooking = db.prepare(`
      INSERT INTO bookings (
        bookingCode, unitId, customerName, phone, area, address, idProofType,
        gamesJson, extraControllers, includeMonitor, startMs, endMs, days,
        pricePerDay, addOnTotal, deliveryFee, totalAmount,
        paymentMode, paymentStatus, status, notes, isDemo, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Demo booking 1: PS5-01 is currently active right now so customers immediately see live "Already booked by someone until ..."
    insertBooking.run(
      'PS5X-1001',
      'PS5-01',
      'Karthik R. (Demo)',
      '9842100001',
      'Thillai Nagar',
      '7th Cross, Thillai Nagar, Trichy',
      'Aadhaar Card',
      JSON.stringify(['GTA 6', 'FIFA / EA FC 25', 'Mortal Kombat 1']),
      0,
      0,
      baseHour - 2 * hour,
      baseHour + 6 * hour,
      1,
      600,
      0,
      0,
      600,
      'cod',
      'paid',
      'active',
      'Sample active booking — cancel or clear from Admin anytime.',
      1,
      now - 3 * hour,
      now - 2 * hour
    );

    // Demo booking 2: PS5-02 is FREE right now, with an upcoming reservation tomorrow evening
    insertBooking.run(
      'PS5X-1002',
      'PS5-02',
      'Vignesh S. (Demo)',
      '9842100002',
      'Srirangam',
      'North Chitra St, Srirangam, Trichy',
      'Driving License',
      JSON.stringify(['Mortal Kombat 1', 'FIFA / EA FC 25']),
      1,
      0,
      baseHour + 28 * hour,
      baseHour + 52 * hour,
      1,
      600,
      150,
      0,
      750,
      'upi_advance',
      'advance_paid',
      'confirmed',
      'Sample upcoming booking — cancel or clear from Admin anytime.',
      1,
      now - 1 * hour,
      now - 1 * hour
    );
  }
}

initSchema();
seedIfNeeded();

export function getPublicSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) {
    if (r.key === 'adminPinHash') continue;
    map[r.key] = r.value;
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
}

export function updateSettings(patch) {
  const allowed = [
    'businessName',
    'tagline',
    'city',
    'pricePerDay',
    'extraControllerFee',
    'monitorFee',
    'deliveryFee',
    'freeDeliveryNote',
    'securityDepositNote',
    'turnaroundMinutes',
    'whatsappNumber',
    'supportPhone',
    'operatingHours',
    'upiId',
    'upiName',
  ];
  for (const key of allowed) {
    if (patch[key] !== undefined && patch[key] !== null) {
      setSettingRaw(key, String(patch[key]).trim());
    }
  }
  if (patch.newAdminPin && String(patch.newAdminPin).trim().length >= 4) {
    setSettingRaw('adminPinHash', hashPin(String(patch.newAdminPin).trim()));
  }
  return getPublicSettings();
}

export function verifyAdminPin(pin) {
  const stored = getSettingRaw('adminPinHash');
  return verifyPin(pin, stored);
}

export function createAdminSession() {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + 7 * 24 * 3600_000;
  db.prepare('DELETE FROM admin_sessions WHERE expiresAt < ?').run(now);
  db.prepare('INSERT INTO admin_sessions (token, createdAt, expiresAt) VALUES (?, ?, ?)').run(
    token,
    now,
    expiresAt
  );
  return { token, expiresAt };
}

export function isValidAdminSession(token) {
  if (!token) return false;
  const row = db
    .prepare('SELECT token, expiresAt FROM admin_sessions WHERE token = ?')
    .get(token);
  if (!row) return false;
  if (row.expiresAt < Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
    return false;
  }
  return true;
}

export function deleteAdminSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
}

export function listUnits() {
  return db
    .prepare('SELECT * FROM units ORDER BY sortOrder ASC, createdAt ASC')
    .all()
    .map((u) => ({
      ...u,
      includedControllers: Number(u.includedControllers),
      extraControllersMax: Number(u.extraControllersMax),
      dailyRateOverride: u.dailyRateOverride !== null ? Number(u.dailyRateOverride) : null,
      sortOrder: Number(u.sortOrder),
    }));
}

export function listGames() {
  return db
    .prepare('SELECT * FROM games ORDER BY sortOrder ASC, title ASC')
    .all()
    .map((g) => ({
      ...g,
      featured: Boolean(g.featured),
      available: Boolean(g.available),
      sortOrder: Number(g.sortOrder),
    }));
}

export function getPublicSlots() {
  const now = Date.now();
  const windowStart = now - 2 * 3600_000;
  const windowEnd = now + 45 * 24 * 3600_000;
  const rows = db
    .prepare(
      `SELECT id, unitId, startMs, endMs, status
       FROM bookings
       WHERE status IN ('confirmed', 'active', 'blocked')
         AND endMs > ?
         AND startMs < ?
       ORDER BY startMs ASC`
    )
    .all(windowStart, windowEnd);

  return rows.map((r) => ({
    id: r.id,
    unitId: r.unitId,
    startMs: Number(r.startMs),
    endMs: Number(r.endMs),
    status: r.status === 'blocked' ? 'blocked' : 'booked',
    bookedBy: r.status === 'blocked' ? 'Shop Hold' : 'Someone',
  }));
}

export function getPublicState() {
  const settings = getPublicSettings();
  const units = listUnits();
  const games = listGames();
  const slots = getPublicSlots();
  const now = Date.now();

  const availableNowCount = units.filter((u) => {
    if (u.status !== 'active') return false;
    return !slots.some((s) => s.unitId === u.id && s.startMs <= now && s.endMs > now);
  }).length;

  const totalCompletedOrActive = db
    .prepare("SELECT COUNT(*) AS c FROM bookings WHERE status IN ('confirmed', 'active', 'completed')")
    .get().c;

  return {
    serverTimeMs: now,
    settings,
    units,
    games,
    slots,
    areas: TRICHY_AREAS,
    summary: {
      totalUnits: units.length,
      activeUnits: units.filter((u) => u.status === 'active').length,
      availableNowCount,
      bookedNowCount: units.filter((u) => u.status === 'active').length - availableNowCount,
      totalBookings: Number(totalCompletedOrActive),
    },
  };
}

function generateBookingCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `PS5X-${suffix}`;
}

export function formatReadableTime(ms) {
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

function mapBookingRow(r) {
  let games = [];
  try {
    games = JSON.parse(r.gamesJson || '[]');
  } catch {
    games = [];
  }
  return {
    id: r.id,
    bookingCode: r.bookingCode,
    unitId: r.unitId,
    customerName: r.customerName,
    phone: r.phone,
    area: r.area,
    address: r.address,
    idProofType: r.idProofType,
    games,
    extraControllers: Number(r.extraControllers),
    includeMonitor: Boolean(r.includeMonitor),
    startMs: Number(r.startMs),
    endMs: Number(r.endMs),
    days: Number(r.days),
    pricePerDay: Number(r.pricePerDay),
    addOnTotal: Number(r.addOnTotal),
    deliveryFee: Number(r.deliveryFee),
    totalAmount: Number(r.totalAmount),
    paymentMode: r.paymentMode,
    paymentStatus: r.paymentStatus,
    status: r.status,
    notes: r.notes,
    isDemo: Boolean(r.isDemo),
    createdAt: Number(r.createdAt),
    updatedAt: Number(r.updatedAt),
  };
}

export function createBooking(payload, options = { isAdminBlock: false }) {
  const settings = getPublicSettings();
  const bufferMs = Math.max(0, Number(settings.turnaroundMinutes || 0)) * 60_000;
  const startMs = Number(payload.startMs);
  const endMs = Number(payload.endMs);

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    const err = new Error('Please choose a valid start and return date/time.');
    err.status = 400;
    throw err;
  }

  const durationHours = (endMs - startMs) / 3600_000;
  if (durationHours < 1) {
    const err = new Error('Minimum booking duration is 1 hour.');
    err.status = 400;
    throw err;
  }
  if (durationHours > 24 * 30) {
    const err = new Error('Maximum online booking duration is 30 days.');
    err.status = 400;
    throw err;
  }

  const unitId = String(payload.unitId || '').trim();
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

  const area = String(payload.area || (isAdminBlock ? 'In-Shop / Manual' : 'Thillai Nagar')).trim();
  const address = String(payload.address || '').trim();
  const idProofType = String(payload.idProofType || 'Aadhaar Card').trim();
  const extraControllers = Math.max(0, Math.min(2, Number(payload.extraControllers || 0)));
  const includeMonitor = Boolean(payload.includeMonitor);
  const paymentMode = payload.paymentMode === 'upi_advance' ? 'upi_advance' : 'cod';
  const notes = String(payload.notes || '').trim();
  const games = Array.isArray(payload.games)
    ? payload.games.map((g) => String(g).trim()).filter(Boolean).slice(0, 6)
    : [];

  db.exec('BEGIN IMMEDIATE;');
  try {
    let targetUnit = null;
    const allUnits = listUnits();

    if (unitId === 'AUTO' || !unitId) {
      const activeUnits = allUnits.filter((u) => u.status === 'active');
      for (const candidate of activeUnits) {
        const conflict = db
          .prepare(
            `SELECT startMs, endMs FROM bookings
             WHERE unitId = ?
               AND status IN ('confirmed', 'active', 'blocked')
               AND startMs < ?
               AND (endMs + ?) > ?
             ORDER BY endMs DESC
             LIMIT 1`
          )
          .get(candidate.id, endMs + bufferMs, bufferMs, startMs);
        if (!conflict) {
          targetUnit = candidate;
          break;
        }
      }
      if (!targetUnit) {
        const nextFreeRows = db
          .prepare(
            `SELECT unitId, MAX(endMs) AS freeAt
             FROM bookings
             WHERE status IN ('confirmed', 'active', 'blocked')
               AND startMs < ?
               AND endMs > ?
             GROUP BY unitId
             ORDER BY freeAt ASC`
          )
          .all(endMs + bufferMs, startMs);
        const earliest = nextFreeRows.length ? Number(nextFreeRows[0].freeAt) + bufferMs : null;
        const err = new Error(
          earliest
            ? `All PS5 consoles are already booked by someone until ${formatReadableTime(earliest)}.`
            : 'All PS5 consoles are unavailable for that time.'
        );
        err.status = 409;
        err.code = 'ALL_UNITS_BOOKED';
        err.conflictingUntil = earliest;
        throw err;
      }
    } else {
      targetUnit = allUnits.find((u) => u.id === unitId);
      if (!targetUnit) {
        const err = new Error('Selected PS5 console does not exist.');
        err.status = 404;
        throw err;
      }
      if (targetUnit.status !== 'active' && !isAdminBlock) {
        const err = new Error(`${targetUnit.name} is currently under maintenance.`);
        err.status = 409;
        throw err;
      }
      const conflict = db
        .prepare(
          `SELECT id, startMs, endMs, status FROM bookings
           WHERE unitId = ?
             AND status IN ('confirmed', 'active', 'blocked')
             AND startMs < ?
             AND (endMs + ?) > ?
           ORDER BY endMs DESC
           LIMIT 1`
        )
        .get(targetUnit.id, endMs + bufferMs, bufferMs, startMs);

      if (conflict) {
        const freeAt = Number(conflict.endMs) + bufferMs;
        const who = conflict.status === 'blocked' ? 'the shop' : 'someone';
        const err = new Error(
          `${targetUnit.name} is already booked by ${who} until ${formatReadableTime(freeAt)}.`
        );
        err.status = 409;
        err.code = 'SLOT_ALREADY_BOOKED';
        err.unitId = targetUnit.id;
        err.conflictingStartMs = Number(conflict.startMs);
        err.conflictingUntil = freeAt;
        throw err;
      }
    }

    const days = Math.max(1, Math.ceil((endMs - startMs) / (24 * 3600_000)));
    const pricePerDay = targetUnit.dailyRateOverride ?? settings.pricePerDay;
    const addOnPerDay =
      extraControllers * settings.extraControllerFee +
      (includeMonitor ? settings.monitorFee : 0);
    const addOnTotal = isAdminBlock && payload.status === 'blocked' ? 0 : addOnPerDay * days;
    const deliveryFee = isAdminBlock ? 0 : settings.deliveryFee;
    const totalAmount =
      isAdminBlock && payload.status === 'blocked'
        ? 0
        : days * pricePerDay + addOnTotal + deliveryFee;

    let bookingCode = generateBookingCode();
    while (db.prepare('SELECT 1 FROM bookings WHERE bookingCode = ?').get(bookingCode)) {
      bookingCode = generateBookingCode();
    }

    const now = Date.now();
    const initialStatus = isAdminBlock
      ? payload.status === 'active' || payload.status === 'confirmed'
        ? payload.status
        : 'blocked'
      : startMs <= now + 5 * 60_000
      ? 'confirmed'
      : 'confirmed';

    const info = db
      .prepare(
        `INSERT INTO bookings (
          bookingCode, unitId, customerName, phone, area, address, idProofType,
          gamesJson, extraControllers, includeMonitor, startMs, endMs, days,
          pricePerDay, addOnTotal, deliveryFee, totalAmount,
          paymentMode, paymentStatus, status, notes, isDemo, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        bookingCode,
        targetUnit.id,
        customerName,
        phone,
        area,
        address,
        idProofType,
        JSON.stringify(games),
        extraControllers,
        includeMonitor ? 1 : 0,
        startMs,
        endMs,
        days,
        pricePerDay,
        addOnTotal,
        deliveryFee,
        totalAmount,
        paymentMode,
        isAdminBlock ? payload.paymentStatus || 'pending' : 'pending',
        initialStatus,
        notes,
        0,
        now,
        now
      );

    db.exec('COMMIT;');
    const created = db.prepare('SELECT * FROM bookings WHERE id = ?').get(info.lastInsertRowid);
    return {
      booking: mapBookingRow(created),
      unit: targetUnit,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  }
}

export function lookupBooking(bookingCode, phoneLast4) {
  const code = String(bookingCode || '').trim().toUpperCase();
  const last4 = String(phoneLast4 || '').replace(/\D/g, '').slice(-4);
  if (!code || last4.length !== 4) {
    const err = new Error('Enter your booking code and the last 4 digits of your phone number.');
    err.status = 400;
    throw err;
  }
  const row = db
    .prepare('SELECT * FROM bookings WHERE UPPER(bookingCode) = ?')
    .get(code);
  if (!row || !String(row.phone).endsWith(last4)) {
    const err = new Error('No booking found matching that booking code and phone digits.');
    err.status = 404;
    throw err;
  }
  const unit = db.prepare('SELECT id, name, shortCode, edition FROM units WHERE id = ?').get(row.unitId);
  return { ...mapBookingRow(row), unit };
}

export function cancelBookingByCustomer(bookingCode, phoneLast4) {
  const found = lookupBooking(bookingCode, phoneLast4);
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
  db.prepare("UPDATE bookings SET status = 'cancelled', updatedAt = ? WHERE id = ?").run(
    Date.now(),
    found.id
  );
  return mapBookingRow(db.prepare('SELECT * FROM bookings WHERE id = ?').get(found.id));
}

export function listAllBookingsAdmin() {
  const rows = db
    .prepare('SELECT * FROM bookings ORDER BY createdAt DESC LIMIT 200')
    .all();
  return rows.map(mapBookingRow);
}

export function updateBookingAdmin(id, patch) {
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(id));
  if (!existing) {
    const err = new Error('Booking not found.');
    err.status = 404;
    throw err;
  }
  const validStatuses = new Set(['confirmed', 'active', 'completed', 'cancelled', 'blocked']);
  const validPayments = new Set(['pending', 'advance_paid', 'paid']);
  const nextStatus = validStatuses.has(patch.status) ? patch.status : existing.status;
  const nextPaymentStatus = validPayments.has(patch.paymentStatus)
    ? patch.paymentStatus
    : existing.paymentStatus;
  const nextNotes = patch.notes !== undefined ? String(patch.notes) : existing.notes;
  const nextEndMs =
    patch.endMs !== undefined && Number.isFinite(Number(patch.endMs))
      ? Number(patch.endMs)
      : existing.endMs;

  if (nextEndMs <= existing.startMs) {
    const err = new Error('Return time must be after start time.');
    err.status = 400;
    throw err;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    // Re-check overlap when reactivating or extending a booking
    if (['confirmed', 'active', 'blocked'].includes(nextStatus)) {
      const settings = getPublicSettings();
      const bufferMs = Math.max(0, Number(settings.turnaroundMinutes || 0)) * 60_000;
      const conflict = db
        .prepare(
          `SELECT id, endMs FROM bookings
           WHERE id != ?
             AND unitId = ?
             AND status IN ('confirmed', 'active', 'blocked')
             AND startMs < ?
             AND (endMs + ?) > ?
           LIMIT 1`
        )
        .get(existing.id, existing.unitId, nextEndMs + bufferMs, bufferMs, existing.startMs);
      if (conflict) {
        const err = new Error(
          `Cannot update: overlaps with another booking until ${formatReadableTime(conflict.endMs)}.`
        );
        err.status = 409;
        throw err;
      }
    }

    db.prepare(
      'UPDATE bookings SET status = ?, paymentStatus = ?, notes = ?, endMs = ?, updatedAt = ? WHERE id = ?'
    ).run(nextStatus, nextPaymentStatus, nextNotes, nextEndMs, Date.now(), existing.id);
    db.exec('COMMIT;');
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore
    }
    throw err;
  }

  return mapBookingRow(db.prepare('SELECT * FROM bookings WHERE id = ?').get(existing.id));
}

export function deleteBookingAdmin(id) {
  const res = db.prepare('DELETE FROM bookings WHERE id = ?').run(Number(id));
  return res.changes > 0;
}

export function clearDemoBookings() {
  const res = db.prepare('DELETE FROM bookings WHERE isDemo = 1').run();
  return res.changes;
}

export function addUnitAdmin(payload) {
  const existing = listUnits();
  const nextNum = existing.length + 1;
  const padded = String(nextNum).padStart(2, '0');
  let id = `PS5-${padded}`;
  let idx = nextNum;
  while (db.prepare('SELECT 1 FROM units WHERE id = ?').get(id)) {
    idx += 1;
    id = `PS5-${String(idx).padStart(2, '0')}`;
  }
  const name = String(payload.name || `PS5 Console #${idx}`).trim();
  const shortCode = String(payload.shortCode || `UNIT ${String(idx).padStart(2, '0')}`).trim();
  const edition = String(payload.edition || 'Disc Edition · 4K 120Hz').trim();
  const storage = String(payload.storage || '1 TB NVMe SSD').trim();
  const includedControllers = Math.max(1, Math.min(4, Number(payload.includedControllers || 2)));
  const dailyRateOverride =
    payload.dailyRateOverride !== '' &&
    payload.dailyRateOverride !== null &&
    payload.dailyRateOverride !== undefined
      ? Number(payload.dailyRateOverride)
      : null;
  const description = String(
    payload.description ||
      'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, and pre-installed game library.'
  ).trim();

  db.prepare(
    `INSERT INTO units (
      id, name, shortCode, edition, storage, includedControllers,
      extraControllersMax, dailyRateOverride, description, status, sortOrder, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
  ).run(
    id,
    name,
    shortCode,
    edition,
    storage,
    includedControllers,
    2,
    dailyRateOverride,
    description,
    idx,
    Date.now()
  );

  return listUnits().find((u) => u.id === id);
}

export function updateUnitAdmin(id, patch) {
  const row = db.prepare('SELECT * FROM units WHERE id = ?').get(id);
  if (!row) {
    const err = new Error('Console not found.');
    err.status = 404;
    throw err;
  }
  const name = patch.name !== undefined ? String(patch.name).trim() : row.name;
  const edition = patch.edition !== undefined ? String(patch.edition).trim() : row.edition;
  const status = patch.status === 'maintenance' ? 'maintenance' : patch.status === 'active' ? 'active' : row.status;
  const dailyRateOverride =
    patch.dailyRateOverride === '' || patch.dailyRateOverride === null
      ? null
      : patch.dailyRateOverride !== undefined
      ? Number(patch.dailyRateOverride)
      : row.dailyRateOverride;

  db.prepare(
    'UPDATE units SET name = ?, edition = ?, status = ?, dailyRateOverride = ? WHERE id = ?'
  ).run(name, edition, status, dailyRateOverride, id);
  return listUnits().find((u) => u.id === id);
}

export function addGameAdmin(payload) {
  const title = String(payload.title || '').trim();
  if (!title) {
    const err = new Error('Game title is required.');
    err.status = 400;
    throw err;
  }
  const baseSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  let id = baseSlug || `game-${Date.now()}`;
  if (db.prepare('SELECT 1 FROM games WHERE id = ?').get(id)) {
    id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
  }
  const sortOrder = db.prepare('SELECT COALESCE(MAX(sortOrder), 0) + 1 AS n FROM games').get().n;
  db.prepare(
    `INSERT INTO games (
      id, title, subtitle, genre, players, badge, artworkKey, featured, available, sortOrder
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    title,
    String(payload.subtitle || 'Pre-installed on PS5').trim(),
    String(payload.genre || 'Action').trim(),
    String(payload.players || '1–2 Players').trim(),
    String(payload.badge || '').trim(),
    String(payload.artworkKey || 'default').trim(),
    payload.featured ? 1 : 0,
    sortOrder
  );
  return listGames().find((g) => g.id === id);
}

export function toggleGameAdmin(id, available) {
  db.prepare('UPDATE games SET available = ? WHERE id = ?').run(available ? 1 : 0, id);
  return listGames().find((g) => g.id === id);
}

export function deleteGameAdmin(id) {
  const res = db.prepare('DELETE FROM games WHERE id = ?').run(id);
  return res.changes > 0;
}
