import express from 'express';
import { memStore } from './memStore.js';
import { pgStore } from './pgStore.js';

let cachedStore = null;

async function getStore() {
  if (cachedStore) return cachedStore;

  if (process.env.DATABASE_URL) {
    cachedStore = pgStore;
    return cachedStore;
  }

  // On Vercel without DATABASE_URL yet, use safe in-memory fallback so preview loads cleanly
  if (process.env.VERCEL) {
    console.warn('[PS5RENTAL.EXPRESS] DATABASE_URL not set — running temporary in-memory store. Attach Neon Postgres in Vercel Storage for persistent bookings.');
    cachedStore = memStore;
    return cachedStore;
  }

  // Local development: persistent node:sqlite
  const sqlite = await import('./db.js');
  cachedStore = {
    driver: 'sqlite',
    getPublicSettings: () => sqlite.getPublicSettings(),
    updateSettings: (p) => sqlite.updateSettings(p),
    verifyAdminPin: (pin) => sqlite.verifyAdminPin(pin),
    createAdminSession: () => sqlite.createAdminSession(),
    isValidAdminSession: (t) => sqlite.isValidAdminSession(t),
    deleteAdminSession: (t) => sqlite.deleteAdminSession(t),
    getPublicState: () => ({
      ...sqlite.getPublicState(),
      storageMode: 'sqlite',
      realtimeMode: 'sse',
    }),
    createBooking: (p, opts) => sqlite.createBooking(p, opts),
    lookupBooking: (c, l4) => sqlite.lookupBooking(c, l4),
    cancelBookingByCustomer: (c, l4) => sqlite.cancelBookingByCustomer(c, l4),
    listAllBookingsAdmin: () => sqlite.listAllBookingsAdmin(),
    updateBookingAdmin: (id, p) => sqlite.updateBookingAdmin(id, p),
    deleteBookingAdmin: (id) => sqlite.deleteBookingAdmin(id),
    clearDemoBookings: () => sqlite.clearDemoBookings(),
    addUnitAdmin: (p) => sqlite.addUnitAdmin(p),
    updateUnitAdmin: (id, p) => sqlite.updateUnitAdmin(id, p),
    addGameAdmin: (p) => sqlite.addGameAdmin(p),
    toggleGameAdmin: (id, avail) => sqlite.toggleGameAdmin(id, avail),
    deleteGameAdmin: (id) => sqlite.deleteGameAdmin(id),
  };
  return cachedStore;
}

