// Publication and availability are independent. Missing verification fails closed.
export const constructionLabels = Object.freeze({ building: 'Строится', ready: 'Сдан', mixed: 'Есть сданные и строящиеся корпуса', suspended: 'Строительство приостановлено', cancelled: 'Проект отменён', unknown: 'Статус уточняется' });
export const salesLabels = Object.freeze({ confirmed: 'Продажи от застройщика подтверждены', unknown: 'Наличие уточняется', completed: 'Продажи завершены', secondary_only: 'Только вторичный рынок' });
const validHttpUrl = value => { try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } };
// Fact verification is retained when visual material is missing. Approval belongs
// to this exact local image, not merely to a project or a nonempty cover field.
export const hasApprovedCover = item => {
  const c = item.cover, r = c?.publicationReview;
  return !!(c && r?.status === 'approved' && r.imageSrc === c.src &&
    r.projectSlug === item.slug && /^\d{4}-\d{2}-\d{2}$/.test(r.checkedAt || '') &&
    /^[a-f0-9]{64}$/.test(r.sha256 || '') &&
    c.src?.startsWith(`assets/images/newbuilds/${item.slug}/`) && c.src.endsWith('.webp') && !c.src.includes('..') &&
    c.width >= 640 && c.height >= 360 && c.alt?.trim() &&
    c.srcset?.length && c.srcset.some(v => v.src === c.src) &&
    c.srcset.every(v => v.src.startsWith(`assets/images/newbuilds/${item.slug}/`) && !v.src.includes('..') && v.src.endsWith('.webp') && /^[a-f0-9]{64}$/.test(r.variantHashes?.[v.src] || '')) &&
    validHttpUrl(c.source_url) && validHttpUrl(r.sourcePage) &&
    ((c.source_type === 'official' && r.rightsBasis === 'official_project_material') ||
     (r.rightsBasis === 'documented_permission' && validHttpUrl(r.permissionUrl))));
};
export const isPublishedNewbuild = item => item.verified === true && hasApprovedCover(item);
export const reviewNewbuilds = catalog => (catalog?.items || []).filter(i => !isPublishedNewbuild(i) && i.legacyPublished === true);
export const isActiveNewbuild = item => isPublishedNewbuild(item) && !['completed', 'secondary_only'].includes(item.sales?.status) && !['suspended', 'cancelled'].includes(item.construction?.status);
export const publishedNewbuilds = catalog => (catalog?.items || []).filter(isPublishedNewbuild);
export const activeNewbuilds = catalog => (catalog?.items || []).filter(isActiveNewbuild);
export const developerPath = item => `developers/${item.slug}.html`;
export const hasCurrentPrice = (item, today = new Date().toISOString().slice(0, 10)) => item.price?.verified === true && Number.isFinite(item.price.value) && item.price.value > 0 && (!item.price.validUntil || item.price.validUntil >= today);

export function validateNewbuilds(catalog, developers) {
  const ids = new Set(), slugs = new Set(), companies = new Map(developers.items.map(x => [x.id, x]));
  if (companies.size !== developers.items.length) throw new Error('Duplicate developer id');
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(value));
  const validUrl = value => { try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } };
  for (const item of catalog.items) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(item.slug) || ids.has(item.id) || slugs.has(item.slug)) throw new Error(`Duplicate/unsafe newbuild identity: ${item.slug}`);
    ids.add(item.id); slugs.add(item.slug);
    if (item.developerId && !companies.has(item.developerId)) throw new Error(`Missing developer: ${item.slug}`);
    if (item.verified !== true) continue;
    const sources = item.sources || [];
    if (!sources.length || sources.some(s => !validUrl(s.url) || !validDate(s.checkedAt))) throw new Error(`Invalid evidence: ${item.slug}`);
    if (!validDate(item.checkedAt) || item.verification?.sourceUrls?.some(url => !sources.some(s => s.url === url && ['official','registry'].includes(s.type)))) throw new Error(`Invalid verification: ${item.slug}`);
    if (!item.city || !item.developerId || !companies.get(item.developerId)?.verified || !item.checkedAt || !item.verification?.sourceUrls?.length) throw new Error(`Incomplete publication evidence: ${item.slug}`);
    for (const field of ['city', 'developer']) {
      if (!sources.some(s => ['official', 'registry'].includes(s.type) && s.fields?.includes(field) && s.checkedAt)) throw new Error(`Missing primary evidence for ${field}: ${item.slug}`);
    }
    for (const field of ['address', 'district', 'class']) {
      if (item[field] && !sources.some(s => ['official','registry'].includes(s.type) && s.fields?.includes(field))) throw new Error(`Missing primary evidence for ${field}: ${item.slug}`);
    }
    for (const [field, labels] of [['construction', constructionLabels], ['sales', salesLabels]]) {
      if (!labels[item[field]?.status]) throw new Error(`Invalid ${field}: ${item.slug}`);
      if (item[field].status !== 'unknown' && !sources.some(s => s.url === item[field].sourceUrl && ['official', 'registry'].includes(s.type)) ) throw new Error(`Missing ${field} source: ${item.slug}`);
    }
    if (item.price?.verified && (!Number.isFinite(item.price.value) || !item.price.checkedAt || !sources.some(s => s.url === item.price.sourceUrl && s.fields?.includes('price')))) throw new Error(`Unsubstantiated price: ${item.slug}`);
    if (item.deadline && !['Уточняется', 'Сдан'].includes(item.deadline) && (!validDate(item.deadlineEvidence?.checkedAt) || !sources.some(s => s.url === item.deadlineEvidence?.sourceUrl))) throw new Error(`Missing deadline evidence: ${item.slug}`);
    const legalIds = new Set((companies.get(item.developerId).legalEntities || []).map(e => e.id));
    if ((item.legalDeveloperIds || []).some(id => !legalIds.has(id))) throw new Error(`Unlinked legal developer: ${item.slug}`);
  }
  const developerSlugs = new Set();
  for (const d of developers.items) {
    if (developerSlugs.has(d.slug) || !/^[a-z0-9][a-z0-9-]*$/.test(d.slug)) throw new Error(`Duplicate/unsafe developer: ${d.slug}`);
    developerSlugs.add(d.slug);
    if (d.verified && (!validDate(d.checkedAt) || !d.sources?.length || d.sources.some(s => !validUrl(s.url)))) throw new Error(`Invalid developer evidence: ${d.slug}`);
    for (const entity of d.legalEntities || []) {
      if (!entity.name || !entity.sources?.length || (entity.inn && !/^\d{10}$/.test(entity.inn)) || (entity.ogrn && !/^\d{13}$/.test(entity.ogrn))) throw new Error(`Invalid legal entity: ${d.slug}`);
    }
  }
}
