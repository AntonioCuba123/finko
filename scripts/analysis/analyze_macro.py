import csv
from pathlib import Path

def load_csv(path):
    with open(path, encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

# --- TIPO DE CAMBIO ---
tc = load_csv('data/pe_tc_sbs_venta.csv')
tc_rows = sorted([(r['date'], float(r['value'])) for r in tc if r['value']])
first, last = tc_rows[0], tc_rows[-1]
print("=== TIPO DE CAMBIO PEN/USD (BCRP PD04640PD) ===")
print(f"Rango: {first[0]} ({first[1]}) -> {last[0]} ({last[1]})")
print(f"Total puntos: {len(tc_rows)}")
recent = tc_rows[-30:]
start30, end30 = recent[0], recent[-1]
print(f"Variacion 30 dias: {start30[1]:.3f} -> {end30[1]:.3f} = {(end30[1]/start30[1]-1)*100:+.2f}%")
mx = max(tc_rows, key=lambda x: x[1]); mn = min(tc_rows, key=lambda x: x[1])
print(f"Maximo: {mx[0]} {mx[1]:.3f} | Minimo: {mn[0]} {mn[1]:.3f}")
wk = tc_rows[-5:]
print("Ultima semana:", [(d, round(v,3)) for d,v in wk])

# --- IPC ---
ipc = load_csv('data/pe_ipc_var_mensual.csv')
ipc_rows = sorted([(r['date'], float(r['value'])) for r in ipc if r['value']])
print("\n=== IPC LIMA (variacion % mensual) ===")
print(f"Rango: {ipc_rows[0][0]} -> {ipc_rows[-1][0]}")
def rolling_sum(rows, n=12):
    out = []
    for i in range(len(rows)-1, -1, -1):
        if i >= n-1:
            s = sum(v for _,v in rows[i-n+1:i+1])
            out.append((rows[i][0], s))
    return sorted(out)
rs = rolling_sum(ipc_rows, 12)
print("Inflacion ultimos 12 meses (rolling):")
for d,v in rs[-6:]:
    print(f"  {d}: {v:+.2f}%")
y2026 = sum(v for d,v in ipc_rows if d.startswith('2026'))
print(f"Acumulado 2026 (ene-oct): {y2026:+.2f}%")

# --- PBI ---
pbi = load_csv('data/intl_pib_per_usd.csv')
pbi_rows = sorted([(r['date'], float(r['value'])) for r in pbi])
print("\n=== PBI PERU (USD corrientes, Banco Mundial) ===")
for d,v in pbi_rows:
    print(f"  {d[:4]}: {v:,.0f}")
p2024, p2025 = pbi_rows[-2][1], pbi_rows[-1][1]
print(f"Crecimiento 2024->2025: {(p2025/p2024-1)*100:+.2f}%")

# --- POBLACION ---
pop = load_csv('data/intl_poblacion_per.csv')
pop_rows = sorted([(r['date'], float(r['value'])) for r in pop])
print("\n=== POBLACION ===")
for d,v in pop_rows:
    print(f"  {d[:4]}: {v:,.0f}")
print("\n=== PBI PER CAPITA (USD) ===")
for (dp,p),(db,b) in zip(pop_rows, pbi_rows):
    print(f"  {dp[:4]}: {b/p:,.0f}")

# --- CRECIMIENTO PBI WEO ---
crec = load_csv('data/intl_pib_per_crecimiento.csv')
crec_rows = sorted([(r['date'], float(r['value'])) for r in crec])
print("\n=== CRECIMIENTO PBI REAL (FMI WEO) ===")
for d,v in crec_rows:
    tag = " (proyeccion)" if int(d[:4]) > 2025 else ""
    print(f"  {d[:4]}: {v:+.2f}%{tag}")