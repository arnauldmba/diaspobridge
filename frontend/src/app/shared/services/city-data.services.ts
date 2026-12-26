import { Injectable } from '@angular/core';
import { ALL_CITIES } from '../data/cities-all';
import { CITIES_CM } from '../data/cities-cm';
import { CITIES_DE, normalizeCityQuery } from '../data/cities-de';
import { BaseCity } from '../models/cities-model';

@Injectable({
  providedIn: 'root'
})
export class CityDataService {

  getAllCities(): BaseCity[] {
    return ALL_CITIES;
  }

  resolveCity(input: string): BaseCity | undefined {
    const query = normalizeCityQuery(input);
    if (!query) return undefined;
    return this.getAllCities().find(city =>
      normalizeCityQuery(city.name) === query ||
      city.aliases?.some(alias => normalizeCityQuery(alias) === query)
    );
  }

  getGermanCities(): BaseCity[] {
    return CITIES_DE;
  }

  getCameroonCities(): BaseCity[] {
    return CITIES_CM;
  }

  getCitiesByCountry(countryCode: string): BaseCity[] {
    return ALL_CITIES.filter(city => city.country === countryCode);
  }
}