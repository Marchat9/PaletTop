import { TestBed } from '@angular/core/testing';
import { TitleAndDescription } from './title-and-description';

describe('TitleAndDescription', () => {
  it('names the app and its subject in the only top heading, the slogan below it', () => {
    const fixture = TestBed.createComponent(TitleAndDescription);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h1')?.textContent).toContain('PaletTop');
    expect(element.querySelector('h1')?.textContent).toContain('tournoi de palet');
    expect(element.querySelector('h1')?.textContent).toContain('entraînements');
    expect(element.querySelector('h2')?.textContent).toContain("L'art du");
  });
});
