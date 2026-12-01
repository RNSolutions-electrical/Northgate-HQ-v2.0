export function WorkspaceLoading({ label = 'Loading data…', centered = false }) {
  return (
    <div className={centered ? 'ng-load-center' : undefined}>
      <div className="ng-load-status" role="status">
        <span>{label}</span>
        <span className="ng-load-track" aria-hidden="true" />
      </div>
    </div>
  );
}
