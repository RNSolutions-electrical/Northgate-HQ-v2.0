import React from 'react';
import {Boxes,ChartBar,Copy,Eye,FileText,FolderOpen,Hand,Hash,Highlighter,LayoutGrid,LibraryBig,ListChecks,ListPlus,Maximize,Monitor,MousePointer2,Move,PanelTopClose,PanelTopOpen,PenLine,Redo2,RefreshCw,Ruler,Save,Settings,Square,Trash2,Undo2,Wrench} from 'lucide-react';

const glyphs={
 files:FolderOpen,tools:Wrench,catalog:LibraryBig,assemblies:Boxes,view:Eye,
 settings:Settings,collapse:PanelTopClose,expand:PanelTopOpen,
 save:Save,'save-all':Copy,'save-drawing-marks':Save,refresh:RefreshCw,'refresh-all':RefreshCw,
 'standard-catalogue':ListChecks,'full-catalogue':LibraryBig,packages:FolderOpen,'new-work':ListPlus,
 'open-drawings':Monitor,'open-assemblies':Monitor,install:Monitor,
 estimate:FileText,drawings:LayoutGrid,legacy:FileText,preview:Eye,
 pan:Hand,rectangle:Square,highlight:Highlighter,count:Hash,select:MousePointer2,linear:Ruler,'select-run':MousePointer2,
 fit:Maximize,undo:Undo2,redo:Redo2,'item-counters':ListChecks,totals:ChartBar,edit:PenLine,move:Move,delete:Trash2,
};

export default function RibbonGlyph({id}){
 const Icon=glyphs[id];
 return Icon?<Icon className="estimator-ribbon-glyph" size={15} strokeWidth={1.9} aria-hidden="true" focusable="false"/>:null;
}
