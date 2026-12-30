import { useRef, useCallback, useEffect, useState } from 'react';
import { useI18n } from '../../i18n/i18n';

interface DialogShellProps {
  title: string;
  onClose: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  style?: React.CSSProperties;
  footer?: React.ReactNode;
}

export function DialogShell({
  title,
  onClose,
  onSubmit,
  submitLabel,
  cancelLabel,
  children,
  className,
  bodyClassName,
  style,
  footer,
}: DialogShellProps) {
  const { t } = useI18n();
  // ── Drag support ──
  const dialogRef = useRef<HTMLDivElement>(null);
  const dragState = useRef({ isDragging: false, offsetX: 0, offsetY: 0 });
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);

  const handleHeaderMouseDown = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.dialog-close-btn')) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    dragState.current = {
      isDragging: true,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    if (!position) {
      setPosition({ x: rect.left, y: rect.top });
    }
    e.preventDefault();
  }, [position]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragState.current.isDragging) return;
      setPosition({
        x: e.clientX - dragState.current.offsetX,
        y: e.clientY - dragState.current.offsetY,
      });
    };
    const handleMouseUp = () => {
      dragState.current.isDragging = false;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  // ── Escape closes the dialog (same contract as the backstage) ──
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // An IME uses Escape to cancel its candidate list, and an open <select>
      // popup uses it to close itself — neither should close the dialog.
      if (e.isComposing) return;
      if (document.activeElement instanceof HTMLSelectElement) return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const [shake, setShake] = useState(false);
  const justFocused = useRef(false);

  // Suppress shake/beep when the click is just bringing the window into focus
  useEffect(() => {
    const onBlur = () => { justFocused.current = true; };
    const onFocus = () => {
      // The focus event fires before the click, so keep the flag briefly
      setTimeout(() => { justFocused.current = false; }, 300);
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const handleOverlayClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      if (justFocused.current) return; // Window was just activated, ignore
      setShake(true);
      setTimeout(() => setShake(false), 200);
    }
  }, []);

  const blockEvent = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, []);

  const positionStyle: React.CSSProperties | undefined = position
    ? { position: 'fixed', left: position.x, top: position.y }
    : undefined;

  return (
    <div className="dialog-overlay" onClick={handleOverlayClick} onMouseDown={blockEvent} onDoubleClick={blockEvent}>
      <div
        ref={dialogRef}
        className={`${className ? `dialog ${className}` : 'dialog'}${shake ? ' dialog-shake' : ''}`}
        style={{ ...style, ...positionStyle }}
      >
        <div className="dialog-header" onMouseDown={handleHeaderMouseDown}>
          <span className="dialog-header-title">{title}</span>
          <button className="dialog-close-btn" onClick={onClose}>&times;</button>
        </div>
        <div className={bodyClassName ?? 'dialog-body'}>
          {children}
        </div>
        {footer !== undefined ? footer : (
          <div className="dialog-footer">
            <button className="btn" onClick={onClose}>
              {cancelLabel ?? t('dialog.cancel')}
            </button>
            {onSubmit && (
              <button className="oa-button oa-button--primary btn btn-primary" onClick={onSubmit}>
                {submitLabel ?? t('dialog.save')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
