import { describe, expect, it, vi } from 'vitest';
import { moveSearchDialog } from './search-dialog.js';

describe('search dialog portal', () => {
  it('moves the dialog to the target and does not append it twice', () => {
    const host = { append: vi.fn() };
    const body = { append: vi.fn() };
    let parent: unknown = host;
    body.append.mockImplementation(() => {
      parent = body;
    });
    const dialog = {
      get parentElement() {
        return parent;
      },
    } as unknown as HTMLDialogElement;

    moveSearchDialog(dialog, body as unknown as HTMLElement);
    expect(body.append).toHaveBeenCalledTimes(1);
    expect(body.append).toHaveBeenCalledWith(dialog);
    expect(parent).toBe(body);

    moveSearchDialog(dialog, body as unknown as HTMLElement);
    expect(body.append).toHaveBeenCalledTimes(1);

    moveSearchDialog(dialog, host as unknown as HTMLElement);
    expect(host.append).toHaveBeenCalledTimes(1);
    expect(host.append).toHaveBeenCalledWith(dialog);
  });
});
