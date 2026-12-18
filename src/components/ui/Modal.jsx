import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import Button, { cn } from './Button';

const sizeClassNames = {
  xxs: 'max-w-[20rem]',
  xs: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

const Modal = ({ isOpen, onClose, title, children, footer, size = 'md', className: modalClassName, placement = 'responsive' }) => {
  const backdropZ = modalClassName || 'z-50';
  const isCentered = placement === 'center';

  React.useEffect(() => {
    if (!isOpen || typeof document === 'undefined' || typeof window === 'undefined') return undefined;

    const body = document.body;
    const scrollY = window.scrollY;
    const computedPaddingRight = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    const previousStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };

    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;

    return () => {
      Object.entries(previousStyles).forEach(([property, value]) => {
        body.style[property] = value;
      });
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className={cn('fixed inset-0 bg-black/70 backdrop-blur-sm', backdropZ)}
          />
          <div className={cn(
            'pointer-events-none fixed inset-0 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4',
            isCentered ? 'items-center' : 'items-end sm:items-center',
            backdropZ
          )}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className={cn(
                'premium-card-premium pointer-events-auto flex max-h-[92vh] w-full flex-col overflow-hidden rounded-[1.6rem] sm:max-h-[90vh] sm:rounded-[var(--radius-2xl)]',
                sizeClassNames[size] || sizeClassNames.md
              )}
            >
              <div className="flex items-center justify-between gap-3 border-b border-[color:rgb(var(--color-border-rgb)/0.9)] px-4 py-4 sm:p-6">
                <h3 className="min-w-0 text-base font-semibold text-[var(--color-text)] sm:text-lg">
                  {title}
                </h3>
                <Button variant="ghost" size="icon" onClick={onClose}>
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="overflow-y-auto px-4 py-4 sm:p-6">
                {children}
              </div>

              {footer && (
                <div className="border-t border-[color:rgb(var(--color-border-rgb)/0.9)] bg-[color:rgb(var(--color-elevated-rgb)/0.72)] px-4 py-4 sm:rounded-b-[var(--radius-2xl)] sm:p-6">
                  {footer}
                </div>
              )}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
};

export default Modal;
