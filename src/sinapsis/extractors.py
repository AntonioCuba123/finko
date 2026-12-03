"""Parseo de las respuestas de cada familia de API a filas normalizadas."""

from __future__ import annotations

import csv
import io
import json
import re
from datetime import date, datetime, timezone
from zipfile import BadZipFile
from dataclasses import dataclass, field
from typing import Any

from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException


class ExtractError(ValueError):
    """La respuesta no tiene la forma esperada."""


@dataclass
class SeriesResult:
    rows: list[dict[str, Any]] = field(default_factory=list)
    meta: dict[str, Any] = field(default_factory=dict)


@dataclass
class TableResult:
    columns: list[str] = field(default_factory=list)
    rows: list[dict[str, Any]] = field(default_factory=list)
    meta: dict[str, Any] = field(default_factory=dict)


MONTHS = {
    "ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6,
    "jul": 7, "ago": 8, "set": 9, "sep": 9, "oct": 10, "nov": 11, "dic": 12,
}
QUARTERS = {"i": 1, "ii": 2, "iii": 3, "iv": 4}
NULLS = {"", "n.d.", "nd", "n/a", "na", "nan", "none", "null", "...", ".", "-"}

_DAILY = re.compile(r"^(\d{1,2})\.([A-Za-zÁÉÍÓÚáéíóú]{3})\.(\d{2,4})$")
_MONTHLY = re.compile(r"^([A-Za-zÁÉÍÓÚáéíóú]{3,4})\.(\d{4})$")
_ANNUAL = re.compile(r"^(\d{4})$")
_QUARTER_TEXT = re.compile(r"^([IVX]{1,2})\s*Trim\.?\s*(\d{4})$", re.IGNORECASE)
_QUARTER_CODE = re.compile(r"^(\d{4})[.\-]?([1-4])$")
_ISO = re.compile(r"^(\d{4})-(\d{2})(?:-(\d{2}))?$")
_SDMX_QUARTER = re.compile(r"^(\d{4})-Q([1-4])$", re.IGNORECASE)
_WORLDBANK_MONTH = re.compile(r"^(\d{4})M(\d{2})$", re.IGNORECASE)


def parse_number(raw: Any) -> float | None:
    if raw is None:
        return None
    text = str(raw).strip().replace("\u00a0", "")
    if text.lower() in NULLS:
        return None
    text = text.replace(" ", "")
    if "," in text and "." not in text:
        text = text.replace(",", ".")
    else:
        text = text.replace(",", "")
    try:
        return float(text)
    except ValueError:
        return None


def _year(text: str) -> int:
    value = int(text)
    return value + 2000 if value < 100 else value


def _quarter_start(year: int, quarter: int) -> str:
    return date(year, (quarter - 1) * 3 + 1, 1).isoformat()


def bcrp_period_to_date(label: str) -> str | None:
    """Convierte etiquetas de BCRP a la fecha de inicio del periodo."""

    text = label.strip()
    if match := _DAILY.match(text):
        day, month_name, year_text = match.groups()
        month = MONTHS.get(month_name.lower()[:3])
        if not month:
            return None
        try:
            return date(_year(year_text), month, int(day)).isoformat()
        except ValueError:
            return None
    if match := _MONTHLY.match(text):
        month_name, year_text = match.groups()
        month = MONTHS.get(month_name.lower()[:3])
        return date(int(year_text), month, 1).isoformat() if month else None
    if match := _ANNUAL.match(text):
        return date(int(match.group(1)), 1, 1).isoformat()
    if match := _QUARTER_TEXT.match(text):
        quarter_roman, year_text = match.groups()
        quarter = QUARTERS.get(quarter_roman.lower())
        return _quarter_start(int(year_text), quarter) if quarter else None
    if match := _QUARTER_CODE.match(text):
        year_text, quarter_text = match.groups()
        return _quarter_start(int(year_text), int(quarter_text))
    return None


