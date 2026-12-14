/**
 * Mapping from postcodes.io `admin_district` (and `region === 'London'`)
 * to ceremonial / metropolitan county when `admin_county` is null.
 * Keys are lowercased and trimmed for case-insensitive matching.
 */
export const UK_DISTRICT_TO_COUNTY: Record<string, string> = {
  // Greater Manchester
  manchester: 'Greater Manchester',
  salford: 'Greater Manchester',
  trafford: 'Greater Manchester',
  stockport: 'Greater Manchester',
  tameside: 'Greater Manchester',
  oldham: 'Greater Manchester',
  rochdale: 'Greater Manchester',
  bury: 'Greater Manchester',
  bolton: 'Greater Manchester',
  wigan: 'Greater Manchester',

  // West Midlands
  birmingham: 'West Midlands',
  coventry: 'West Midlands',
  dudley: 'West Midlands',
  sandwell: 'West Midlands',
  solihull: 'West Midlands',
  walsall: 'West Midlands',
  wolverhampton: 'West Midlands',

  // Merseyside
  liverpool: 'Merseyside',
  knowsley: 'Merseyside',
  sefton: 'Merseyside',
  'st. helens': 'Merseyside',
  'st helens': 'Merseyside',
  wirral: 'Merseyside',

  // South Yorkshire
  sheffield: 'South Yorkshire',
  rotherham: 'South Yorkshire',
  doncaster: 'South Yorkshire',
  barnsley: 'South Yorkshire',

  // West Yorkshire
  leeds: 'West Yorkshire',
  bradford: 'West Yorkshire',
  calderdale: 'West Yorkshire',
  kirklees: 'West Yorkshire',
  wakefield: 'West Yorkshire',

  // Tyne and Wear
  'newcastle upon tyne': 'Tyne and Wear',
  gateshead: 'Tyne and Wear',
  'north tyneside': 'Tyne and Wear',
  'south tyneside': 'Tyne and Wear',
  sunderland: 'Tyne and Wear',

  // Greater London (32 London boroughs + City of London)
  'city of london': 'Greater London',
  'barking and dagenham': 'Greater London',
  barnet: 'Greater London',
  bexley: 'Greater London',
  brent: 'Greater London',
  bromley: 'Greater London',
  camden: 'Greater London',
  croydon: 'Greater London',
  ealing: 'Greater London',
  enfield: 'Greater London',
  greenwich: 'Greater London',
  hackney: 'Greater London',
  'hammersmith and fulham': 'Greater London',
  haringey: 'Greater London',
  harrow: 'Greater London',
  havering: 'Greater London',
  hillingdon: 'Greater London',
  hounslow: 'Greater London',
  islington: 'Greater London',
  'kensington and chelsea': 'Greater London',
  'kingston upon thames': 'Greater London',
  lambeth: 'Greater London',
  lewisham: 'Greater London',
  merton: 'Greater London',
  newham: 'Greater London',
  redbridge: 'Greater London',
  'richmond upon thames': 'Greater London',
  southwark: 'Greater London',
  sutton: 'Greater London',
  'tower hamlets': 'Greater London',
  'waltham forest': 'Greater London',
  wandsworth: 'Greater London',
  westminster: 'Greater London',
};

function normalizeCompare(value: string): string {
  return value.trim().replace(/\s+/g, '').toLowerCase();
}

export interface PostcodesIoResult {
  postcode?: string | null;
  admin_district?: string | null;
  admin_ward?: string | null;
  admin_county?: string | null;
  region?: string | null;
  country?: string | null;
}

export function resolvePostcodeFields(
  result: PostcodesIoResult,
  fallbackPostcode: string
): {
  postcode: string;
  city: string;
  county: string;
  country: string;
} {
  const postcode = (result.postcode || fallbackPostcode).trim();
  const city = (result.admin_district || result.admin_ward || '').trim();
  const adminCounty = (result.admin_county || '').trim();

  let county = '';
  let fromMapping = false;

  if (adminCounty) {
    // Never overwrite a county returned by postcodes.io
    county = adminCounty;
  } else {
    const districtKey = (result.admin_district || '').trim().toLowerCase();
    const regionKey = (result.region || '').trim().toLowerCase();

    if (districtKey && UK_DISTRICT_TO_COUNTY[districtKey]) {
      county = UK_DISTRICT_TO_COUNTY[districtKey];
      fromMapping = true;
    } else if (regionKey === 'london') {
      county = 'Greater London';
      fromMapping = true;
    }
  }

  // Safety rule: never let county equal city (ignoring case and spaces) unless explicitly mapped
  if (!fromMapping && county && city && normalizeCompare(county) === normalizeCompare(city)) {
    county = '';
  }

  return {
    postcode,
    city,
    county,
    country: (result.country || 'United Kingdom').trim(),
  };
}
