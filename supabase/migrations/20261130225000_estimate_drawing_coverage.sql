BEGIN;
CREATE TABLE public.estimate_drawing_coverage (
 package_id uuid PRIMARY KEY REFERENCES public.estimate_packages(id),
 revision integer NOT NULL CHECK(revision>0),
 marks jsonb NOT NULL CHECK(jsonb_typeof(marks)='array' AND jsonb_array_length(marks)<=1500 AND octet_length(marks::text)<=524288),
 updated_by text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.estimate_drawing_coverage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.estimate_drawing_coverage FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.estimate_drawing_coverage TO authenticated;
CREATE POLICY estimate_coverage_read ON public.estimate_drawing_coverage FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.estimate_packages p WHERE p.id=estimate_drawing_coverage.package_id));
CREATE FUNCTION public.save_estimate_drawing_coverage(p_id uuid,p_expected_revision integer,p_marks jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.estimate_packages; e public.estimates; d jsonb; rev integer; prior jsonb; m jsonb; f integer; pg integer; pt jsonb;
BEGIN
 IF auth.jwt()->>'sub' IS NULL OR NOT estimate_package_private.tool_enabled() THEN RAISE EXCEPTION 'Drawing access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM public.estimate_packages WHERE id=p_id AND completed_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Drawing package not found' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM public.estimates WHERE id=p.estimate_id AND archived_at IS NULL AND status='draft' AND version_number=p.estimate_version FOR UPDATE;
 IF NOT FOUND OR public.current_user_can_edit_division(e.division,'can_estimate') IS NOT TRUE THEN RAISE EXCEPTION 'Estimate is not editable' USING ERRCODE='42501'; END IF;
 SELECT document INTO d FROM public.estimate_workbenches WHERE estimate_id=e.id;
 SELECT revision,marks INTO rev,prior FROM public.estimate_drawing_coverage WHERE package_id=p_id;
 IF coalesce(rev,0) IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Coverage changed in another session. Reopen the viewer before saving.' USING ERRCODE='40001'; END IF;
 IF jsonb_typeof(p_marks) IS DISTINCT FROM 'array' OR jsonb_array_length(p_marks)>1500 OR octet_length(p_marks::text)>524288 OR
 (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(p_marks))<>jsonb_array_length(p_marks) THEN
  RAISE EXCEPTION 'Coverage exceeds the limit or contains duplicate marks' USING ERRCODE='22023';
 END IF;
 FOR m IN SELECT value FROM jsonb_array_elements(p_marks) LOOP
  IF NOT coalesce((m->>'id') ~ '^[a-f0-9-]{36}$' AND (m->>'file') ~ '^[0-7]$' AND (m->>'page') ~ '^[1-9][0-9]{0,2}$'
   AND m->>'color' IN ('#cd2739','#2164bd','#16855c','#ad6b00','#733fc7')
   AND m->>'kind' IN ('marker','rectangle','highlight') AND jsonb_typeof(m->'points')='array'
   AND length(m->>'item') BETWEEN 1 AND 160,false) OR m->>'item' IS NULL OR m->>'file' IS NULL OR m->>'page' IS NULL
   OR m->>'color' IS NULL OR m->>'kind' IS NULL OR jsonb_typeof(m->'points') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'Invalid drawing mark' USING ERRCODE='22023';
  END IF;
  f:=(m->>'file')::integer;pg:=(m->>'page')::integer;
  IF f>=jsonb_array_length(p.files) OR pg>coalesce(jsonb_array_length(p.files->f->'sheets'),0)
   OR jsonb_array_length(m->'points') NOT BETWEEN 1 AND 240
   OR (m->>'kind'='marker' AND jsonb_array_length(m->'points')<>1)
   OR (m->>'kind'='rectangle' AND jsonb_array_length(m->'points')<>2)
   OR (m->>'kind'='highlight' AND jsonb_array_length(m->'points')<2)
   OR (NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d->'entries') entry CROSS JOIN LATERAL jsonb_array_elements(entry->'items') item WHERE item->>'id'=m->>'item')
       AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(prior,'[]'::jsonb)) old WHERE old=m)) THEN
   RAISE EXCEPTION 'A mark has an invalid page or work item' USING ERRCODE='22023';
  END IF;
  FOR pt IN SELECT value FROM jsonb_array_elements(m->'points') LOOP
   IF jsonb_typeof(pt) IS DISTINCT FROM 'array' OR jsonb_array_length(pt)<>2 OR jsonb_typeof(pt->0) IS DISTINCT FROM 'number' OR jsonb_typeof(pt->1) IS DISTINCT FROM 'number' THEN
    RAISE EXCEPTION 'Invalid drawing position' USING ERRCODE='22023';
   END IF;
   IF (pt->>0)::numeric NOT BETWEEN 0 AND 1 OR (pt->>1)::numeric NOT BETWEEN 0 AND 1 THEN
    RAISE EXCEPTION 'Invalid drawing position' USING ERRCODE='22023';
   END IF;
  END LOOP;
 END LOOP;
 rev:=coalesce(rev,0)+1;
 INSERT INTO public.estimate_drawing_coverage(package_id,revision,marks,updated_by)
 VALUES(p_id,rev,p_marks,auth.jwt()->>'sub') ON CONFLICT(package_id) DO UPDATE
 SET revision=excluded.revision,marks=excluded.marks,updated_by=excluded.updated_by,updated_at=clock_timestamp();
 RETURN rev;
END $$;
REVOKE ALL ON FUNCTION public.save_estimate_drawing_coverage(uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_estimate_drawing_coverage(uuid,integer,jsonb) TO authenticated;
DO $tool_availability$ BEGIN
 IF to_regclass('hq_tool_private.resource_map') IS NOT NULL THEN
  INSERT INTO hq_tool_private.resource_map(resource_kind,resource_name,module_key) VALUES
 ('table','estimate_drawing_coverage','estimates'),('rpc','save_estimate_drawing_coverage','estimates');
  EXECUTE $policy$CREATE POLICY hq_tool_availability ON public.estimate_drawing_coverage AS RESTRICTIVE FOR ALL TO authenticated,anon
 USING((SELECT hq_tool_private.resource_allowed('table','estimate_drawing_coverage')))
 WITH CHECK((SELECT hq_tool_private.resource_allowed('table','estimate_drawing_coverage')))$policy$;
 END IF;
END $tool_availability$;
COMMIT;
