import React, { useEffect, useRef } from 'react';

// Native modal dialog: top layer, inert background, Tab containment, Escape and backdrop close.
export default function HarborDialog({ label, onClose, children, className = '', ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`pioneer-harbor-dialog ${className}`}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      {...rest}
    >
      {children}
    </dialog>
  );
}
