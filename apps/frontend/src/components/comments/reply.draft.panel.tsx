'use client';

import { FC, useCallback, useRef, useState } from 'react';
import { useFetch } from '@postmill-ai/helpers/utils/custom.fetch';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';
import { Button } from '@postmill-ai/react/form/button';
import { Textarea } from '@postmill-ai/react/form/textarea';
import { useToaster } from '@postmill-ai/react/toaster/toaster';

const X_MAX_CHARS = 280;

interface ReplyDraftPanelProps {
  postId: string;
  commentId: string;
  providerIdentifier?: string;
  aiDraft?: string | null;
  aiDraftStatus?: string | null;
  onChanged: () => void;
}

/**
 * AI reply draft with human approval. "Suggest reply" only stores a draft;
 * nothing is posted until the user clicks "Approve & send".
 */
export const ReplyDraftPanel: FC<ReplyDraftPanelProps> = ({
  postId,
  commentId,
  providerIdentifier,
  aiDraft,
  aiDraftStatus,
  onChanged,
}) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const [status, setStatus] = useState(aiDraftStatus || null);
  const [text, setText] = useState(aiDraft || '');
  const [loading, setLoading] = useState<'suggest' | 'approve' | 'reject' | null>(null);
  // One idempotency key per draft, so a retried "Approve & send" can't post twice.
  const idempotencyKey = useRef(crypto.randomUUID());

  const base = `/posts/${postId}/social-comments/${commentId}/draft`;

  const errorMessage = async (res: Response, fallback: string) => {
    const json = await res.json().catch(() => null);
    return (json && typeof json.message === 'string' && json.message) || fallback;
  };

  const suggest = useCallback(async () => {
    setLoading('suggest');
    try {
      const res = await fetch(base, { method: 'POST' });
      if (!res.ok) {
        toaster.show(await errorMessage(res, t('ai_draft.failed', 'Could not generate a draft')), 'warning');
        return;
      }
      const json = await res.json();
      setText(json.aiDraft);
      setStatus('pending');
      idempotencyKey.current = crypto.randomUUID();
    } finally {
      setLoading(null);
    }
  }, [fetch, base, toaster, t]);

  const approve = useCallback(async () => {
    setLoading('approve');
    try {
      const res = await fetch(`${base}/approve`, {
        method: 'POST',
        headers: { 'x-idempotency-key': idempotencyKey.current },
        body: JSON.stringify({ message: text.trim() }),
      });
      if (!res.ok) {
        toaster.show(await errorMessage(res, t('ai_draft.send_failed', 'Could not send the reply')), 'warning');
        return;
      }
      setStatus('sent');
      toaster.show(t('ai_draft.sent', 'Reply sent'), 'success');
      onChanged();
    } finally {
      setLoading(null);
    }
  }, [fetch, base, text, toaster, t, onChanged]);

  const reject = useCallback(async () => {
    setLoading('reject');
    try {
      const res = await fetch(`${base}/reject`, { method: 'POST' });
      if (!res.ok) {
        toaster.show(await errorMessage(res, t('ai_draft.reject_failed', 'Could not reject the draft')), 'warning');
        return;
      }
      setStatus('rejected');
      onChanged();
    } finally {
      setLoading(null);
    }
  }, [fetch, base, toaster, t, onChanged]);

  if (status === 'sent') {
    return null;
  }

  if (status !== 'pending') {
    return (
      <div className="mt-[8px]">
        <Button secondary loading={loading === 'suggest'} onClick={suggest} className="h-[32px] text-[12px]">
          {t('ai_draft.suggest', 'Suggest reply (AI)')}
        </Button>
      </div>
    );
  }

  const isX = providerIdentifier === 'x';
  const tooLong = isX && text.length > X_MAX_CHARS;

  return (
    <div className="mt-[10px] flex flex-col gap-[6px]">
      <Textarea
        disableForm
        name={`ai-draft-${commentId}`}
        label={t('ai_draft.label', 'AI draft — edit, then approve to send')}
        dir="auto"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-[90px]! text-[13px]"
      />
      <div className="flex items-center gap-[8px] flex-wrap">
        <Button
          loading={loading === 'approve'}
          disabled={!!loading || !text.trim() || tooLong}
          onClick={approve}
          className="h-[32px] text-[12px]"
        >
          {t('ai_draft.approve', 'Approve & send')}
        </Button>
        <Button
          secondary
          loading={loading === 'suggest'}
          disabled={!!loading}
          onClick={suggest}
          className="h-[32px] text-[12px]"
        >
          {t('ai_draft.regenerate', 'Regenerate')}
        </Button>
        <Button
          secondary
          loading={loading === 'reject'}
          disabled={!!loading}
          onClick={reject}
          className="h-[32px] text-[12px]"
        >
          {t('ai_draft.reject', 'Reject')}
        </Button>
        {isX && (
          <span className={`text-[11px] ms-auto ${tooLong ? 'text-dangerText' : 'text-newTableText'}`}>
            {text.length}/{X_MAX_CHARS}
          </span>
        )}
      </div>
    </div>
  );
};
