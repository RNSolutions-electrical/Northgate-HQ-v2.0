-- Edit a real existing item even when the imported timestamp is SQL NULL.
-- No item data is changed by this migration.
BEGIN;
CREATE FUNCTION public.update_existing_catalogue_material(
 p_request_id uuid,p_item_id uuid,p_division text,p_values jsonb,p_expected_updated_at timestamptz
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE actor text:=auth.jwt()->>'sub'; material_division text;
BEGIN
 IF nullif(btrim(actor),'') IS NULL OR p_request_id IS NULL OR p_item_id IS NULL THEN
  RAISE EXCEPTION 'Catalogue edit unavailable' USING ERRCODE='42501';
 END IF;
 -- Same lock order as the shared save. Hold a row lock until its audited save
 -- finishes so a missing or concurrently deleted item can never be created here.
 PERFORM pg_advisory_xact_lock(hashtextextended('catalogue-save:'||actor||':'||p_request_id::text,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_item_id::text,0));
 SELECT i.division INTO material_division
 FROM public.items i WHERE i.id=p_item_id AND i.is_active AND NOT i.is_archived AND i.estimating_enabled
 FOR UPDATE;
 IF NOT FOUND OR public.current_user_can_edit_division(coalesce(material_division,p_division),'can_edit_catalog') IS NOT TRUE THEN
  RAISE EXCEPTION 'This catalogue item cannot be edited. Refresh or check your access.' USING ERRCODE='42501';
 END IF;
 RETURN public.save_full_material_catalogue(p_request_id,p_item_id,p_division,p_values,p_expected_updated_at);
END;
$$;
REVOKE ALL ON FUNCTION public.update_existing_catalogue_material(uuid,uuid,text,jsonb,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_existing_catalogue_material(uuid,uuid,text,jsonb,timestamptz) TO authenticated;
-- Archive only from estimating, retaining inventory and historical references.
CREATE FUNCTION public.set_catalogue_material_estimate_visibility(
 p_item_id uuid,p_expected_updated_at timestamptz,p_enabled boolean,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE actor text:=auth.jwt()->>'sub'; prior public.items; saved public.items; reason text:=btrim(p_reason);
BEGIN
 IF nullif(btrim(actor),'') IS NULL OR p_item_id IS NULL OR p_enabled IS NULL
  OR coalesce(length(reason),0) NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'Select a material and enter a reason up to 500 characters';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_item_id::text,0));
 SELECT * INTO prior FROM public.items i WHERE i.id=p_item_id AND i.is_active AND NOT i.is_archived FOR UPDATE;
 IF NOT FOUND OR public.current_user_can_edit_division(prior.division,'can_edit_catalog') IS NOT TRUE
  OR public.current_user_can_edit_division(prior.division,'can_archive_records') IS NOT TRUE THEN
  RAISE EXCEPTION 'Archive permission is required for this material' USING ERRCODE='42501';
 END IF;
 IF prior.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Material changed. Refresh before continuing' USING ERRCODE='40001'; END IF;
 IF prior.estimating_enabled=p_enabled THEN RAISE EXCEPTION 'The material already has that catalogue status'; END IF;
 IF NOT p_enabled AND EXISTS(
  SELECT 1 FROM public.assembly_items ai JOIN public.assemblies a ON a.id=ai.assembly_id
  WHERE ai.item_id=p_item_id AND ai.archived_at IS NULL AND a.archived_at IS NULL AND a.is_library_item
 ) THEN RAISE EXCEPTION 'This material belongs to a saved assembly. Replace it in the assembly before archiving'; END IF;
 UPDATE public.items SET estimating_enabled=p_enabled,updated_at=clock_timestamp() WHERE id=p_item_id RETURNING * INTO saved;
 -- Catalogue recalculation triggers must not cause a price or labor edit.
 IF ROW(prior.price_per_unit,prior.estimating_price_per_unit,prior.price_confirmed,prior.labor_rate_hrs,prior.neca_labor_input,prior.inventory_price_per_unit)
 IS DISTINCT FROM ROW(saved.price_per_unit,saved.estimating_price_per_unit,saved.price_confirmed,saved.labor_rate_hrs,saved.neca_labor_input,saved.inventory_price_per_unit) THEN
  RAISE EXCEPTION 'Resolve this material’s pricing or labor settings before changing its catalogue visibility';
 END IF;
 INSERT INTO public.change_logs(user_id,user_name,table_name,record_id,action,before_data,after_data,note)
 VALUES(actor,public.change_order_actor(),'items',saved.id::text,'update',jsonb_build_object('estimating_enabled',prior.estimating_enabled),jsonb_build_object('estimating_enabled',saved.estimating_enabled),reason);
 RETURN to_jsonb(saved)||jsonb_build_object('item_aliases',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM public.item_aliases a WHERE a.item_id=saved.id),'[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.set_catalogue_material_estimate_visibility(uuid,timestamptz,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_catalogue_material_estimate_visibility(uuid,timestamptz,boolean,text) TO authenticated;
COMMIT;
