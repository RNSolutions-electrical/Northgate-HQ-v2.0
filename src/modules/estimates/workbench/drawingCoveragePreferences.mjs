import {COVERAGE_COLORS,COUNTER_SHAPES,COUNTER_SIZES} from './drawingCoverage.mjs';

export const DRAWING_COVERAGE_PREFS_EVENT='hq:drawing-coverage-prefs-changed';
export const DEFAULT_DRAWING_COVERAGE_PREFS=Object.freeze({
 showRibbon:true,
 ribbonCollapsed:false,
 rightClickWheel:false,
 keepToolsAbove:false,
 favorites:Object.freeze(['save','totals']),
 defaultColor:COVERAGE_COLORS[0],
 defaultCounterShape:'Circle',
 defaultCounterSize:'Medium',
});

export function drawingCoveragePreferencesKey(actorId){
 return typeof actorId==='string'&&actorId.trim()?`hq:drawing-coverage-prefs:v1:${encodeURIComponent(actorId)}`:null;
}

export function normalizeDrawingCoveragePreferences(candidate){
 const source=candidate&&typeof candidate==='object'?candidate:{};
 const favorites=Array.isArray(source.favorites)?
  [...new Set(source.favorites.filter(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(id)))].slice(0,32):[...DEFAULT_DRAWING_COVERAGE_PREFS.favorites];
 return {
  showRibbon:typeof source.showRibbon==='boolean'?source.showRibbon:DEFAULT_DRAWING_COVERAGE_PREFS.showRibbon,
  ribbonCollapsed:typeof source.ribbonCollapsed==='boolean'?source.ribbonCollapsed:DEFAULT_DRAWING_COVERAGE_PREFS.ribbonCollapsed,
  rightClickWheel:typeof source.rightClickWheel==='boolean'?source.rightClickWheel:DEFAULT_DRAWING_COVERAGE_PREFS.rightClickWheel,
  keepToolsAbove:typeof source.keepToolsAbove==='boolean'?source.keepToolsAbove:DEFAULT_DRAWING_COVERAGE_PREFS.keepToolsAbove,
  favorites,
  defaultColor:COVERAGE_COLORS.includes(source.defaultColor)?source.defaultColor:DEFAULT_DRAWING_COVERAGE_PREFS.defaultColor,
  defaultCounterShape:COUNTER_SHAPES.includes(source.defaultCounterShape)?source.defaultCounterShape:DEFAULT_DRAWING_COVERAGE_PREFS.defaultCounterShape,
  defaultCounterSize:Object.hasOwn(COUNTER_SIZES,source.defaultCounterSize)?source.defaultCounterSize:DEFAULT_DRAWING_COVERAGE_PREFS.defaultCounterSize,
 };
}

export function readDrawingCoveragePreferences(storage,key){
 if(!key)return normalizeDrawingCoveragePreferences();
 try{return normalizeDrawingCoveragePreferences(JSON.parse(storage?.getItem(key)??'null'));}
 catch{return normalizeDrawingCoveragePreferences();}
}

export function writeDrawingCoveragePreferences(storage,key,value){
 if(!storage||!key)return false;
 try{
  storage.setItem(key,JSON.stringify(normalizeDrawingCoveragePreferences(value)));
  return true;
 }catch{return false;}
}
