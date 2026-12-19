import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TrainingParticipantAdminDto } from 'src/app/store/training/training.models';
import { SessionParticipants } from './session-participants';

function participant(id: string, status: 'PRESENT' | 'LEFT'): TrainingParticipantAdminDto {
  return { id, name: id, status, code: '1234' } as unknown as TrainingParticipantAdminDto;
}

function titleOf(participants: TrainingParticipantAdminDto[]): string {
  const fixture = TestBed.createComponent(SessionParticipants);
  fixture.componentRef.setInput('participants', participants);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector('.title')?.textContent ?? '';
}

describe('SessionParticipants', () => {
  it('writes the count of present players with no space before the parenthesis', () => {
    const title = titleOf([participant('a', 'PRESENT'), participant('b', 'PRESENT')]);

    expect(title.replace(/\s+/g, ' ').trim()).toBe('Participants (2 présents)');
  });

  it('adds the players who left', () => {
    const title = titleOf([participant('a', 'PRESENT'), participant('b', 'LEFT')]);

    expect(title.replace(/\s+/g, ' ').trim()).toBe('Participants (1 présent · 1 parti)');
  });
});
