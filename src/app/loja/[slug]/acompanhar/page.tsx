import Link from "next/link";

export default async function TrackingPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ token?: string }> }) {
  const { slug } = await params;
  const { token } = await searchParams;
  return <main className="storefront-state"><Link href={`/loja/${slug}`} className="storefront-wordmark">TakeTake<span>.</span></Link><h1>Acompanhar encomenda</h1><p>A referência e o estado serão apresentados após validarmos o token de acompanhamento.</p>{token ? <p>Ligação de acompanhamento recebida. A consulta segura do estado será activada no próximo bloco.</p> : <p>Abra a ligação privada que recebeu após o pedido.</p>}</main>;
}
