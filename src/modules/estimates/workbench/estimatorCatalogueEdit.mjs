const crossDepartmentRoles=new Set(['Developer','Director','Manager']);
export function canEditEstimatorMaterial(permissions,personal,material,division){
 return !personal&&permissions?.canEditCatalog===true&&Boolean(material?.id&&material.updated_at)
  &&(crossDepartmentRoles.has(permissions.role)||Boolean(permissions.division&&permissions.division===(material.division||division)));
}

// Edits from the catalogue are separate from stock reviews and work-item overrides.
export function prepareEstimatorCatalogueEdit(material,values){
 if(!material?.id||!material.updated_at)throw Error('Reload the catalogue item before saving.');
 const {stock,...catalogueValues}=values;
 if(catalogueValues.unit!==(material.unit_of_measure||material.unit))throw Error('The catalogue unit cannot be changed here.');
 return {...catalogueValues,stock:{}};
}
