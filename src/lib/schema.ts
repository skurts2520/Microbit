import { EMPRESA } from '../config';

export interface Migalha {
  nome: string;
  url: string; // caminho, ex.: /cadastros/clientes
}

const abs = (site: URL, p: string) => new URL(p, site).toString();

// Grafo Schema.org (JSON-LD) com Organização/Negócio local, WebSite, WebPage e Breadcrumb
export function montarSchema(opts: {
  site: URL;
  url: string;
  titulo: string;
  descricao: string;
  migalhas?: Migalha[];
  tipoPagina?: string;
  extra?: Record<string, unknown>[];
}) {
  const { site } = opts;
  const orgId = abs(site, '/#organizacao');
  const siteId = abs(site, '/#website');
  const e = EMPRESA;

  const negocio = {
    '@type': ['ProfessionalService', 'LocalBusiness'],
    '@id': orgId,
    name: e.nome,
    legalName: e.nomeCompleto,
    slogan: e.slogan,
    description: e.descricao,
    url: abs(site, '/'),
    logo: { '@type': 'ImageObject', url: abs(site, e.logo), width: 512, height: 512 },
    image: abs(site, e.ogImage),
    telephone: e.telefone,
    email: e.email,
    priceRange: '$$',
    address: {
      '@type': 'PostalAddress',
      streetAddress: e.endereco.rua,
      addressLocality: e.endereco.cidade,
      addressRegion: e.endereco.estado,
      ...(e.endereco.cep ? { postalCode: e.endereco.cep } : {}),
      addressCountry: e.endereco.pais,
    },
    geo: { '@type': 'GeoCoordinates', latitude: e.geo.latitude, longitude: e.geo.longitude },
    openingHoursSpecification: e.horario.map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.dias.map((d) => `https://schema.org/${d}`),
      opens: h.abre,
      closes: h.fecha,
    })),
    areaServed: e.areaAtendida.map((a) => ({ '@type': 'City', name: a })),
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: e.telefone,
      email: e.email,
      contactType: 'technical support',
      availableLanguage: ['Portuguese'],
    },
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Serviços Microbit',
      itemListElement: e.servicos.map((s) => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: s, provider: { '@id': orgId } },
      })),
    },
    ...(e.redes.length ? { sameAs: e.redes } : {}),
  };

  const website = {
    '@type': 'WebSite',
    '@id': siteId,
    url: abs(site, '/'),
    name: e.nome,
    description: e.descricao,
    inLanguage: e.idioma,
    publisher: { '@id': orgId },
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: abs(site, '/?q={termo}') },
      'query-input': 'required name=termo',
    },
  };

  const migalhas = [{ nome: 'Início', url: '/' }, ...(opts.migalhas ?? [])];
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    '@id': `${opts.url}#breadcrumb`,
    itemListElement: migalhas.map((m, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: m.nome,
      item: abs(site, m.url),
    })),
  };

  const pagina = {
    '@type': opts.tipoPagina ?? 'WebPage',
    '@id': `${opts.url}#webpage`,
    url: opts.url,
    name: opts.titulo,
    description: opts.descricao,
    inLanguage: e.idioma,
    isPartOf: { '@id': siteId },
    about: { '@id': orgId },
    breadcrumb: { '@id': `${opts.url}#breadcrumb` },
    primaryImageOfPage: { '@type': 'ImageObject', url: abs(site, e.ogImage) },
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [negocio, website, pagina, breadcrumb, ...(opts.extra ?? [])],
  };
}
