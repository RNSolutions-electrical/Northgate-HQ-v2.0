BEGIN;
-- Empty item is allowed only for non-quantity drawing annotations.
-- Leave all authorization, locking, revision and coordinate checks intact.
DO $annotations$
DECLARE
 definition text := pg_get_functiondef('public.save_estimate_drawing_coverage(uuid,integer,jsonb)'::regprocedure);
 length_anchor text := $$AND length(m->>'item') BETWEEN 1 AND 160$$;
 item_anchor text := $$OR (NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'entries')$$;
 BEGIN
 IF (length(definition)-length(replace(definition,length_anchor,'')))/length(length_anchor)<>1
    OR (length(definition)-length(replace(definition,item_anchor,'')))/length(item_anchor)<>1 THEN
  RAISE EXCEPTION 'Drawing coverage validation changed; review annotation migration before applying.';
 END IF;
 definition := replace(definition,length_anchor,$$AND (length(m->>'item') BETWEEN 1 AND 160 OR (m->>'item'='' AND m->>'kind' IN ('rectangle','highlight')))$$);
 definition := replace(definition,item_anchor,$$OR (NOT (m->>'item'='' AND m->>'kind' IN ('rectangle','highlight')) AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'entries')$$);
 EXECUTE definition;
END;
$annotations$;
COMMIT;
