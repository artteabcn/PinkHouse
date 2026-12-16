-- Invented guests only. created_at is UTC, as datetime('now') writes it.
INSERT INTO bookings
  (name, email, phone, room_id, check_in, check_out, guests, notes, status,
   smoobu_reservation_id, total_price, payment_status, amount_paid, locale, created_at, updated_at)
VALUES
  ('Alice Martin', 'alice@example.com', '+33 6 12 34 56 78', 'cosy', '2027-01-05', '2027-01-09', 2,
   'Arriving late, around 23:00.', 'confirmed', 900001, 5200, 'paid', 2600, 'fr',
   '2026-12-10 03:00:00', '2026-12-10 03:05:00'),
  ('Somchai Jaidee', 'somchai@example.com', '081 234 5678', 'family', '2027-02-01', '2027-02-04', 3,
   'ขอเตียงเสริมสำหรับเด็ก', 'confirmed', 900002, 4200, 'authorized', 2100, 'th',
   '2026-12-09 03:00:00', '2026-12-09 03:05:00'),
  ('Maximiliane Oberhauser-Schwarzenberg von und zu Lichtenstein',
   'maximiliane.oberhauser-schwarzenberg.reservations@a-very-long-company-domain.example.com',
   '+49 (0)151 2345 6789 0', 'villa', '2027-03-10', '2027-03-17', 14,
   NULL, 'pending', NULL, 98000, 'paid', 49000, 'de',
   '2026-12-08 03:00:00', '2026-12-08 03:05:00'),
  ('Rita Refund', 'rita@example.com', '+41 79 123 45 67', 'deluxe', '2027-01-20', '2027-01-22', 2,
   NULL, 'confirmed', 900003, 3200, 'refunded', 1600, 'en',
   '2026-12-07 03:00:00', '2026-12-07 03:05:00'),
  ('Uma Unfinished', 'uma@example.com', '+44 20 7946 0958', 'cosy', '2027-04-01', '2027-04-03', 1,
   NULL, 'pending', NULL, 2600, 'pending', 1300, 'en',
   '2026-12-11 03:00:00', '2026-12-11 03:00:00'),
  ('Felix Failed', 'felix@example.com', '+1 415 555 0100', 'cosy', '2027-05-01', '2027-05-03', 2,
   NULL, 'failed', NULL, 2600, 'failed', 1300, 'en',
   '2026-12-06 03:00:00', '2026-12-06 03:00:00');
