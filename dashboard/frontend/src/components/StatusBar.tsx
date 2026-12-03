import { useEffect, useState } from 'react';
import { Wifi, WifiOff, Loader2, Database, Clock, Globe, AlertTriangle } from 'lucide-react';
import { formatDate } from '../utils/format';
import { loc, t } from '../i18n';
import type { ObservationFreshness, WSConnectionState } from '../types/indicators';

interface StatusBarProps {
  wsState: WSConnectionState;
  freshness?: ObservationFreshness;
  source?: string;
  licenseAlert?: { type: 'warning' | 'info' | 'none'; message: string };
}

export function StatusBar({ wsState, freshness, source, licenseAlert }: StatusBarProps) {
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const getStatusIcon = () => {
    switch (wsState.status) {
      case 'connected':
      case 'snapshot': return <Wifi className="w-4 h-4 text-bloomberg-green" />;
      case 'connecting': return <Loader2 className="w-4 h-4 text-bloomberg-accent animate-spin" />;
      case 'error': return <WifiOff className="w-4 h-4 text-bloomberg-red" />;
      default: return <AlertTriangle className="w-4 h-4 text-bloomberg-red" />;
    }
  };

  const getStatusText = () => {
    switch (wsState.status) {
      case 'connected': return t('CONECTADO', 'CONNECTED');
      case 'snapshot': return wsState.lastMessage
        ? `${t('GENERADO', 'GENERATED')} ${new Date(wsState.lastMessage).toLocaleString(loc(), { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'short' })}`
        : t('INSTANTÁNEA', 'SNAPSHOT');
      case 'connecting': return t('CONECTANDO...', 'CONNECTING...');
      case 'error': return 'ERROR';
      default: return t('DESCONECTADO', 'DISCONNECTED');
    }
  };

  const getStatusClass = () => {
    switch (wsState.status) {
      case 'connected':
      case 'snapshot': return 'text-bloomberg-green';
      case 'connecting': return 'text-bloomberg-accent';
      default: return 'text-bloomberg-red';
    }
  };

  // Determinar badge de licencia
  const licenseBadge = (
    licenseAlert && licenseAlert.type !== 'none'
      ? <AlertTriangle className="w-3 h-3 text-bloomberg-red mr-1" />
      : null
  );

  return (
    <div className="col-span-12 mt-4 pt-3 border-t border-bloomberg-border flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
      <div className="flex items-center gap-3">
        <span className={`flex items-center gap-1 ${getStatusClass()}`}>
          {getStatusIcon()}
          <span>{getStatusText()}</span>
          {wsState.reconnectAttempts > 0 && (
            <span className="text-bloomberg-textMuted">({t('reintentos', 'retries')}: {wsState.reconnectAttempts})</span>
          )}
        </span>

        {licenseAlert && licenseAlert.type !== 'none' && (
          <span title={licenseAlert.message}>{licenseBadge}</span>
        )}

        {freshness?.latest_date && (
          <span className="flex items-center gap-1 text-bloomberg-textMuted">
            <Clock className="w-3 h-3" />
            <span>
              {freshness.status === 'future' ? t('Período futuro hasta', 'Future period until') : t('Período más reciente', 'Latest period')}:{' '}
              {formatDate(freshness.latest_date)}
            </span>
          </span>
        )}

        {freshness?.status === 'stale' && (
          <span
            className="flex items-center gap-1 text-bloomberg-red"
            title={t(`La observación más reciente tiene ${freshness.age_days} días`, `The latest observation is ${freshness.age_days} days old`)}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>{t('ATRASADO', 'STALE')} · {freshness.age_days} d</span>
          </span>
        )}

        {freshness?.status === 'unknown' && freshness.latest_date && (
          <span className="text-bloomberg-textMuted">{t('VIGENCIA SIN CLASIFICAR', 'FRESHNESS UNCLASSIFIED')}</span>
        )}

        {source && (
          <span className="flex items-center gap-1 text-bloomberg-textMuted">
            <Database className="w-3 h-3" />
            <span>{t('Fuente', 'Source')}: {source.toUpperCase()}</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 text-bloomberg-textMuted">
        <span className="flex items-center gap-1">
          <Globe className="w-3 h-3" />
          <span id="clock" className="font-mono tabular-nums">
            {clock.toLocaleTimeString(loc(), { hour12: false })}
          </span>
        </span>
        <span className="hidden sm:inline">{t('F1: Ayuda | F2: Vista | F5: Refrescar', 'F1: Help | F2: View | F5: Refresh')}</span>
      </div>
    </div>
  );
}