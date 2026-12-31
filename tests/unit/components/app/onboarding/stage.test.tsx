// @vitest-environment happy-dom

/** What the introduction's three stages share (f-introduction t-205). */

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { StageButton, StagePanel, StageScreen } from '@/components/app/onboarding/stage';
import { BRAND } from '@/lib/brand';
import { INTRODUCTION_STAGES, stageLabel } from '@/lib/app/onboarding/stages';

describe('StagePanel', () => {
  it.each(INTRODUCTION_STAGES.map((stage, index) => [stage, index] as const))(
    'marks %s in words, and lights its bar alone',
    (stage, index) => {
      const { container } = render(<StagePanel stage={stage} />);
      const bars = [...container.querySelectorAll<HTMLElement>('[data-lit]')];
      expect(bars.map((bar) => bar.dataset.lit)).toEqual(
        INTRODUCTION_STAGES.map((_, at) => String(at === index))
      );
      for (const bar of bars) expect(bar).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByText(`Stage ${index + 1} of ${bars.length}`)).toHaveClass('sr-only');
    }
  );

  it('keeps an empty place for the logo that takes no room, and fills it when given one', () => {
    const { container, rerender } = render(<StagePanel stage="heart" />);
    const place = container.querySelector('[data-stage-logo]')!;
    expect(place.childNodes).toHaveLength(0);
    expect(place).toHaveClass('empty:hidden');

    rerender(<StagePanel stage="heart" logo={<span>Her logo</span>} />);
    expect(place).toContainElement(screen.getByText('Her logo'));
  });

  it('centres the wordmark, or puts it at the left', () => {
    const { rerender } = render(<StagePanel stage="invitation" />);
    expect(screen.getByText(BRAND.name)).toHaveClass('col-start-2');
    rerender(<StagePanel stage="self_inquiry" wordmark="start" />);
    expect(screen.getByText(BRAND.name)).toHaveClass('col-start-1');
  });
});

describe('StageScreen and StageButton', () => {
  it('hide the light from a screen reader and pass on what they are given', () => {
    const press = vi.fn();
    render(
      <StageScreen data-testid="stage" style={{ paddingBottom: 12 }}>
        <StageButton onClick={press}>Go on</StageButton>
      </StageScreen>
    );
    expect(screen.getByTestId('stage').style.paddingBottom).toBe('12px');
    expect(document.querySelector('[data-prism]')!.closest('[aria-hidden="true"]')).not.toBeNull();
    const button = screen.getByRole('button', { name: 'Go on' });
    expect(button).toHaveClass('w-full', 'bg-primary');
    button.click();
    expect(press).toHaveBeenCalledOnce();
  });
});

describe('stageLabel', () => {
  it('counts from the list of stages', () => {
    expect(stageLabel('self_inquiry')).toBe(
      `Stage ${INTRODUCTION_STAGES.length} of ${INTRODUCTION_STAGES.length}`
    );
  });
});
