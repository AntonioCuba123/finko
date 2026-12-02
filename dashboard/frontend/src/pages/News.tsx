import { useEffect, useState } from 'react';
import { STATIC_MODE, dataUrl } from '../staticMode';
import { Panel } from '../components/Panel';
import type { NewsResponse, NewsTopic } from '../types/news';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

const TOPICS: { id: NewsTopic; label: string }[] = [
  { id: 'peru', label: 'Perú' },
  { id: 'markets', label: 'Divisas y tasas' },
  { id: 'industrial-metals', label: 'Metales industriales' },
  { id: 'precious-metals', label: 'Metales preciosos' },
  { id: 'energy', label: 'Energía' },
  { id: 'agriculture-fishing', label: 'Agro y pesca' },
];

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error desconocido al consultar noticias.';
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Fecha no disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function News() {
  const [topic, setTopic] = useState<NewsTopic>('peru');
  const [response, setResponse] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let controller: AbortController | null = null;
    setLoading(true);
    setError(null);

    const loadNews = async () => {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;

      try {
        const url = STATIC_MODE
          ? dataUrl(`news-${encodeURIComponent(topic)}.json`)
          : `/api/news?topic=${encodeURIComponent(topic)}`;
        const result = await fetch(url, {
          signal: requestController.signal,
        });
        if (!result.ok && STATIC_MODE) throw new Error('Noticias no disponibles en este momento.');
        if (!result.ok) {
          const payload = await result.json() as { detail?: string };
          throw new Error(payload.detail ?? 'No se pudieron consultar noticias.');
        }
        const payload = await result.json() as NewsResponse;
        setResponse(payload);
        setError(null);
      } catch (requestError) {
        if (requestError instanceof DOMException && requestError.name === 'AbortError') return;
        setError(getErrorMessage(requestError));
        setResponse(current => (
          current?.topic === topic ? { ...current, stale: true } : current
        ));
      } finally {
        if (!requestController.signal.aborted) setLoading(false);
      }
    };

    void loadNews();
    const intervalId = window.setInterval(() => void loadNews(), REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(intervalId);
      controller?.abort();
    };
  }, [retry, topic]);

  const currentResponse = response?.topic === topic ? response : null;

  return (
    <div className="flex-1 overflow-y-auto p-2">
      <Panel
        title="Noticias recientes"
        subtitle="Agregadas por GDELT; la latencia depende de la fuente y no es tiempo real garantizado."
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <label htmlFor="news-topic" className="text-xs font-mono text-bloomberg-textMuted">
            Tema
          </label>
          <select
            id="news-topic"
            value={topic}
            onChange={event => setTopic(event.target.value as NewsTopic)}
            className="border border-bloomberg-border bg-bloomberg-bg px-2 py-1 text-xs font-mono text-bloomberg-text"
          >
            {TOPICS.map(option => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
          <span className="text-[10px] font-mono text-bloomberg-textMuted">
            Consulta automática cada 10 minutos
          </span>
          {loading && currentResponse && (
            <span className="text-[10px] font-mono text-bloomberg-accent">Actualizando…</span>
          )}
        </div>

        {error && (
          <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 border-l-2 border-bloomberg-red px-3 py-2 text-sm text-bloomberg-red">
            <span>{error}</span>
            {!currentResponse && (
              <button
                type="button"
                onClick={() => setRetry(value => value + 1)}
                className="border border-bloomberg-red px-2 py-1 text-xs hover:bg-bloomberg-red/10"
              >
                Reintentar
              </button>
            )}
          </div>
        )}

        {currentResponse?.stale && (
          <div className="mb-3 border-l-2 border-bloomberg-accent px-3 py-2 text-xs text-bloomberg-accent">
            Mostrando datos guardados; la última consulta al proveedor fue {formatDate(currentResponse.fetched_at)}.
          </div>
        )}

        {!currentResponse && loading && (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            Consultando noticias recientes...
          </div>
        )}

        {!currentResponse && !loading && !error && (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            No hay noticias disponibles para este tema.
          </div>
        )}

        {currentResponse && currentResponse.articles.length === 0 && (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            No se encontraron artículos para este tema en las últimas 24 horas.
          </div>
        )}

        {currentResponse && currentResponse.articles.length > 0 && (
          <>
            <div className="mb-2 text-[10px] font-mono text-bloomberg-textMuted">
              Última consulta: {formatDate(currentResponse.fetched_at)}
            </div>
            <div className="space-y-2">
              {currentResponse.articles.map((article, index) => (
                <article
                  key={`${article.url}-${index}`}
                  className="border border-bloomberg-border p-3 hover:border-bloomberg-accent/60"
                >
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-bloomberg-text hover:text-bloomberg-accent"
                  >
                    {article.title}
                  </a>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono text-bloomberg-textMuted">
                    <span>{article.domain}</span>
                    <time dateTime={article.published_at ?? undefined}>
                      {formatDate(article.published_at)}
                    </time>
                    {article.source_country && <span>{article.source_country}</span>}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
