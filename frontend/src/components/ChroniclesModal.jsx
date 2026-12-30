import { useEffect, useId, useRef } from 'react';
import '../styles/ChroniclesModal.scss';

// Montar de forma condicional mientras la ventana esté abierta.
export default function ChroniclesModal({ title, children, footer, onClose, onSubmit, busy = false, dismissible = true, size = 'normal', className = '' }) {
    const ref = useRef(null);
    const titleId = useId();
    useEffect(() => {
        const dialog = ref.current;
        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        if (!dialog.open) dialog.showModal();
        document.body.style.overflow = 'hidden';
        return () => {
            if (dialog.open) dialog.close();
            document.body.style.overflow = previousOverflow;
            if (previousFocus?.isConnected) previousFocus.focus();
        };
    }, []);
    const close = () => { if (!busy && dismissible) onClose(); };
    const Shell = onSubmit ? 'form' : 'div';
    return (
        <dialog ref={ref} className={`chronicles-modal chronicles-modal--${size} ${className}`}
            aria-labelledby={titleId}
            onCancel={e => { e.preventDefault(); close(); }}
            onClick={e => { if (e.target === e.currentTarget) close(); }}>
            <Shell className="chronicles-modal-shell" onSubmit={onSubmit}>
                <header className="chronicles-modal-header">
                    <h3 id={titleId}>{title}</h3>
                    {dismissible && <button type="button" className="chronicles-modal-close" aria-label="Cerrar ventana" disabled={busy} onClick={close}>×</button>}
                </header>
                <div className="chronicles-modal-body">
                    {onSubmit ? <fieldset disabled={busy}>{children}</fieldset> : children}
                </div>
                {footer && <footer className="chronicles-modal-footer">{footer}</footer>}
            </Shell>
        </dialog>
    );
}
