import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AppVisibilityService {
  private readonly resumed = new Subject<void>();
  readonly resumed$ = this.resumed.asObservable();

  constructor() {
    const document = inject(DOCUMENT);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.resumed.next();
      }
    });
    // No window at build time.
    document.defaultView?.addEventListener('online', () => this.resumed.next());
  }
}
