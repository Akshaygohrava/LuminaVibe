import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from "lucide-react";

const FeedbackContext = createContext(null);

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmInputValue, setConfirmInputValue] = useState("");
  const confirmResolverRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /**
   * Show a sleek top popup toast.
   * @param {string} message - Main message or title
   * @param {"success"|"error"|"info"|"warning"} type
   * @param {{ title?: string, duration?: number }} options
   */
  const showToast = useCallback((message, type = "success", options = {}) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const duration = options.duration ?? (type === "error" ? 4800 : 3400);
    const title = options.title || (type === "success" ? "Success" : type === "error" ? "Error" : type === "warning" ? "Notice" : "Info");

    setToasts((prev) => [...prev.slice(-3), { id, type, title, message, duration }]);

    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  /**
   * Show a beautiful confirmation modal instead of window.confirm / window.prompt.
   * Returns Promise<boolean>.
   */
  const confirm = useCallback((options = {}) => {
    const config = typeof options === "string"
      ? { title: "Please Confirm", message: options }
      : options;

    setConfirmInputValue("");
    setConfirmState({
      title: config.title || "Confirm Action",
      message: config.message || "Are you sure you want to proceed?",
      confirmText: config.confirmText || "Confirm",
      cancelText: config.cancelText || "Cancel",
      danger: config.danger ?? false,
      requireInput: config.requireInput || null,
      inputPlaceholder: config.inputPlaceholder || "",
    });

    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
    });
  }, []);

  const handleConfirmClose = (result) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmState(null);
    setConfirmInputValue("");
    if (resolver) resolver(result);
  };

  // Expose global helpers so even axios interceptors or non-hook code can fire toasts
  useEffect(() => {
    window.showToast = showToast;
    window.showConfirm = confirm;
    return () => {
      if (window.showToast === showToast) delete window.showToast;
      if (window.showConfirm === confirm) delete window.showConfirm;
    };
  }, [showToast, confirm]);

  const inputSatisfied = !confirmState?.requireInput || confirmInputValue.trim() === confirmState.requireInput;

  return (
    <FeedbackContext.Provider value={{ showToast, dismissToast, confirm }}>
      {children}

      {/* TOP TOAST STACK */}
      <div className="lv-toast-stack" role="region" aria-live="polite" aria-label="Notifications">
        {toasts.map((toast) => (
          <div key={toast.id} className={`lv-toast lv-toast-${toast.type}`}>
            <div className="lv-toast-icon">
              {toast.type === "success" && <CheckCircle2 className="size-5" />}
              {toast.type === "error" && <AlertCircle className="size-5" />}
              {toast.type === "warning" && <AlertTriangle className="size-5" />}
              {toast.type === "info" && <Info className="size-5" />}
            </div>
            <div className="lv-toast-body">
              {toast.title && <div className="lv-toast-title">{toast.title}</div>}
              <div className="lv-toast-message">{toast.message}</div>
            </div>
            <button
              type="button"
              className="lv-toast-close"
              onClick={() => dismissToast(toast.id)}
              aria-label="Close notification"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>

      {/* BEAUTIFUL CONFIRM MODAL */}
      {confirmState && (
        <div
          className="lv-confirm-overlay"
          onClick={() => handleConfirmClose(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="lv-confirm-panel" onClick={(e) => e.stopPropagation()}>
            <div className={`lv-confirm-icon-badge ${confirmState.danger ? "danger" : "normal"}`}>
              {confirmState.danger ? (
                <AlertTriangle className="size-6" />
              ) : (
                <Info className="size-6" />
              )}
            </div>
            <h3 className="lv-confirm-title">{confirmState.title}</h3>
            <p className="lv-confirm-message">{confirmState.message}</p>

            {confirmState.requireInput && (
              <div className="lv-confirm-input-wrap">
                <input
                  type="text"
                  className="lv-confirm-input"
                  placeholder={confirmState.inputPlaceholder || `Type "${confirmState.requireInput}" to confirm`}
                  value={confirmInputValue}
                  onChange={(e) => setConfirmInputValue(e.target.value)}
                  autoFocus
                />
              </div>
            )}

            <div className="lv-confirm-actions">
              <button
                type="button"
                className="lv-confirm-btn cancel"
                onClick={() => handleConfirmClose(false)}
              >
                {confirmState.cancelText}
              </button>
              <button
                type="button"
                className={`lv-confirm-btn ${confirmState.danger ? "danger" : "primary"}`}
                disabled={!inputSatisfied}
                onClick={() => handleConfirmClose(true)}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    return {
      showToast: (msg, type, opts) => window.showToast?.(msg, type, opts),
      dismissToast: () => {},
      confirm: (opts) => (window.showConfirm ? window.showConfirm(opts) : Promise.resolve(false)),
    };
  }
  return ctx;
}
