import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { SuperAdminTrainingMemberRowDto } from 'src/app/services/super-admin-training.service';
import { Card } from 'src/app/shared/card/card';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { InputText } from 'src/app/shared/input-text/input-text';
import { StatusPill } from 'src/app/shared/status-pill/status-pill';
import { normalizeSearch } from 'src/app/utils/normalize-search.util';
import { daysSince } from 'src/app/utils/relative-time.util';
import {
  ACTIVE_MEMBER_DAYS,
  formatShortDate,
  MemberActivity,
  memberActivity,
} from '../../super-admin-training.utils';

/** Members shown: all of them, or those of one activity. */
export type MemberActivityFilter = 'all' | MemberActivity;

/** One choice of the activity filter. */
interface MemberActivityFilterOption extends InputSelectOption {
  value: MemberActivityFilter;
}

const FILTER_OPTIONS: MemberActivityFilterOption[] = [
  { value: 'all', label: 'Tous les membres' },
  { value: 'active', label: `Actifs (${ACTIVE_MEMBER_DAYS} j)` },
  { value: 'inactive', label: 'Inactifs' },
  { value: 'never', label: 'Jamais venus' },
];

/** One line of the members table, its texts ready for the template. */
interface MemberRowView {
  id: string;
  name: string;
  isAdmin: boolean;
  sessions: string;
  attendancePercent: number;
  attendance: string;
  matches: number;
  lastVisit: string;
  /** Inactive or never came: the last visit is highlighted. */
  lastVisitWarning: boolean;
  addedOn: string;
}

function lastVisitLabel(member: SuperAdminTrainingMemberRowDto, now: Date): string {
  if (!member.lastSessionDate) return 'jamais venu';
  const days = daysSince(member.lastSessionDate, now);
  if (days === 0) return "aujourd'hui";
  return `il y a ${days} j`;
}

function toView(
  member: SuperAdminTrainingMemberRowDto,
  activity: MemberActivity,
  now: Date,
): MemberRowView {
  const percent =
    member.sessionsSinceJoined > 0
      ? Math.round((member.sessionsPlayed / member.sessionsSinceJoined) * 100)
      : 0;
  return {
    id: member.id,
    name: member.name,
    isAdmin: member.isAdmin,
    sessions: `${member.sessionsPlayed} / ${member.sessionsSinceJoined}`,
    attendancePercent: percent,
    attendance: `${percent} %`,
    matches: member.matchesPlayed,
    lastVisit: lastVisitLabel(member, now),
    lastVisitWarning: activity !== 'active',
    addedOn: formatShortDate(member.createdAt),
  };
}

/** "Members" tab of the super-admin training page: the roster with attendance, read only. */
@Component({
  selector: 'app-training-members-tab',
  imports: [Card, InputSelect, InputText, StatusPill],
  templateUrl: './training-members-tab.html',
  styleUrl: './training-members-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingMembersTabComponent {
  public readonly members = input.required<SuperAdminTrainingMemberRowDto[]>();

  private readonly now = new Date();

  public readonly filterOptions: InputSelectOption[] = FILTER_OPTIONS;
  public readonly search = signal('');
  public readonly filter = signal<MemberActivityFilter>('all');

  public readonly rows = computed<MemberRowView[]>(() => {
    const search = normalizeSearch(this.search());
    const filter = this.filter();
    return this.members()
      .map((member) => ({ member, activity: memberActivity(member.lastSessionDate, this.now) }))
      .filter(({ activity }) => filter === 'all' || activity === filter)
      .filter(({ member }) => !search || normalizeSearch(member.name).includes(search))
      .map(({ member, activity }) => toView(member, activity, this.now));
  });

  public readonly emptyLabel = computed(() =>
    this.members().length === 0
      ? 'Aucun membre pour le moment.'
      : 'Aucun membre ne correspond à ces critères.',
  );

  onFilterChange(value: string): void {
    this.filter.set(FILTER_OPTIONS.find((option) => option.value === value)?.value ?? 'all');
  }
}
