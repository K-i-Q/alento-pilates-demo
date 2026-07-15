import {useEffect, useState} from 'react'

type ModalityId = 'individual' | 'dupla' | 'mat'

type Modality = {
  id: ModalityId
  eyebrow: string
  title: string
  description: string
  detail: string
  rhythm: string
  image: string
  imageAlt: string
}

const navItems = [
  {label: 'Método', href: '#metodo'},
  {label: 'Modalidades', href: '#modalidades'},
  {label: 'Ambiente', href: '#ambiente'},
  {label: 'Instrutores', href: '#instrutores'},
  {label: 'Contato', href: '#contato'},
]

const modalities: Modality[] = [
  {
    id: 'individual',
    eyebrow: '01 · um corpo, um percurso',
    title: 'Pilates individual',
    description:
      'Uma prática desenhada a partir do seu momento, com atenção integral do instrutor e repertório adaptado ao longo de cada encontro.',
    detail: 'Aparelhos e solo · 50 minutos',
    rhythm: 'Acompanhamento próximo, progressão consciente.',
    image: '/site-media/individual.jpg',
    imageAlt: 'Prática individual de pilates em aparelho, em ambiente iluminado',
  },
  {
    id: 'dupla',
    eyebrow: '02 · presença compartilhada',
    title: 'Pilates em dupla',
    description:
      'Para quem gosta de dividir a experiência sem abrir mão de cuidado. Dois percursos acompanhados lado a lado, cada um em seu ritmo.',
    detail: 'Aparelhos · 50 minutos',
    rhythm: 'Troca, constância e orientação atenta.',
    image: '/site-media/dupla.jpg',
    imageAlt: 'Duas pessoas praticando pilates com orientação em estúdio claro',
  },
  {
    id: 'mat',
    eyebrow: '03 · movimento em conjunto',
    title: 'Mat Pilates',
    description:
      'Turmas pequenas no solo, com acessórios e sequências que exploram mobilidade, força integrada, coordenação e fluidez.',
    detail: 'Até 6 pessoas · 45 minutos',
    rhythm: 'Energia coletiva, instrução cuidadosa.',
    image: '/site-media/mat.jpg',
    imageAlt: 'Pequeno grupo em prática de pilates no solo',
  },
]

const instructors = [
  {
    name: 'Lia Monteiro',
    role: 'Movimento e escuta',
    education: 'Educação Física · Pilates clássico e contemporâneo',
    quote: 'Ensinar começa por perceber o que o corpo já sabe.',
  },
  {
    name: 'Caio Nunes',
    role: 'Força e coordenação',
    education: 'Fisioterapia · Controle motor e movimento funcional',
    quote: 'Precisão não é rigidez. É encontrar clareza no gesto.',
  },
  {
    name: 'Marina Rocha',
    role: 'Mobilidade e ritmo',
    education: 'Dança e Educação Física · Pilates e consciência corporal',
    quote: 'Respirar dá espaço para o movimento acontecer inteiro.',
  },
]

const benefits = [
  ['Mobilidade', 'Mais espaço e fluidez para os movimentos do cotidiano.'],
  ['Consciência corporal', 'Atenção à respiração, aos apoios e à organização do gesto.'],
  ['Força integrada', 'Trabalho global, progressivo e orientado com cuidado.'],
  ['Coordenação', 'Sequências que aproximam intenção, ritmo e movimento.'],
  ['Equilíbrio', 'Estabilidade construída com controle e adaptação.'],
  ['Bem-estar', 'Uma pausa ativa para estar presente no próprio corpo.'],
]

const testimonials = [
  {
    quote:
      'No Alento, entendi que constância pode ser gentil. Saio das aulas mais atenta ao jeito como me movimento durante o dia.',
    name: 'Beatriz, 38',
    context: 'aluna há 1 ano · relato fictício',
  },
  {
    quote:
      'A orientação é precisa, mas nunca apressada. Cada exercício parece fazer sentido dentro de um percurso maior.',
    name: 'Renato, 46',
    context: 'aluno de prática individual · relato fictício',
  },
  {
    quote:
      'Gosto da turma pequena e do silêncio do espaço. É uma hora em que movimento e presença ficam na mesma conversa.',
    name: 'Luiza, 31',
    context: 'aluna de Mat Pilates · relato fictício',
  },
]

