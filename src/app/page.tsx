import {
  ArrowDownRight,
  ArrowRight,
  Check,
  ChefHat,
  CircleDollarSign,
  Clock3,
  Layers3,
  PackageCheck,
  Smartphone,
  Store,
  TrendingUp,
  Utensils,
  Workflow,
} from "lucide-react";

const capabilities = [
  {
    icon: Store,
    title: "A sua loja, com a sua marca",
    description:
      "Menu digital com produtos, preços, fotografias e identidade do seu estabelecimento.",
  },
  {
    icon: PackageCheck,
    title: "Encomendas organizadas",
    description:
      "Receba pedidos num só lugar e acompanhe cada etapa sem depender de conversas dispersas.",
  },
  {
    icon: ChefHat,
    title: "Cozinha em sintonia",
    description:
      "Um painel claro para a equipa saber o que preparar, por que ordem e o que já está pronto.",
  },
  {
    icon: TrendingUp,
    title: "Clientes que regressam",
    description:
      "Conheça os seus produtos mais vendidos e, no Growth, crie campanhas e fidelize clientes.",
  },
];

const steps = [
  ["01", "Configure a sua loja", "Adicione a marca, os horários, os produtos e as opções."],
  ["02", "Partilhe o seu link", "Divulgue no WhatsApp, Instagram, Facebook ou através de QR Code."],
  ["03", "Prepare e entregue", "Organize os pedidos e acompanhe o estado até à conclusão."],
];

const plans = [
  {
    name: "Commerce",
    price: "1.990",
    note: "Para organizar as vendas do dia a dia",
    features: [
      "Loja digital com a sua marca",
      "Catálogo, variantes e extras",
      "Encomendas, levantamento e entrega",
      "Painel de cozinha",
      "Histórico e indicadores essenciais",
    ],
  },
  {
    name: "Growth",
    price: "3.490",
    note: "Para vender mais aos clientes que já tem",
    features: [
      "Tudo o que inclui o Commerce",
      "Campanhas e promoções avançadas",
      "Fidelização e recompensas",
      "Segmentos e clientes recorrentes",
      "Relatórios avançados e exportação",
    ],
    featured: true,
  },
];

