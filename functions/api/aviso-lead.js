// Aviso de lead novo por e-mail via Resend.
// A chave fica em RESEND_API_KEY (secret na Cloudflare), fora do código do site.
export async function onRequestPost({ request, env }) {
  try {
    const { academia, email, whatsapp } = await request.json();
    if (!email || typeof email !== "string") {
      return Response.json({ ok: false }, { status: 400 });
    }
    const esc = (s) => String(s || "").replace(/[<>&"]/g, "");
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "GR Biosport <avisos@grbiosport.com.br>",
        to: ["grbiosport@gmail.com", "raphaelzalfa@gmail.com", "miragusgmmvipej@gmail.com"],
        reply_to: email,
        subject: `Novo lead GR Biosport: ${esc(academia) || esc(email)}`,
        html: `<h2>Novo lead pelo site</h2>
<p><strong>Academia:</strong> ${esc(academia) || "(não informada)"}</p>
<p><strong>E-mail:</strong> ${esc(email)}</p>
<p><strong>WhatsApp:</strong> ${esc(whatsapp) || "(não informado)"}</p>
<p>Origem: formulário de diagnóstico do site. O lead também está salvo no Painel do Operador.</p>`,
      }),
    });
    return Response.json({ ok: resp.ok }, { status: resp.ok ? 200 : 502 });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
