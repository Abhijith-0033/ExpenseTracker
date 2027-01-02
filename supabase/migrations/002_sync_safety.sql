-- 002_sync_safety.sql
-- Safe to run inside a normal migration transaction (pure CREATE OR REPLACE FUNCTION).
--
-- Fixes two critical sync correctness issues:
-- 1. Missed rows on pull: serializes writes per user via pg_advisory_xact_lock so
--    server_updated_at_ms order matches commit order for that user.
-- 2. Stale writes overwriting newer writes (LWW): if an UPDATE carries an older
--    updated_at_ms than the stored row, keep all OLD column values intact AND
--    assign a fresh server_updated_at_ms under the per-user lock so the stale
--    device's next incremental pull converges back to the winning server row.
--
-- Also preserves server_updated_at_ms during controlled server-side backfills
-- when current_setting('gastos.backfill', true) = 'on' (non-authenticated role).

CREATE OR REPLACE FUNCTION public.gastos_sync_before_write()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'user_id is immutable';
  END IF;

  IF TG_OP = 'UPDATE' AND current_user <> 'authenticated'
     AND current_setting('gastos.backfill', true) = 'on' THEN
    NEW.server_updated_at_ms := OLD.server_updated_at_ms;
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 0));

  -- Server-side LWW guard: preserve winning OLD data while bumping server_updated_at_ms
  -- so the stale client re-pulls the authoritative row on its next sync.
  IF TG_OP = 'UPDATE'
     AND OLD.updated_at_ms IS NOT NULL
     AND NEW.updated_at_ms IS NOT NULL
     AND NEW.updated_at_ms < OLD.updated_at_ms THEN
    NEW := OLD;
    NEW.server_updated_at_ms := (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT;
    RETURN NEW;
  END IF;

  NEW.server_updated_at_ms := (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::BIGINT;
  RETURN NEW;
END $$;
