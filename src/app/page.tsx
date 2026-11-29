"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, ChevronDown, ChefHat, ClipboardList, Clock3, QrCode, ShoppingBag, Smartphone, Store, Utensils, Users } from "lucide-react";

const menuItems = [
  { name: "Hambúrguer da Casa", detail: "Queijo, alface e molho especial", price: "450 MT", image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=85" },
  { name: "Pizza Especial", detail: "Tomate, queijo e manjericão", price: "650 MT", image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=85" },
  { name: "Bolo de Chocolate", detail: "Uma fatia para terminar bem", price: "220 MT", image: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=85" },
];

const plans = [
  { name: "Commerce", price: "1.990", note: "Para começar a receber encomendas", description: "A base para apresentar o menu e organizar os pedidos.", features: ["Loja digital com a sua marca", "Produtos, categorias e extras", "Recepção e gestão de encomendas", "Painel de preparação", "Histórico e indicadores essenciais"] },
  { name: "Growth", price: "3.490", note: "Para estimular novas compras", description: "Ferramentas adicionais para promover ofertas e fidelizar clientes.", features: ["Tudo o que inclui o Commerce", "Campanhas e promoções avançadas", "Fidelização e recompensas", "Segmentação de clientes", "Relatórios avançados"], featured: true },
];

const faqs = [
  ["O cliente precisa de instalar uma aplicação?", "Não. A experiência prevista é abrir a loja no navegador do telemóvel através de um link, sem exigir a instalação de uma aplicação."],
  ["A loja pode ter a identidade do meu negócio?", "Essa é a direcção prevista para o produto: cada negócio apresentar os seus produtos com identidade própria, sem depender de um marketplace."],
  ["Como posso começar a usar o Tekateka?", "Partilhe os dados do seu negócio no formulário. A equipa poderá perceber as suas necessidades e orientar os próximos passos para configurar a solução."],
  ["Posso definir como recebo as encomendas?", "As opções de pagamento, entrega e levantamento dependem da configuração do negócio. Indique as suas necessidades no formulário para esclarecer as opções adequadas."],
];

export default function HomePage() {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [leadStatus, setLeadStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [leadForm, setLeadForm] = useState({ name: "", business: "", phone: "", email: "", interest: "Quero organizar as encomendas", selectedPlan: "Commerce", paymentPreference: "M-Pesa — API online", contractIntent: false, website: "", consent: false });
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const cartTotal = useMemo(() => menuItems.reduce((sum, item) => sum + (Number(item.price.replace(/[^0-9]/g, "")) * (cart[item.name] ?? 0)), 0), [cart]);
  const addItem = (name: string) => setCart(current => ({ ...current, [name]: (current[name] ?? 0) + 1 }));
  const removeItem = (name: string) => setCart(current => { const next = { ...current }; const quantity = (next[name] ?? 0) - 1; if (quantity > 0) next[name] = quantity; else delete next[name]; return next; });
  const clearCart = () => setCart({});
  const choosePlan = (planName: string) => setLeadForm(current => ({ ...current, selectedPlan: planName, interest: "Quero contratar um plano", contractIntent: true }));
  const submitLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (leadForm.name.trim().length < 2 || leadForm.business.trim().length < 2 || leadForm.phone.replace(/\s/g, "").length < 7 || !leadForm.consent || (leadForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadForm.email))) {
      setLeadStatus("error");
      return;
    }
    setLeadStatus("sending");
    try {
      const response = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(leadForm) });
      if (!response.ok) throw new Error("Não foi possível enviar o pedido.");
      setLeadStatus("success");
      setLeadForm({ name: "", business: "", phone: "", email: "", interest: "Quero conhecer os planos", selectedPlan: "Commerce", paymentPreference: "M-Pesa — API online", contractIntent: false, website: "", consent: false });
    } catch {
      setLeadStatus("error");
    }
  };

  return (
    <main id="inicio">
      <header className="topbar">
        <div className="shell topbar-inner">
          <a className="wordmark" href="#inicio" aria-label="Tekateka início"><span className="wordmark-icon"><Utensils size={19} /></span><span>teka<span>teka</span></span></a>
          <nav className="main-nav" aria-label="Navegação principal">
            <a href="#como-funciona">Como funciona</a><a href="#loja">Ver demonstração</a><a href="#planos">Planos</a><a href="#faq">Perguntas frequentes</a>
          </nav>
          <div className="topbar-actions"><Link className="team-access-link" href="/admin/acesso"><Users size={15} /> Acesso de gestão</Link><a className="nav-cta" href="#contacto">Falar sobre o Tekateka <ArrowRight size={16} /></a></div>
        </div>
      </header>

      <section className="hero shell">
        <div className="hero-content">
          <div className="eyebrow"><span className="eyebrow-dot" /> ENCOMENDAS SIMPLES, NEGÓCIO ORGANIZADO</div>
          <h1>O seu menu online.<br /><span>As suas encomendas.</span><br />Mais controlo.</h1>
          <p className="hero-lead">Dê aos seus clientes uma forma simples de escolher e encomendar. Receba os pedidos num só lugar e ajude a equipa a saber o que preparar.</p>
          <div className="hero-buttons"><a className="btn btn-primary" href="#loja">Explore a loja de exemplo <ArrowRight size={17} /></a><a className="btn btn-secondary" href="#planos">Ver planos e preços</a></div>
          <div className="hero-reassurance"><span><Check size={15} /> A sua marca, não um marketplace</span><span><Check size={15} /> Abre no navegador do telemóvel</span></div>
        </div>
        <div className="hero-demo" aria-label="Exemplo ilustrativo de uma loja e painel de encomendas">
          <div className="demo-float demo-float-top"><span className="float-icon"><ShoppingBag size={17} /></span><span><b>Pré-visualização da loja</b><small>Exemplo de interface do Tekateka</small></span><span className="float-check"><Check size={14} /></span></div>
          <div className="phone-frame">
            <div className="phone-top"><span>9:41</span><span className="phone-speaker" /><span>•••</span></div>
            <div className="phone-store-head"><div className="store-logo"><Utensils size={19} /></div><div><b>Casa do Sabor</b><small>Exemplo de loja · Maputo</small></div><span className="store-status">EXEMPLO</span></div>
            <div className="phone-welcome"><small>FEITO COM SABOR</small><h3>O que vai querer hoje?</h3><p>Escolha os seus favoritos.</p></div>
            <div className="phone-tabs"><b>Mais pedidos</b><span>Pratos</span><span>Bebidas</span></div>
            {menuItems.slice(0,2).map((item) => <div className="phone-product" key={item.name}><Image src={item.image} alt="" width={800} height={600} sizes="(max-width: 700px) 45vw, 320px" unoptimized /><div><b>{item.name}</b><small>{item.detail}</small><strong>{item.price}</strong></div><span className="demo-quantity">{cart[item.name] ?? 0}</span><button className="phone-add" type="button" onClick={() => addItem(item.name)} aria-label={`Adicionar ${item.name} ao pedido`}>+</button></div>)}
            <div className="phone-cart" aria-live="polite"><span><ShoppingBag size={15} /> {cartCount ? `${cartCount} ${cartCount === 1 ? "artigo" : "artigos"} no pedido` : "Experimente adicionar"}</span><b>{cartTotal.toLocaleString("pt-MZ")} MT</b>{cartCount > 0 && <button type="button" className="cart-clear" onClick={clearCart}>Limpar</button>}</div>
          </div>
          <div className="demo-float demo-float-bottom"><span className="float-check"><Check size={14} /></span><span><b>Resumo do pedido</b><small>Interacção ilustrativa</small></span></div>
          
        </div>
      </section>

      <section className="audience-strip"><div className="shell audience-inner"><span>UMA SOLUÇÃO PENSADA PARA</span><b><Store size={17} /> Restaurantes</b><b><Utensils size={17} /> Take-aways</b><b><ShoppingBag size={17} /> Pastelarias</b><b><ChefHat size={17} /> Cozinhas independentes</b></div></section>

      <section className="section shell" id="problema">
        <div className="section-intro"><span className="section-label">MENOS CONFUSÃO NO DIA-A-DIA</span><h2>Encomendar deve ser simples.<br /><span>Gerir também.</span></h2><p>Quando os pedidos chegam por canais diferentes, é mais difícil acompanhar detalhes e prioridades. O Tekateka liga a escolha do cliente ao trabalho da equipa.</p></div>
        <div className="value-grid">
          <article className="value-card"><span className="value-icon orange"><Store size={22} /></span><small>01 · PARA O CLIENTE</small><h3>Uma montra digital com a sua marca</h3><p>Apresente produtos, descrições e preços num menu acessível através de um link que pode partilhar.</p></article>
          <article className="value-card"><span className="value-icon green"><ClipboardList size={22} /></span><small>02 · PARA A EQUIPA</small><h3>Pedidos com informação organizada</h3><p>Tenha uma visão mais clara dos artigos pedidos e do estado de preparação de cada encomenda.</p></article>
          <article className="value-card"><span className="value-icon lilac"><QrCode size={22} /></span><small>03 · PARA DIVULGAR</small><h3>Um endereço fácil de partilhar</h3><p>Leve os clientes até à loja através de redes sociais, mensagens ou um QR Code.</p></article>
        </div>
      </section>

      <section className="store-section" id="loja"><div className="shell store-layout">
        <div className="store-copy"><span className="section-label">VEJA A EXPERIÊNCIA</span><h2>Uma loja que apresenta<br />os seus produtos com clareza.</h2><p>Uma pré-visualização de como um menu online pode organizar categorias, fotografias, descrições e preços. Os produtos apresentados são fictícios.</p><ul><li><Check size={16} /> Produtos organizados por categoria</li><li><Check size={16} /> Preços e descrições fáceis de consultar</li><li><Check size={16} /> Experiência pensada para ecrãs pequenos</li></ul><a className="inline-link" href="#como-funciona">Perceber como funciona <ArrowRight size={16} /></a></div>
        <div className="catalog-preview"><div className="catalog-top"><div><span className="catalog-avatar"><Utensils size={18} /></span><span><b>Casa do Sabor</b><small>Menu de exemplo</small></span></div><span className="catalog-tag">DEMONSTRAÇÃO</span></div><div className="catalog-heading"><small>ESCOLHA OS SEUS FAVORITOS</small><h3>Popular nesta semana</h3><p>Uma amostra ilustrativa do menu.</p></div><div className="catalog-items">{menuItems.map(item => <article className="catalog-item" key={item.name}><Image src={item.image} alt={item.name} width={800} height={600} sizes="(max-width: 700px) 90vw, 360px" loading="lazy" unoptimized /><div><small>EXEMPLO DE PRODUTO</small><h4>{item.name}</h4><p>{item.detail}</p><b>{item.price}</b></div><div className="catalog-actions">{(cart[item.name] ?? 0) > 0 && <button className="catalog-minus" type="button" onClick={() => removeItem(item.name)} aria-label={`Remover ${item.name} do pedido`}>−</button>}<button className="catalog-plus" type="button" onClick={() => addItem(item.name)} aria-label={`Adicionar ${item.name} ao pedido`}>+</button></div></article>)}</div><div className="catalog-bottom" aria-live="polite"><span><Smartphone size={15} /> Vista adaptada a telemóvel</span><span>{cartCount ? `${cartCount} artigo(s) · ${cartTotal.toLocaleString("pt-MZ")} MT` : "Experimente adicionar produtos"}</span></div></div>
      </div></section>

      <section className="section shell process-section" id="como-funciona"><div className="process-heading"><div><span className="section-label">COMO FUNCIONA</span><h2>Três passos para organizar<br />o percurso da encomenda.</h2></div><p>Uma ideia simples: facilitar a escolha ao cliente e dar à equipa uma referência comum para acompanhar os pedidos.</p></div>
        <div className="process-grid"><article><span className="process-num">01</span><span className="process-icon"><Store size={22} /></span><h3>Prepare a sua loja</h3><p>Organize os produtos, as fotografias, os preços e as opções que o negócio disponibiliza.</p></article><article><span className="process-num">02</span><span className="process-icon"><QrCode size={22} /></span><h3>Partilhe o link</h3><p>Divulgue a loja nas redes sociais, em mensagens ou em materiais com QR Code.</p></article><article><span className="process-num">03</span><span className="process-icon"><ClipboardList size={22} /></span><h3>Acompanhe os pedidos</h3><p>Consulte as encomendas numa visão organizada e dê à equipa uma referência comum para apoiar a preparação.</p></article></div>
      </section>

      <section className="pricing-section" id="planos"><div className="shell"><div className="pricing-intro"><span className="section-label">PLANOS</span><h2>Escolha o plano certo<br />para o seu negócio.</h2><p>Compare as opções e diga-nos o que precisa. A equipa ajuda a confirmar o plano mais adequado ao funcionamento do seu negócio.</p></div><div className="pricing-grid">{plans.map(plan => <article className={`price-card ${plan.featured ? "price-card-featured" : ""}`} key={plan.name}>{plan.featured && <span className="plan-ribbon">PARA CRESCER</span>}<span className="plan-name">{plan.name}</span><h3>{plan.note}</h3><p>{plan.description}</p><div className="price-value"><small>MT</small> {plan.price}<span>/ mês</span></div><div className="price-rule" /><span className="features-label">FUNCIONALIDADES DO PLANO</span><ul>{plan.features.map(feature => <li key={feature}><Check size={16} />{feature}</li>)}</ul><a className={`btn ${plan.featured ? "btn-primary" : "btn-secondary"}`} href="#contacto" onClick={() => choosePlan(plan.name)}>Contratar este plano <ArrowRight size={16} /></a></article>)}</div><p className="pricing-note"><Clock3 size={15} /> Preços mensais em meticais. Escolha M-Pesa por API online, ou M-Pesa/e-Mola por carteira móvel com envio de comprovativo. A cobrança online só será activada após integração e validação do operador.</p></div></section>

      <section className="section shell faq-section" id="faq"><div className="faq-heading"><span className="section-label">PERGUNTAS FREQUENTES</span><h2>O que deve saber<br />antes de avançar.</h2><p>Uma visão honesta da proposta e do estado actual do produto.</p></div><div className="faq-list">{faqs.map(([question, answer]) => <details key={question}><summary>{question}<ChevronDown size={18} /></summary><p>{answer}</p></details>)}</div></section>

      <section className="contact-section" id="contacto"><div className="shell contact-layout"><div className="contact-copy"><span className="section-label">VAMOS COMEÇAR</span><h2>Mais organização para as suas encomendas. Menos trabalho perdido.</h2><p>Conte-nos como funciona o seu negócio. Vamos perceber o que precisa e ajudar a escolher a melhor forma de usar o Tekateka no seu dia-a-dia.</p><div className="contact-points"><span><Check size={15} /> Orientação para o seu negócio</span><span><Check size={15} /> Próximos passos claros</span><span><Check size={15} /> Sem compromisso inicial</span></div><div className="contact-highlight"><span className="contact-highlight-icon"><Store size={19} /></span><div><b>Feito para a restauração</b><small>Restaurantes, take-aways e pastelarias</small></div></div></div><form className="lead-form" onSubmit={submitLead} noValidate><h3>{leadForm.contractIntent ? "Concluir pedido de contratação" : "Vamos conhecer o seu negócio"}</h3><p>{leadForm.contractIntent ? "Escolha o plano e a forma de pagamento. A equipa confirmará a activação e enviará as instruções para o primeiro pagamento." : "Deixe os seus dados e indique o que pretende melhorar. A nossa equipa dará seguimento ao seu pedido."}</p><div className="lead-fields"><label>O seu nome<input required minLength={2} maxLength={100} autoComplete="name" value={leadForm.name} onChange={e => setLeadForm(v => ({ ...v, name: e.target.value }))} placeholder="Nome e apelido" /></label><label>Nome do negócio<input required minLength={2} maxLength={120} autoComplete="organization" value={leadForm.business} onChange={e => setLeadForm(v => ({ ...v, business: e.target.value }))} placeholder="Nome do restaurante ou negócio" /></label><label>Telefone<input required minLength={7} maxLength={30} autoComplete="tel" value={leadForm.phone} onChange={e => setLeadForm(v => ({ ...v, phone: e.target.value }))} placeholder="+258 ..." /></label><label>Email (opcional)<input type="email" maxLength={254} autoComplete="email" value={leadForm.email} onChange={e => setLeadForm(v => ({ ...v, email: e.target.value }))} placeholder="nome@empresa.co.mz" /></label><label className="lead-interest">Plano pretendido<select value={leadForm.selectedPlan} onChange={e => setLeadForm(v => ({ ...v, selectedPlan: e.target.value }))}><option value="Commerce">Commerce — 1.990 MT/mês</option><option value="Growth">Growth — 3.490 MT/mês</option></select></label><label className="lead-interest">Forma de pagamento preferida<select value={leadForm.paymentPreference} onChange={e => setLeadForm(v => ({ ...v, paymentPreference: e.target.value }))}><option value="M-Pesa — API online">M-Pesa — pagamento online (API)</option><option value="M-Pesa — carteira manual">M-Pesa — carteira móvel, com comprovativo</option><option value="e-Mola — carteira manual">e-Mola — carteira móvel, com comprovativo</option><option value="Transferência bancária">Transferência bancária, com comprovativo</option></select></label><label className="lead-interest">Em que precisa de ajuda?<select value={leadForm.interest} onChange={e => setLeadForm(v => ({ ...v, interest: e.target.value }))}><option>Quero organizar as encomendas</option><option>Quero criar uma loja digital para o meu menu</option><option>Quero conhecer os planos e preços</option><option>Quero melhorar a divulgação do meu negócio</option><option>Quero contratar um plano</option></select></label><label className="lead-honeypot" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={leadForm.website} onChange={e => setLeadForm(v => ({ ...v, website: e.target.value }))} /></label><label className="lead-consent"><input type="checkbox" required checked={leadForm.consent} onChange={e => setLeadForm(v => ({ ...v, consent: e.target.checked }))} /><span>Autorizo o uso destes dados para responder ao meu pedido. Consulte a <a href="/privacidade" target="_blank" rel="noreferrer">política de privacidade</a>.</span></label></div><button className="btn btn-primary lead-submit" type="submit" disabled={leadStatus === "sending"}>{leadStatus === "sending" ? "A enviar..." : "Enviar pedido de informação"} <ArrowRight size={16} /></button><p className={`lead-feedback ${leadStatus}`} role="status" aria-live="polite">{leadStatus === "success" ? (leadForm.contractIntent ? "Pedido recebido. A equipa confirmará a contratação e enviará as instruções de pagamento." : "Pedido recebido. Obrigado — vamos dar seguimento ao seu contacto.") : leadStatus === "error" ? "Não foi possível enviar o pedido. Confirme os campos e tente novamente." : "API online: cobrança só após integração. Carteiras M-Pesa/e-Mola e transferência: envio de comprovativo e validação manual; este formulário não cobra nem activa o plano."}</p></form></div></section>

      <footer className="footer">
        <div className="shell footer-main">
          <div className="footer-brand">
            <a className="wordmark footer-wordmark" href="#inicio" aria-label="Tekateka — início"><span className="wordmark-icon"><Utensils size={18} /></span><span>teka<span>teka</span></span></a>
            <p>Apresente o menu do seu negócio com clareza e dê aos clientes um percurso mais simples para fazer encomendas.</p>
            <a className="footer-contact-link" href="#planos">Ver planos e disponibilidade <ArrowRight size={15} /></a>
          </div>
          <div className="footer-links">
            <div><h3>Tekateka</h3><a href="#loja">Ver a demonstração</a><a href="#como-funciona">Como funciona</a><a href="#planos">Planos e preços</a></div>
            <div><h3>Antes de avançar</h3><a href="#faq">Perguntas frequentes</a><a href="#contacto">Estado da proposta</a><a href="#inicio">Voltar ao início</a></div>
          </div>
        </div>
        <div className="shell footer-bottom"><span>© {new Date().getFullYear()} Tekateka</span><span>Feito para negócios de restauração</span><Link href="/admin/acesso" className="footer-internal-link">Administração do sistema</Link><Link href="/acesso" className="footer-internal-link">Acesso da equipa</Link><a href="#inicio" aria-label="Voltar ao início da página">Voltar ao início ↑</a></div>
      </footer>
    </main>
  );
}
