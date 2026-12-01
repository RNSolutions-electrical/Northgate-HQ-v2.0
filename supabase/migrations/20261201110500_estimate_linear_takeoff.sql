BEGIN;
DO $linear_takeoff$
DECLARE old_definition text := pg_get_functiondef('public.save_estimate_drawing_coverage(uuid,integer,jsonb)'::regprocedure);
 definition text;
 allowlist text := $$m->>'kind' IN ('marker','rectangle','highlight')$$;
 waypoint_guard text := $$OR (m->>'kind'='highlight' AND jsonb_array_length(m->'points')<2)$$;
BEGIN
 IF position(allowlist IN old_definition)=0 OR position(waypoint_guard IN old_definition)=0
    OR position('blankWorkDrafts' IN old_definition)=0 THEN
  RAISE EXCEPTION 'Drawing coverage validation changed; review the migration before applying.';
 END IF;
 definition := replace(old_definition,allowlist,$$m->>'kind' IN ('marker','rectangle','highlight','linear')$$);
 definition := replace(definition,waypoint_guard,waypoint_guard || $$
   OR (m->>'kind'='linear' AND (jsonb_array_length(m->'points')<2 OR NOT coalesce(
      jsonb_typeof(m->'measurement')='object'
      AND m->>'linePattern' IN ('solid','dashed','dotted')
      AND m->>'lineWeight' IN ('thin','medium','thick','heavy')
      AND m->'measurement'->>'unit' IN ('ft','m')
      AND m->'measurement'->>'method' IN ('manual','calibrated')
      AND CASE WHEN jsonb_typeof(m->'measurement'->'distance')='number'
        THEN (m->'measurement'->>'distance')::numeric>0 AND (m->'measurement'->>'distance')::numeric<=10000000 ELSE false END
      AND (m->'measurement'->>'method'='manual' OR CASE WHEN jsonb_typeof(m->'measurement'->'perPoint')='number'
        THEN (m->'measurement'->>'perPoint')::numeric>0 AND (m->'measurement'->>'perPoint')::numeric<=10000000 ELSE false END),false)))
 $$);
 EXECUTE definition;
END
$linear_takeoff$;
COMMIT;
