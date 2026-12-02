import hashlib
import json
import math
from datetime import datetime, timezone
from typing import Sequence

import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.statespace.sarimax import SARIMAX

from models.schemas import (
    ForecastAvailability,
    ForecastAvailabilityResponse,
    ForecastModelScore,
    ForecastPoint,
    ForecastResponse,
    IndicatorData,
)

FORECAST_HORIZON = 3
MIN_HISTORY = 30
MIN_TRAIN_HISTORY = 24
MAX_VALIDATION_FOLDS = 8
PILOT_INDICATOR_IDS = (
    "intl_com_cacao",
    "intl_com_cafe_arabica",
    "intl_com_harina_pescado",
    "intl_com_cobre",
    "intl_com_petroleo_wti",
    "pe_ipc_var_mensual",
)

MODEL_LABELS = {
    "last_value": "Persistencia (último valor)",
    "seasonal_naive": "Ingenuo estacional (12 meses)",
    "ets_trend": "ETS con tendencia amortiguada",
    "ets_seasonal": "ETS estacional",
    "sarima_seasonal": "SARIMA estacional",
}

EXPECTED_MODEL_ERRORS = (
    ValueError,
    RuntimeError,
    np.linalg.LinAlgError,
    FloatingPointError,
    ZeroDivisionError,
)


class ForecastEligibilityError(ValueError):
    pass