function Arrow({direction = 'down'}: {direction?: 'down' | 'right'}) {
  return <span aria-hidden="true" className={`arrow arrow--${direction}`}>↘</span>
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeModality, setActiveModality] = useState<ModalityId>('individual')
  const modality = modalities.find((item) => item.id === activeModality) ?? modalities[0]

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="site" data-demo="site">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>

      <header className="header">
        <a className="brand" href="#inicio" aria-label="Alento Pilates — início" onClick={closeMenu}>
          <span className="brand__mark" aria-hidden="true" />
          <span>alento</span>
        </a>

        <nav className="nav nav--desktop" aria-label="Navegação principal">
          {navItems.map((item) => (
            <a key={item.href} href={item.href}>{item.label}</a>
          ))}
        </nav>

        <a className="header__contact" href="#contato">Vamos conversar</a>

        <button
          className="menu-toggle"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          data-demo="mobile-menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
        </button>

        <nav
          id="mobile-navigation"
          className={`mobile-nav ${menuOpen ? 'mobile-nav--open' : ''}`}
          aria-label="Navegação mobile"
          data-demo="mobile-menu"
          aria-hidden={!menuOpen}
        >
          <div className="mobile-nav__inner">
            <p className="micro-label">Percorra o Alento</p>
            {navItems.map((item, index) => (
              <a key={item.href} href={item.href} onClick={closeMenu} tabIndex={menuOpen ? 0 : -1}>
                <span>0{index + 1}</span>{item.label}
              </a>
            ))}
            <p className="mobile-nav__note">Site demonstrativo · dados fictícios</p>
          </div>
        </nav>
      </header>

      <main id="conteudo">
        <section id="inicio" className="hero" data-demo="hero">
          <div className="elastic-line elastic-line--hero" aria-hidden="true"><i /></div>

          <div className="hero__content" data-proof="hero">
            <p className="eyebrow"><span>Estúdio de Pilates</span><span>Vila Madalena · SP</span></p>
            <h1><span>Precisão</span><span>que respira.</span></h1>
            <div className="hero__statement">
              <p>Movimento com atenção, técnica com escuta e espaço para encontrar o seu próprio ritmo.</p>
              <a className="circle-link" href="#metodo" aria-label="Conheça o método Alento">
                <span>Conheça<br />o método</span>
                <Arrow />
              </a>
            </div>
          </div>

          <figure className="hero__image">
            <img src="/site-media/hero.jpg" alt="Pessoa praticando pilates em um estúdio banhado por luz natural" />
            <figcaption>
              <span>presença</span>
              <span>controle</span>
              <span>fluidez</span>
            </figcaption>
          </figure>

          <p className="hero__fiction">Alento é uma marca fictícia criada para demonstração.</p>
        </section>

        <section id="metodo" className="method section" data-demo="method">
          <div className="section-index"><span>01</span><span>Nosso método</span></div>
          <div className="method__intro" data-proof="method">
            <p className="micro-label">Técnica a serviço da experiência</p>
            <h2>Antes de orientar,<br /><em>a gente observa.</em></h2>
            <p className="method__lead">
              O método Alento combina princípios do Pilates com uma condução próxima e contemporânea. Cada encontro parte de três movimentos simples: escutar, organizar e expandir.
            </p>
          </div>

          <div className="score" aria-label="Etapas do método Alento">
            <article className="score__item">
              <div className="score__marker"><span>01</span><i /></div>
              <div>
                <p className="score__verb">Escutar</p>
                <h3>O seu ponto de partida importa.</h3>
                <p>Conversamos sobre rotina, repertório e expectativas para conduzir a prática com contexto e atenção.</p>
              </div>
            </article>
            <article className="score__item">
              <div className="score__marker"><span>02</span><i /></div>
              <div>
                <p className="score__verb">Organizar</p>
                <h3>Clareza antes de intensidade.</h3>
                <p>Respiração, apoios e alinhamento ajudam a construir movimentos precisos, possíveis e progressivos.</p>
              </div>
            </article>
            <article className="score__item">
              <div className="score__marker"><span>03</span><i /></div>
              <div>
                <p className="score__verb">Expandir</p>
                <h3>Autonomia que vai além da aula.</h3>
                <p>O repertório cresce sem pressa, criando confiança para perceber e mover o corpo no dia a dia.</p>
              </div>
            </article>
          </div>

          <figure className="method__image">
            <img src="/site-media/guidance.jpg" alt="Mãos de instrutora orientando um movimento de pilates" loading="lazy" />
            <figcaption>Orientação próxima, sem automatismos.</figcaption>
          </figure>
        </section>

        <section id="modalidades" className="modalities section" data-demo="modalities">
          <div className="section-index section-index--light"><span>02</span><span>Modalidades</span></div>
          <div className="modalities__heading" data-proof="modalities">
            <p className="micro-label">Três formas de estar presente</p>
            <h2>O ritmo muda.<br />O cuidado permanece.</h2>
          </div>

          <div className="modality-tabs" role="tablist" aria-label="Escolha uma modalidade">
            {modalities.map((item, index) => (
              <button
                key={item.id}
                id={`tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={activeModality === item.id}
                aria-controls={`panel-${item.id}`}
                tabIndex={activeModality === item.id ? 0 : -1}
                className={activeModality === item.id ? 'is-active' : ''}
                data-demo-modality={item.id}
                onClick={() => setActiveModality(item.id)}
              >
                <span>0{index + 1}</span>{item.title}
              </button>
            ))}
          </div>

          <div
            id={`panel-${modality.id}`}
            className="modality-panel"
            role="tabpanel"
            aria-labelledby={`tab-${modality.id}`}
          >
            <figure className="modality-panel__image" key={modality.id}>
              <img src={modality.image} alt={modality.imageAlt} loading="lazy" />
              <figcaption>Imagem ilustrativa</figcaption>
            </figure>
            <div className="modality-panel__copy">
              <p className="eyebrow-line">{modality.eyebrow}</p>
              <h3>{modality.title}</h3>
              <p className="modality-panel__description">{modality.description}</p>
              <dl>
                <div><dt>Formato</dt><dd>{modality.detail}</dd></div>
                <div><dt>Experiência</dt><dd>{modality.rhythm}</dd></div>
              </dl>
              <a href="#contato" className="text-link">Entender qual combina comigo <Arrow direction="right" /></a>
            </div>
          </div>
        </section>

        <section id="ambiente" className="space section" data-demo="space">
          <div className="section-index"><span>03</span><span>O ambiente</span></div>
          <div className="space__heading" data-proof="space">
            <p className="micro-label">Uma pausa no ritmo de fora</p>
            <h2>Luz, silêncio<br />e espaço para mover.</h2>
            <p>Desenhamos o estúdio para acolher concentração e leveza: poucos estímulos, materiais naturais e equipamentos com distância para que cada prática tenha respiro.</p>
          </div>

          <div className="space__gallery">
            <figure className="space__wide">
              <img src="/site-media/space.jpg" alt="Estúdio de pilates amplo com aparelhos e luz natural" loading="lazy" />
              <figcaption><span>Sala Alento</span><span>luz natural · ventilação · até 6 pessoas</span></figcaption>
            </figure>
            <figure className="space__detail">
              <img src="/site-media/detail.jpg" alt="Detalhe de equipamento de pilates e materiais naturais" loading="lazy" />
              <figcaption>Texturas calmas, atenção inteira.</figcaption>
            </figure>
            <div className="space__notes" aria-label="Características do ambiente">
              <p><span>01</span>Reformers, cadillac, chair e acessórios</p>
              <p><span>02</span>Vestiário individual e armários</p>
              <p><span>03</span>Água filtrada e área de chegada</p>
            </div>
          </div>
        </section>

        <section id="instrutores" className="instructors section" data-demo="instructors">
          <div className="section-index"><span>04</span><span>Instrutores</span></div>
          <div className="instructors__heading" data-proof="instructors">
            <p className="micro-label">Pessoas que ensinam pessoas</p>
            <h2>Olhar atento.<br /><em>Voz tranquila.</em></h2>
          </div>

          <figure className="instructors__image">
            <img src="/site-media/instructors.jpg" alt="Pessoa sorrindo em retrato esportivo com luz natural" loading="lazy" />
            <figcaption>Imagem ilustrativa — profissionais e nomes apresentados são fictícios.</figcaption>
          </figure>

          <div className="instructor-list">
            {instructors.map((instructor, index) => (
              <article key={instructor.name} className="instructor">
                <span className="instructor__number">0{index + 1}</span>
                <div className="instructor__identity">
                  <h3>{instructor.name}</h3>
                  <p>{instructor.role}</p>
                </div>
                <p className="instructor__education">{instructor.education}</p>
                <blockquote>“{instructor.quote}”</blockquote>
              </article>
            ))}
          </div>
        </section>

        <section id="beneficios" className="benefits section" data-demo="benefits">
          <div className="section-index section-index--light"><span>05</span><span>Benefícios</span></div>
          <div className="benefits__intro" data-proof="benefits">
            <p className="micro-label">O que a prática pode cultivar</p>
            <h2>Presença também<br />se exercita.</h2>
            <p>Com orientação e regularidade, o Pilates pode contribuir para diferentes dimensões do movimento e do bem-estar.</p>
          </div>

          <div className="benefit-field">
            {benefits.map(([title, description], index) => (
              <article key={title} className="benefit">
                <span>0{index + 1}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <p className="benefits__note">A prática não substitui avaliação ou acompanhamento de profissionais de saúde.</p>
        </section>

        <section id="depoimentos" className="testimonials section" data-demo="testimonials">
          <div className="section-index"><span>06</span><span>Depoimentos</span></div>
          <div className="testimonials__heading" data-proof="testimonials">
            <p className="micro-label">Relatos ilustrativos</p>
            <h2>Quando o movimento<br /><em>encontra eco.</em></h2>
          </div>

          <div className="testimonial-list">
            {testimonials.map((testimonial, index) => (
              <figure className="testimonial" key={testimonial.name}>
                <span className="testimonial__pause" aria-hidden="true">{index + 1}</span>
                <blockquote>“{testimonial.quote}”</blockquote>
                <figcaption><strong>{testimonial.name}</strong><span>{testimonial.context}</span></figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section id="contato" className="contact section" data-demo="contact">
          <div className="contact__line" aria-hidden="true"><i /></div>
          <div className="section-index section-index--light"><span>07</span><span>Contato</span></div>
          <div className="contact__letter" data-proof="contact">
            <p className="micro-label">Sem pressa, sem agenda automática</p>
            <h2>Quer entender se o<br />Alento combina com você?</h2>
            <p className="contact__lead">Escreva para a gente. A conversa começa por ouvir o que você procura e explicar como cada modalidade funciona.</p>
            <a className="contact__cta" href="mailto:ola@alento.example" data-demo="contact-link">
              <span>Conversar com o estúdio</span><Arrow direction="right" />
            </a>
          </div>

          <div className="contact__details">
            <div>
              <p className="micro-label">Onde estamos</p>
              <address>Rua Harmonia, 218<br />Vila Madalena · São Paulo</address>
            </div>
            <div>
              <p className="micro-label">Horários de conversa</p>
              <p>Segunda a sexta · 7h às 20h<br />Sábado · 8h às 13h</p>
            </div>
            <div>
              <p className="micro-label">Canais</p>
              <p><a href="mailto:ola@alento.example">ola@alento.example</a><br /><span>(11) 0000-0000</span></p>
            </div>
          </div>

          <p className="contact__disclaimer">Endereço, horários, contatos e marca são fictícios. Este site é uma demonstração e não realiza agendamentos.</p>
        </section>
      </main>

      <footer className="footer" data-demo="footer">
        <a className="brand brand--footer" href="#inicio" aria-label="Voltar ao início"><span className="brand__mark" aria-hidden="true" /><span>alento</span></a>
        <p>Movimento · atenção · presença</p>
        <p>Projeto demonstrativo © 2026</p>
        <a href="#inicio">Voltar ao início ↑</a>
      </footer>
    </div>
  )
}

export default App
