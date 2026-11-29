export function dismissDialog(
  dialog: HTMLDialogElement | null,
  onDismiss: () => void,
) {
  if (!dialog?.open || dialog.dataset.closing) return;
  if (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !dialog.animate
  ) {
    onDismiss();
    return;
  }

  dialog.dataset.closing = "true";
  const motion = dialog.animate(
    [
      { opacity: 1, transform: "translateY(0) scale(1)" },
      { opacity: 0, transform: "translateY(6px) scale(.99)" },
    ],
    { duration: 150, easing: "ease-in", fill: "forwards" },
  );
  void motion.finished
    .catch(() => {})
    .then(() => {
      if (dialog.isConnected && dialog.open) onDismiss();
    });
}
