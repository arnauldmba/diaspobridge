import { CityDataService } from './city-data.services';

describe('CityDataService.resolveCity', () => {
  const cities = new CityDataService();

  it('resolves exact names and aliases with normalised case, accents and spacing', () => {
    for (const value of ['Köln', ' Koln ', 'KOELN', 'Cologne']) {
      expect(cities.resolveCity(value)?.name).toBe('Köln');
    }
    expect(cities.resolveCity('Frankfurt  am Main')?.name).toBe('Frankfurt am Main');
  });

  it('does not publish partial search matches', () => {
    expect(cities.resolveCity('Berli')).toBeUndefined();
    expect(cities.resolveCity('  ')).toBeUndefined();
  });
});
