BEGIN;
DO $migration$
DECLARE
 definition text := pg_get_functiondef('public.save_estimate_drawing_coverage(uuid,integer,jsonb)'::regprocedure);
 anchor text := $before$AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(prior,'[]'::jsonb)) old WHERE old=m))$before$;
 replacement text := $after$AND NOT EXISTS (
         SELECT 1
         FROM jsonb_array_elements(CASE WHEN d->>'blankSlateVersion'='1' AND jsonb_typeof(d->'blankWorkDrafts')='array'
           THEN d->'blankWorkDrafts' ELSE '[]'::jsonb END) draft
         WHERE draft->'isNew'='true'::jsonb AND draft->'item'->>'id'=m->>'item'
       )
       AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(prior,'[]'::jsonb)) old WHERE old=m))$after$;
BEGIN
 IF (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 THEN
  RAISE EXCEPTION 'Drawing coverage work item validation changed; review the migration before applying.';
 END IF;
 EXECUTE replace(definition,anchor,replacement);
END;
$migration$;
COMMIT;
