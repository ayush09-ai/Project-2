import { useEffect } from "react";

function Modal({ show, title, onClose, children, footer, size, disableClose = false }) {
  useEffect(() => {
    if (!show) return;

    document.body.classList.add("modal-open");

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !disableClose) {
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("modal-open");
    };
  }, [show, disableClose, onClose]);

  if (!show) {
    return null;
  }

  const dialogClass = `modal-dialog modal-dialog-scrollable${size === "lg" ? " modal-lg" : ""}`;

  return (
    <>
      <div className="modal-backdrop fade show" />
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className={dialogClass}>
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title" id="modal-title">
                {title}
              </h5>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                onClick={() => {
                  if (!disableClose) {
                    onClose?.();
                  }
                }}
                disabled={disableClose}
              />
            </div>
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-footer">{footer}</div>}
          </div>
        </div>
      </div>
    </>
  );
}

export default Modal;