def period_to_date(label: str) -> str | None:
    """Fecha de inicio de periodo para etiquetas ISO o SDMX."""

    text = str(label).strip()
    if parsed := bcrp_period_to_date(text):
        return parsed
    if match := _ISO.match(text):
        year, month, day = match.groups()
        return date(int(year), int(month), int(day or 1)).isoformat()
    if match := _SDMX_QUARTER.match(text):
        year, quarter = match.groups()
        return _quarter_start(int(year), int(quarter))
    if match := _WORLDBANK_MONTH.match(text):
        year, month = match.groups()
        try:
            return date(int(year), int(month), 1).isoformat()
        except ValueError:
            return None
    return None


def _series_row(series: str, period: str, value: float | None) -> dict[str, Any]:
    return {
        "series": series,
        "date": period_to_date(period) or "",
        "period": period,
        "value": "" if value is None else value,
    }


def extract_bcrp(text: str, spec: dict[str, Any]) -> SeriesResult:
    payload = json.loads(text)
    if "periods" not in payload:
        raise ExtractError("BCRP: la respuesta no trae 'periods'")

    config = payload.get("config") or {}
    titles = [item.get("name", "") for item in config.get("series") or []]
    rows: list[dict[str, Any]] = []

    for period in payload.get("periods") or []:
        label = str(period.get("name", ""))
        values = period.get("values") or []
        if spec.get("combine") == "difference" and len(values) == 2:
            # Two series in one request (e.g. exports-imports): publish their difference.
            first, second = parse_number(values[0]), parse_number(values[1])
            value = None if first is None or second is None else round(first - second, 6)
            rows.append(_series_row(spec["id"], label, value))
            continue
        for index, raw in enumerate(values):
            series_id = spec["id"] if len(values) == 1 else f"{spec['id']}#{index + 1}"
            rows.append(_series_row(series_id, label, parse_number(raw)))

    if not rows:
        # Una serie descontinuada responde 200 con periods vacio: es un resultado valido.
        rows = []

    # Las ultimas fechas suelen venir vacias porque la serie aun no se publico.
    trimmed = 0
    while rows and rows[-1].get("value") in (None, ""):
        rows.pop()
        trimmed += 1

    return SeriesResult(
        rows=rows,
        meta={
            "title": config.get("title", ""),
            "series_titles": titles,
            "observations": len(rows),
            "trimmed_trailing": trimmed,
        },
    )


def extract_worldbank(text: str, spec: dict[str, Any]) -> SeriesResult:
    payload = json.loads(text)
    if not isinstance(payload, list) or len(payload) < 2:
        raise ExtractError("Banco Mundial: se esperaba [metadatos, filas]")

    meta, records = payload[0], payload[1] or []
    rows: list[dict[str, Any]] = []
    for record in records:
        period = str(record.get("date", ""))
        rows.append(
            {
                "series": spec["id"],
                "date": period_to_date(period) or "",
                "period": period,
                "value": "" if record.get("value") is None else float(record["value"]),
            }
        )
    rows.sort(key=lambda row: row["date"])

    return SeriesResult(
        rows=rows,
        meta={
            "last_updated": meta.get("lastupdated", ""),
            "total": meta.get("total", 0),
            "observations": len(rows),
        },
    )


def extract_worldbank_pink_sheet(payload: bytes, spec: dict[str, Any]) -> SeriesResult:
    try:
        workbook = load_workbook(io.BytesIO(payload), read_only=True, data_only=True)
    except (BadZipFile, InvalidFileException, OSError, ValueError) as exc:
        raise ExtractError("Banco Mundial Pink Sheet: respuesta XLSX invalida") from exc

    try:
        try:
            sheet = workbook["Monthly Prices"]
        except KeyError as exc:
            raise ExtractError("Banco Mundial Pink Sheet: falta la hoja 'Monthly Prices'") from exc

        values = sheet.iter_rows(values_only=True)
        for _ in range(4):
            next(values, None)
        headers = next(values, None)
        units = next(values, None)
        series_name = str(spec.get("series_name", "")).strip()
        if not headers or not series_name:
            raise ExtractError("Banco Mundial Pink Sheet: faltan encabezados o serie")

        try:
            series_index = next(
                index
                for index, value in enumerate(headers)
                if str(value or "").strip() == series_name
            )
        except StopIteration as exc:
            raise ExtractError(f"Banco Mundial Pink Sheet: no existe la serie '{series_name}'") from exc

        window = spec.get("_window") or {}
        start, end = window.get("start", ""), window.get("end", "")
        rows: list[dict[str, Any]] = []
        for record in values:
            if not record:
                continue
            period = str(record[0] or "").strip()
            period_date = period_to_date(period)
            if not period_date or (start and period_date < start) or (end and period_date > end):
                continue
            raw_value = record[series_index] if series_index < len(record) else None
            rows.append(_series_row(spec["id"], period, parse_number(raw_value)))
    finally:
        workbook.close()

    rows.sort(key=lambda row: row["date"])
    return SeriesResult(
        rows=rows,
        meta={
            "series_name": series_name,
            "unit": str(units[series_index] or "") if units and series_index < len(units) else "",
            "observations": len(rows),
        },
    )


