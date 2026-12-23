async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

export const api = {
  getPublicState: () => request('/api/public/state'),
  createBooking: (payload) =>
    request('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  lookupBooking: (code, phoneLast4) =>
    request(
      `/api/bookings/lookup?code=${encodeURIComponent(code)}&phoneLast4=${encodeURIComponent(phoneLast4)}`
    ),
  cancelBooking: (code, phoneLast4) =>
    request('/api/bookings/cancel', {
      method: 'POST',
      body: JSON.stringify({ code, phoneLast4 }),
    }),

  // Admin
  adminLogin: (pin) =>
    request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  adminLogout: (token) =>
    request('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
  adminOverview: (token) =>
    request('/api/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    }),
  adminCreateBooking: (token, payload) =>
    request('/api/admin/bookings', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),
  adminUpdateBooking: (token, id, patch) =>
    request(`/api/admin/bookings/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    }),
  adminDeleteBooking: (token, id) =>
    request(`/api/admin/bookings/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),
  adminClearDemo: (token) =>
    request('/api/admin/clear-demo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
  adminAddUnit: (token, payload) =>
    request('/api/admin/units', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),
  adminUpdateUnit: (token, id, patch) =>
    request(`/api/admin/units/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    }),
  adminAddGame: (token, payload) =>
    request('/api/admin/games', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),
  adminToggleGame: (token, id, available) =>
    request(`/api/admin/games/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ available }),
    }),
  adminDeleteGame: (token, id) =>
    request(`/api/admin/games/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),
  adminUpdateSettings: (token, patch) =>
    request('/api/admin/settings', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    }),
};
