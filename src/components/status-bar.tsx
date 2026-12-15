export interface Status {
  text: string;
  /** 0 to 1. Present only while a file is being prepared. */
  progress?: number;
  isError?: boolean;
}

export function StatusBar({ status, onCancel }: { status: Status | null; onCancel?: () => void }) {
  return (
    <div class="status-area" role="status">
      {status && (
        <div class={status.isError ? "status error" : "status"}>
          <span class="status-text">{status.text}</span>
          {status.progress !== undefined && (
            <div class="bar">
              <i style={{ width: `${status.progress * 100}%` }} />
            </div>
          )}
          {onCancel && (
            <button type="button" class="button cancel" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
}
