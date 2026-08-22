// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { ImageField } from '../src/components/image-field';

describe('ImageField', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:preview') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  });
  afterEach(() => cleanup());

  it('validates type and size before accepting a file', async () => {
    const onChange = vi.fn();
    render(<ImageField label="Current screenshot" onChange={onChange} accept="image/png" allowedMimeTypes={['image/png']} maxSizeBytes={5} />);
    const input = screen.getByLabelText('Current screenshot');

    fireEvent.change(input, { target: { files: [new File(['bad'], 'bad.txt', { type: 'text/plain' })] } });
    expect(screen.getByText('Unsupported file type. Choose image/png.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { files: [new File(['123456'], 'large.png', { type: 'image/png' })] } });
    expect(screen.getByText('File is too large. Maximum size is 5 B.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows a preview and supports replacing and removing the selected image', async () => {
    render(<ImageHarness />);
    const first = new File(['one'], 'first.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Current screenshot'), first);
    expect(screen.getByAltText('Current screenshot preview')).toBeTruthy();
    expect(screen.getByText('first.png')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Replace image' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    expect(screen.queryByAltText('Current screenshot preview')).toBeNull();
    expect(screen.getByRole('button', { name: 'Choose image' })).toBeTruthy();
  });

  it('rejects multiple dropped screenshots', () => {
    render(<ImageHarness />);
    const dropzone = screen.getByText('Drag and drop one screenshot here, or choose a file.').parentElement!;
    fireEvent.drop(dropzone, { dataTransfer: { files: [
      new File(['one'], 'one.png', { type: 'image/png' }),
      new File(['two'], 'two.png', { type: 'image/png' }),
    ] } });
    expect(screen.getByText('Choose exactly one screenshot at a time.')).toBeTruthy();
  });
});

function ImageHarness() {
  const [file, setFile] = useState<File>();
  return <ImageField label="Current screenshot" file={file} onChange={setFile} accept="image/png" allowedMimeTypes={['image/png']} maxSizeBytes={100} />;
}
