import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '@environment';

import { SectionGuide } from './section-guide';

describe('SectionGuide', () => {
  let fixture: ComponentFixture<SectionGuide>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionGuide],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionGuide);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  it('explique le concours, le club, les points et la gratuité', () => {
    const headings = Array.from(element.querySelectorAll('h2'), (h) => h.textContent?.trim());

    expect(headings).toEqual([
      'Organiser un concours de palet',
      'Suivre les entraînements de votre club de palet',
      'Compter les points au palet',
      'Les règles du palet',
      'Une application de palet gratuite',
      'Qui édite PaletTop ?',
      'Questions fréquentes',
    ]);
  });

  it('signe la page avec le contact et le code source', () => {
    const links = Array.from(element.querySelectorAll<HTMLAnchorElement>('a'), (a) => a.href);

    expect(links).toContain(`mailto:${environment.about.contactEmail}`);
    expect(links).toContain(environment.githubRepoUrl);
    // Readable without a mail application: the address can be copied.
    expect(element.textContent).toContain(environment.about.contactEmail);
  });

  it('propose de faire un don', () => {
    const link = element.querySelector<HTMLAnchorElement>('a.donate-link');

    expect(link?.href).toBe(environment.about.donationUrl);
  });
});
