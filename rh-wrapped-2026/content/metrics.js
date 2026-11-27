/*
 * Dados recebidos no arquivo Grandes Números-1.txt.
 * As cenas incorporam os esclarecimentos posteriores do usuário: alcance
 * aproximado de 86% e sinais negativos de inclusão preservados em notas.
 * Os números são exibidos prontos, preservando as casas da fonte.
 * "Mais de" não significa contagem exata; o valor numérico é só base visual
 * de referência e deve sempre permanecer acompanhado do sinal e do rótulo.
 */
window.PROPOSAL_METRICS = {
  version: 2,
  source: {
    filename: 'Grandes Números-1.txt',
    path: '.codex-attachments/12763132-ea70-4f85-b690-73605afb0c8a/8279d35f-1b9e-4b3a-bd82-49d8ebd81974/Grandes Números-1.txt',
    provenance: 'Arquivo fornecido pelo usuário; nenhuma consulta externa.',
    rawText: 'RH Matricial & Projeto:\n\n👷 Projetos Minério de Ferro: 556 pessoas | 76 líderes | 37,41% mulheres | -11% inclusão | 31,88% negros na liderança\n\n⚙️ Engenharia: 362 pessoas | 47 líderes | 38,12% mulheres | -14,2% inclusão | 31,91% negros na liderança\n\n🦺 Serviços Operacionais e Segurança Empresarial: 751 pessoas | 93 líderes | 51,40% mulheres | 17,9% inclusão | 47,78% negros na liderança\n\nTotal das três estruturas: 1.669 empregados próprios e 216 líderes\n\nRH Online:\n\n💻 RH Online: 2.267 coordenadores | 1.966 (88%) que já buscaram o nosso atendimento | + de 25 mil atendimentos (desde de 2023)  | atendimento disponível de 8hs a 00hs de segunda a sexta  | + de 20 turmas de capacitação em 2026 com + de 2 mil líderes impactados'
  },
  curation: {
    status: 'Conteúdo recebido e esclarecimentos do usuário aplicados; limites de interpretação registrados em pending.',
    countsAnimate: false,
    percentagesAnimate: false,
    numberEntranceAnimate: true,
    photosStart: 58.6,
    notes: [
      'A contagem de 1.966 descreve coordenadores que já buscaram atendimento; não é a quantidade de atendimentos.',
      'O usuário autorizou 86 para o alcance do atendimento; apresentar como aproximadamente 86%, mantendo a base calculada de aproximadamente 86,72% no registro.',
      'Os sinais negativos de inclusão foram confirmados como perda pelo usuário. Mostrar os percentuais exatos em notas discretas, sem converter para pontos percentuais ou atribuir período.',
      'Mais de 25 mil atendimentos têm escopo desde 2023; não apresentar como total de 2026.',
      'Mais de 20 turmas de capacitação têm escopo em 2026; mais de 2 mil líderes impactados está associado a essas capacitações.',
      'A fonte não informa se os líderes impactados são pessoas únicas; não acrescentar esse atributo.',
      'Não afirmar pessoas únicas, somar públicos ou transformar limites superiores abertos em contagens exatas.',
      'Os dados estruturais não trazem data de corte no arquivo recebido; não atribuir período adicional.',
      'As horas informadas são de disponibilidade de atendimento, de segunda a sexta; não representam atendimento contínuo de 24 horas.'
    ]
  },
  data: {
    structures: [
      { id: 'pmf', name: 'Projetos Minério de Ferro', people: 556, leaders: 76, women: '37,41%', blackLeadership: '31,88%', inclusion: { display: '-11%', interpretation: 'variação negativa confirmada pelo usuário', definition: null, period: null } },
      { id: 'engineering', name: 'Engenharia', people: 362, leaders: 47, women: '38,12%', blackLeadership: '31,91%', inclusion: { display: '-14,2%', interpretation: 'variação negativa confirmada pelo usuário', definition: null, period: null } },
      { id: 'services', name: 'Serviços Operacionais e Segurança Empresarial', people: 751, leaders: 93, women: '51,40%', blackLeadership: '47,78%', inclusion: { display: '17,9%', interpretation: null, definition: null, period: null } }
    ],
    structureTotal: { ownEmployees: 1669, leaders: 216, scope: 'Total das três estruturas informadas no arquivo' },
    online: {
      coordinators: 2267,
      coordinatorsWhoSoughtService: 1966,
      serviceReach: { display: '≈86%', approximate: true, userClarification: 'pode ser 86', calculatedPercent: 86.72254080282312 },
      serviceCount: { moreThan: 25000, scope: 'desde 2023' },
      serviceAvailability: { from: '8h', to: '00h', days: 'segunda a sexta' },
      trainingClasses: { moreThan: 20, scope: 'capacitação em 2026' },
      leadersImpacted: { moreThan: 2000, scope: 'nas capacitações em 2026' }
    }
  },
  pending: [
    {
      id: 'inclusion-definition-and-sign',
      status: 'Sinais negativos confirmados pelo usuário; definição e período/base não informados',
      omittedFromScenes: false,
      userClarification: 'perdeu %',
      confirmedNegativeVariation: ['Projetos Minério de Ferro', 'Engenharia'],
      uncertainty: 'A definição, o período e a base de inclusão ainda não foram explicados. Não inferir pontos percentuais ou interpretar 17,9% como ganho.',
      sourceValues: [
        { structure: 'Projetos Minério de Ferro', display: '-11%' },
        { structure: 'Engenharia', display: '-14,2%' },
        { structure: 'Serviços Operacionais e Segurança Empresarial', display: '17,9%' }
      ],
      decision: 'Exibir Inclusão: -11% · variação negativa e Inclusão: -14,2% · variação negativa em notas discretas das respectivas estruturas. Exibir Inclusão: 17,9% na terceira, sem chamar ganho. Preservar os sinais e a unidade %.'
    },
    {
      id: 'online-service-percentage',
      status: '86 autorizado pelo usuário para apresentação aproximada',
      omittedFromScenes: false,
      sourceDisplay: '1.966 (88%)',
      numerator: 1966,
      denominator: 2267,
      reportedPercent: '88%',
      derivedDiagnosticPercent: 86.72254080282312,
      derivedDiagnosticDisplay: 'aproximadamente 86,72%',
      userClarification: 'pode ser 86',
      approvedDisplay: '≈86%',
      approximate: true,
      uncertainty: 'A proporção calculada é aproximadamente 86,72%; a opção 86 aprovada pelo usuário não deve ser apresentada como percentual exato nem como arredondamento matemático para inteiro.',
      decision: 'Apresentar ≈86% como apoio à contagem de 1.966 coordenadores que já buscaram atendimento. O 88% original permanece só no registro da fonte e não aparece nas cenas.'
    }
  ],
  scenes: [
    {
      id: 'structure-total', start: 4.8, end: 12.3,
      section: 'RH Matricial e Projetos',
      kicker: 'TRÊS ESTRUTURAS. UM MESMO RITMO.',
      title: 'Gente que\nmove o futuro.',
      layout: 'total', icon: 'people', palette: 'petrol',
      hero: { value: 1669, display: '1.669', label: 'empregados próprios nas três estruturas', shortLabel: 'empregados próprios' },
      secondary: [
        { value: 216, display: '216', label: 'líderes nas três estruturas', shortLabel: 'líderes' }
      ],
      note: 'Projetos Minério de Ferro · Engenharia · Serviços Operacionais e Segurança Empresarial'
    },
    {
      id: 'pmf', start: 12.3, end: 19.96,
      section: 'RH Matricial e Projetos',
      kicker: 'PROJETOS MINÉRIO DE FERRO',
      title: 'Projetos Minério\nde Ferro.',
      layout: 'structure', icon: 'project', palette: 'rose',
      hero: { value: 556, display: '556', label: 'pessoas em Projetos Minério de Ferro', shortLabel: 'pessoas' },
      secondary: [
        { value: 76, display: '76', label: 'líderes em Projetos Minério de Ferro', shortLabel: 'líderes' },
        { value: 37.41, display: '37,41', suffix: '%', label: 'mulheres em Projetos Minério de Ferro', shortLabel: 'mulheres' },
        { value: 31.88, display: '31,88', suffix: '%', label: 'negros na liderança de Projetos Minério de Ferro', shortLabel: 'negros na liderança' }
      ],
      note: 'Inclusão: -11% · variação negativa'
    },
    {
      id: 'engineering', start: 19.96, end: 26.42,
      section: 'RH Matricial e Projetos',
      kicker: 'ENGENHARIA',
      title: 'Engenharia.',
      layout: 'structure', icon: 'engineering', palette: 'violet',
      hero: { value: 362, display: '362', label: 'pessoas em Engenharia', shortLabel: 'pessoas' },
      secondary: [
        { value: 47, display: '47', label: 'líderes em Engenharia', shortLabel: 'líderes' },
        { value: 38.12, display: '38,12', suffix: '%', label: 'mulheres em Engenharia', shortLabel: 'mulheres' },
        { value: 31.91, display: '31,91', suffix: '%', label: 'negros na liderança de Engenharia', shortLabel: 'negros na liderança' }
      ],
      note: 'Inclusão: -14,2% · variação negativa'
    },
    {
      id: 'operational-services', start: 26.42, end: 33.56,
      section: 'RH Matricial e Projetos',
      kicker: 'SERVIÇOS OPERACIONAIS E SEGURANÇA EMPRESARIAL',
      title: 'Serviços Operacionais\ne Segurança Empresarial.',
      layout: 'structure', icon: 'safety', palette: 'blue',
      hero: { value: 751, display: '751', label: 'pessoas em Serviços Operacionais e Segurança Empresarial', shortLabel: 'pessoas' },
      secondary: [
        { value: 93, display: '93', label: 'líderes em Serviços Operacionais e Segurança Empresarial', shortLabel: 'líderes' },
        { value: 51.4, display: '51,40', suffix: '%', label: 'mulheres em Serviços Operacionais e Segurança Empresarial', shortLabel: 'mulheres' },
        { value: 47.78, display: '47,78', suffix: '%', label: 'negros na liderança de Serviços Operacionais e Segurança Empresarial', shortLabel: 'negros na liderança' }
      ],
      note: 'Inclusão: 17,9%'
    },
    {
      id: 'online-coordinators', start: 33.56, end: 38.56,
      section: 'RH Online',
      kicker: 'RH ONLINE EM CONEXÃO',
      title: 'Perto de\nquem lidera.',
      layout: 'online', icon: 'connection', palette: 'petrol',
      hero: { value: 2267, display: '2.267', label: 'coordenadores no escopo informado do RH Online', shortLabel: 'coordenadores' },
      secondary: [
        { value: 1966, display: '1.966', label: 'coordenadores que já buscaram nosso atendimento', shortLabel: 'já buscaram nosso atendimento' },
        { value: 86, display: '86', prefix: '≈', suffix: '%', label: 'dos coordenadores já buscaram atendimento', shortLabel: 'alcance do atendimento' }
      ]
    },
    {
      id: 'online-service', start: 38.56, end: 48.08,
      section: 'RH Online',
      kicker: 'ATENDIMENTO QUE CONECTA',
      title: 'Escuta que\nsegue presente.',
      layout: 'service', icon: 'service', palette: 'rose',
      hero: { value: 25000, display: '25', label: 'atendimentos desde 2023', shortLabel: 'atendimentos desde 2023', prefix: '+', suffix: 'mil' },
      secondary: [
        { value: null, display: '8h às 00h', label: 'atendimento disponível de segunda a sexta', shortLabel: 'Atendimento · segunda a sexta' }
      ],
      note: 'Registros desde 2023'
    },
    {
      id: 'online-training', start: 48.08, end: 52.22,
      section: 'RH Online',
      kicker: 'CAPACITAÇÃO EM 2026',
      title: 'Aprender para\nseguir em frente.',
      layout: 'learning', icon: 'learning', palette: 'violet',
      hero: { value: 20, display: '20', label: 'turmas de capacitação em 2026', shortLabel: 'turmas de capacitação em 2026', prefix: '+' },
      secondary: []
    },
    {
      id: 'online-leaders-impacted', start: 52.22, end: 58.6,
      section: 'RH Online',
      kicker: 'CAPACITAÇÃO EM 2026',
      title: 'Talento\nem movimento.',
      layout: 'learning', icon: 'leadership', palette: 'blue',
      hero: { value: 2000, display: '2', label: 'líderes impactados nas capacitações em 2026', shortLabel: 'líderes impactados', prefix: '+', suffix: 'mil' },
      secondary: [],
      note: 'Capacitação em 2026'
    }
  ]
};
