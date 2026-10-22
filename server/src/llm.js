import { config } from './config.js';
import { consumeProviderRequest } from './ai-limits.js';

async function postJson(url, body, headers = {}) {
  await consumeProviderRequest();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    await res.body?.cancel();
    const reason = { 401: 'Revisá la API key del servidor.', 403: 'La cuenta no tiene permiso para usar este modelo.', 404: 'Revisá el nombre del modelo configurado.', 429: 'Se alcanzó el límite de uso. Intentá de nuevo más tarde.' }[res.status];
    throw new Error(`El proveedor de IA respondió ${res.status}. ${reason || 'No pudo procesar la consulta. Intentá nuevamente.'}`);
  }
  return res.json();
}

const providers = {
  async groq({ system, messages, temperature, tools = [] }) {
    const c = config.llm.groq;
    if (!c.key) throw new Error('Falta GROQ_API_KEY en el archivo .env del servidor. Guardá tu clave y reiniciá el servidor para activar la IA.');
    const body = {
      model: c.model, temperature, max_completion_tokens: 2048,
      ...(c.model.startsWith('openai/gpt-oss-') ? { reasoning_effort: 'low', include_reasoning: false } : {}),
      messages: [{ role: 'system', content: system }, ...messages],
    };
    if (tools.length) body.tools = tools.map(({ type, function: fn }) => ({ type, function: fn }));
    let j = await postJson(`${c.base}/chat/completions`, body, { Authorization: `Bearer ${c.key}` });
    const first = j.choices?.[0]?.message;
    if (first?.tool_calls?.length) {
      if (first.tool_calls.length > 2) throw new Error('El modelo pidió demasiadas herramientas. Probá una consulta más concreta.');
      body.messages.push(first);
      for (const call of first.tool_calls) {
        const tool = tools.find((t) => t.function.name === call.function.name);
        if (!tool || call.function.arguments.length > 8000) throw new Error('La herramienta solicitada no está habilitada.');
        const result = await tool.run(JSON.parse(call.function.arguments));
        body.messages.push({ role: 'tool', tool_call_id: call.id, content: result });
      }
      delete body.tools;
      j = await postJson(`${c.base}/chat/completions`, body, { Authorization: `Bearer ${c.key}` });
    }
    const content = j.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Groq no devolvió una respuesta de texto. Probá nuevamente o revisá el modelo configurado.');
    return content;
  },
  async ollama({ system, messages, temperature }) {
    const c = config.llm.ollama;
    const headers = c.key ? { Authorization: `Bearer ${c.key}` } : {};
    const j = await postJson(`${c.host}/api/chat`, {
      model: c.model, stream: false, options: { temperature },
      messages: [{ role: 'system', content: system }, ...messages],
    }, headers);
    return j.message?.content ?? '';
  },
  async gemini({ system, messages, temperature }) {
    const c = config.llm.gemini;
    const j = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${c.model}:generateContent?key=${c.key}`,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { temperature },
      });
    return j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  },
  async openai({ system, messages, temperature }) {
    const c = config.llm.openai;
    const j = await postJson(`${c.base}/chat/completions`, {
      model: c.model, temperature,
      messages: [{ role: 'system', content: system }, ...messages],
    }, { Authorization: `Bearer ${c.key}` });
    return j.choices?.[0]?.message?.content ?? '';
  },
  // Modo demo sin API key: devuelve lo más relevante del conocimiento cargado.
  async mock({ messages, context }) {
    const last = messages[messages.length - 1]?.content ?? '';
    if (context?.length) {
      return `(Modo demo, sin IA conectada) Encontré esto en tu conocimiento:\n\n${context[0].text.slice(0, 380)}`;
    }
    return `(Modo demo, sin IA conectada) Recibí: “${last.slice(0, 120)}”. Cargá una API key en el archivo .env para tener respuestas reales.`;
  },
};

export const providerName = () => config.llm.provider;

// Estado de configuración, no una comprobación de conectividad ni de saldo.
export function providerStatus() {
  const provider = providerName();
  const c = config.llm[provider];
  const configured = provider === 'mock' || (provider === 'ollama' ? !!c?.host : !!c?.key);
  return { provider, configured, generative: configured && provider !== 'mock', model: c?.model || null };
}

export async function generate(args) {
  const fn = providers[config.llm.provider];
  if (!fn) throw new Error(`Proveedor de IA desconocido: ${config.llm.provider}`);
  try { return (await fn(args)).trim(); }
  catch (error) {
    if (error.name === 'TimeoutError') throw new Error('El proveedor de IA tardó demasiado. Intentá nuevamente.');
    if (error.name === 'TypeError' && error.message === 'fetch failed') throw new Error('No se pudo conectar con el proveedor de IA. Revisá la conexión del servidor.');
    throw error;
  }
}
