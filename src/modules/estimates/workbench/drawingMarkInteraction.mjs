import {nearestCounter} from './drawingCoverage.mjs';
import {nearestRun} from './linearTakeoff.mjs';

// Measured in CSS pixels, independent of the zoom on the drawing.
export function shouldPanDrawGesture(mode,travel){
 return travel>(mode==='count'?11:6);
}

// Counter symbols are visually distinct and take precedence when drawn on a run.
export function markAtDrawingPoint(visible,x,y,rect,sequence){
 return nearestCounter(visible,x,y,rect,sequence)||nearestRun(visible,x,y,rect)||null;
}
