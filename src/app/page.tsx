import {
  ArrowRight,
  BarChart3,
  Check,
  ChefHat,
  ChevronRight,
  CircleCheck,
  Clock3,
  CreditCard,
  MessageCircle,
  PackageCheck,
  ShoppingBag,
  Smartphone,
  Store,
  TrendingUp,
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

export default function HomePage() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#inicio" aria-label="TakeTake início">
          <span className="brand-mark"><Utensils size={20} strokeWidth={2.5} /></span>
          <span>take<span className="brand-accent">take</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Navegação principal">
          <a href="#vantagens">Vantagens</a>
          <a href="#funcionamento">Como funciona</a>
          <a href="#precos">Preços</a>
        </nav>
        <a className="button button-dark header-cta" href="#contacto">Pedir apresentação <ArrowRight size={16} /></a>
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
            <span><CircleCheck size={16} /> Planos a partir de 1.990 MT/mês</span>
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
          <span>UM FLUXO SIMPLES PARA</span>
          <strong><Store size={17} /> Restaurantes</strong>
          <strong><Utensils size={17} /> Take-aways</strong>
          <strong><ShoppingBag size={17} /> Pastelarias</strong>
          <strong><ChefHat size={17} /> Cozinhas independentes</strong>
        </div>
      </section>

      <section className="section-wrap outcomes-section" id="vantagens">
        <div className="section-heading">
          <div><span className="section-kicker">O QUE MUDA NO DIA A DIA</span><h2>Mais do que um menu.<br />Uma forma de vender e organizar.</h2></div>
          <p>O TakeTake junta a experiência de compra do cliente com as ferramentas que a sua equipa precisa para acompanhar os pedidos.</p>
        </div>
        <div className="outcome-grid">
          {outcomes.map(({ icon: Icon, title, description }, index) => (
            <article className="outcome-card" key={title}>
              <div className="outcome-icon"><Icon size={22} /></div>
              <span className="outcome-index">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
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
            <div><span className="section-kicker">PREÇOS DE REFERÊNCIA</span><h2>Comece com o essencial.<br />Cresça quando fizer sentido.</h2></div>
            <p>Escolha o plano conforme as necessidades do seu negócio. Sem comprar equipamento especial para começar.</p>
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

      <section className="section-wrap contact-section" id="contacto">
        <div className="contact-panel">
          <div className="contact-symbol"><MessageCircle size={24} /></div>
          <div><span className="section-kicker">CONHEÇA ANTES DE DECIDIR</span><h2>Veja como o TakeTake pode funcionar no seu negócio.</h2><p>Peça uma apresentação e esclareça o que cada plano inclui antes de decidir investir.</p></div>
          <a className="button button-light" href="mailto:contacto@taketake.co.mz?subject=Apresenta%C3%A7%C3%A3o%20TakeTake">Pedir apresentação <ArrowRight size={17} /></a>
        </div>
        <div className="contact-footnote"><Clock3 size={15} /> O TakeTake está em desenvolvimento. Os planos e funcionalidades apresentados são uma proposta inicial, não uma oferta de serviço já disponível.</div>
      </section>

      <footer className="site-footer section-wrap">
        <a className="brand footer-brand" href="#inicio"><span className="brand-mark"><Utensils size={18} /></span><span>take<span className="brand-accent">take</span></span></a>
        <span>Encomendas online. Operação mais organizada.</span>
        <span>Maputo, Moçambique · © {new Date().getFullYear()} TakeTake</span>
      </footer>
    </main>
  );
}