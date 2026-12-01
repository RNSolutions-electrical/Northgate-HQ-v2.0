import React from 'react';

export function FieldHelp({label,children}){
 return <details className="estimate-field-help">
  <summary aria-label={'About '+label} title={children}>ⓘ</summary>
  <div className="estimate-field-help__text">{children}</div>
 </details>;
}
