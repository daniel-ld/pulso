// Release the browser's modal layer before updating React state.
export function dismissDialog(
  dialog: HTMLDialogElement | null,
  onDismiss: () => void,
) {
  if (!dialog?.open) return;
  dialog.close();
  onDismiss();
}
