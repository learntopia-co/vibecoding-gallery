import { Icon } from './Icon';

export interface ToastState {
  id: number;
  message: string;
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
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast-icon" aria-hidden="true">
        <Icon name="check" size={12} strokeWidth={2.4} />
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