def extract_sdmx_csv(text: str, spec: dict[str, Any]) -> SeriesResult:
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or "TIME_PERIOD" not in reader.fieldnames:
        raise ExtractError("SDMX-CSV: falta la columna TIME_PERIOD")

    rows: list[dict[str, Any]] = []
    for record in reader:
        period = str(record.get("TIME_PERIOD", "")).strip()
        if not period:
            continue
        rows.append(_series_row(spec["id"], period, parse_number(record.get("OBS_VALUE"))))
    rows.sort(key=lambda row: row["date"])

    return SeriesResult(rows=rows, meta={"observations": len(rows)})


def _dim_value(item: dict[str, Any]) -> str:
    """SDMX 2.1 usa 'value'; SDMX 3.0 puede usar 'id'."""

    return str(item.get("value", item.get("id", "")))


def extract_sdmx_json(text: str, spec: dict[str, Any]) -> SeriesResult:
    payload = json.loads(text)
    try:
        structure = payload["data"]["structures"][0]
        dataset = payload["data"]["dataSets"][0]
    except (KeyError, IndexError, TypeError) as exc:
        raise ExtractError("SDMX-JSON: estructura inesperada") from exc

    series_dims = structure["dimensions"]["series"]
    obs_dims = structure["dimensions"]["observation"]
    if not obs_dims:
        raise ExtractError("SDMX-JSON: falta la dimension de observacion")

    rows: list[dict[str, Any]] = []
    dimensions: dict[str, str] = {}

    for series_key, series_value in (dataset.get("series") or {}).items():
        positions = [int(part) for part in str(series_key).split(":")]
        dimensions = {
            dim["id"]: _dim_value(dim["values"][position])
            for dim, position in zip(series_dims, positions)
        }
        for obs_key, obs_value in (series_value.get("observations") or {}).items():
            position = int(str(obs_key).split(":")[0])
            period = _dim_value(obs_dims[0]["values"][position])
            raw = obs_value[0] if obs_value else None
            rows.append(_series_row(spec["id"], period, parse_number(raw)))

    rows.sort(key=lambda row: row["date"])
    return SeriesResult(
        rows=rows,
        meta={"dimensions": dimensions, "observations": len(rows)},
    )


def extract_bcb_sgs(text: str, spec: dict[str, Any]) -> SeriesResult:
    payload = json.loads(text)
    if not isinstance(payload, list):
        raise ExtractError("BCB SGS: se esperaba una lista")

    rows: list[dict[str, Any]] = []
    for record in payload:
        period = str(record.get("data", "")).strip()
        day, month, year = (period.split("/") + ["", "", ""])[:3]
        iso = ""
        if day and month and year:
            iso = date(int(year), int(month), int(day)).isoformat()
        value = parse_number(record.get("valor"))
        rows.append(
            {
                "series": spec["id"],
                "date": iso,
                "period": period,
                "value": "" if value is None else value,
            }
        )
    return SeriesResult(rows=rows, meta={"observations": len(rows)})


