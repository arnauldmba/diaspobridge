import { Injectable } from '@angular/core';
import { CreateTripRequest } from '../../models/create-trip-request';

@Injectable({
  providedIn: 'root'
})
export class TripDraftService {

  private readonly storageKey = 'guestTripDraft';

  save(draft: CreateTripRequest): void {
    sessionStorage.setItem(
      this.storageKey,
      JSON.stringify(draft)
    );
  }

  get(): Omit<CreateTripRequest, 'originCountry' | 'destCountry'> | null {
    const storedDraft = sessionStorage.getItem(this.storageKey);

    if (!storedDraft) {
      return null;
    }

    try {
      const draft = JSON.parse(storedDraft);
      // Older drafts may lack country codes. The form resolves both cities again.
      if (typeof draft?.originCity !== 'string' || typeof draft.destCity !== 'string' ||
          typeof draft.note !== 'string' || typeof draft.departDate !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(draft.departDate) ||
          !Number.isFinite(draft.maxWeightKg) || !Number.isFinite(draft.pricePerKg)) {
        this.clear();
        return null;
      }
      return draft;
    } catch {
      this.clear();
      return null;
    }
  }

  clear(): void {
    sessionStorage.removeItem(this.storageKey);
  }

  exists(): boolean {
    return sessionStorage.getItem(this.storageKey) !== null;
  }
}