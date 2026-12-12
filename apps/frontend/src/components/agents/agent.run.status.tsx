'use client';

import React, { useEffect, useState } from 'react';
import { useCopilotChatInternal } from '@copilotkit/react-core';
import { useT } from '@postmill-ai/react/translation/get.transation.service.client';

type RunStatus =
  | { kind: 'idle' }
  | { kind: 'thinking' }
  | { kind: 'tool'; name: string }
  | { kind: 'typing' }
  | { kind: 'error'; reason: 'rate_limit' | 'budget' | 'not_configured' | 'other'; detail: string };

/** Sorts a run error into a reason the user can act on. */
export const classifyRunError = (message: string): Extract<RunStatus, { kind: 'error' }>['reason'] => {
  if (/429|rate.?limit/i.test(message)) return 'rate_limit';
  if (/budget|credit|402|insufficient/i.test(message)) return 'budget';
  if (/not configured/i.test(message)) return 'not_configured';
  return 'other';
};

/**
 * One line above the chat input saying what the assistant is doing (thinking,
 * which tool or specialist is running, writing), or why it stopped. Without it
 * a failed model call leaves the user looking at a silent screen.
 */
export const AgentRunStatus: React.FC = () => {
  const t = useT();
  const { agent } = useCopilotChatInternal();
  const [status, setStatus] = useState<RunStatus>({ kind: 'idle' });

  useEffect(() => {
    if (!agent) return;
    const fail = (message: string) =>
      setStatus({ kind: 'error', reason: classifyRunError(message), detail: message.slice(0, 300) });
    const sub = agent.subscribe({
      onRunInitialized: () => setStatus({ kind: 'thinking' }),
      onRunStartedEvent: () => setStatus({ kind: 'thinking' }),
      onToolCallStartEvent: ({ event }) => setStatus({ kind: 'tool', name: event.toolCallName }),
      onToolCallResultEvent: () => setStatus({ kind: 'thinking' }),
      onTextMessageStartEvent: () => setStatus({ kind: 'typing' }),
      onRunErrorEvent: ({ event }) => fail(event.message || ''),
      onRunFailed: ({ error }) => fail(error?.message || String(error)),
      onRunFinalized: () => setStatus((s) => (s.kind === 'error' ? s : { kind: 'idle' })),
    });
    return () => sub.unsubscribe();
  }, [agent]);

  if (status.kind === 'idle') return null;

  if (status.kind === 'error') {
    const text = {
      rate_limit: t(
        'agent_error_rate_limit',
        'The AI provider is limiting requests right now (free models have tight limits). Wait a minute and try again, or pick another model in Settings → AI → Model defaults.'
      ),
      budget: t(
        'agent_error_budget',
        'The AI provider refused the request because of credit or budget. Add credit with the provider or choose a free model.'
      ),
      not_configured: t('agent_error_not_configured', 'No AI model is set up. Configure one in Settings → AI.'),
      other: t('agent_error_other', 'The assistant could not answer this time. Try again.'),
    }[status.reason];
    return (
      <div
        role="alert"
        className="mx-auto w-full max-w-[760px] rounded-[8px] border border-red-500/40 bg-red-500/10 px-[12px] py-[8px] text-[13px] text-textColor flex items-start justify-between gap-[8px]"
      >
        <div>
          <div>{text}</div>
          {status.reason === 'other' && status.detail && (
            <div className="text-[12px] opacity-60 mt-[2px] break-words">{status.detail}</div>
          )}
        </div>
        <button
          type="button"
          className="text-[12px] opacity-70 hover:opacity-100 shrink-0"
          onClick={() => setStatus({ kind: 'idle' })}
        >
          {t('dismiss', 'Dismiss')}
        </button>
      </div>
    );
  }

  const label =
    status.kind === 'tool'
      ? t('agent_status_tool', 'Working: {{name}}', { name: status.name })
      : status.kind === 'typing'
        ? t('agent_status_typing', 'Writing the answer…')
        : t('agent_status_thinking', 'Thinking…');

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-[760px] flex items-center gap-[8px] px-[12px] py-[6px] text-[13px] text-newTextColor/70"
    >
      <span className="inline-block h-[8px] w-[8px] rounded-full bg-current animate-pulse" />
      <span>{label}</span>
    </div>
  );
};