def extract_coinbase_candles(text: str, spec: dict[str, Any]) -> SeriesResult:
    payload = json.loads(text)
    if not isinstance(payload, list):
        raise ExtractError("Coinbase: se esperaba una lista de velas")

    window = spec.get("_window") or {}
    start, end = window.get("start", ""), window.get("end", "")
    rows_by_date: dict[str, dict[str, Any]] = {}
    for candle in payload:
        if not isinstance(candle, list) or len(candle) < 6:
            raise ExtractError("Coinbase: esquema de vela inesperado")
        try:
            period = datetime.fromtimestamp(int(float(candle[0])), timezone.utc).date().isoformat()
        except (OverflowError, OSError, TypeError, ValueError) as exc:
            raise ExtractError("Coinbase: timestamp de vela invalido") from exc
        if (start and period < start) or (end and period > end):
            continue
        value = parse_number(candle[4])
        rows_by_date[period] = {
            "series": spec["id"],
            "date": period,
            "period": period,
            "value": "" if value is None else value,
        }

    rows = sorted(rows_by_date.values(), key=lambda row: row["date"])
    return SeriesResult(
        rows=rows,
        meta={"observations": len(rows), "granularity_seconds": 86400},
    )


def extract_odata_json(text: str, spec: dict[str, Any]) -> TableResult:
    """OData v4 en JSON: la tabla viene en la clave 'value'."""

    payload = json.loads(text)
    records = payload.get("value")
    if not isinstance(records, list):
        raise ExtractError("OData: la respuesta no trae la lista 'value'")

    columns: list[str] = []
    for record in records:
        for key in record:
            if key not in columns:
                columns.append(key)

    return TableResult(
        columns=columns,
        rows=records,
        meta={
            "observations": len(records),
            "odata_context": payload.get("@odata.context", ""),
        },
    )


MEF_DATE_KEYS = ("FECHA_CORTE", "FECHA", "FECHA_REGISTRO", "FECHA_PUBLICACION")
MEF_VALUE_KEYS = ("VALOR_SAD", "VALOR", "MONTO", "MONTO_SAD")
MEF_DATE_FORMATS = ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d")


def _mef_date(raw: Any) -> str:
    text = str(raw or "").strip()
    for fmt in MEF_DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    return ""


def extract_mef_datastore(text: str, spec: dict[str, Any]) -> TableResult:
    payload = json.loads(text)
    records = payload.get("records")
    if not isinstance(records, list):
        raise ExtractError("MEF: la respuesta no trae 'records'")

    columns: list[str] = []
    rows: list[dict[str, Any]] = []
    for record in records:
        row = dict(record)
        fecha = next((record[key] for key in MEF_DATE_KEYS if record.get(key) not in (None, "")), "")
        valor = next((record[key] for key in MEF_VALUE_KEYS if record.get(key) not in (None, "")), "")
        row["date"] = _mef_date(fecha)
        row["value"] = parse_number(valor)
        for key in record:
            if key not in columns:
                columns.append(key)
        rows.append(row)

    for key in ("date", "value"):
        if key not in columns:
            columns.append(key)

    result = payload.get("result") or {}
    return TableResult(
        columns=columns,
        rows=rows,
        meta={
            "next": payload.get("next"),
            "total": result.get("include_total"),
            "records_format": result.get("records_format", ""),
        },
    )




EXTRACTOR_FUNCTIONS = {
    "bcrp_json": extract_bcrp,
    "worldbank_json": extract_worldbank,
    "worldbank_pink_sheet": extract_worldbank_pink_sheet,
    "sdmx_csv": extract_sdmx_csv,
    "sdmx_json": extract_sdmx_json,
    "bcb_sgs_json": extract_bcb_sgs,
    "coinbase_candles": extract_coinbase_candles,
    "mef_datastore": extract_mef_datastore,
    "odata_json": extract_odata_json,
}


def extract(extractor: str, text: str | bytes, spec: dict[str, Any]) -> SeriesResult | TableResult:
    try:
        function = EXTRACTOR_FUNCTIONS[extractor]
    except KeyError as exc:
        raise ExtractError(f"Extractor desconocido: {extractor}") from exc
    return function(text, spec)
