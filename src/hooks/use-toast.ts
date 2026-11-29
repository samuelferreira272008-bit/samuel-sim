import * as React from "react";
import { toast as sonnerToast } from "sonner";
import type { ToastActionElement, ToastProps } from "@/components/ui/toast";

type ToasterToast = ToastProps & {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: ToastActionElement;
};

type Toast = Omit<ToasterToast, "id">;

/**
 * Unified toast bridge: routes legacy use-toast calls into the single root Sonner instance
 * so there is only one mounted <Toaster /> across the platform.
 */
function toast({ title, description, variant }: Toast) {
  const message = title ?? description ?? "";
  const desc = title && description ? description : undefined;
  const id =
    variant === "destructive"
      ? sonnerToast.error(message, desc ? { description: desc } : undefined)
      : sonnerToast(message, desc ? { description: desc } : undefined);

  const strId = String(id);
  return {
    id: strId,
    dismiss: () => sonnerToast.dismiss(id),
    update: (next: ToasterToast) => {
      const nextMsg = next.title ?? next.description ?? "";
      const nextDesc = next.title && next.description ? next.description : undefined;
      if (next.variant === "destructive") {
        sonnerToast.error(nextMsg, { id, ...(nextDesc ? { description: nextDesc } : {}) });
      } else {
        sonnerToast(nextMsg, { id, ...(nextDesc ? { description: nextDesc } : {}) });
      }
    },
  };
}

function useToast() {
  const toasts = React.useMemo<ToasterToast[]>(() => [], []);
  return {
    toasts,
    toast,
    dismiss: (toastId?: string) => sonnerToast.dismiss(toastId),
  };
}

export { useToast, toast };
