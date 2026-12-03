export async function saveCatalogueVisibility(db,material,enabled,reason){
 const note=String(reason??'').trim();
 if(!note||note.length>500)throw Error('Enter a reason of 1–500 characters.');
 const {data,error}=await db.rpc('set_catalogue_material_estimate_visibility',{
  p_item_id:material.id,p_expected_updated_at:material.updated_at,p_enabled:enabled,p_reason:note,
 });
 if(error)throw error;
 if(!data||data.id!==material.id||data.estimating_enabled!==enabled)throw Error('Catalogue change was not confirmed. Refresh before trying again.');
 return data;
}
