import { useEffect, useState } from 'react';
import { STATIC_MODE, dataUrl } from '../staticMode';
import { Panel } from '../components/Panel';
import type { NewsResponse, NewsTopic } from '../types/news';
import { loc, t } from '../i18n';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

const getTopics = (): { id: NewsTopic; label: string }[] => [
  { id: 'peru', label: t('Perú', 'Peru') },
  { id: 'markets', label: t('Divisas y tasas', 'FX and rates') },
  { id: 'industrial-metals', label: t('Metales industriales', 'Industrial metals') },
  { id: 'precious-metals', label: t('Metales preciosos', 'Precious metals') },
  { id: 'energy', label: t('Energía', 'Energy') },
  { id: 'agriculture-fishing', label: t('Agro y pesca', 'Agriculture and fishing') },
];

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : t('Error desconocido al consultar noticias.', 'Unknown error while fetching news.');
}

function formatDate(value: string | null | undefined): string {
  if (!value) return t('Fecha no disponible', 'Date not available');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('Fecha no disponible', 'Date not available');
  return new Intl.DateTimeFormat(loc(), {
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
        if (!result.ok && STATIC_MODE) throw new Error(t('Noticias no disponibles en este momento.', 'News is not available right now.'));
        if (!result.ok) {
          const payload = await result.json() as { detail?: string };
          throw new Error(payload.detail ?? t('No se pudieron consultar noticias.', 'Could not fetch news.'));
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
        title={t("Noticias recientes", "Recent news")}
        subtitle={t("Agregadas por GDELT; la latencia depende de la fuente y no es tiempo real garantizado.", "Aggregated by GDELT; latency depends on the source and is not guaranteed real time.")}
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <label htmlFor="news-topic" className="text-xs font-mono text-bloomberg-textMuted">
            {t('Tema', 'Topic')}
          </label>
          <select
            id="news-topic"
            value={topic}
            onChange={event => setTopic(event.target.value as NewsTopic)}
            className="border border-bloomberg-border bg-bloomberg-bg px-2 py-1 text-xs font-mono text-bloomberg-text"
          >
            {getTopics().map(option => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
          <span className="text-[10px] font-mono text-bloomberg-textMuted">
            {t('Consulta automática cada 10 minutos', 'Refreshes every 10 minutes')}
          </span>
          {loading && currentResponse && (
            <span className="text-[10px] font-mono text-bloomberg-accent">{t('Actualizando…', 'Updating…')}</span>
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
                {t('Reintentar', 'Retry')}
              </button>
            )}
          </div>
        )}

        {currentResponse?.stale && (
          <div className="mb-3 border-l-2 border-bloomberg-accent px-3 py-2 text-xs text-bloomberg-accent">
            {t('Mostrando datos guardados; la última consulta al proveedor fue', 'Showing saved data; the provider was last queried on')} {formatDate(currentResponse.fetched_at)}.
          </div>
        )}

        {!currentResponse && loading && (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            {t('Consultando noticias recientes...', 'Fetching recent news...')}
          </div>
        )}

        {!currentResponse && !loading && !error && (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            {t('No hay noticias disponibles para este tema.', 'No news available for this topic.')}
          </div>
        )}

        {currentResponse && currentResponse.articles.length === 0 && (
          <div className="py-8 text-center text-xs text-bloomberg-textMuted">
            {t('No se encontraron artículos para este tema en las últimas 24 horas.', 'No articles found for this topic in the last 24 hours.')}
          </div>
        )}

        {currentResponse && currentResponse.articles.length > 0 && (
          <>
            <div className="mb-2 text-[10px] font-mono text-bloomberg-textMuted">
              {t('Última consulta', 'Last checked')}: {formatDate(currentResponse.fetched_at)}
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
