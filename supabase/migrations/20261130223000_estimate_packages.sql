BEGIN;
-- Some installations do not yet have the optional tool-availability console.
-- All archive and estimate permissions below apply with or without that console.
CREATE SCHEMA IF NOT EXISTS estimate_package_private;
REVOKE ALL ON SCHEMA estimate_package_private FROM PUBLIC,anon,authenticated;
CREATE FUNCTION estimate_package_private.tool_enabled() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE permitted boolean;
BEGIN
 IF to_regprocedure('hq_tool_private.allowed(text)') IS NULL THEN RETURN true; END IF;
 EXECUTE 'select hq_tool_private.allowed($1)' INTO permitted USING 'estimates';
 RETURN permitted IS TRUE;
END $$;
REVOKE ALL ON FUNCTION estimate_package_private.tool_enabled() FROM PUBLIC,anon,authenticated;
CREATE TABLE public.estimate_packages (
 id uuid PRIMARY KEY,
 estimate_id uuid NOT NULL REFERENCES public.estimates(id),
 save_revision integer NOT NULL CHECK(save_revision>0),
 estimate_version integer NOT NULL CHECK(estimate_version>0),
 created_by text NOT NULL DEFAULT (auth.jwt()->>'sub'),
 created_at timestamptz NOT NULL DEFAULT now(),
 package_date date NOT NULL,
 estimate_status text NOT NULL CHECK(estimate_status IN ('draft','approved')),
 completed_at timestamptz,
 files jsonb NOT NULL CHECK(jsonb_typeof(files)='array' AND jsonb_array_length(files) BETWEEN 1 AND 8 AND octet_length(files::text)<=65536)
);
CREATE INDEX estimate_packages_history ON public.estimate_packages(estimate_id,created_at DESC) WHERE completed_at IS NOT NULL;
ALTER TABLE public.estimate_packages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.estimate_packages FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.estimate_packages TO authenticated;
GRANT INSERT (id,estimate_id,save_revision,estimate_version,package_date,estimate_status,files) ON public.estimate_packages TO authenticated;
CREATE POLICY estimate_packages_read ON public.estimate_packages FOR SELECT TO authenticated USING(
 completed_at IS NOT NULL AND EXISTS(SELECT 1 FROM public.estimate_workbenches w WHERE w.estimate_id=estimate_packages.estimate_id)
);
CREATE POLICY estimate_packages_reserve ON public.estimate_packages FOR INSERT TO authenticated WITH CHECK(
 created_by=auth.jwt()->>'sub' AND completed_at IS NULL
 AND EXISTS(SELECT 1 FROM public.estimate_workbenches w JOIN public.estimates e ON e.id=w.estimate_id
 WHERE w.estimate_id=estimate_packages.estimate_id AND w.revision=estimate_packages.save_revision
 AND e.version_number=estimate_packages.estimate_version AND e.editor_version=2 AND e.archived_at IS NULL
 AND e.status::text=estimate_packages.estimate_status AND public.current_user_can_edit_division(e.division,'can_estimate'))
);
CREATE FUNCTION public.estimate_package_object_access(p_path text,p_operation text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT estimate_package_private.tool_enabled() AND auth.jwt()->>'sub' IS NOT NULL AND EXISTS(
 SELECT 1 FROM public.estimate_packages p JOIN public.estimates e ON e.id=p.estimate_id
 JOIN public.estimate_workbenches w ON w.estimate_id=e.id
 WHERE p.id=CASE WHEN split_part(p_path,'/',2) ~ '^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$' THEN split_part(p_path,'/',2)::uuid END
 AND p_path IN (p.estimate_id::text||'/'||p.id::text||'/internal.zip', p.estimate_id::text||'/'||p.id::text||'/customer.zip')
 AND e.archived_at IS NULL AND e.editor_version=2 AND
 CASE WHEN p_operation='read' THEN p.completed_at IS NOT NULL AND
 (public.current_user_can_read_division(e.division,'can_estimate') OR public.current_user_can_read_division(e.division,'can_approve_estimates'))
 WHEN p_operation IN ('put','discard') THEN p.completed_at IS NULL AND p.created_at>now()-interval '30 minutes'
 AND p.created_by=auth.jwt()->>'sub' AND public.current_user_can_edit_division(e.division,'can_estimate')
 AND (p_operation='discard' OR (e.status::text=p.estimate_status AND e.version_number=p.estimate_version AND w.revision=p.save_revision))
 ELSE false END)
$$;
CREATE FUNCTION public.finalize_estimate_package(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.estimate_packages; e public.estimates; rev integer;
BEGIN
 SELECT * INTO p FROM public.estimate_packages WHERE id=p_id AND created_by=auth.jwt()->>'sub' FOR UPDATE;
 IF NOT FOUND OR NOT estimate_package_private.tool_enabled() THEN RAISE EXCEPTION 'Package not available' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM public.estimates WHERE id=p.estimate_id FOR UPDATE;
 SELECT revision INTO rev FROM public.estimate_workbenches WHERE estimate_id=p.estimate_id FOR UPDATE;
 IF e.archived_at IS NOT NULL OR e.editor_version<>2 OR public.current_user_can_edit_division(e.division,'can_estimate') IS NOT TRUE THEN
  RAISE EXCEPTION 'Package not available' USING ERRCODE='42501';
 END IF;
 IF p.completed_at IS NOT NULL THEN RETURN; END IF;
 IF e.status::text IS DISTINCT FROM p.estimate_status OR rev IS DISTINCT FROM p.save_revision OR e.version_number IS DISTINCT FROM p.estimate_version OR p.created_at<now()-interval '30 minutes' THEN
  RAISE EXCEPTION 'Estimate changed. Reopen the draft before packaging.' USING ERRCODE='40001';
 END IF;
 IF (SELECT count(*) FROM storage.objects o WHERE o.bucket_id='estimate-packages-private'
  AND o.name IN (p.estimate_id::text||'/'||p.id::text||'/internal.zip',p.estimate_id::text||'/'||p.id::text||'/customer.zip')
  AND o.metadata->>'mimetype'='application/zip')<>2 THEN
  RAISE EXCEPTION 'Both archives must be stored before finalizing' USING ERRCODE='22023';
 END IF;
 UPDATE public.estimate_packages SET completed_at=now() WHERE id=p.id;
END $$;
REVOKE ALL ON FUNCTION public.estimate_package_object_access(text,text),public.finalize_estimate_package(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.estimate_package_object_access(text,text),public.finalize_estimate_package(uuid) TO authenticated;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('estimate-packages-private','estimate-packages-private',false,41943040,ARRAY['application/zip']);
CREATE POLICY estimate_package_get ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='estimate-packages-private' AND public.estimate_package_object_access(name,'read'));
CREATE POLICY estimate_package_put ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='estimate-packages-private' AND public.estimate_package_object_access(name,'put'));
CREATE POLICY estimate_package_discard ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='estimate-packages-private' AND public.estimate_package_object_access(name,'discard'));
CREATE POLICY estimate_package_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(bucket_id<>'estimate-packages-private' OR public.estimate_package_object_access(name,'read'));
CREATE POLICY estimate_package_put_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(bucket_id<>'estimate-packages-private' OR public.estimate_package_object_access(name,'put'));
CREATE POLICY estimate_package_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING(bucket_id<>'estimate-packages-private' OR public.estimate_package_object_access(name,'discard'));
CREATE POLICY estimate_package_no_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(bucket_id<>'estimate-packages-private') WITH CHECK(bucket_id<>'estimate-packages-private');
CREATE POLICY estimate_package_anon_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon
 USING(bucket_id<>'estimate-packages-private') WITH CHECK(bucket_id<>'estimate-packages-private');
DO $tool_availability$ BEGIN
 IF to_regclass('hq_tool_private.resource_map') IS NOT NULL THEN
  INSERT INTO hq_tool_private.resource_map(resource_kind,resource_name,module_key) VALUES
 ('table','estimate_packages','estimates'),('rpc','finalize_estimate_package','estimates');
  EXECUTE $policy$CREATE POLICY hq_tool_availability ON public.estimate_packages AS RESTRICTIVE FOR ALL TO authenticated,anon
 USING((SELECT hq_tool_private.resource_allowed('table','estimate_packages')))
 WITH CHECK((SELECT hq_tool_private.resource_allowed('table','estimate_packages')))$policy$;
 END IF;
END $tool_availability$;
COMMIT;
