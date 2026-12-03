import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  // Contenido debajo del mensaje (el resumen de un documento antes de contabilizarlo).
  children?: ReactNode;
  // wide: para un contenido con tabla.
  size?: 'default' | 'wide';
  // Confirmar deshabilitado mientras falta un dato del contenido (el motivo de un rechazo).
  confirmDisabled?: boolean;
}

const confirmValue = 'confirm';

// Confirmación modal sobre <dialog> nativo con showModal(): el navegador aporta la página
// inerte, la contención del foco, Esc y la devolución del foco al cerrar. El foco inicial va
// a la acción segura (cancelar), como el botón por defecto de los popups de SAP.
export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel, onConfirm, onCancel, children, size = 'default', confirmDisabled = false }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();
  const latest = useRef({ onConfirm, onCancel });

  useLayoutEffect(() => {
    latest.current = { onConfirm, onCancel };
  });

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog === null) {
      return;
    }

    if (open && !dialog.open) {
      dialog.returnValue = '';
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={size === 'wide' ? 'confirm-dialog confirm-dialog-wide' : 'confirm-dialog'}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onClose={(event) => {
        // Esc y el gesto de volver cierran sin valor: cuentan como cancelar.
        const confirmed = event.currentTarget.returnValue === confirmValue;
        event.currentTarget.returnValue = '';

        if (confirmed) {
          latest.current.onConfirm();
        } else {
          latest.current.onCancel();
        }
      }}
    >
      <h1 id={titleId} className="border-b border-border bg-surface-alt px-4 py-2 text-sm font-semibold">
        {title}
      </h1>
      <p id={messageId} className="px-4 py-3">
        {message}
      </p>
      {children !== undefined && <div className="max-h-[60dvh] overflow-auto px-4 pb-3">{children}</div>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-2">
        <Button
          disabled={confirmDisabled}
          onClick={() => {
            dialogRef.current?.close(confirmValue);
          }}
        >
          {confirmLabel}
        </Button>
        <Button
          ref={cancelRef}
          variant="primary"
          onClick={() => {
            dialogRef.current?.close();
          }}
        >
          {cancelLabel}
        </Button>
      </div>
    </dialog>
  );
}
