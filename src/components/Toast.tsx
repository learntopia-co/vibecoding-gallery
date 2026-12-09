import { Icon } from './Icon';

export interface ToastState {
  id: number;
  message: string;
  tone?: 'success' | 'error';
  action?: {
    label: string;
    run: () => void;
  };
}

interface ToastProps {
  toast: ToastState;
  onClose: () => void;
}

export function Toast({ toast, onClose }: ToastProps) {
  const error = toast.tone === 'error';

  return (
    <div
      className={`toast${error ? ' is-error' : ''}`}
      role={error ? 'alert' : 'status'}
      aria-live={error ? 'assertive' : 'polite'}
    >
      <span className="toast-icon" aria-hidden="true">
        <Icon name={error ? 'alert' : 'check'} size={12} strokeWidth={2.4} />
      </span>
      <span className="toast-text">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action?.run();
            onClose();
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}
