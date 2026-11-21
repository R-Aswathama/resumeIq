import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BulletAiTrigger, InlineBulletRewriteCard } from './BulletAiPopover'

describe('BulletAiPopover', () => {
  it('opens a button-group popover without role=menu or aria-haspopup and triggers selected rewrite action', () => {
    const onSelectAction = vi.fn()
    render(
      <BulletAiTrigger
        bulletLabel="Experience bullets 1"
        bulletText="Worked on backend services."
        onSelectAction={onSelectAction}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'AI rewrite Experience bullets 1' })
    expect(trigger).not.toHaveAttribute('aria-haspopup')
    fireEvent.click(trigger)

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tailor to JD/i })).not.toBeInTheDocument()
    const vaultBtn = screen.getByRole('button', { name: /Add Vault metric/i })
    fireEvent.click(vaultBtn)
    expect(onSelectAction).toHaveBeenCalledWith('vault_metric')
  })

  it('renders InlineBulletRewriteCard with Vault grounding and calls Apply, Retry, and Dismiss', () => {
    const onApply = vi.fn()
    const onRetry = vi.fn()
    const onDismiss = vi.fn()

    render(
      <InlineBulletRewriteCard
        action="vault_metric"
        result={{
          original: 'Worked on backend APIs.',
          improved: 'Engineered Go APIs serving 2M daily requests, slashing p99 latency by 45%.',
          reason: 'Wove verified metrics from your Career Vault.',
          vault_excerpt: 'Served 2M daily requests and reduced p99 latency by 45%.',
          metrics_added: ['2M daily requests', '45% latency cut'],
          used_vault: true,
        }}
        onApply={onApply}
        onRetry={onRetry}
        onDismiss={onDismiss}
      />,
    )

    expect(screen.getByText('Grounded in Vault')).toBeInTheDocument()
    expect(screen.getByText(/Engineered Go APIs serving 2M daily requests/)).toBeInTheDocument()
    expect(screen.getByText(/Served 2M daily requests/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Apply rewrite' }))
    expect(onApply).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })
})