export function createApp({ enableSse = true } = {}) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const sseClients = new Set();

  function sendSse(res, eventName, payload) {
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  async function broadcastState(eventMeta = null) {
    if (!enableSse || sseClients.size === 0) return;
    const store = await getStore();
    const state = {
      ...(await store.getPublicState()),
      liveViewers: sseClients.size,
      eventMeta,
    };
    for (const res of sseClients) {
      try {
        sendSse(res, 'state_updated', state);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function extractAdminToken(req) {
    const auth = req.headers.authorization || '';
    return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  }

  async function requireAdmin(req, res, next) {
    try {
      const store = await getStore();
      if (!(await store.isValidAdminSession(extractAdminToken(req)))) {
        return res.status(401).json({ error: 'Unauthorized. Please unlock Admin with your PIN.' });
      }
      next();
    } catch (err) {
      res.status(500).json({ error: err.message || 'Auth check failed.' });
    }
  }

  app.get('/api/health', async (_req, res) => {
    const store = await getStore();
    res.json({
      ok: true,
      storageMode: store.driver,
      realtimeMode: enableSse && store.driver === 'sqlite' ? 'sse' : 'poll',
      liveViewers: Math.max(1, sseClients.size),
      serverTimeMs: Date.now(),
    });
  });

  app.get('/api/events', async (req, res) => {
    const store = await getStore();
    if (!enableSse || store.driver !== 'sqlite') {
      // On Vercel serverless, send one clean JSON event telling client to switch to live polling
      res.status(200).json({
        ...(await store.getPublicState()),
        liveViewers: 1,
        realtimeMode: 'poll',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    sendSse(res, 'init', {
      ...(await store.getPublicState()),
      liveViewers: sseClients.size,
      eventMeta: null,
    });

    for (const client of sseClients) {
      if (client !== res) {
        try {
          sendSse(client, 'viewers', { liveViewers: sseClients.size });
        } catch {
          sseClients.delete(client);
        }
      }
    }

    const keepAlive = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
      for (const client of sseClients) {
        try {
          sendSse(client, 'viewers', { liveViewers: sseClients.size });
        } catch {
          sseClients.delete(client);
        }
      }
    });
  });

  app.get('/api/public/state', async (_req, res) => {
    try {
      const store = await getStore();
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ...(await store.getPublicState()),
        liveViewers: Math.max(1, sseClients.size),
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Could not load availability.' });
    }
  });

  app.post('/api/bookings', async (req, res) => {
    try {
      const store = await getStore();
      const { booking, unit } = await store.createBooking(req.body, { isAdminBlock: false });
      await broadcastState({
        type: 'booking_created',
        unitId: unit.id,
        unitName: unit.name,
        startMs: booking.startMs,
        endMs: booking.endMs,
        status: 'booked',
        ts: Date.now(),
      });
      res.status(201).json({
        booking: {
          bookingCode: booking.bookingCode,
          unitId: booking.unitId,
          unitName: unit.name,
          customerName: booking.customerName,
          area: booking.area,
          games: booking.games,
          extraControllers: booking.extraControllers,
          includeMonitor: booking.includeMonitor,
          startMs: booking.startMs,
          endMs: booking.endMs,
          days: booking.days,
          pricePerDay: booking.pricePerDay,
          addOnTotal: booking.addOnTotal,
          deliveryFee: booking.deliveryFee,
          totalAmount: booking.totalAmount,
          paymentMode: booking.paymentMode,
          status: booking.status,
        },
      });
    } catch (err) {
      res.status(err.status || 500).json({
        error: err.message || 'Could not create booking.',
        code: err.code || null,
        unitId: err.unitId || null,
        conflictingStartMs: err.conflictingStartMs || null,
        conflictingUntil: err.conflictingUntil || null,
      });
    }
  });

  app.get('/api/bookings/lookup', async (req, res) => {
    try {
      const store = await getStore();
      const result = await store.lookupBooking(req.query.code, req.query.phoneLast4);
      res.json({ booking: result });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.post('/api/bookings/cancel', async (req, res) => {
    try {
      const store = await getStore();
      const updated = await store.cancelBookingByCustomer(req.body.code, req.body.phoneLast4);
      await broadcastState({
        type: 'booking_released',
        unitId: updated.unitId,
        startMs: updated.startMs,
        endMs: updated.endMs,
        ts: Date.now(),
      });
      res.json({ booking: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  // Admin Routes
  app.post('/api/admin/login', async (req, res) => {
    try {
      const store = await getStore();
      const { pin } = req.body || {};
      if (!(await store.verifyAdminPin(pin))) {
        return res.status(401).json({ error: 'Incorrect access PIN. Please try again.' });
      }
      res.json(await store.createAdminSession());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/logout', async (req, res) => {
    try {
      const store = await getStore();
      await store.deleteAdminSession(extractAdminToken(req));
    } catch {}
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const store = await getStore();
      const [publicState, bookings] = await Promise.all([
        store.getPublicState(),
        store.listAllBookingsAdmin(),
      ]);
      res.json({
        ...publicState,
        liveViewers: Math.max(1, sseClients.size),
        bookings,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/admin/bookings', requireAdmin, async (req, res) => {
    try {
      const store = await getStore();
      const { booking, unit } = await store.createBooking(req.body, { isAdminBlock: true });
      await broadcastState({
        type: booking.status === 'blocked' ? 'slot_blocked' : 'booking_created',
        unitId: unit.id,
        unitName: unit.name,
        startMs: booking.startMs,
        endMs: booking.endMs,
        status: booking.status === 'blocked' ? 'blocked' : 'booked',
        ts: Date.now(),
      });
      res.status(201).json({ booking, unit });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  app.patch('/api/admin/bookings/:id', requireAdmin, async (req, res) => {
    try {
      const store = await getStore();
      const updated = await store.updateBookingAdmin(req.params.id, req.body || {});
      await broadcastState({
        type: updated.status === 'cancelled' || updated.status === 'completed' ? 'booking_released' : 'booking_updated',
        unitId: updated.unitId,
        startMs: updated.startMs,
        endMs: updated.endMs,
        ts: Date.now(),
      });
      res.json({ booking: updated });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.delete('/api/admin/bookings/:id', requireAdmin, async (req, res) => {
    const store = await getStore();
    const ok = await store.deleteBookingAdmin(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Booking not found.' });
    await broadcastState({ type: 'booking_released', ts: Date.now() });
    res.json({ ok: true });
  });

  app.post('/api/admin/clear-demo', requireAdmin, async (_req, res) => {
    const store = await getStore();
    const removed = await store.clearDemoBookings();
    await broadcastState({ type: 'booking_released', ts: Date.now() });
    res.json({ removed });
  });

  app.post('/api/admin/units', requireAdmin, async (req, res) => {
    try {
      const store = await getStore();
      const unit = await store.addUnitAdmin(req.body || {});
      await broadcastState({ type: 'units_updated', ts: Date.now() });
      res.status(201).json({ unit });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.patch('/api/admin/units/:id', requireAdmin, async (req, res) => {
    try {
      const store = await getStore();
      const unit = await store.updateUnitAdmin(req.params.id, req.body || {});
      await broadcastState({ type: 'units_updated', ts: Date.now() });
      res.json({ unit });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.post('/api/admin/games', requireAdmin, async (req, res) => {
    try {
      const store = await getStore();
      const game = await store.addGameAdmin(req.body || {});
      await broadcastState({ type: 'games_updated', ts: Date.now() });
      res.status(201).json({ game });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message });
    }
  });

  app.patch('/api/admin/games/:id', requireAdmin, async (req, res) => {
    const store = await getStore();
    const game = await store.toggleGameAdmin(req.params.id, req.body?.available);
    if (!game) return res.status(404).json({ error: 'Game not found.' });
    await broadcastState({ type: 'games_updated', ts: Date.now() });
    res.json({ game });
  });

  app.delete('/api/admin/games/:id', requireAdmin, async (req, res) => {
    const store = await getStore();
    const ok = await store.deleteGameAdmin(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Game not found.' });
    await broadcastState({ type: 'games_updated', ts: Date.now() });
    res.json({ ok: true });
  });

  app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
    const store = await getStore();
    const settings = await store.updateSettings(req.body || {});
    await broadcastState({ type: 'settings_updated', ts: Date.now() });
    res.json({ settings });
  });

  return app;
}
