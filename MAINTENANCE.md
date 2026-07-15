# Manutenção — OTS-DEMO-0009

## Identidade e limites

- Projeto: Alento — Estúdio de Pilates
- Referência imutável: `OTS-DEMO-0009`
- Slug: `alento-pilates`
- Repositório: `https://github.com/K-i-Q/alento-pilates-demo`
- Produção técnica: `https://alento-pilates-demo.vercel.app`
- Natureza: site institucional estático e fictício, sem banco, autenticação, API externa ou agendamento

Use `OTS-DEMO-0009` ao solicitar alterações. Marca, endereço, contatos, horários, instrutores, modalidades e depoimentos são demonstrativos. O conteúdo não substitui orientação profissional e não deve adquirir promessas clínicas sem revisão especializada.

## Mapa do código

- `src/App.tsx`: conteúdo, navegação, modalidades e contato estático.
- `src/styles.css`: identidade de partitura corporal, responsividade, foco e redução de movimento.
- `public/site-media/`: fotografias locais e ilustrativas; créditos em `IMAGE_CREDITS.md`.
- `scripts/capture.mjs`: QA desktop/mobile, Axe, interações, screenshots e fontes dedicadas ao vídeo.
- `src/remotion/index.tsx`: composição `AlentoShowcase` baseada somente nas capturas atuais.
- `scripts/video-audit.mjs`: render e inspeção de frames por cena e transição.
- `scripts/finalize-qa.mjs`: gate final de produção, vídeo e artefatos.
- `demo-manifest.json`: contrato canônico da fábrica.
- `generation-prompt.md`: intenção original; não sobrescrever em refinamentos.
- `artifacts/`: saída local regenerável; a entrega permanente vive no bucket `demo-assets`.

## Invariantes

- Manter indicação clara de que pessoas, relatos, endereço, horários e contatos são fictícios.
- Não adicionar backend, banco, login, pagamentos, agenda, formulário com envio ou chamadas de dados.
- Imagens de pessoas são ilustrativas e não devem ser associadas como retratos reais dos instrutores fictícios.
- Preservar o eixo elástico vertical, o ritmo respirado e os dípticos; não converter o site em dashboard, catálogo de cards ou estética fitness genérica.
- Benefícios devem permanecer responsáveis: mobilidade, consciência corporal, força integrada, coordenação, equilíbrio e bem-estar, sem alegações terapêuticas.
- O vídeo usa apenas capturas do deployment atual, com proporção preservada e slots separados para texto e mídia.
- Qualquer mudança visual material exige novas capturas, novo vídeo, auditoria de frames e nova revisão no CRM.
- Nunca publicar editorialmente por automação. Finalizar sempre em `review/private + ready_for_review`.

## Sequência de verificação

```bash
npm ci
npm run build
npm run dev -- --host 127.0.0.1
DEMO_URL=http://127.0.0.1:5173 npm run capture
npm run video:still
npm run video:render
npm run video:audit
npm run qa:finalize -- --approve-frame-audit
```

Após o deploy técnico, repetir captura, render, auditoria e gate final contra a URL estável. Conferir que `HEAD`, deployment, relatório, screenshots e MP4 pertencem à mesma revisão antes do upload e sync.
