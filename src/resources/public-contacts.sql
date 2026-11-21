-- Public directory data only. This schema contains no caller or case records.
CREATE SCHEMA IF NOT EXISTS luna_contacts;
CREATE TABLE IF NOT EXISTS luna_contacts.records (
  id text PRIMARY KEY,
  record jsonb NOT NULL,
  CONSTRAINT contact_identity CHECK (record->>'id' = id)
);
-- Upgrade the local staging preview created earlier in this increment.
ALTER TABLE luna_contacts.records DROP CONSTRAINT IF EXISTS contact_staged_only;
CREATE TABLE IF NOT EXISTS luna_contacts.manifest (id text PRIMARY KEY, record jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS luna_contacts.gates (key text PRIMARY KEY, label text NOT NULL, enabled boolean NOT NULL DEFAULT false);
CREATE SCHEMA IF NOT EXISTS luna211;
-- The dashboard can review these public facts through an owner-executed view.
-- The enabled flag excludes every unresolved review, even when its gate is on.
CREATE OR REPLACE VIEW luna211.public_contacts_preview AS
SELECT r.id,r.record,g.enabled AS gate_enabled,
  (g.enabled AND r.record->>'review_status'='source_checked_call_first') AS luna_enabled
FROM luna_contacts.records r JOIN luna_contacts.gates g ON g.key=r.record->>'group';
CREATE OR REPLACE VIEW luna211.public_contact_gates AS SELECT key,label,enabled FROM luna_contacts.gates;
