-- Invented guests only; stay dates are relative to the run (see the Smoobu stub). created_at is UTC, as datetime('now') writes it.
INSERT INTO bookings
  (name, email, phone, room_id, check_in, check_out, guests, notes, status,
   smoobu_reservation_id, total_price, payment_status, amount_paid, locale, created_at, updated_at)
VALUES
  ('Alice Martin', 'alice@example.com', '+33 6 12 34 56 78', 'cosy', date('now', '+20 days'), date('now', '+24 days'), 2,
   'Arriving late, around 23:00.', 'confirmed', 900001, 5200, 'paid', 2600, 'fr',
   '2026-12-10 03:00:00', '2026-12-10 03:05:00'),
  ('Somchai Jaidee', 'somchai@example.com', '081 234 5678', 'family', date('now', '+30 days'), date('now', '+33 days'), 3,
   'ขอเตียงเสริมสำหรับเด็ก', 'confirmed', 900002, 4200, 'authorized', 2100, 'th',
   '2026-12-09 03:00:00', '2026-12-09 03:05:00'),
  ('Maximiliane Oberhauser-Schwarzenberg von und zu Lichtenstein',
   'maximiliane.oberhauser-schwarzenberg.reservations@a-very-long-company-domain.example.com',
   '+49 (0)151 2345 6789 0', 'villa', date('now', '+60 days'), date('now', '+67 days'), 14,
   NULL, 'pending', NULL, 98000, 'paid', 49000, 'de',
   '2026-12-08 03:00:00', '2026-12-08 03:05:00'),
  ('Rita Refund', 'rita@example.com', '+41 79 123 45 67', 'deluxe', date('now', '-12 days'), date('now', '-10 days'), 2,
   NULL, 'confirmed', 900003, 3200, 'refunded', 1600, 'en',
   '2026-12-07 03:00:00', '2026-12-07 03:05:00'),
  ('Uma Unfinished', 'uma@example.com', '+44 20 7946 0958', 'cosy', date('now', '+80 days'), date('now', '+82 days'), 1,
   NULL, 'pending', NULL, 2600, 'pending', 1300, 'en',
   '2026-12-11 03:00:00', '2026-12-11 03:00:00'),
  ('Felix Failed', 'felix@example.com', '+1 415 555 0100', 'cosy', date('now', '+90 days'), date('now', '+92 days'), 2,
   NULL, 'failed', NULL, 2600, 'failed', 1300, 'en',
   '2026-12-06 03:00:00', '2026-12-06 03:00:00');

-- Uploaded room photos: cosy has all three, family only a cover, deluxe none.
INSERT INTO content_images (slot, r2_key) VALUES
  ('rooms.cosy.cover', 'cosy-1.jpg'),
  ('rooms.cosy.1', 'cosy-2.jpg'),
  ('rooms.cosy.2', 'cosy-3.jpg'),
  ('rooms.family.cover', 'family-1.jpg'),
  ('rooms.villa.cover', 'villa-1.jpg');