export default function HomePage() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#" aria-label="TakeTake início">
          <span className="brand-mark"><Utensils size={20} strokeWidth={2.5} /></span>
          <span>take<span className="brand-accent">take</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Navegação principal">
          <a href="#como-funciona">Como funciona</a>
          <a href="#funcionalidades">Funcionalidades</a>
          <a href="#planos">Planos</a>
        </nav>
        <a className="button button-dark header-cta" href="#contacto">Quero conhecer <ArrowRight size={16} /></a>
      </header>

      <section className="hero section-wrap">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> FEITO PARA NEGÓCIOS DE ALIMENTAÇÃO</div>
          <h1>O seu negócio.<br />A sua loja digital.<br /><span>Mais simples.</span></h1>
          <p className="hero-description">
            Receba encomendas online com a sua marca, organize a cozinha e dê aos seus clientes
            uma forma fácil de voltar a comprar — sem obrigá-los a instalar uma aplicação.
          </p>
          <div className="hero-actions">
            <a className="button button-dark" href="#contacto">Começar a conversa <ArrowRight size={17} /></a>
            <a className="text-link" href="#como-funciona">Veja como funciona <ArrowDownRight size={16} /></a>
          </div>
          <div className="hero-proof">
            <span className="proof-icon"><Check size={15} /></span>
            <span>Sem cadastro para os seus clientes</span>
            <span className="proof-divider" />
            <span>Preços em meticais</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Pré-visualização ilustrativa de uma loja e dos pedidos">
          <div className="visual-orbit orbit-one" />
          <div className="visual-orbit orbit-two" />
          <div className="phone-card">
            <div className="phone-top"><span className="phone-notch" /><span className="phone-time">9:41</span></div>
            <div className="store-banner">
              <span className="store-avatar"><Utensils size={20} /></span>
              <div><strong>Casa do Sabor</strong><small>Comida feita com carinho</small></div>
              <span className="open-pill"><i /> Aberto</span>
            </div>
            <div className="phone-search">⌕ <span>O que lhe apetece hoje?</span></div>
            <div className="category-row"><span className="category-active">Todos</span><span>Pratos</span><span>Bebidas</span></div>
            <div className="food-item">
              <div className="food-art food-art-one"><span>🍔</span></div>
              <div className="food-info"><strong>Burger da Casa</strong><small>Carne, queijo e molho especial</small><b>450 MT</b></div>
              <span className="add-food">+</span>
            </div>
            <div className="food-item">
              <div className="food-art food-art-two"><span>🍗</span></div>
              <div className="food-info"><strong>Frango grelhado</strong><small>Com acompanhamento</small><b>580 MT</b></div>
              <span className="add-food">+</span>
            </div>
            <div className="cart-button"><span>2 artigos</span><strong>1.030 MT</strong><span className="cart-arrow">→</span></div>
          </div>
          <div className="order-toast">
            <span className="toast-icon"><PackageCheck size={19} /></span>
            <div><strong>Nova encomenda!</strong><small>#TK-104 · 2 artigos</small></div>
            <span className="toast-dot" />
          </div>
          <div className="sales-toast">
            <span className="sales-icon"><TrendingUp size={18} /></span>
            <div><small>Pedidos organizados</small><strong>Sem perder o fio</strong></div>
          </div>
          <div className="visual-caption">UMA EXPERIÊNCIA DE COMPRA COM A SUA MARCA</div>
        </div>
      </section>

      <section className="trust-strip">
        <div className="section-wrap trust-inner">
          <span>UMA PLATAFORMA PARA O DIA A DIA</span>
          <strong><Store size={17} /> Restaurantes</strong>
          <strong><Utensils size={17} /> Take-aways</strong>
          <strong><Layers3 size={17} /> Pastelarias</strong>
          <strong><ChefHat size={17} /> Cozinhas independentes</strong>
        </div>
      </section>

      <section className="section-wrap feature-section" id="funcionalidades">
        <div className="section-heading">
          <div><span className="section-kicker">MENOS CONFUSÃO. MAIS CONTROLO.</span><h2>As peças do seu negócio,<br />a trabalhar juntas.</h2></div>
          <p>Uma operação digital pensada para a realidade de quem prepara, vende e entrega comida todos os dias.</p>
        </div>
        <div className="feature-grid">
          {capabilities.map(({ icon: Icon, title, description }, index) => (
            <article className="feature-card" key={title}>
              <div className="feature-icon"><Icon size={22} /></div>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="feature-line" />
            </article>
          ))}
        </div>
      </section>

      <section className="workflow-section" id="como-funciona">
        <div className="section-wrap workflow-layout">
          <div className="workflow-intro">
            <span className="section-kicker">COMECE SEM COMPLICAR</span>
            <h2>Do primeiro clique<br />ao pedido pronto.</h2>
            <p>Os seus clientes compram no telemóvel. A sua equipa acompanha tudo num espaço organizado.</p>
            <a className="text-link" href="#contacto">Conhecer a plataforma <ArrowRight size={16} /></a>
          </div>
          <div className="steps-list">
            {steps.map(([number, title, description]) => (
              <article className="step-row" key={number}>
                <span className="step-number">{number}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
                <ArrowDownRight className="step-arrow" size={20} />
              </article>
            ))}
            <div className="workflow-note"><Smartphone size={18} /><span>Funciona no browser. O cliente não precisa de criar conta nem instalar uma app.</span></div>
          </div>
        </div>
      </section>

      <section className="section-wrap pricing-section" id="planos">
        <div className="section-heading pricing-heading">
          <div><span className="section-kicker">PLANOS CLAROS</span><h2>Escolha o ritmo<br />do seu negócio.</h2></div>
          <p>Comece por organizar as encomendas. Evolua para campanhas e fidelização quando estiver pronto.</p>
        </div>
        <div className="pricing-grid">
          {plans.map((plan) => (
            <article className={`pricing-card ${plan.featured ? "pricing-featured" : ""}`} key={plan.name}>
              {plan.featured && <span className="popular-label">PARA CRESCER</span>}
              <span className="plan-name">{plan.name}</span>
              <p className="plan-note">{plan.note}</p>
              <div className="price"><span>MT</span> {plan.price}<small>/ mês</small></div>
              <div className="plan-divider" />
              <ul>{plan.features.map((feature) => <li key={feature}><Check size={16} />{feature}</li>)}</ul>
              <a className={`button ${plan.featured ? "button-light" : "button-outline"}`} href="#contacto">Tenho interesse <ArrowRight size={16} /></a>
            </article>
          ))}
        </div>
        <p className="pricing-disclaimer">Preços de referência em MZN, sujeitos a validação comercial. Pagamentos integrados são opcionais e contratados separadamente.</p>
      </section>

      <section className="section-wrap contact-section" id="contacto">
        <div className="contact-panel">
          <div className="contact-symbol"><CircleDollarSign size={24} /></div>
          <div><span className="section-kicker">PRÓXIMO PASSO</span><h2>Vamos pôr o seu menu online?</h2><p>Estamos a construir uma forma mais simples de receber e gerir encomendas em Maputo.</p></div>
          <a className="button button-light" href="mailto:ola@taketake.co.mz?subject=Quero%20conhecer%20o%20TakeTake">Manifestar interesse <ArrowRight size={17} /></a>
        </div>
        <div className="contact-footnote"><Clock3 size={15} /> TakeTake está em fase inicial de desenvolvimento. As funcionalidades serão disponibilizadas progressivamente.</div>
      </section>

      <footer className="site-footer section-wrap">
        <a className="brand footer-brand" href="#"><span className="brand-mark"><Utensils size={18} /></span><span>take<span className="brand-accent">take</span></span></a>
        <span>O seu negócio, à sua maneira.</span>
        <span>Maputo, Moçambique · © {new Date().getFullYear()} TakeTake</span>
      </footer>
    </main>
  );
}