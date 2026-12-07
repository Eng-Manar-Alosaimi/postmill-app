import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockFetch, mockShow } = vi.hoisted(() => ({ mockFetch: vi.fn(), mockShow: vi.fn() }));

vi.mock('@postmill-ai/react/translation/get.transation.service.client', () => ({
  useT: () => (key: string, fallback: string) => fallback,
}));
vi.mock('@postmill-ai/helpers/utils/custom.fetch', () => ({
  useFetch: () => mockFetch,
}));
vi.mock('@postmill-ai/react/toaster/toaster', () => ({
  useToaster: () => ({ show: mockShow }),
}));

import { ReplyDraftPanel } from './reply.draft.panel';

const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

describe('ReplyDraftPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('suggests a draft without sending anything', async () => {
    mockFetch.mockReturnValue(ok({ aiDraft: 'Thanks!', aiDraftStatus: 'pending' }));
    render(<ReplyDraftPanel postId="p1" commentId="c1" providerIdentifier="x" onChanged={vi.fn()} />);

    fireEvent.click(screen.getByText('Suggest reply (AI)'));

    await waitFor(() => expect(screen.getByDisplayValue('Thanks!')).toBeTruthy());
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith('/posts/p1/social-comments/c1/draft', { method: 'POST' });
  });

  it('sends the edited text only when the user approves', async () => {
    const onChanged = vi.fn();
    mockFetch.mockReturnValue(ok({ platformCommentId: 'r1' }));
    render(
      <ReplyDraftPanel
        postId="p1"
        commentId="c1"
        providerIdentifier="x"
        aiDraft="Thanks!"
        aiDraftStatus="pending"
        onChanged={onChanged}
      />,
    );

    fireEvent.change(screen.getByDisplayValue('Thanks!'), { target: { value: 'Thanks a lot!' } });
    fireEvent.click(screen.getByText('Approve & send'));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('/posts/p1/social-comments/c1/draft/approve');
    expect(JSON.parse(init.body)).toEqual({ message: 'Thanks a lot!' });
    expect(init.headers['x-idempotency-key']).toBeTruthy();
  });

  it('blocks approving an X reply longer than 280 characters', () => {
    render(
      <ReplyDraftPanel
        postId="p1"
        commentId="c1"
        providerIdentifier="x"
        aiDraft={'a'.repeat(281)}
        aiDraftStatus="pending"
        onChanged={vi.fn()}
      />,
    );
    expect(screen.getByText('281/280')).toBeTruthy();
    expect((screen.getByText('Approve & send').closest('button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the server error when generation fails', async () => {
    mockFetch.mockReturnValue(
      Promise.resolve({ ok: false, json: () => Promise.resolve({ message: 'AI is not configured' }) }),
    );
    render(<ReplyDraftPanel postId="p1" commentId="c1" onChanged={vi.fn()} />);

    fireEvent.click(screen.getByText('Suggest reply (AI)'));

    await waitFor(() => expect(mockShow).toHaveBeenCalledWith('AI is not configured', 'warning'));
  });
});
