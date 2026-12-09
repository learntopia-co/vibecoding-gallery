import { Modal } from './Modal';
import { Icon } from './Icon';

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  state: ConfirmState;
  onClose: () => void;
}

export function ConfirmDialog({ state, onClose }: ConfirmDialogProps) {
  const danger = state.tone === 'danger';

  return (
    <Modal onClose={onClose} className="confirm-panel" labelledBy="confirm-title">
      <div className={`confirm-icon${danger ? ' danger' : ''}`} aria-hidden="true">
        <Icon name={danger ? 'trash' : 'restore'} size={18} />
      </div>
      <h2 id="confirm-title">{state.title}</h2>
      <p className="confirm-message">{state.message}</p>
      <div className="confirm-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose} autoFocus>
          취소
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          onClick={() => {
            state.onConfirm();
            onClose();
          }}
        >
          {state.confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
