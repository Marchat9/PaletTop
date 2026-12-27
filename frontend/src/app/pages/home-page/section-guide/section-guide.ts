import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '@environment';
import { Card } from 'src/app/shared/card/card';

/** Plain text of the home page: what the app does, in the words players search for. */
@Component({
  selector: 'app-section-guide',
  imports: [Card, RouterLink],
  templateUrl: './section-guide.html',
  styleUrl: './section-guide.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionGuide {
  public readonly donationUrl = environment.about.donationUrl;
  public readonly contactEmail = environment.about.contactEmail;
  public readonly githubRepoUrl = environment.githubRepoUrl;
}
