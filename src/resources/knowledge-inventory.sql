-- Aggregate-only owner-executed view. It exposes no meeting names, addresses,
-- schedules, join URLs, raw source records or caller information.
CREATE OR REPLACE VIEW luna211.meeting_inventory AS
WITH attempts AS (
  SELECT DISTINCT ON (item->>'source') item->>'source' AS source_key,
    item->>'status' AS status, (item->>'rejected')::integer AS rejected,
    imported_at
  FROM luna_meetings.imports CROSS JOIN LATERAL jsonb_array_elements(provenance->'counts') item
  ORDER BY item->>'source', id DESC
), counts AS (
  SELECT source_key, count(*)::integer AS record_count,
    count(*) FILTER (WHERE enabled)::integer AS enabled_record_count,
    array_agg(DISTINCT record->>'fellowship') AS programs
  FROM luna_meetings.meetings GROUP BY source_key
), keys AS (
  SELECT key FROM luna_meetings.sources UNION SELECT source_key FROM attempts
)
SELECT keys.key AS source_key, sources.record->>'name' AS source_name,
  COALESCE(attempts.status, sources.record->>'status', 'unknown') AS status,
  sources.record->>'fetched_at' AS fetched_at, attempts.imported_at AS last_attempt_at,
  COALESCE(attempts.rejected, (sources.record->>'rejected_count')::integer, 0) AS rejected_count,
  COALESCE(counts.record_count, 0) AS record_count,
  COALESCE(sources.enabled, false) AS source_enabled,
  COALESCE(counts.enabled_record_count, 0) AS enabled_record_count,
  COALESCE(counts.programs, ARRAY[]::text[]) AS programs
FROM keys LEFT JOIN luna_meetings.sources sources ON sources.key=keys.key
LEFT JOIN counts ON counts.source_key=keys.key LEFT JOIN attempts ON attempts.source_key=keys.key;
