import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { tokenInterceptor } from '../../../../core/interceptors/token-interceptor';
import { AuthService } from '../../../../core/services/auth.service';
import { ListingService } from '../../services/listing.service';
import { TripDraftService } from '../../services/drift-draft/trip-draft.service';
import { By } from '@angular/platform-browser';
import { CityAutocompleteComponent } from '../../../../shared/components/city-autocomplete-component/city-autocomplete-component';
import { AddListing } from './add-listing';

describe('AddListing', () => {
  let fixture: ComponentFixture<AddListing>;
  let component: AddListing;
  let http: HttpTestingController;
  let drafts: TripDraftService;
  let auth: jasmine.SpyObj<AuthService>;
  let router: Router;
  let url: string;

  function openForm() {
    fixture = TestBed.createComponent(AddListing);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['isLoggedIn', 'getToken', 'clearAuthState']);
    auth.isLoggedIn.and.returnValue(true);
    auth.getToken.and.returnValue('test');
    TestBed.configureTestingModule({
      imports: [AddListing],
      providers: [
        provideRouter([]), provideTranslateService(),
        provideHttpClient(withInterceptors([tokenInterceptor])), provideHttpClientTesting(),
        { provide: AuthService, useValue: auth }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    drafts = TestBed.inject(TripDraftService);
    drafts.clear();
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOnProperty(router, 'url').and.returnValue('/add-listing');
    url = TestBed.inject(ListingService).apiUrl;
    openForm();
    component.tripFormModel.setValue({
      originCity: 'Berlin', destCity: 'Douala', departDate: new Date(2099, 2, 1),
      pricePerKg: 10, maxWeightKg: 20, note: ''
    });
  });

  afterEach(() => {
    drafts.clear();
    sessionStorage.removeItem('auth_error');
    http.verify();
  });

  it('publishes the canonical route with both countries', () => {
    component.onSubmit();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      originCity: 'Berlin', originCountry: 'DE', destCity: 'Douala', destCountry: 'CM',
      departDate: '2099-03-01', pricePerKg: 10, maxWeightKg: 20, note: ''
    });
    req.flush({});
    expect(router.navigate).toHaveBeenCalledWith(['/listings']);
  });

  it('accepts manual aliases even before blur', () => {
    component.tripFormModel.patchValue({originCity: '  mUnIcH ', destCity: 'yaounde'});
    component.onSubmit();
    const req = http.expectOne(url);
    expect(req.request.body.originCity).toBe('München');
    expect(req.request.body.destCity).toBe('Yaoundé');
    req.flush({});
  });

  it('keeps partial text invalid on Enter and accepts an explicit suggestion', () => {
    const input: CityAutocompleteComponent = fixture.debugElement
      .query(By.directive(CityAutocompleteComponent)).componentInstance;
    input.onInput('Berl');
    input.onEnter();
    expect(component.tripFormModel.controls.originCity.hasError('unknownCity')).toBeTrue();
    input.onSelected('Berlin');
    expect(component.tripFormModel.valid).toBeTrue();
  });

  it('revalidates old drafts without country codes', () => {
    sessionStorage.setItem('guestTripDraft', JSON.stringify({
      originCity: 'Unknown', destCity: 'Douala', departDate: '2099-03-01',
      maxWeightKg: 20, pricePerKg: 10, note: ''
    }));
    openForm();
    expect(component.tripFormModel.invalid).toBeTrue();
    component.onSubmit();
    component.tripFormModel.controls.originCity.setValue('Berlin');
    component.onSubmit();
    const req = http.expectOne(url);
    expect(req.request.body.originCountry).toBe('DE');
    req.flush({});
  });

  it('distinguishes a disabled account from a normal forbidden response', () => {
    component.onSubmit();
    http.expectOne(url).flush({errorCause: 'disabled'}, {status: 403, statusText: 'Forbidden'});
    expect(auth.clearAuthState).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('auth_error')).toBe('AUTH.ACCOUNT_DISABLED');
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  for (const field of ['originCity', 'destCity'] as const) {
    it('shows a field error and blocks submission for unknown ' + field, () => {
      component.tripFormModel.controls[field].setValue('NotInCatalogue');
      component.onSubmit();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('ADD_LISTING.UNKNOWN_CITY');
      auth.isLoggedIn.and.returnValue(false);
      component.onSubmit();
      expect(drafts.exists()).toBeFalse();
      expect(router.navigate).not.toHaveBeenCalled();
    });
  }

  it('rejects the same city under two names', () => {
    component.tripFormModel.patchValue({ originCity: 'Cologne', destCity: 'Köln' });
    component.onSubmit();
    expect(component.tripFormModel.hasError('sameCity')).toBeTrue();
  });

  for (const field of ['pricePerKg', 'maxWeightKg'] as const) {
    it('enforces decimal precision and limits for ' + field, () => {
      const control = component.tripFormModel.controls[field];
      const max = field === 'pricePerKg' ? 999999.99 : 999.99;
      for (const value of [0, -1, 0.001, 12.345, max + 0.01]) {
        control.setValue(value);
        expect(control.invalid).toBeTrue();
        component.onSubmit();
      }
      for (const value of [0.01, 0.5, max]) {
        control.setValue(value);
        expect(control.valid).toBeTrue();
      }
    });
  }

  for (const status of [0, 400, 403, 500]) {
    it('maps HTTP ' + status + ' without leaking the server response', () => {
      component.onSubmit();
      const req = http.expectOne(url);
      if (status === 0) req.error(new ProgressEvent('error'));
      else req.flush({message: 'internal'}, {status, statusText: 'Error'});
      const keys: Record<number, string> = {
        0: 'NETWORK_ERROR', 400: 'INVALID', 403: 'FORBIDDEN', 500: 'SERVER_ERROR'
      };
      expect(component.message).toBe('ADD_LISTING.' + keys[status]);
      expect(auth.clearAuthState).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    });
  }

  for (const expired of [false, true]) {
    it('restores a valid draft after login for ' + (expired ? 'expired session' : 'guest'), () => {
      auth.isLoggedIn.and.returnValue(expired);
      component.onSubmit();
      if (expired) {
        http.expectOne(url).flush({error: 'TOKEN_EXPIRED'}, {status: 401, statusText: 'Unauthorized'});
        expect(auth.clearAuthState).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem('auth_error')).toBe('AUTH.SESSION_EXPIRED');
      }
      expect(router.navigate).toHaveBeenCalledOnceWith(['/auth/login'], {
        queryParams: {returnUrl: '/add-listing'}
      });
      expect(drafts.exists()).toBeTrue();
      auth.isLoggedIn.and.returnValue(true);
      openForm();
      expect(component.tripFormModel.controls.departDate.value).toEqual(new Date(2099, 2, 1));
      component.onSubmit();
      const req = http.expectOne(url);
      expect(req.request.body.originCountry).toBe('DE');
      req.flush({});
      expect(drafts.exists()).toBeFalse();
    });
  }
});
