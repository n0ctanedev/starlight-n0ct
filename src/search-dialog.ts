/** Move the search modal into the target element when it needs to escape its navbar context. */
export function moveSearchDialog(
  dialog: HTMLDialogElement,
  target: Pick<HTMLElement, 'append'>,
): void {
  if (dialog.parentElement !== target) target.append(dialog);
}
