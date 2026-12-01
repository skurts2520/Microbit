// Dados da empresa — usados em SEO, Open Graph e Schema.org (JSON-LD).
// Ajuste com as informações reais da Microbit.
export const EMPRESA = {
  nome: 'Microbit',
  nomeCompleto: 'Microbit Informática e Impressoras',
  slogan: 'Assistência técnica em impressoras e informática',
  descricao:
    'Microbit: assistência técnica especializada em impressoras, outsourcing de impressão e suporte em informática. Acompanhe atendimentos, clientes, técnicos e equipamentos monitorados pelo PrintWayy.',
  telefone: '+55-47-3348-6242', // formato internacional (links e Schema)
  telefoneExibicao: '(47) 3348-6242',
  whatsapp: '+5500000000000',
  email: 'contato@microbit.com.br',
  endereco: {
    rua: 'Rua Alexandre Fleming, 493',
    bairro: '',
    cidade: 'Itajaí',
    estado: 'SC',
    cep: '', // preencha o CEP
    pais: 'BR',
  },
  geo: { latitude: -26.9078, longitude: -48.6619 }, // aproximado (Itajaí) — ajuste com a localização exata
  horario: [
    { dias: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], abre: '08:00', fecha: '18:00' },
    { dias: ['Saturday'], abre: '08:00', fecha: '12:00' },
  ],
  areaAtendida: ['Itajaí'],
  servicos: [
    'Manutenção de impressoras',
    'Outsourcing de impressão',
    'Monitoramento de impressoras com PrintWayy',
    'Suporte técnico em informática',
  ],
  redes: [
    // 'https://www.instagram.com/microbit',
    // 'https://www.facebook.com/microbit',
  ],
  logo: '/logo.svg',
  ogImage: '/og-image.png',
  idioma: 'pt-BR',
  locale: 'pt_BR',
  twitter: '', // ex.: '@microbit'
  // Painel interno: true = páginas indexáveis; false = adiciona noindex em todas
  indexar: true,
};
