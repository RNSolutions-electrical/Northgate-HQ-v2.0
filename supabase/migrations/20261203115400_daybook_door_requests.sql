BEGIN;
CREATE TABLE daybook_private.door_boards (
 owner_id text PRIMARY KEY,
 code uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
CREATE TABLE daybook_private.door_requests (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL,
 edit_key uuid NOT NULL,
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 120),
 beneficiary text NOT NULL CHECK(char_length(beneficiary)<=60),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 dismissed boolean NOT NULL DEFAULT false
);
CREATE INDEX daybook_door_owner_newest ON daybook_private.door_requests(owner_id,created_at DESC);
ALTER TABLE daybook_private.door_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE daybook_private.door_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON daybook_private.door_boards,daybook_private.door_requests FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.get_daybook_door_requests(p_wall boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor text:=auth.jwt()->>'sub'; request_code uuid; items jsonb;
BEGIN
 IF daybook_private.allowed() IS NOT TRUE THEN RAISE EXCEPTION 'Daybook access denied' USING ERRCODE='42501'; END IF;
 -- Staging has an additional tool switch. Production uses the existing Daybook ACL.
 IF pg_catalog.to_regprocedure('public.require_tool_available(text)') IS NOT NULL THEN
  PERFORM public.require_tool_available('daybook');
 END IF;
 SELECT code INTO request_code FROM daybook_private.door_boards WHERE owner_id=actor;
 SELECT COALESCE(jsonb_agg(
   CASE WHEN p_wall IS TRUE THEN jsonb_build_object('title',title,'beneficiary',beneficiary)
   ELSE jsonb_build_object('id',id,'title',title,'beneficiary',beneficiary,'createdAt',created_at) END
   ORDER BY created_at DESC), '[]'::jsonb)
 INTO items FROM daybook_private.door_requests WHERE owner_id=actor AND NOT dismissed;
 RETURN jsonb_build_object('code',request_code,'requests',items);
END $$;

CREATE FUNCTION public.set_daybook_door_requests(p_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor text:=auth.jwt()->>'sub';
BEGIN
 IF daybook_private.allowed() IS NOT TRUE THEN RAISE EXCEPTION 'Daybook access denied' USING ERRCODE='42501'; END IF;
 -- Staging has an additional tool switch. Production uses the existing Daybook ACL.
 IF pg_catalog.to_regprocedure('public.require_tool_available(text)') IS NOT NULL THEN
  PERFORM public.require_tool_available('daybook');
 END IF;
 IF p_enabled IS TRUE THEN
  INSERT INTO daybook_private.door_boards(owner_id) VALUES(actor) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM daybook_private.door_boards WHERE owner_id=actor;
 END IF;
END $$;

CREATE FUNCTION public.dismiss_daybook_door_request(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF daybook_private.allowed() IS NOT TRUE THEN RAISE EXCEPTION 'Daybook access denied' USING ERRCODE='42501'; END IF;
 -- Staging has an additional tool switch. Production uses the existing Daybook ACL.
 IF pg_catalog.to_regprocedure('public.require_tool_available(text)') IS NOT NULL THEN
  PERFORM public.require_tool_available('daybook');
 END IF;
 UPDATE daybook_private.door_requests SET dismissed=true WHERE id=p_id AND owner_id=auth.jwt()->>'sub';
END $$;

CREATE FUNCTION public.submit_daybook_door_request(p_code uuid,p_id uuid,p_key uuid,p_title text,p_beneficiary text,p_edit boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target text; title_text text; for_text text; prior daybook_private.door_requests;
BEGIN
 IF p_code IS NULL OR p_id IS NULL OR p_key IS NULL OR p_edit IS NULL THEN RETURN false; END IF;
 IF pg_catalog.to_regclass('hq_tool_private.tools') IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM hq_tool_private.tools WHERE module_key='daybook' AND is_enabled) THEN RETURN false; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tool_addons WHERE addon_key='daybook' AND is_active) THEN RETURN false; END IF;
 SELECT owner_id INTO target FROM daybook_private.door_boards WHERE code=p_code FOR UPDATE;
 IF target IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.user_permissions u
  WHERE u.clerk_user_id=target AND u.is_active
  AND (public.user_has_technical_assignment(target,'developer') OR EXISTS (
   SELECT 1 FROM public.tool_addon_access a
   WHERE a.clerk_user_id=target AND a.addon_key='daybook' AND a.enabled
  ))
 ) THEN RETURN false; END IF;
 IF char_length(COALESCE(p_title,'')) > 120 OR char_length(COALESCE(p_beneficiary,'')) > 60 THEN RETURN false; END IF;
 title_text:=btrim(regexp_replace(COALESCE(p_title,''),'[[:cntrl:]]',' ','g'));
 for_text:=btrim(regexp_replace(COALESCE(p_beneficiary,''),'[[:cntrl:]]',' ','g'));
 IF title_text='' THEN RETURN false; END IF;
 SELECT * INTO prior FROM daybook_private.door_requests WHERE id=p_id AND owner_id=target AND edit_key=p_key AND NOT dismissed;
 IF p_edit THEN
  IF prior.id IS NULL THEN RETURN false; END IF;
  IF prior.title=title_text AND prior.beneficiary=for_text THEN RETURN true; END IF;
  IF prior.updated_at>now()-interval '2 seconds' THEN RETURN false; END IF;
  UPDATE daybook_private.door_requests SET title=title_text,beneficiary=for_text,updated_at=now()
  WHERE id=p_id AND owner_id=target AND edit_key=p_key AND NOT dismissed;
  RETURN FOUND;
 END IF;
 IF prior.id IS NOT NULL THEN RETURN prior.title=title_text AND prior.beneficiary=for_text; END IF;
 IF (SELECT count(*) FROM daybook_private.door_requests WHERE owner_id=target AND created_at>now()-interval '5 minutes') >= 12
 OR (SELECT count(*) FROM daybook_private.door_requests WHERE owner_id=target AND NOT dismissed) >= 100 THEN RETURN false; END IF;
 INSERT INTO daybook_private.door_requests(id,owner_id,edit_key,title,beneficiary)
 VALUES(p_id,target,p_key,title_text,for_text) ON CONFLICT DO NOTHING;
 RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.get_daybook_door_requests(boolean),public.set_daybook_door_requests(boolean),
 public.dismiss_daybook_door_request(uuid), public.submit_daybook_door_request(uuid,uuid,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_daybook_door_requests(boolean),public.set_daybook_door_requests(boolean),public.dismiss_daybook_door_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_daybook_door_request(uuid,uuid,uuid,text,text,boolean) TO anon,authenticated;
DO $map$
BEGIN
 IF pg_catalog.to_regclass('hq_tool_private.resource_map') IS NOT NULL THEN
  INSERT INTO hq_tool_private.resource_map(resource_kind,resource_name,module_key) VALUES
   ('rpc','get_daybook_door_requests','daybook'),('rpc','set_daybook_door_requests','daybook'),
   ('rpc','dismiss_daybook_door_request','daybook'),('rpc','submit_daybook_door_request','daybook') ON CONFLICT DO NOTHING;
 END IF;
END $map$;
COMMIT;
