import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { TeamNumberBadge } from './team-number-badge';

describe('TeamNumberBadge', () => {
  it('shows the number and names the team for screen readers', () => {
    const fixture = TestBed.createComponent(TeamNumberBadge);
    fixture.componentRef.setInput('number', 7);
    fixture.detectChanges();

    const badge = (fixture.nativeElement as HTMLElement).querySelector('.badge')!;
    expect(badge.textContent?.trim()).toBe('N°7');
    expect(badge.getAttribute('aria-label')).toBe('Équipe 7');
  });
});
