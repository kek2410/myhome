import {mkdir, writeFile} from 'node:fs/promises';

const configuredApiKey = process.env.APPLYHOME_SERVICE_KEY?.trim();
if (!configuredApiKey) throw new Error('Missing APPLYHOME_SERVICE_KEY repository secret.');
// Accept either the decoded key or the URL-encoded key copied from data.go.kr.
let apiKey = configuredApiKey;
try { apiKey = decodeURIComponent(configuredApiKey.replace(/\+/g, '%2B')); }
catch { /* Keep the original value if it is not valid URL-encoded text. */ }

const apiEndpoint = 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail';
const dataPath = 'data/notices.json';
const regionNames = ['서울', '경기'];
const center = {lat: 37.5302, lng: 127.1258};
const userAgent = 'MyHomeHousingMap/1.0 (https://github.com/kek2410/myhome)';
const today = new Date();
const recentDate = new Date(today.getTime() - 180 * 24 * 60 * 60 * 1000);
const cityCenters = [
  ['서울특별시 강동구',37.5302,127.1258],['서울특별시 송파구',37.5145,127.1059],['서울특별시 광진구',37.5385,127.0823],['서울특별시 강남구',37.5172,127.0473],['서울특별시 서초구',37.4837,127.0324],
  ['서울특별시',37.5665,126.978],['인천광역시 중구',37.4738,126.6219],['인천광역시 연수구',37.4102,126.6783],['인천광역시 서구',37.5454,126.676],['인천광역시',37.4563,126.7052],
  ['경기도 하남시',37.5393,127.2148],['경기도 구리시',37.5943,127.1296],['경기도 남양주시',37.636,127.2165],['경기도 성남시',37.4201,127.1262],['경기도 광주시',37.4295,127.2551],['경기도 과천시',37.4292,126.9876],
  ['경기도 의왕시',37.3449,126.9683],['경기도 안양시',37.3943,126.9568],['경기도 군포시',37.3615,126.9352],['경기도 수원시',37.2636,127.0286],['경기도 용인시',37.2411,127.1776],
  ['경기도 화성시',37.1995,126.8312],['경기도 오산시',37.1499,127.0775],['경기도 평택시',36.9921,127.1129],['경기도 안성시',37.008,127.2797],['경기도 이천시',37.2723,127.435],
  ['경기도 여주시',37.2982,127.6373],['경기도 양평군',37.4917,127.4875],['경기도 가평군',37.8315,127.5095],['경기도 포천시',37.8949,127.2003],['경기도 연천군',38.0964,127.0748],
  ['경기도 의정부시',37.7381,127.0337],['경기도 양주시',37.7853,127.0458],['경기도 동두천시',37.9034,127.0606],['경기도 고양시',37.6584,126.832],['경기도 파주시',37.7599,126.7798],
  ['경기도 김포시',37.6153,126.7156],['경기도 부천시',37.5035,126.766],['경기도 광명시',37.4786,126.8644],['경기도 시흥시',37.3802,126.8031],['경기도 안산시',37.3219,126.8309]
].sort((a,b)=>b[0].length-a[0].length);

