// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadReport } from '../src/services/api';

describe('report download browser utility', () => {
  let clickedFileName = '';
  let clickedHref = '';

  beforeEach(() => {
    clickedFileName = '';
    clickedHref = '';
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn().mockReturnValue('blob:report') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(this: HTMLAnchorElement) {
      clickedFileName = this.download;
      clickedHref = this.href;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses the server filename and revokes the temporary URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('pdf-bytes', {
      status: 200,
      headers: { 'content-disposition': 'attachment; filename="server-report.pdf"' },
    })));

    await downloadReport('rg-report', 'pdf');

    expect(clickedFileName).toBe('server-report.pdf');
    expect(clickedHref).toBe('blob:report');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:report');
  });

  it('uses the comparison ID fallback when the server omits a filename', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 200 })));

    await downloadReport('rg/fallback', 'json');

    expect(clickedFileName).toBe('rg/fallback.json');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:report');
  });
});
