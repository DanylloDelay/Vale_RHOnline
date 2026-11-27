/*
 * Direção editável da proposta em quatro atos.
 * Ato 3 usa a gravação recebida de No Mesmo Ritmo (126 segundos).
 * Os demais atos mantêm avanço manual; não há limite global de 300 segundos.
 * Inserir somente nomes, imagens, indicadores, relatos, letra e áudio validados.
 * Uma lacuna significa conteúdo pendente, nunca um resultado igual a zero.
 */
window.PROPOSAL_CONTENT = {
  title: 'Celebrar Quem Somos',
  year: 2026,
  draft: true,
  status: 'Proposta navegável · música, letra, grandes números e 100 fotos recebidos',
  durationNote: 'No Mesmo Ritmo · 2min06 no terceiro ato. Abertura, time e encerramento com avanço manual.',
  areaWords: ['RH', 'MATRICIAL', 'PROJETOS', 'RH ONLINE'],
  areaCombined: ['RH MATRICIAL', 'PROJETOS', 'RH ONLINE'],
  acts: [
    { id: 'opening', title: 'Abertura da área', mode: 'manual' },
    { id: 'stars', title: 'Nossas estrelas', mode: 'manual' },
    { id: 'clip', title: 'O clipe do ano', mode: 'auto' },
    { id: 'finale', title: 'Encerramento', mode: 'manual' }
  ],
  teams: [
    { id: 'matricial', title: 'RH Matricial e Projetos', count: 11 },
    { id: 'online', title: 'RH Online', count: 12 }
  ],
  people: [
    { id: 'slot-01', name: 'Nome a receber', group: 'matricial', image: null, slot: 1 },
    { id: 'slot-02', name: 'Nome a receber', group: 'matricial', image: null, slot: 2 },
    { id: 'slot-03', name: 'Nome a receber', group: 'matricial', image: null, slot: 3 },
    { id: 'slot-04', name: 'Nome a receber', group: 'matricial', image: null, slot: 4 },
    { id: 'slot-05', name: 'Nome a receber', group: 'matricial', image: null, slot: 5 },
    { id: 'slot-06', name: 'Nome a receber', group: 'matricial', image: null, slot: 6 },
    { id: 'slot-07', name: 'Nome a receber', group: 'matricial', image: null, slot: 7 },
    { id: 'slot-08', name: 'Nome a receber', group: 'matricial', image: null, slot: 8 },
    { id: 'slot-09', name: 'Nome a receber', group: 'matricial', image: null, slot: 9 },
    { id: 'slot-10', name: 'Nome a receber', group: 'matricial', image: null, slot: 10 },
    { id: 'slot-11', name: 'Nome a receber', group: 'matricial', image: null, slot: 11 },
    { id: 'slot-12', name: 'Nome a receber', group: 'online', image: null, slot: 12 },
    { id: 'slot-13', name: 'Nome a receber', group: 'online', image: null, slot: 13 },
    { id: 'slot-14', name: 'Nome a receber', group: 'online', image: null, slot: 14 },
    { id: 'slot-15', name: 'Nome a receber', group: 'online', image: null, slot: 15 },
    { id: 'slot-16', name: 'Nome a receber', group: 'online', image: null, slot: 16 },
    { id: 'slot-17', name: 'Nome a receber', group: 'online', image: null, slot: 17 },
    { id: 'slot-18', name: 'Nome a receber', group: 'online', image: null, slot: 18 },
    { id: 'slot-19', name: 'Nome a receber', group: 'online', image: null, slot: 19 },
    { id: 'slot-20', name: 'Nome a receber', group: 'online', image: null, slot: 20 },
    { id: 'slot-21', name: 'Nome a receber', group: 'online', image: null, slot: 21 },
    { id: 'slot-22', name: 'Nome a receber', group: 'online', image: null, slot: 22 },
    { id: 'slot-23', name: 'Nome a receber', group: 'online', image: null, slot: 23 }
  ],
  manualPages: [
    { id: 'matricial-1', teamId: 'matricial', peopleIds: ['slot-01', 'slot-02', 'slot-03', 'slot-04', 'slot-05', 'slot-06'] },
    { id: 'matricial-2', teamId: 'matricial', peopleIds: ['slot-07', 'slot-08', 'slot-09', 'slot-10', 'slot-11'] },
    { id: 'online-1', teamId: 'online', peopleIds: ['slot-12', 'slot-13', 'slot-14', 'slot-15', 'slot-16', 'slot-17'] },
    { id: 'online-2', teamId: 'online', peopleIds: ['slot-18', 'slot-19', 'slot-20', 'slot-21', 'slot-22', 'slot-23'] }
  ],
  clip: {
    duration: 126,
    bpm: 120,
    draft: true,
    audioSrc: 'assets/audio/no-mesmo-ritmo.mp3',
    songTitle: 'No Mesmo Ritmo',
    lyrics: window.PROPOSAL_SONG?.lyrics || [],
    lyricsStatus: 'Letra fornecida pelo usuário; marcações temporais editáveis em content/song-lyrics.json.',
    indicator: null,
    photos: window.PROPOSAL_PHOTOS.items,
    cues: [
      {
        id: 'curtain', kind: 'curtain', start: 0, end: 4.8,
        kicker: 'ABRE A CORTINA',
        title: 'No mesmo\nritmo.',
        support: 'Pessoas e negócio. Um grande show.'
      },
      ...window.PROPOSAL_METRICS.scenes.map(scene => ({ ...scene, kind: 'metric' })),
      ...window.ProposalGallery.plan(window.PROPOSAL_PHOTOS.items, 58.6, 126)
    ]
  },
  finale: {
    draft: true,
    pages: [
      {
        id: 'people', draft: true,
        kicker: 'CELEBRAR QUEM SOMOS',
        title: 'Feito de gente.',
        quote: 'Os números contam o que entregamos. As pessoas contam por que tudo isso foi possível.'
      },
      {
        id: 'next-hits', draft: true,
        kicker: 'CELEBRAR QUEM SOMOS — 2026',
        title: '2026.\nQue venham os próximos hits.',
        quote: '2026. Que venham os próximos hits.'
      }
    ]
  }
};
