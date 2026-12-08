-- Candidate migration for isolated verification before deployment. No existing rows are modified.
CREATE TABLE public.guided_estimate_review_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 estimate_id uuid NOT NULL REFERENCES public.estimates(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL REFERENCES public.estimate_review_requests(id) ON DELETE RESTRICT,
 actor text NOT NULL,
 actor_name text NOT NULL,
 happened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 action text NOT NULL CHECK (action IN ('note','answer','scope','clear')),
 target text NOT NULL CHECK (length(target) BETWEEN 1 AND 200),
 value text NOT NULL DEFAULT '',
 note text NOT NULL DEFAULT '' CHECK (length(note)<=2000)
);
CREATE INDEX guided_estimate_review_events_estimate_idx ON public.guided_estimate_review_events(estimate_id,id);
ALTER TABLE public.guided_estimate_review_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guided_estimate_review_events FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.read_guided_estimate_review_events(p_estimate_id uuid)
RETURNS SETOF public.guided_estimate_review_events
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.estimates;
BEGIN
 SELECT * INTO e FROM public.estimates WHERE id=p_estimate_id AND archived_at IS NULL;
 IF nullif(auth.jwt()->>'sub','') IS NULL OR e.id IS NULL OR e.division<>'Electrical' OR NOT(
   coalesce(public.current_user_can_edit_division(e.division,'can_estimate'),false)
   OR coalesce(public.current_user_can_edit_division(e.division,'can_approve_estimates'),false))
 THEN RAISE EXCEPTION 'Estimate access is required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT r.* FROM public.guided_estimate_review_events r WHERE r.estimate_id=e.id ORDER BY r.id;
END $$;

