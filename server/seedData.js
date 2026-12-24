import crypto from 'node:crypto';

export const IST_OFFSET_MS = 330 * 60_000;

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

export function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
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

export function roundToIstHour(ms) {
  const hour = 3600_000;
  return Math.ceil((ms + IST_OFFSET_MS) / hour) * hour - IST_OFFSET_MS;
}

export function generateBookingCode() {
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

export function getDefaultSettings() {
  const defaultPin = process.env.ADMIN_PIN || '2026';
  return {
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
}

export function getDefaultUnits(now = Date.now()) {
  return [
    {
      id: 'PS5-01',
      name: 'PS5 Console #1',
      shortCode: 'UNIT 01',
      edition: 'Disc Edition · 4K 120Hz',
      storage: '1 TB NVMe SSD',
      includedControllers: 2,
      extraControllersMax: 2,
      dailyRateOverride: null,
      description:
        'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, power cable, and pre-installed game library.',
      status: 'active',
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'PS5-02',
      name: 'PS5 Console #2',
      shortCode: 'UNIT 02',
      edition: 'Disc Edition · 4K 120Hz',
      storage: '1 TB NVMe SSD',
      includedControllers: 2,
      extraControllersMax: 2,
      dailyRateOverride: null,
      description:
        'Includes 2 DualSense controllers, ultra-high-speed HDMI 2.1 cable, power cable, and pre-installed game library.',
      status: 'active',
      sortOrder: 2,
      createdAt: now,
    },
  ];
}

export const DEFAULT_GAMES = [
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

export function makeDemoBookings(now = Date.now()) {
  const hour = 3600_000;
  const baseHour = roundToIstHour(now);
  return [
    {
      bookingCode: 'PS5X-1001',
      unitId: 'PS5-01',
      customerName: 'Karthik R. (Demo)',
      phone: '9842100001',
      area: 'Thillai Nagar',
      address: '7th Cross, Thillai Nagar, Trichy',
      idProofType: 'Aadhaar Card',
      games: ['GTA 6', 'FIFA / EA FC 25', 'Mortal Kombat 1'],
      extraControllers: 0,
      includeMonitor: false,
      startMs: baseHour - 2 * hour,
      endMs: baseHour + 6 * hour,
      days: 1,
      pricePerDay: 600,
      addOnTotal: 0,
      deliveryFee: 0,
      totalAmount: 600,
      paymentMode: 'cod',
      paymentStatus: 'paid',
      status: 'active',
      notes: 'Sample active booking — cancel or clear from Admin anytime.',
      isDemo: true,
      createdAt: now - 3 * hour,
      updatedAt: now - 2 * hour,
    },
    {
      bookingCode: 'PS5X-1002',
      unitId: 'PS5-02',
      customerName: 'Vignesh S. (Demo)',
      phone: '9842100002',
      area: 'Srirangam',
      address: 'North Chitra St, Srirangam, Trichy',
      idProofType: 'Driving License',
      games: ['Mortal Kombat 1', 'FIFA / EA FC 25'],
      extraControllers: 1,
      includeMonitor: false,
      startMs: baseHour + 28 * hour,
      endMs: baseHour + 52 * hour,
      days: 1,
      pricePerDay: 600,
      addOnTotal: 150,
      deliveryFee: 0,
      totalAmount: 750,
      paymentMode: 'upi_advance',
      paymentStatus: 'advance_paid',
      status: 'confirmed',
      notes: 'Sample upcoming booking — cancel or clear from Admin anytime.',
      isDemo: true,
      createdAt: now - hour,
      updatedAt: now - hour,
    },
  ];
}
