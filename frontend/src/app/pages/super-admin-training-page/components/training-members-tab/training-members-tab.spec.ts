import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SuperAdminTrainingMemberRowDto } from 'src/app/services/super-admin-training.service';
import { TrainingMembersTabComponent } from './training-members-tab';

const DAY = 86_400_000;

function member(id: string, name: string, daysAgo: number | null): SuperAdminTrainingMemberRowDto {
  return {
    id,
    name,
    isAdmin: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    sessionsPlayed: daysAgo === null ? 0 : 2,
    sessionsSinceJoined: 4,
    matchesPlayed: 5,
    lastSessionDate: daysAgo === null ? null : new Date(Date.now() - daysAgo * DAY).toISOString(),
  };
}

function setup() {
  TestBed.configureTestingModule({ imports: [TrainingMembersTabComponent] });
  const fixture = TestBed.createComponent(TrainingMembersTabComponent);
  fixture.componentRef.setInput('members', [
    member('1', 'Éloïse', 3),
    member('2', 'Ronan', 41),
    member('3', 'Gaëlle', null),
  ]);
  fixture.detectChanges();
  return fixture.componentInstance;
}

describe('TrainingMembersTabComponent', () => {
  it('filters the members by activity', () => {
    const component = setup();
    const names = () => component.rows().map((row) => row.name);

    expect(names()).toEqual(['Éloïse', 'Ronan', 'Gaëlle']);

    component.onFilterChange('active');
    expect(names()).toEqual(['Éloïse']);

    component.onFilterChange('inactive');
    expect(names()).toEqual(['Ronan']);

    component.onFilterChange('never');
    expect(names()).toEqual(['Gaëlle']);
  });

  it('searches the members by name, accents ignored', () => {
    const component = setup();

    component.search.set('eloise');

    expect(component.rows().map((row) => row.name)).toEqual(['Éloïse']);
    expect(component.rows()[0].attendance).toBe('50 %');
  });
});
