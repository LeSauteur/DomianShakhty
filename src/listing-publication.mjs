import { categoryForListing } from "./listing-search.mjs";
import { classifyListing, mapDistricts } from "./map-geography.mjs";

export const PUBLICATION_DATE = '2026-11-03';
export const CONTENT_UPDATED_AT = '2026-11-05';
export const ACTIVE_LABEL = 'Актуально';
export const OWNER_APPROVAL = Object.freeze({
  date: PUBLICATION_DATE, basis: 'owner-decision', scope: 'continued-publication',
  note: 'Решение владельца от 03.11.2026 о сохранении всех опубликованных объявлений; не индивидуальный осмотр или независимая проверка.'
});
export function publicationApproval(item) {
  return {...item,status:'available',statusLabel:ACTIVE_LABEL,pageUpdatedAt:CONTENT_UPDATED_AT,
    verifiedAt:item.verifiedAt||PUBLICATION_DATE,
    verifiedBy:item.verifiedBy||'Решение владельца от 03.11.2026: подтверждение дальнейшей публикации, не осмотр объекта',
    publicationApproval:{...OWNER_APPROVAL}};
}
export function listingFacts(item) {
  const text=[item.description,...item.features||[]].join('\n');
  const unique = re => {const a=[...new Set([...text.matchAll(re)].map(m=>Number(m[1].replace(',','.'))))];return a.length===1?a[0]:null;};
  const floor=unique(/(?:^|\n)(\d{1,3})\s*этаж(?=\s|[.,;:]|$)/giu);
  const floors=unique(/(?:^|\n)\d{1,3}\s*этаж\s+из\s+(\d{1,3})(?=\s|[.,;:]|$)/giu);
  const kitchen=item.contentIssues?.some(i=>i.field==='kitchenArea')?null:unique(/(?:кухня|площадь\s+кухни)\s*(\d+(?:[.,]\d+)?)\s*м²/giu);
  const living=unique(/жилая\s+площадь\s*(\d+(?:[.,]\d+)?)\s*м²/giu);
  return {floor,floors,kitchen,living};
}
export function publicListing(item,transform = value=>value) {
  // The existing browser catalogue needs presentation data, not approval provenance.
  const {verifiedAt,verifiedBy,publicationApproval,pageUpdatedAt,contentIssues,descriptionOriginal,featuresOriginal,source,provenance,geography,coordinates,...visible}=item;

  const features = (item.features || []).map(transform);
  const classification = classifyListing(item);
  const district = classification.reason === 'locality' ? null : mapDistricts.find(d => d.key === classification.key);
  const facts = listingFacts(item);
  const conditionPattern = /^(?:(?:под ремонт|требует(?:ся)? (?:косметический )?ремонт[а]?|здание требует ремонта|жилое состояние|(?:хорошее|простое)(?: жилое)? состояние|(?:свежий|современный|хороший|качественный|дизайнерский|косметический|капитальный) ремонт|евроремонт|под чистовую отделку|(?:предчистовая|чистовая|простая|современная) отделка(?: white-box)?|без (?:финишной внутренней )?отделки|дом после капитального ремонта))[.!]?$/iu;
  const conditions = features.filter(text => conditionPattern.test(text));
  if (!conditions.length) conditions.push(...(item.description || "").split(/[,;.!?]\s*/u).map(text => text.trim()).filter(text => conditionPattern.test(text)));
  const propertyFacts = {
    category: categoryForListing(item),
    district: district?.name || null,
    floor: item.floor ?? facts.floor,
    floors: item.floors ?? facts.floors,
    condition: item.condition || [...new Set(conditions)].join(" · ") || null
  };
  return { ...visible, description: transform(item.description), features, propertyFacts };
}
