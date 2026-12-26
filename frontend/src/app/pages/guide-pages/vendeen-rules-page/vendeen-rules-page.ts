import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-vendeen-rules-page',
  imports: [RouterLink],
  templateUrl: './vendeen-rules-page.html',
  styleUrl: '../guide-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VendeenRulesPage {}
