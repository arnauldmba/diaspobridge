import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatFormField, MatLabel, MatHint, MatFormFieldModule } from "@angular/material/form-field";
import { MatIcon } from "@angular/material/icon";
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatStepperModule } from '@angular/material/stepper';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerControl, MatDatepickerModule, MatDatepickerPanel } from '@angular/material/datepicker';
import { provideNativeDateAdapter } from '@angular/material/core';
import { CommonModule } from '@angular/common';
import { MatChipsModule } from '@angular/material/chips';
import { HttpErrorResponse } from '@angular/common/http';

import { ListingService } from '../../services/listing.service';
import { CityAutocompleteComponent } from '../../../../shared/components/city-autocomplete-component/city-autocomplete-component';
import { BaseCity } from '../../../../shared/models/cities-model';
import { CityDataService } from '../../../../shared/services/city-data.services';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../../../core/services/auth.service';
import { CreateTripRequest } from '../../models/create-trip-request';
import { TripDraftService } from '../../services/drift-draft/trip-draft.service';


@Component({
  selector: 'app-add-listing',
  standalone: true,
  imports: [CommonModule, MatFormField, MatLabel, MatIcon, MatHint, MatCardModule, TranslatePipe,
    MatButtonModule, MatInputModule, MatFormFieldModule, MatStepperModule, MatDatepickerModule, MatChipsModule, CityAutocompleteComponent, ReactiveFormsModule],
  providers: [provideNativeDateAdapter()],
  templateUrl: './add-listing.html',
  styleUrl: './add-listing.css',
})
export class AddListing implements OnInit {

  private readonly cityDataService = inject(CityDataService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly tripDraftService = inject(TripDraftService);

  cities: BaseCity[] = [];

  message: string = '';
  private readonly knownCity: ValidatorFn = control =>
    !control.value || this.cityDataService.resolveCity(control.value) ? null : { unknownCity: true };

  private readonly distinctCities: ValidatorFn = group => {
    const origin = this.cityDataService.resolveCity(group.get('originCity')?.value);
    const dest = this.cityDataService.resolveCity(group.get('destCity')?.value);
    return origin && dest && origin.country === dest.country && origin.name === dest.name
      ? { sameCity: true } : null;
  };

  picker!: MatDatepickerPanel<MatDatepickerControl<any>, any, any>;

  today = new Date();

  futureDatesOnly = (d: Date | null): boolean => {
    if (!d) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(d);
    date.setHours(0, 0, 0, 0);
    return date >= today;
  };

  constructor(
    private listingService: ListingService,
    private authService: AuthService,
    private router: Router
  ) {}

  readonly tripFormModel = this.formBuilder.group({
    originCity: this.formBuilder.nonNullable.control('', {
      validators: [
        Validators.required,
        Validators.minLength(2),
        this.knownCity
      ]
    }),

    destCity: this.formBuilder.nonNullable.control('', {
      validators: [
        Validators.required,
        Validators.minLength(2),
        this.knownCity
      ]
    }),

    departDate: this.formBuilder.control<Date | null>(null, {
      validators: [
        Validators.required
      ]
    }),

    maxWeightKg: this.formBuilder.control<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(0.01),
        Validators.max(999.99),
        Validators.pattern(/^\d+(?:\.\d{1,2})?$/)
      ]
    }),

    pricePerKg: this.formBuilder.control<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(0.01),
        Validators.max(999999.99),
        Validators.pattern(/^\d+(?:\.\d{1,2})?$/)
      ]
    }),

    note: this.formBuilder.nonNullable.control('', {
      validators: [
        Validators.maxLength(500)
      ]
    })
  }, { validators: this.distinctCities });

  ngOnInit(): void {
    this.cities = this.cityDataService.getAllCities();
    this.restoreDraft();
  }

  isAuthenticated(): boolean {
    return this.authService.isLoggedIn();
  }

  get isLoggedIn(): boolean {
    return this.authService.isLoggedIn();
  }

  onSubmit(): void {
    if (this.tripFormModel.invalid) {
      this.message = 'ADD_LISTING.INVALID';
      this.tripFormModel.markAllAsTouched();
      return;
    }

    const formValue = this.tripFormModel.getRawValue();

    if (
      !formValue.departDate ||
      formValue.maxWeightKg === null ||
      formValue.pricePerKg === null
    ) {
      this.tripFormModel.markAllAsTouched();
      return;
    }

    const originCity = this.cityDataService.resolveCity(formValue.originCity);
    const destCity = this.cityDataService.resolveCity(formValue.destCity);

    if (!originCity || !destCity) return;

    const request: CreateTripRequest = {
      originCity: originCity.name,
      originCountry: originCity.country,

      destCity: destCity.name,
      destCountry: destCity.country,

      departDate: this.formatLocalDate(formValue.departDate),

      maxWeightKg: formValue.maxWeightKg,
      pricePerKg: formValue.pricePerKg,

      note: formValue.note.trim(),
    };

    if (this.authService.isLoggedIn()) {
      this.addListing(request);
    } else {
      this.tripDraftService.save(request);
      
      this.router.navigate(['/auth/login'], {
        queryParams: {
          returnUrl: '/add-listing'
        }
      });
    }
  }

  private addListing(request: CreateTripRequest): void {
    this.message = '';
    this.listingService.addListing(request).subscribe({
      next: () => {
        this.tripDraftService.clear();
        this.router.navigate(['/listings']);
      },
      error: (error: HttpErrorResponse) => {
        switch (error.status) {
          case 401:
            // The interceptor handles navigation. Keep the validated request for the return trip.
            this.tripDraftService.save(request);
            break;
          case 0:
            this.message = 'ADD_LISTING.NETWORK_ERROR';
            break;
          case 400:
            this.message = 'ADD_LISTING.INVALID';
            break;
          case 403:
            this.message = 'ADD_LISTING.FORBIDDEN';
            break;
          default:
            this.message = 'ADD_LISTING.SERVER_ERROR';
        }
      }
    });
  }

  private formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private restoreDraft(): void {
    const draft = this.tripDraftService.get();

    if (!draft) {
      return;
    }

    const [year, month, day] = draft.departDate
      .split('-')
      .map(Number);

    const restoredDate = new Date(
      year,
      month - 1,
      day
    );

    if (this.formatLocalDate(restoredDate) !== draft.departDate) {
      this.tripDraftService.clear();
      return;
    }

    this.tripFormModel.patchValue({
      originCity: draft.originCity,
      destCity: draft.destCity,
      departDate: restoredDate,

      maxWeightKg: draft.maxWeightKg,
      pricePerKg: draft.pricePerKg,

      note: draft.note
    });

    if (this.tripFormModel.invalid) this.tripFormModel.markAllAsTouched();
  }
}