class ForecastService:
    def __init__(self) -> None:
        self._cache: dict[str, tuple[str, ForecastResponse]] = {}

    def availability(
        self,
        indicators: Sequence[IndicatorData],
    ) -> ForecastAvailabilityResponse:
        by_id = {indicator.meta.id: indicator for indicator in indicators}
        results = []
        for indicator_id in PILOT_INDICATOR_IDS:
            indicator = by_id.get(indicator_id)
            if indicator is None:
                results.append(ForecastAvailability(
                    indicator_id=indicator_id,
                    name=indicator_id,
                    unit="",
                    observations=0,
                    available=False,
                    reason="No hay datos cargados para esta serie.",
                ))
                continue

            try:
                periods, _ = self._prepare_series(indicator)
            except ForecastEligibilityError as exc:
                results.append(ForecastAvailability(
                    indicator_id=indicator_id,
                    name=indicator.meta.name,
                    unit=indicator.meta.unit,
                    observations=len(indicator.data),
                    last_observed_date=indicator.data[-1].date if indicator.data else None,
                    available=False,
                    reason=str(exc),
                ))
                continue

            results.append(ForecastAvailability(
                indicator_id=indicator_id,
                name=indicator.meta.name,
                unit=indicator.meta.unit,
                observations=len(periods),
                last_observed_date=f"{periods[-1]}-01",
                available=True,
            ))

        return ForecastAvailabilityResponse(
            indicators=results,
            count=sum(item.available for item in results),
        )

    def forecast(self, indicator: IndicatorData) -> ForecastResponse:
        periods, values = self._prepare_series(indicator)
        digest = hashlib.sha256(
            json.dumps(
                {
                    "name": indicator.meta.name,
                    "unit": indicator.meta.unit,
                    "observations": [
                        (str(period), float(value))
                        for period, value in zip(periods, values)
                    ],
                },
                separators=(",", ":"),
            ).encode("utf-8")
        ).hexdigest()
        cached = self._cache.get(indicator.meta.id)
        if cached and cached[0] == digest:
            return cached[1]

        forecasts, scores, selected_model, validation_folds = self._fit_forecast(values)
        last_period = periods[-1]
        dates = [str(last_period + offset) + "-01" for offset in range(1, FORECAST_HORIZON + 1)]

        result = ForecastResponse(
            indicator_id=indicator.meta.id,
            name=indicator.meta.name,
            unit=indicator.meta.unit,
            selected_model=MODEL_LABELS[selected_model],
            observations=len(values),
            history_start=f"{periods[0]}-01",
            history_end=f"{periods[-1]}-01",
            validation_folds=validation_folds,
            history=[
                {"date": f"{period}-01", "value": float(value)}
                for period, value in zip(periods[-24:], values[-24:])
            ],
            model_scores=scores,
            forecasts=[
                ForecastPoint(
                    date=date,
                    forecast=float(point),
                    lower_80=float(lower),
                    upper_80=float(upper),
                )
                for date, point, lower, upper in zip(
                    dates,
                    forecasts["point"],
                    forecasts["lower"],
                    forecasts["upper"],
                )
            ],
            generated_at=datetime.now(timezone.utc),
        )
        self._cache[indicator.meta.id] = (digest, result)
        return result

    @staticmethod
    def _prepare_series(indicator: IndicatorData) -> tuple[list[pd.Period], np.ndarray]:
        if indicator.meta.id not in PILOT_INDICATOR_IDS:
            raise ForecastEligibilityError("Esta serie aún no forma parte del piloto.")
        if indicator.meta.frequency.value != "mensual":
            raise ForecastEligibilityError("Solo se pueden proyectar series mensuales.")
        if len(indicator.data) < MIN_HISTORY:
            raise ForecastEligibilityError(
                f"Se requieren al menos {MIN_HISTORY} observaciones mensuales."
            )

        observations = []
        for point in indicator.data:
            timestamp = pd.to_datetime(point.date, errors="coerce", utc=True)
            if pd.isna(timestamp) or not math.isfinite(point.value):
                raise ForecastEligibilityError("La serie contiene fechas o valores inválidos.")
            period = pd.Period(year=timestamp.year, month=timestamp.month, freq="M")
            observations.append((period, float(point.value)))

        observations.sort(key=lambda item: item[0])
        periods = [period for period, _ in observations]
        if len(set(periods)) != len(periods):
            raise ForecastEligibilityError("La serie contiene más de un dato en algún mes.")

        expected_periods = list(pd.period_range(periods[0], periods[-1], freq="M"))
        if periods != expected_periods:
            raise ForecastEligibilityError("La serie tiene meses faltantes.")

        return periods, np.asarray([value for _, value in observations], dtype=float)

    @staticmethod
    def _predict_model(model: str, values: np.ndarray) -> np.ndarray:
        if model == "last_value":
            return np.repeat(values[-1], FORECAST_HORIZON)
        if model == "seasonal_naive":
            return values[-12:-12 + FORECAST_HORIZON].copy()
        if model == "ets_trend":
            fitted = ExponentialSmoothing(
                values,
                trend="add",
                damped_trend=True,
                initialization_method="estimated",
            ).fit(optimized=True)
            return np.asarray(fitted.forecast(FORECAST_HORIZON), dtype=float)
        if model == "ets_seasonal":
            fitted = ExponentialSmoothing(
                values,
                trend="add",
                damped_trend=True,
                seasonal="add",
                seasonal_periods=12,
                initialization_method="estimated",
            ).fit(optimized=True)
            return np.asarray(fitted.forecast(FORECAST_HORIZON), dtype=float)
        if model == "sarima_seasonal":
            fitted = SARIMAX(
                values,
                order=(1, 1, 1),
                seasonal_order=(1, 0, 1, 12),
                enforce_stationarity=False,
                enforce_invertibility=False,
            ).fit(disp=False, maxiter=100)
            return np.asarray(
                fitted.get_forecast(FORECAST_HORIZON).predicted_mean,
                dtype=float,
            )
        raise ValueError(f"Modelo de proyección desconocido: {model}")

    def _fit_forecast(
        self,
        values: np.ndarray,
    ) -> tuple[dict[str, np.ndarray], list[ForecastModelScore], str, int]:
        available_folds = (len(values) - MIN_TRAIN_HISTORY) // FORECAST_HORIZON
        fold_count = min(MAX_VALIDATION_FOLDS, available_folds)
        if fold_count < 2:
            raise ForecastEligibilityError(
                "No hay suficiente historial para validar un pronóstico a tres meses."
            )

        first_origin = len(values) - fold_count * FORECAST_HORIZON
        origins = [
            first_origin + index * FORECAST_HORIZON
            for index in range(fold_count)
        ]
        candidates = ["last_value", "seasonal_naive", "ets_trend"]
        if len(values) >= 36:
            candidates.append("ets_seasonal")
        if len(values) >= 60:
            candidates.append("sarima_seasonal")

        evaluations: dict[str, dict[str, object]] = {}
        scores: list[ForecastModelScore] = []
        for model in candidates:
            absolute_errors = []
            fold_mase = []
            errors_by_horizon: list[list[float]] = [
                [] for _ in range(FORECAST_HORIZON)
            ]
            failure = None

            for origin in origins:
                training = values[:origin]
                actual = values[origin:origin + FORECAST_HORIZON]
                try:
                    prediction = self._predict_model(model, training)
                except EXPECTED_MODEL_ERRORS as exc:
                    failure = f"Falló durante la validación: {exc}"
                    break

                if len(prediction) != FORECAST_HORIZON or not np.isfinite(prediction).all():
                    failure = "El modelo produjo predicciones no finitas."
                    break

                errors = actual - prediction
                absolute_errors.extend(np.abs(errors).tolist())
                for horizon, error in enumerate(errors):
                    errors_by_horizon[horizon].append(float(error))

                scale = float(np.mean(np.abs(np.diff(training))))
                if scale > 0 and math.isfinite(scale):
                    fold_mase.append(float(np.mean(np.abs(errors)) / scale))

            if failure:
                scores.append(ForecastModelScore(
                    model=MODEL_LABELS[model],
                    folds=len(absolute_errors) // FORECAST_HORIZON,
                    available=False,
                    detail=failure[:240],
                ))
                continue

            mae = float(np.mean(absolute_errors))
            mase = float(np.mean(fold_mase)) if len(fold_mase) == fold_count else None
            scores.append(ForecastModelScore(
                model=MODEL_LABELS[model],
                mae=mae,
                mase=mase,
                folds=fold_count,
                available=True,
            ))
            evaluations[model] = {
                "errors_by_horizon": errors_by_horizon,
                "score": mase if mase is not None else mae,
            }

        ranked_models = sorted(
            evaluations,
            key=lambda model: float(evaluations[model]["score"]),
        )
        last_error = None
        for model in ranked_models:
            try:
                point_forecast = self._predict_model(model, values)
                if (
                    len(point_forecast) != FORECAST_HORIZON
                    or not np.isfinite(point_forecast).all()
                ):
                    raise ValueError("El modelo produjo predicciones no finitas.")
            except EXPECTED_MODEL_ERRORS as exc:
                last_error = exc
                for score in scores:
                    if score.model == MODEL_LABELS[model]:
                        score.available = False
                        score.detail = f"Falló al ajustar con todo el historial: {exc}"[:240]
                        break
                continue

            signed_errors = evaluations[model]["errors_by_horizon"]
            pooled_errors = np.asarray(
                [error for horizon_errors in signed_errors for error in horizon_errors],
                dtype=float,
            )
            radii = []
            for horizon_errors in signed_errors:
                calibration_errors = (
                    np.asarray(horizon_errors, dtype=float)
                    if len(horizon_errors) >= 5
                    else pooled_errors
                )
                radii.append(float(np.quantile(np.abs(calibration_errors), 0.8)))

            radius_values = np.asarray(radii, dtype=float)
            return (
                {
                    "point": point_forecast,
                    "lower": point_forecast - radius_values,
                    "upper": point_forecast + radius_values,
                },
                scores,
                model,
                fold_count,
            )

        if last_error:
            raise RuntimeError(f"No se pudo ajustar ningún modelo: {last_error}") from last_error
        raise RuntimeError("No se pudo seleccionar un modelo de proyección.")


forecast_service = ForecastService()
