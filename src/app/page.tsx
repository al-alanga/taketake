import {
  ArrowRight,
  BarChart3,
  BadgeCheck,
  Check,
  ChefHat,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  CreditCard,
  MapPin,
  MessageCircle,
  PackageCheck,
  QrCode,
  ShoppingBag,
  Smartphone,
  Store,
  TrendingUp,
  Truck,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";

const outcomes = [
  {
    icon: ShoppingBag,
    title: "Receba encomendas sem depender do chat",
    description:
      "Dê ao cliente um menu onde pode escolher os produtos e enviar o pedido com os dados necessários, sem criar conta.",
  },
  {
    icon: Clock3,
    title: "Saiba o que está por preparar",
    description:
      "Organize os pedidos por estado e ajude a equipa a perceber o que acabou de entrar, o que está em preparação e o que está pronto.",
  },
  {
    icon: TrendingUp,
    title: "Crie uma razão para voltarem",
    description:
      "Com o plano Growth, prepare campanhas e mecanismos de fidelização para incentivar novas compras.",
  },
];

const plans = [
  {
    name: "Commerce",
    price: "1.990",
    audience: "Para pôr as encomendas em ordem",
    description: "A base para receber pedidos online e organizar o trabalho diário.",
    features: [
      "Loja digital com a sua marca",
      "Produtos, categorias, variantes e extras",
      "Recepção e gestão de encomendas",
      "Painel de cozinha",
      "Histórico e indicadores essenciais",
    ],
  },
  {
    name: "Growth",
    price: "3.490",
    audience: "Para trabalhar a recompra",
    description: "Ferramentas adicionais para promover ofertas e fidelizar clientes.",
    features: [
      "Tudo o que inclui o Commerce",
      "Campanhas e promoções avançadas",
      "Fidelização e recompensas",
      "Segmentação de clientes",
      "Relatórios avançados e exportação",
    ],
    featured: true,
  },
];

const flow = [
  ["01", "Monte o menu", "Coloque os produtos, preços, fotografias e opções da sua loja."],
  ["02", "Divulgue o endereço", "Partilhe o link da loja nas redes sociais, WhatsApp ou num QR Code."],
  ["03", "Receba e prepare", "Acompanhe o pedido e coordene a preparação até estar pronto."],
];

const menuExamples = [
  {
    category: "MAIS PEDIDOS",
    name: "Hambúrguer da Casa",
    description: "Hambúrguer, queijo, alface e molho da casa",
    price: "450 MT",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=85",
    alt: "Hambúrguer com queijo e vegetais",
  },
  {
    category: "PARA PARTILHAR",
    name: "Pizza Especial",
    description: "Queijo derretido, tomate e manjericão",
    price: "650 MT",
    image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=85",
    alt: "Pizza acabada de preparar",
  },
  {
    category: "DOCE FINAL",
    name: "Fatia de Bolo",
    description: "Uma opção doce para completar o pedido",
    price: "220 MT",
    image: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=85",
    alt: "Fatia de bolo de chocolate",
  },
];

const capabilities = [
  {
    icon: Store,
    title: "A loja com a sua identidade",
    description: "Apresente o menu, os preços e as opções num endereço que pode partilhar com os seus clientes.",
  },
  {
    icon: PackageCheck,
    title: "Pedidos com informação clara",
    description: "Consulte os artigos, quantidades e modalidade escolhida para reduzir a confusão na recepção.",
  },
  {
    icon: ChefHat,
    title: "Preparação mais coordenada",
    description: "Visualize os estados dos pedidos para a equipa saber o que entrou, o que está em curso e o que está pronto.",
  },
  {
    icon: QrCode,
    title: "Um link fácil de divulgar",
    description: "Use o endereço da loja em redes sociais, mensagens, materiais impressos ou QR Code.",
  },
  {
    icon: Truck,
    title: "Levantamento ou entrega",
    description: "Apresente as modalidades que o negócio consegue atender, com regras a definir na configuração.",
  },
  {
    icon: BarChart3,
    title: "Mais visibilidade da operação",
    description: "Consulte o histórico e os indicadores previstos para acompanhar os pedidos e apoiar decisões.",
  },
];

const faqs = [
  {
    question: "Os meus clientes precisam de instalar uma aplicação?",
    answer: "Não. A proposta do TakeTake é uma loja online que abre no navegador do telemóvel através de um link, sem exigir a instalação de uma app pelo cliente.",
  },
  {
    question: "Posso usar a minha própria marca?",
    answer: "Sim. O produto está a ser concebido para cada negócio apresentar a sua loja e o seu menu com identidade própria, em vez de depender apenas de um marketplace.",
  },
  {
    question: "O TakeTake já está disponível para contratação?",
    answer: "Ainda está em desenvolvimento. Os planos e funcionalidades desta página são uma proposta inicial e precisam de validação antes da contratação.",
  },
  {
    question: "Os pagamentos online e as entregas estão incluídos?",
    answer: "As opções de pagamento, eventuais taxas e a gestão de entregas ainda precisam de ser confirmadas. Não assumas que uma integração está disponível até ser anunciada como pronta.",
  },
];

export default function HomePage() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#inicio" aria-label="TakeTake início">
          <span className="brand-mark"><Utensils size={20} strokeWidth={2.5} /></span>
          <span>take<span className="brand-accent">take</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Navegação principal">
          <a href="#loja-exemplo">Loja exemplo</a>
          <a href="#funcionalidades">Funcionalidades</a>
          <a href="#funcionamento">Como funciona</a>
          <a href="#precos">Preços</a>
        </nav>
        <a className="button button-dark header-cta" href="#precos">Ver preços <ArrowRight size={16} /></a>
      </header>

      <section className="hero section-wrap" id="inicio">
        <div className="hero-copy">
          <span className="hero-overline">TAKETAKE · LOJA ONLINE + GESTÃO DE PEDIDOS</span>
          <h1>Transforme visitas em <span>encomendas.</span></h1>
          <p className="hero-description">
            Tenha um menu online com a sua marca, receba pedidos num só lugar e organize a preparação.
            Os seus clientes escolhem no telemóvel — sem instalar uma aplicação nem criar conta.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#contacto">Quero vender online <ArrowRight size={17} /></a>
            <a className="text-link" href="#precos">Ver planos e preços <ChevronRight size={16} /></a>
          </div>
          <div className="hero-proof">
            <span><CircleCheck size={16} /> A sua marca, não um marketplace</span>
            <span><CircleCheck size={16} /> Experiência pensada para telemóvel</span>
          </div>
          <div className="hero-intent">
            <span>O que pretende fazer?</span>
            <div>
              <a href="#loja-exemplo">Ver uma loja online <ArrowRight size={14} /></a>
              <a href="#funcionamento">Organizar encomendas <ArrowRight size={14} /></a>
              <a href="#precos">Comparar planos <ArrowRight size={14} /></a>
            </div>
          </div>
          <p className="hero-disclaimer">Valores de referência. Funcionalidades em desenvolvimento e sujeitas a validação.</p>
        </div>

        <div className="hero-visual" aria-label="Demonstração ilustrativa da loja digital e gestão de encomendas">
          <div className="app-window">
            <div className="app-window-top">
              <div className="window-controls"><i /><i /><i /></div>
              <span>PAINEL DE ENCOMENDAS</span>
              <span className="window-live"><i /> DEMONSTRAÇÃO</span>
            </div>
            <div className="app-dashboard">
              <aside className="app-sidebar">
                <div className="mini-brand"><span><Utensils size={15} /></span> Casa do Sabor</div>
                <div className="side-link side-active"><ShoppingBag size={15} /> Encomendas</div>
                <div className="side-link"><Store size={15} /> Loja digital</div>
                <div className="side-link"><BarChart3 size={15} /> Relatórios</div>
                <div className="sidebar-bottom"><span className="avatar">CS</span><span><b>Casa do Sabor</b><small>Plano Commerce</small></span></div>
              </aside>
              <div className="app-main">
                <div className="dashboard-heading"><div><small>VISÃO GERAL</small><h3>Encomendas</h3></div><span className="date-pill">Hoje⌄</span></div>
                <div className="metric-row">
                  <div className="metric"><span>Recebidas</span><b>08</b><small><span>+2</span> vs. ontem</small></div>
                  <div className="metric"><span>Em preparação</span><b>03</b><small>Pedidos activos</small></div>
                  <div className="metric"><span>Prontas</span><b>05</b><small>Para entregar</small></div>
                </div>
                <div className="order-list-heading"><b>Pedidos recentes</b><span>Ver todos <ArrowRight size={11} /></span></div>
                <div className="order-row"><span className="order-avatar avatar-orange">#24</span><div className="order-customer"><b>Cliente 024</b><small>2 artigos · Levantamento</small></div><span className="order-price">1.030 MT</span><span className="status-pill status-preparing">A preparar</span></div>
                <div className="order-row"><span className="order-avatar avatar-green">#23</span><div className="order-customer"><b>Cliente 023</b><small>3 artigos · Entrega</small></div><span className="order-price">1.450 MT</span><span className="status-pill status-ready">Pronta</span></div>
                <div className="order-row"><span className="order-avatar avatar-blue">#22</span><div className="order-customer"><b>Cliente 022</b><small>1 artigo · Levantamento</small></div><span className="order-price">450 MT</span><span className="status-pill status-new">Recebida</span></div>
                <div className="dashboard-footer"><span><Check size={13} /> Pedidos organizados num só painel</span><span>Pré-visualização ilustrativa</span></div>
              </div>
            </div>
          </div>
          <div className="store-chip"><span className="chip-icon"><Smartphone size={17} /></span><span><b>Loja online própria</b><small>Link para partilhar com clientes</small></span><Check size={15} /></div>
          <div className="visual-caption">EXEMPLO ILUSTRATIVO DA INTERFACE</div>
        </div>
      </section>

      <section className="proof-band">
        <div className="section-wrap proof-band-inner">
          <span>FEITO A PENSAR EM NEGÓCIOS DE RESTAURAÇÃO</span>
          <strong><Store size={17} /> Restaurantes</strong>
          <strong><Utensils size={17} /> Take-aways</strong>
          <strong><ShoppingBag size={17} /> Pastelarias</strong>
          <strong><ChefHat size={17} /> Cozinhas independentes</strong>
        </div>
      </section>

      <section className="menu-showcase section-wrap" id="loja-exemplo">
        <div className="section-heading">
          <div><span className="section-kicker">A EXPERIÊNCIA DO CLIENTE</span><h2>Um menu que dá vontade<br />de escolher.</h2></div>
          <p>O cliente vê os produtos, compara opções e prepara o pedido a partir do telemóvel. Estas imagens são exemplos ilustrativos de apresentação, não um menu de um cliente real.</p>
        </div>
        <div className="menu-demo">
          <div className="menu-demo-header">
            <div className="demo-brand"><span className="demo-brand-icon"><Utensils size={17} /></span><span><b>Casa do Sabor</b><small>Exemplo de loja · Maputo</small></span></div>
            <span className="demo-open"><i /> Exemplo de menu</span>
          </div>
          <div className="menu-demo-intro">
            <div><span className="demo-eyebrow">BEM-VINDO À NOSSA LOJA</span><h3>O que vai querer hoje?</h3><p>Escolha os seus favoritos e prepare o pedido.</p></div>
            <div className="demo-service"><Truck size={15} /><span>Entrega ou levantamento<small>Conforme disponibilidade da loja</small></span></div>
          </div>
          <div className="menu-categories"><span className="category-active">Mais pedidos</span><span>Pratos</span><span>Bebidas</span><span>Sobremesas</span></div>
          <div className="menu-product-grid">
            {menuExamples.map((item) => (
              <article className="menu-product-card" key={item.name}>
                <div className="menu-product-image"><img src={item.image} alt={item.alt} loading="lazy" /><span>{item.category}</span></div>
                <div className="menu-product-info"><h4>{item.name}</h4><p>{item.description}</p><div><strong>{item.price}</strong><span className="add-product" aria-label={`Exemplo de adicionar ${item.name}`}>+</span></div></div>
              </article>
            ))}
          </div>
          <div className="menu-demo-foot"><span><Smartphone size={15} /> Pré-visualização ilustrativa para telemóvel</span><span>Produtos e preços fictícios</span></div>
        </div>
        <div className="showcase-note"><BadgeCheck size={16} /> O objectivo é tornar a escolha mais simples e mostrar o produto de forma concreta, antes de pedir ao visitante que tome uma decisão.</div>
      </section>

      <section className="section-wrap intent-section" id="vantagens">
        <div className="section-heading">
          <div><span className="section-kicker">ESCOLHA O SEU PERCURSO</span><h2>O que precisa de<br />resolver primeiro?</h2></div>
          <p>Comece pelo objectivo mais importante para o seu negócio. O TakeTake está a ser desenvolvido para ligar a apresentação dos produtos à organização das encomendas.</p>
        </div>
        <div className="intent-grid">
          <a className="intent-card" href="#loja-exemplo">
            <span className="intent-card-icon"><Store size={23} /></span><span className="intent-card-number">01 / A LOJA</span>
            <h3>Quero apresentar os meus produtos online.</h3>
            <p>Uma montra digital com a sua identidade, produtos, preços e opções para o cliente consultar no telemóvel.</p>
            <span className="intent-card-link">Ver exemplo da loja <ArrowRight size={16} /></span>
          </a>
          <a className="intent-card intent-card-featured" href="#funcionamento">
            <span className="intent-card-icon"><PackageCheck size={23} /></span><span className="intent-card-number">02 / A OPERAÇÃO</span>
            <h3>Quero organizar melhor as encomendas.</h3>
            <p>Perceba como a recepção e o acompanhamento dos pedidos podem ajudar a equipa a trabalhar com mais clareza.</p>
            <span className="intent-card-link">Ver como funciona <ArrowRight size={16} /></span>
          </a>
          <a className="intent-card" href="#precos">
            <span className="intent-card-icon"><Wallet size={23} /></span><span className="intent-card-number">03 / O INVESTIMENTO</span>
            <h3>Quero perceber os planos e os custos.</h3>
            <p>Compare as propostas de planos e identifique o que precisa de confirmar antes de tomar uma decisão.</p>
            <span className="intent-card-link">Comparar planos <ArrowRight size={16} /></span>
          </a>
        </div>
        <p className="intent-status"><Clock3 size={15} /> O produto continua em desenvolvimento. Esta página apresenta a proposta de experiência, não funcionalidades já garantidas.</p>
      </section>

      <section className="workflow-section" id="funcionamento">
        <div className="section-wrap workflow-layout">
          <div className="workflow-intro">
            <span className="section-kicker">COMEÇAR É SIMPLES</span>
            <h2>Da divulgação<br />à encomenda.</h2>
            <p>O cliente usa o telemóvel para escolher. A sua equipa usa o painel para organizar o trabalho.</p>
            <a className="text-link" href="#contacto">Pedir uma apresentação <ArrowRight size={16} /></a>
          </div>
          <div className="steps-list">
            {flow.map(([number, title, description]) => (
              <article className="step-row" key={number}>
                <span className="step-number">{number}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                <ChevronRight className="step-arrow" size={20} />
              </article>
            ))}
            <div className="workflow-note"><Zap size={18} /><span>Sem instalação de app para o cliente. A loja abre através de um link no browser do telemóvel.</span></div>
          </div>
        </div>
      </section>

      <section className="pricing-section" id="precos">
        <div className="section-wrap">
          <div className="section-heading pricing-heading">
            <div><span className="section-kicker">PLANOS EM PROPOSTA</span><h2>Escolha com clareza.<br />Invista com contexto.</h2></div>
            <p>Estes valores são uma base de discussão, não preços finais de contratação. Compare a orientação de cada plano e confirme o âmbito antes de decidir.</p>
          </div>
          <div className="pricing-grid">
            {plans.map((plan) => (
              <article className={`pricing-card ${plan.featured ? "pricing-featured" : ""}`} key={plan.name}>
                {plan.featured && <span className="popular-label">PARA CRESCER</span>}
                <span className="plan-name">{plan.name}</span>
                <span className="plan-audience">{plan.audience}</span>
                <p className="plan-description">{plan.description}</p>
                <div className="price"><span>MT</span> {plan.price}<small>/ mês</small></div>
                <div className="plan-divider" />
                <p className="includes-label">INCLUI</p>
                <ul>{plan.features.map((feature) => <li key={feature}><Check size={16} />{feature}</li>)}</ul>
                <a className={`button ${plan.featured ? "button-dark" : "button-outline"}`} href="#contacto">Tenho interesse <ArrowRight size={16} /></a>
              </article>
            ))}
          </div>
          <p className="pricing-disclaimer">Preços de referência em meticais por mês; sujeitos a validação comercial. Integrações de pagamento, taxas de transacção e condições de entrega devem ser confirmadas antes da contratação.</p>
        </div>
      </section>

      <section className="faq-section" id="perguntas">
        <div className="section-wrap faq-layout">
          <div className="faq-intro"><span className="section-kicker">PERGUNTAS FREQUENTES</span><h2>Antes de escolher,<br />esclareça as dúvidas.</h2><p>Informação directa para perceber o que o TakeTake pretende resolver e em que fase está.</p><a href="#precos" className="text-link">Rever planos e preços <ArrowRight size={16} /></a></div>
          <div className="faq-list">
            {faqs.map((faq) => (
              <details className="faq-item" key={faq.question}>
                <summary>{faq.question}<ChevronDown size={18} /></summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="section-wrap contact-section" id="contacto">
        <div className="contact-panel">
          <div className="contact-symbol"><MessageCircle size={24} /></div>
          <div><span className="section-kicker">PRÓXIMO PASSO</span><h2>Já sabe o que quer melhorar no seu negócio?</h2><p>Explore o exemplo, reveja o percurso e consulte os planos propostos. O TakeTake ainda está a ser desenvolvido.</p></div>
          <a className="button button-light" href="#loja-exemplo">Explorar a experiência <ArrowRight size={17} /></a>
        </div>
        <div className="contact-footnote"><Clock3 size={15} /> O TakeTake está em desenvolvimento. Os planos e funcionalidades apresentados são uma proposta inicial, não uma oferta de serviço já disponível.</div>
      </section>

      <footer className="product-footer">
        <div className="section-wrap footer-main">
          <div className="footer-about">
            <a className="brand footer-brand" href="#inicio"><span className="brand-mark"><Utensils size={18} /></span><span>take<span className="brand-accent">take</span></span></a>
            <p>Uma loja digital e uma forma mais organizada de receber e acompanhar encomendas para o seu negócio de restauração.</p>
            <span className="footer-location"><MapPin size={14} /> Maputo, Moçambique</span>
          </div>
          <div className="footer-column"><h3>Produto</h3><a href="#loja-exemplo">Ver a loja exemplo</a><a href="#funcionalidades">Funcionalidades</a><a href="#funcionamento">Como funciona</a><a href="#precos">Planos e preços</a></div>
          <div className="footer-column"><h3>Para negócios</h3><a href="#vantagens">Vantagens</a><a href="#perguntas">Perguntas frequentes</a><a href="#contacto">Manifestar interesse</a><a href="#inicio">Voltar ao início</a></div>
          <div className="footer-cta"><span className="footer-cta-label">A DAR OS PRÓXIMOS PASSOS</span><h3>Prepare o seu negócio para receber encomendas online.</h3><a className="button button-light" href="#precos">Explorar planos <ArrowRight size={16} /></a></div>
        </div>
        <div className="section-wrap footer-bottom">
          <span>© {new Date().getFullYear()} TakeTake. Todos os direitos reservados.</span>
          <span className="footer-product-status"><i /> Produto em desenvolvimento</span>
          <a href="#perguntas">Informação sobre o produto</a>
        </div>
      </footer>
    </main>
  );
}