import { Modal, Button } from './ui';

export const ConfirmDialog = ({
  open,
  title = 'Confirm Action',
  message = 'Are you sure you want to continue?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
}) => (
  <Modal
    open={open}
    onClose={loading ? undefined : onCancel}
    title={title}
    maxWidth="max-w-md"
    footer={
      <>
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          variant={destructive ? 'danger' : 'primary'}
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </>
    }
  >
    <div className="flex flex-col gap-gutter-md">
      <p className="text-body-md text-on-surface-variant">{message}</p>
      {children}
    </div>
  </Modal>
);

export default ConfirmDialog;