function cleanDate(value) {
  const match = String(value ?? '').match(/(\d{4})[-./]?(\d{2})[-./]?(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : '';
}

function haversineKm(a, b) {
  const rad = deg => deg * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

async function getRegionNotices(regionName) {
  const url = new URL(apiEndpoint);
  url.searchParams.set('serviceKey', apiKey);
  url.searchParams.set('page', '1');
  url.searchParams.set('perPage', '100');
  url.searchParams.set('returnType', 'JSON');
  url.searchParams.set('cond[SUBSCRPT_AREA_CODE_NM::EQ]', regionName);

  const response = await fetch(url, {headers: {'User-Agent': userAgent}});
  if (!response.ok) {
    const message = response.status === 401 || response.status === 403
      ? ' Check that APPLYHOME_SERVICE_KEY is the approved general service key (decoding or encoding form).'
      : '';
    throw new Error(`Applyhome API returned HTTP ${response.status} for ${regionName}.${message}`);
  }
  const payload = await response.json();
  if (!Array.isArray(payload.data)) {
    const detail = payload.message || payload.errMsg || JSON.stringify(payload).slice(0, 300);
    throw new Error(`Unexpected Applyhome API response for ${regionName}: ${detail}`);
  }
  return payload.data;
}

function regionalCenter(address) {
  const text = String(address ?? '');
  const match = cityCenters.find(([name]) => text.includes(name));
  if (match) return {lat: match[1], lng: match[2]};
  if (text.startsWith('서울특별시')) return {lat: 37.5665, lng: 126.978};
  if (text.startsWith('경기도')) return {lat: 37.4138, lng: 127.5183};
  return null;
}

function applyhomeUrl(item) {
  const params = new URLSearchParams({
    houseManageNo: String(item.HOUSE_MANAGE_NO ?? ''),
    pblancNo: String(item.PBLANC_NO ?? '')
  });
  return `https://www.applyhome.co.kr/ai/aia/selectAPTLttotPblancDetail.do?${params}`;
}

function toNotice(item, point, distanceKm) {
  const start = cleanDate(item.SUBSCRPT_RCEPT_BGNDE || item.RCEPT_BGNDE || item.GNRL_RCEPT_BGNDE);
  const end = cleanDate(item.SUBSCRPT_RCEPT_ENDDE || item.RCEPT_ENDDE || item.GNRL_RCEPT_ENDDE);
  const startDate = start ? new Date(`${start}T00:00:00`) : null;
  const endDate = end ? new Date(`${end}T23:59:59`) : null;
  const status = startDate && endDate && today >= startDate && today <= endDate ? '접수중'
    : startDate && today < startDate ? '예정' : '공고확인';
  const houseManageNo = String(item.HOUSE_MANAGE_NO ?? '');
  const pblancNo = String(item.PBLANC_NO ?? '');
  return {
    id: `${houseManageNo}-${pblancNo}`,
    name: item.HOUSE_NM,
    lat: point.lat,
    lng: point.lng,
    status,
    type: item.HOUSE_SECD_NM || item.HOUSE_DTL_SECD_NM || '아파트 분양',
    address: item.HSSPLY_ADRES || '',
    noticeDate: cleanDate(item.RCRIT_PBLANC_DE),
    applicationPeriod: [start, end].filter(Boolean).join(' ~ '),
    winnerDate: cleanDate(item.PRZWNER_PRESNATN_DE),
    units: item.TOT_SUPLY_HSHLDCO || '',
    price: item.LTTOT_TOP_AMOUNT || '',
    distance: `시·군·구 중심 약 ${Math.round(distanceKm)} km`,
    houseManageNo,
    pblancNo,
    applyhomeUrl: houseManageNo && pblancNo ? applyhomeUrl(item) : '',
    source: '한국부동산원 청약홈'
  };
}

await mkdir('data', {recursive: true});
const allRows = [];
for (const region of regionNames) allRows.push(...await getRegionNotices(region));

const uniqueRows = [...new Map(allRows
  .filter(item => item.HOUSE_NM && item.HSSPLY_ADRES && item.HOUSE_MANAGE_NO && item.PBLANC_NO)
  .filter(item => {
    const date = cleanDate(item.RCRIT_PBLANC_DE);
    return date && new Date(`${date}T23:59:59`) >= recentDate;
  })
  .map(item => [`${item.HOUSE_MANAGE_NO}-${item.PBLANC_NO}`, item])).values()]
  .sort((a, b) => cleanDate(b.RCRIT_PBLANC_DE).localeCompare(cleanDate(a.RCRIT_PBLANC_DE)));

const notices = [];
let skippedAddresses = 0;
for (const item of uniqueRows) {
  const address = String(item.HSSPLY_ADRES ?? '');
  if (!address.startsWith('서울특별시') && !address.startsWith('경기도')) continue;
  const point = regionalCenter(address);
  if (!point) { skippedAddresses++; continue; }
  const distanceKm = haversineKm(center, point);
  notices.push(toNotice(item, point, distanceKm));
}

if (notices.length === 0) {
  throw new Error('No recent Seoul/Gyeonggi notices were geocoded; keeping the previous snapshot.');
}

notices.sort((a, b) => haversineKm(center, a) - haversineKm(center, b) || b.noticeDate.localeCompare(a.noticeDate));
await writeFile(dataPath, `${JSON.stringify({updatedAt: new Date().toISOString(), region: '서울·경기', items: notices}, null, 2)}\n`, 'utf8');
console.log(`Saved ${notices.length} Seoul/Gyeonggi notices; skipped ${skippedAddresses} unsupported addresses.`);

