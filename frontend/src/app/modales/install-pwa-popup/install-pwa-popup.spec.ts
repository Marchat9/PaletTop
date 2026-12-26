import { TestBed } from '@angular/core/testing';
import { InstallPwaPopupComponent } from './install-pwa-popup';
import { PwaInstallService } from 'src/app/services/pwa-install.service';

function setup(platform: 'android' | 'ios' | 'unsupported') {
  const pwaInstallServiceMock = {
    platform: () => platform,
    dismiss: vi.fn(),
    promptInstall: vi.fn(),
  };

  TestBed.configureTestingModule({
    imports: [InstallPwaPopupComponent],
    providers: [{ provide: PwaInstallService, useValue: pwaInstallServiceMock }],
  });

  const fixture = TestBed.createComponent(InstallPwaPopupComponent);
  const closed = vi.fn();
  fixture.componentInstance.closed.subscribe(closed);
  fixture.detectChanges();
  return { fixture, closed, pwaInstallServiceMock };
}

describe('InstallPwaPopupComponent', () => {
  it('shows iOS instructions and no install button on iOS', () => {
    const { fixture } = setup('ios');
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain("Sur l'écran d'accueil");
    expect(compiled.querySelector('app-button')).toBeNull();
  });

  it('shows an install button on android', () => {
    const { fixture } = setup('android');
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('app-button')).not.toBeNull();
  });

  it('dismisses via the service and closes the banner on close()', () => {
    const { fixture, closed, pwaInstallServiceMock } = setup('android');

    fixture.componentInstance.close();

    expect(pwaInstallServiceMock.dismiss).toHaveBeenCalled();
    expect(closed).toHaveBeenCalled();
  });

  it('triggers the native prompt and closes the banner on install()', () => {
    const { fixture, closed, pwaInstallServiceMock } = setup('android');

    fixture.componentInstance.install();

    expect(pwaInstallServiceMock.promptInstall).toHaveBeenCalled();
    expect(closed).toHaveBeenCalled();
  });
});
