-- A wall display receives only the signed-in owner's explicitly approved card fields.
BEGIN;
CREATE OR REPLACE FUNCTION public.get_daybook_wall_view()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE result jsonb;
BEGIN
 IF daybook_private.allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Daybook access denied' USING ERRCODE='42501';
 END IF;
 -- Staging has an additional tool switch. Production uses the existing Daybook ACL.
 IF pg_catalog.to_regprocedure('public.require_tool_available(text)') IS NOT NULL THEN
  PERFORM public.require_tool_available('daybook');
 END IF;

 SELECT COALESCE(jsonb_agg(jsonb_build_object(
   'title', card.title, 'lane', card.lane, 'priority', card.priority,
   'owner', card.owner_label, 'due', card.due
 ) ORDER BY card.lane, card.priority NULLS LAST, card.due NULLS LAST, card.title), '[]'::jsonb)
 INTO result
 FROM (
  SELECT
   left(btrim(e.value#>>'{wall,title}'),120) AS title,
   e.value#>>'{wall,lane}' AS lane,
   CASE WHEN e.value->'wall'->'priority' IN ('1'::jsonb,'2'::jsonb,'3'::jsonb)
     THEN (e.value#>>'{wall,priority}')::integer END AS priority,
   CASE WHEN jsonb_typeof(e.value->'wall'->'owner')='string'
     THEN nullif(left(btrim(e.value#>>'{wall,owner}'),60),'') END AS owner_label,
   CASE WHEN jsonb_typeof(e.value->'wall'->'due')='string'
      AND e.value#>>'{wall,due}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     THEN e.value#>>'{wall,due}' END AS due
  FROM daybook_private.documents d
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(d.payload->'events')='array' THEN d.payload->'events' ELSE '[]'::jsonb END
  ) AS e(value)
  WHERE d.scope='personal' AND d.owner_id=auth.jwt()->>'sub'
    AND e.value->>'calendar' <> 'northgate'
    AND e.value->>'kind'='task' AND e.value->'done'='false'::jsonb
    AND e.value->'wall'->'show'='true'::jsonb
    AND e.value#>>'{wall,lane}' IN ('committed','request')
    AND jsonb_typeof(e.value->'wall'->'title')='string'
    AND btrim(e.value#>>'{wall,title}') <> ''
 ) card;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_daybook_wall_view() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_daybook_wall_view() TO authenticated;
DO $map$
BEGIN
 IF pg_catalog.to_regclass('hq_tool_private.resource_map') IS NOT NULL THEN
  INSERT INTO hq_tool_private.resource_map(resource_kind,resource_name,module_key)
  VALUES ('rpc','get_daybook_wall_view','daybook') ON CONFLICT DO NOTHING;
 END IF;
END $map$;
COMMIT;
