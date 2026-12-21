import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../App';
import { api, PortalRequest } from '../api';

vi.mock('../api', () => ({
  api: {
    list: vi.fn().mockResolvedValue([]),
    get: vi.fn(),
    requestTypes: {
      list: vi.fn().mockResolvedValue([])
    },
    create: vi.fn()
  }
}));

const mockedApi = vi.mocked(api, true);
const firstRequest: PortalRequest = {
  id: 'first', kind: 'Access', requestTypeId: 'type-1', requestTypeName: 'VPN',
  title: 'VPN access', description: 'Access for remote work', status: 'UnderReview',
  requesterId: 'employee-1', createdAt: '2026-12-21T10:00:00Z'
};
const secondRequest: PortalRequest = {
  ...firstRequest, id: 'second', title: 'Other request', description: 'Other details'
};

describe('App', () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    mockedApi.list.mockResolvedValue([]);
    mockedApi.requestTypes.list.mockResolvedValue([]);
  });

  it('navigates to the admin request-types page and back', async () => {
    render(<App />);
    await waitFor(() => expect(mockedApi.list).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /manage request types/i }));
    expect(await screen.findByText('Request type administration')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /back to requests/i }));
    expect(await screen.findByText('SmartServe')).toBeInTheDocument();
  });

  it('shows request fields, opens fresh details and returns to the list', async () => {
    mockedApi.list.mockResolvedValueOnce([firstRequest]);
    mockedApi.get.mockResolvedValueOnce({ ...firstRequest, status: 'Approved' });
    render(<App />);

    const row = (await screen.findByRole('button', { name: 'VPN access' })).closest('tr')!;
    expect(within(row).getByText('UnderReview')).toBeInTheDocument();
    expect(within(row).getByText(new Date(firstRequest.createdAt).toLocaleString())).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'VPN access' }));
    expect(mockedApi.get).toHaveBeenCalledWith('first');
    expect(await screen.findByText('Access for remote work')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.queryByText('UnderReview')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /back to my requests/i }));
    expect(screen.getByRole('button', { name: 'VPN access' })).toBeInTheDocument();
    expect(screen.queryByText('Access for remote work')).not.toBeInTheDocument();
  });

  it('shows the empty state after an empty list response', async () => {
    render(<App />);
    expect(await screen.findByText('No requests yet.')).toBeInTheDocument();
  });

  it('does not show previously loaded details when another read fails', async () => {
    mockedApi.list.mockResolvedValueOnce([firstRequest, secondRequest]);
    mockedApi.get.mockResolvedValueOnce(firstRequest).mockRejectedValueOnce(new Error('404 Not Found'));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'VPN access' }));
    expect(await screen.findByText('Access for remote work')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back to my requests/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Other request' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load request details.');
    expect(screen.queryByText('Access for remote work')).not.toBeInTheDocument();
    expect(screen.queryByText('Other details')).not.toBeInTheDocument();
  });

  it('ignores a late response after returning and opening another request', async () => {
    let resolveFirst!: (value: PortalRequest) => void;
    mockedApi.list.mockResolvedValueOnce([firstRequest, secondRequest]);
    mockedApi.get
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce(secondRequest);
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'VPN access' }));
    expect(screen.getByRole('status')).toHaveTextContent('Loading request details');
    fireEvent.click(screen.getByRole('button', { name: /back to my requests/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Other request' }));
    expect(await screen.findByText('Other details')).toBeInTheDocument();
    await act(async () => { resolveFirst(firstRequest); });
    expect(screen.queryByText('Access for remote work')).not.toBeInTheDocument();
    expect(screen.getByText('Other details')).toBeInTheDocument();
  });
});
