// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceStatus } from '../src/components/service-status';
import { getHealth } from '../src/services/api';

vi.mock('../src/services/api', () => ({ getHealth: vi.fn() }));

const health = { status: 'ok' as const, version: '0.1.0', environment: 'test' };

describe('ServiceStatus', () => {
  beforeEach(() => vi.mocked(getHealth).mockReset());
  afterEach(() => cleanup());

  it('shows Checking and then Healthy, with explicit manual refresh', async () => {
    let finish!: (value: typeof health) => void;
    vi.mocked(getHealth).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    render(<ServiceStatus />);

    expect(screen.getByText('Service Status')).toBeTruthy();
    expect(screen.getByText('Checking')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Refresh service status: Checking' }) as HTMLButtonElement).disabled).toBe(true);

    finish(health);
    expect(await screen.findByText('Healthy')).toBeTruthy();
    expect(screen.getByText('Version')).toBeTruthy();
    expect(screen.getByText('0.1.0')).toBeTruthy();
    expect(getHealth).toHaveBeenCalledTimes(1);

    vi.mocked(getHealth).mockResolvedValueOnce(health);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh service status: Healthy' }));
    expect(await screen.findByText('Healthy')).toBeTruthy();
    expect(getHealth).toHaveBeenCalledTimes(2);
  });

  it('shows Unavailable and recovers only after user retry', async () => {
    vi.mocked(getHealth).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(health);
    render(<ServiceStatus />);

    expect(await screen.findByText('Unavailable')).toBeTruthy();
    expect(getHealth).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh service status: Unavailable' }));
    expect(await screen.findByText('Healthy')).toBeTruthy();
    expect(getHealth).toHaveBeenCalledTimes(2);
  });
});
