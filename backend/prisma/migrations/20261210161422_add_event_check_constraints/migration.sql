-- Seats and prices can never go below zero, whatever path writes to the table.
ALTER TABLE "events"
  ADD CONSTRAINT "events_seats_available_non_negative" CHECK ("seats_available" >= 0),
  ADD CONSTRAINT "events_ticket_price_non_negative" CHECK ("ticket_price" >= 0);
