const crossDepartmentRoles=new Set(['Developer','Director','Manager']);
export const catalogueDepartments=['Electrical','Construction','Admin'];
export function editableCatalogueDepartments(permissions,personal=false){
 if(personal||permissions?.canEditCatalog!==true)return [];
 return crossDepartmentRoles.has(permissions.role)?catalogueDepartments:catalogueDepartments.filter(department=>department===permissions.division);
}
export const hasCatalogueVersion=material=>material?.updated_at===null||typeof material?.updated_at==='string'&&Boolean(material.updated_at.trim());
export function canEditEstimatorMaterial(permissions,personal,material,division){
 return !personal&&permissions?.canEditCatalog===true&&Boolean(material?.id&&hasCatalogueVersion(material))
  &&(crossDepartmentRoles.has(permissions.role)||Boolean(permissions.division&&permissions.division===(material.division||division)));
}

// Edits from the catalogue are separate from stock reviews and work-item overrides.
export function prepareEstimatorCatalogueEdit(material,values){
 if(!material?.id||!hasCatalogueVersion(material))throw Error('Reload the catalogue item before saving.');
 const {stock,...catalogueValues}=values;
 if(!material.unit_of_measure&&Object.hasOwn(material,'unit_of_measure'))throw Error('This material is missing its catalogue unit. Set the unit in Inventory before editing here.');
 if(catalogueValues.unit!==(material.unit_of_measure||material.unit))throw Error('The catalogue unit cannot be changed here.');
 return {...catalogueValues,stock:{}};
}

export function prepareEstimatorCatalogueCreate(values){
 const {stock,...catalogueValues}=values;
 return {...catalogueValues,stock:{}};
}
export function canArchiveEstimatorMaterial(permissions,personal,material,division){
 return permissions?.canArchiveRecords===true&&canEditEstimatorMaterial(permissions,personal,material,division);
}