-- Access to one active submission, without granting access to the reviewer queue.
CREATE FUNCTION public.read_guided_pending_request(p_estimate_id uuid)
RETURNS TABLE(destination_id uuid,destination_version integer,payload_hash text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT r.id,r.source_revision,r.source_hash FROM public.estimate_review_requests r
 JOIN public.estimates e ON e.id=r.estimate_id
 WHERE e.id=p_estimate_id AND e.archived_at IS NULL AND e.status='submitted' AND e.division='Electrical'
  AND r.status='pending' AND r.source_document#>>'{guidedEstimate,version}'='1'
  AND nullif(btrim(auth.jwt()->>'sub'),'') IS NOT NULL
  AND public.current_user_can_edit_division(e.division,'can_estimate') IS TRUE
$$;

CREATE FUNCTION public.record_guided_estimate_review_event(p_request_id uuid,p_expected_revision integer,p_expected_hash text,
 p_action text,p_target text,p_value text DEFAULT '',p_note text DEFAULT '')
RETURNS public.guided_estimate_review_events LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.estimate_review_requests; e public.estimates; outrow public.guided_estimate_review_events; estimate_key uuid;
 actor_id text:=nullif(btrim(auth.jwt()->>'sub'),''); target_key text:=nullif(btrim(p_target),'');
 v text:=coalesce(p_value,''); msg text:=coalesce(btrim(p_note),'');
BEGIN
 SELECT estimate_id INTO estimate_key FROM public.estimate_review_requests WHERE id=p_request_id;
 SELECT * INTO e FROM public.estimates WHERE id=estimate_key AND archived_at IS NULL FOR UPDATE;
 IF actor_id IS NULL OR e.id IS NULL OR e.division<>'Electrical' OR
  (coalesce(public.current_user_can_edit_division(e.division,'can_approve_estimates'),false)
   OR (p_action='clear' AND p_target ~ '^(manual:[a-f0-9-]{36}|work:.+|resource:.+|mc:.+)$'
     AND public.current_user_can_edit_division(e.division,'can_estimate') IS TRUE)) IS NOT TRUE
 THEN RAISE EXCEPTION 'Estimate review permission is required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.estimate_workbenches WHERE estimate_id=e.id FOR UPDATE;
 SELECT * INTO r FROM public.estimate_review_requests WHERE id=p_request_id FOR UPDATE;
 IF r.status IS DISTINCT FROM 'pending' OR e.status IS DISTINCT FROM 'submitted'
  OR r.source_revision IS DISTINCT FROM p_expected_revision OR r.source_hash IS DISTINCT FROM p_expected_hash
  OR r.source_document#>>'{guidedEstimate,version}' IS DISTINCT FROM '1'
 THEN RAISE EXCEPTION 'Guided review changed. Reload before editing.' USING ERRCODE='PT409'; END IF;
 IF target_key IS NULL OR length(target_key)>200 OR length(msg)>2000 OR p_action IS NULL
   OR p_action NOT IN ('note','scope','answer','clear')
   OR (p_action='note' AND (msg='' OR v<>''))
   OR (p_action='answer' AND (target_key !~ '^q(0[1-9]|[12][0-9]|30)$' OR v NOT IN ('yes','no','na') OR (v='na' AND msg='')))
   OR (p_action='scope' AND v NOT IN ('included','excluded','na'))
   OR (p_action='clear' AND (v<>'' OR target_key !~ '^(question:q(0[1-9]|[12][0-9]|30)|manual:[a-f0-9-]{36}|work:.+|resource:.+|mc:.+)$'))
 THEN RAISE EXCEPTION 'Invalid guided review action' USING ERRCODE='22023'; END IF;
 INSERT INTO public.guided_estimate_review_events(estimate_id,request_id,actor,actor_name,action,target,value,note)
 VALUES(e.id,r.id,actor_id,coalesce(public.change_order_actor(),actor_id),p_action,target_key,v,msg) RETURNING * INTO outrow;
 RETURN outrow;
END $$;

ALTER TABLE public.estimate_snapshots ADD COLUMN guided_review_request_id uuid REFERENCES public.estimate_review_requests(id) ON DELETE RESTRICT;

-- Called by an approval-snapshot trigger; never applied to drafts, submissions,
-- or existing estimates that did not opt into the guided workflow.
CREATE FUNCTION public.guard_guided_estimate_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.estimate_review_requests; g jsonb; k text; a text; reason text; evt_id bigint;
 category_count integer:=0;
BEGIN
 SELECT document->'guidedEstimate' INTO g FROM public.estimate_workbenches WHERE estimate_id=NEW.estimate_id;
 IF g IS NULL OR g='null'::jsonb THEN RETURN NEW; END IF;
 SELECT * INTO r FROM public.estimate_review_requests WHERE estimate_id=NEW.estimate_id AND status='pending';
 IF g->>'version' IS DISTINCT FROM '1' OR r.id IS NULL OR r.source_document->'guidedEstimate' IS DISTINCT FROM g
 THEN RAISE EXCEPTION 'Use the current guided estimate review before approving.' USING ERRCODE='55000'; END IF;
 FOR i IN 1..30 LOOP
  k:='q'||lpad(i::text,2,'0');a:=g#>>ARRAY['answers',k,'value'];reason:=g#>>ARRAY['answers',k,'reason'];evt_id:=0;
  SELECT ev.id,ev.value,ev.note INTO evt_id,a,reason FROM public.guided_estimate_review_events ev
   WHERE ev.request_id=r.id AND ev.action='answer' AND ev.target=k ORDER BY ev.id DESC LIMIT 1;
  IF NOT FOUND THEN a:=g#>>ARRAY['answers',k,'value'];reason:=g#>>ARRAY['answers',k,'reason'];evt_id:=0; END IF;
  IF a IS NULL OR a NOT IN ('yes','no','na') OR (a='na' AND nullif(btrim(reason),'') IS NULL) OR
    (a='no' AND NOT EXISTS(SELECT 1 FROM public.guided_estimate_review_events ev
                         WHERE ev.request_id=r.id AND ev.action='clear' AND ev.target='question:'||k AND ev.id>evt_id))
  THEN RAISE EXCEPTION 'Guided questionnaire item % is unanswered or unresolved.',k USING ERRCODE='55000'; END IF;
 END LOOP;
 FOR k IN
  SELECT key FROM (
   SELECT lower(btrim(s->>'label')) AS key FROM jsonb_array_elements(coalesce(g->'scope','[]'::jsonb)) s
   UNION
   SELECT coalesce(nullif(lower(btrim(e->>'section')),''),'general') FROM jsonb_array_elements(coalesce(r.source_document->'entries','[]'::jsonb)) e
     WHERE jsonb_array_length(coalesce(e->'items','[]'::jsonb))>0
  ) sc WHERE nullif(key,'') IS NOT NULL
 LOOP
  category_count:=category_count+1;
  SELECT ev.value INTO a FROM public.guided_estimate_review_events ev WHERE ev.request_id=r.id AND ev.action='scope' AND ev.target=k ORDER BY ev.id DESC LIMIT 1;
  IF NOT FOUND THEN SELECT s->>'status' INTO a FROM jsonb_array_elements(coalesce(g->'scope','[]'::jsonb)) s WHERE lower(btrim(s->>'label'))=k LIMIT 1; END IF;
  IF a IS NULL OR a NOT IN ('included','excluded','na') THEN
   RAISE EXCEPTION 'Set a disposition for guided scope category %.',k USING ERRCODE='55000';
  END IF;
 END LOOP;
 IF category_count=0 THEN RAISE EXCEPTION 'Add a guided estimate category before final approval.' USING ERRCODE='55000'; END IF;
 -- Same bounded, deterministic MC coverage check used in the review display.
 FOR k IN
  WITH scoped_items AS (
   SELECT coalesce(nullif(lower(btrim(e->>'section')),''),'general') AS key,i
   FROM jsonb_array_elements(coalesce(r.source_document->'entries','[]'::jsonb)) e,
    jsonb_array_elements(coalesce(e->'items','[]'::jsonb)) i
  ), declared_mc AS (
   SELECT lower(btrim(s->>'label')) AS key,s
   FROM jsonb_array_elements(coalesce(g->'scope','[]'::jsonb)) s
   WHERE s->>'wiring'='mc' AND nullif(btrim(s->>'evidence'),'') IS NULL
    AND coalesce(s->>'status','') NOT IN ('excluded','na')
  )
  SELECT 'mc:'||m.key FROM declared_mc m
   WHERE (SELECT coalesce(sum(CASE WHEN i->>'qty' ~ '^[0-9]+([.][0-9]+)?$' THEN (i->>'qty')::numeric ELSE 0 END),0)
     FROM scoped_items t WHERE t.key=m.key AND coalesce(i->>'workQuantityUnit','EA')<>'LF' AND i->>'name' ~* '\mreceptacles?\M')>=2
    AND NOT EXISTS (SELECT 1 FROM scoped_items t WHERE t.key=m.key AND (
      (i->>'workQuantityUnit'='LF' AND i->>'name' ~* '\mmc\M') OR
      EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(i->'lines','[]'::jsonb)) l
        WHERE l->>'name' ~* '\mmc\M' AND CASE WHEN l->>'qty' ~ '^[0-9]+([.][0-9]+)?$' THEN (l->>'qty')::numeric>0 ELSE false END)
    ))
 LOOP
  IF NOT EXISTS(SELECT 1 FROM public.guided_estimate_review_events ev WHERE ev.request_id=r.id AND ev.action='clear' AND ev.target=k)
  THEN RAISE EXCEPTION 'Clear the device-to-device wiring coverage flag before approval.' USING ERRCODE='55000'; END IF;
 END LOOP;
 -- Require explicit clearance on manual, work-item and resource flags.
 FOR k IN
  SELECT f->>'id' FROM jsonb_array_elements(coalesce(g->'flags','[]'::jsonb)) f
  UNION ALL
  SELECT 'work:'||(i->>'id') FROM jsonb_array_elements(coalesce(r.source_document->'entries','[]'::jsonb)) e,
   jsonb_array_elements(coalesce(e->'items','[]'::jsonb)) i WHERE i->'internalReview'='true'::jsonb
  UNION ALL
  SELECT 'resource:'||(l->>'id') FROM jsonb_array_elements(coalesce(r.source_document->'entries','[]'::jsonb)) e,
   jsonb_array_elements(coalesce(e->'items','[]'::jsonb)) i,jsonb_array_elements(coalesce(i->'lines','[]'::jsonb)) l
    WHERE l->'internalReview'='true'::jsonb
 LOOP
  IF k IS NULL OR NOT EXISTS(SELECT 1 FROM public.guided_estimate_review_events ev
   WHERE ev.request_id=r.id AND ev.action='clear' AND ev.target=k)
  THEN RAISE EXCEPTION 'Clear open guided flags before final approval.' USING ERRCODE='55000'; END IF;
 END LOOP;
 NEW.guided_review_request_id:=r.id;
 RETURN NEW;
END $$;
CREATE TRIGGER estimate_snapshots_guided_review_guard BEFORE INSERT ON public.estimate_snapshots
FOR EACH ROW EXECUTE FUNCTION public.guard_guided_estimate_approval();
REVOKE ALL ON FUNCTION public.guard_guided_estimate_approval(),
 public.read_guided_estimate_review_events(uuid),
 public.read_guided_pending_request(uuid),
 public.record_guided_estimate_review_event(uuid,integer,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_guided_estimate_review_events(uuid),
 public.read_guided_pending_request(uuid),
 public.record_guided_estimate_review_event(uuid,integer,text,text,text,text,text) TO authenticated;
